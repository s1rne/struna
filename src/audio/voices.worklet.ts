// Голоса струн. Три модели звука:
//  ks     расширенный Karplus-Strong: щипковая струна с плавной перестройкой длины;
//  modal  набор затухающих обертонов: калимба, колокольчик;
//  synth  две расстроенные пилы и фильтр с огибающей.
// Каждый инструмент пишет в свой стереовыход, обработку корпуса делает основной поток.

declare const sampleRate: number;
declare function registerProcessor(name: string, ctor: unknown): void;
declare class AudioWorkletProcessor {
  readonly port: MessagePort;
}

const MAX_VOICES = 32;
const BUF = 8192;
const MASK = BUF - 1;
const ENV_EVERY = 3;
const PARTIALS = 6;

interface KsParams {
  t60: number;
  damping: number;
  hardness: number;
  noise: number;
  buzz: number;
  bend: number;
}
interface ModalParams {
  ratios: number[];
  amps: number[];
  decays: number[];
  click: number;
}
interface SynthParams {
  detune: number;
  cutoff: number;
  envAmt: number;
  envDecay: number;
  res: number;
  decay: number;
}
interface InstDef {
  engine: 'ks' | 'modal' | 'synth';
  gain: number;
  ks?: KsParams;
  modal?: ModalParams;
  synth?: SynthParams;
}

class Voice {
  inst = 0;
  active = false;
  damped = false;
  freq = 220;
  vel = 0;
  panL = Math.SQRT1_2;
  panR = Math.SQRT1_2;
  peak = 0;
  env = 0;
  quiet = 0;
  // ks
  buf = new Float32Array(BUF);
  w = 0;
  delay = 100;
  target = 100;
  prev = 0;
  g = 0.999;
  exc = new Float32Array(BUF);
  excPos = 0;
  excLen = 0;
  bend = 0;
  dcIn = 0;
  dcOut = 0;
  // modal
  re = new Float64Array(PARTIALS);
  im = new Float64Array(PARTIALS);
  cw = new Float64Array(PARTIALS);
  sw = new Float64Array(PARTIALS);
  r = new Float64Array(PARTIALS);
  click = 0;
  clickLp = 0;
  // synth
  ph1 = 0;
  ph2 = 0;
  ph3 = 0;
  ic1 = 0;
  ic2 = 0;
  fenv = 0;
  aenv = 0;
  attack = 0;
  fcoef = 0;
  acoef = 0;
}

const blep = (t: number, dt: number) => {
  if (t < dt) {
    t /= dt;
    return t + t - t * t - 1;
  }
  if (t > 1 - dt) {
    t = (t - 1) / dt;
    return t * t + t + t + 1;
  }
  return 0;
};

class VoicesProcessor extends AudioWorkletProcessor {
  private voices: Voice[] = [];
  private insts: InstDef[] = [];
  private envOut = new Float32Array(MAX_VOICES);
  private blocks = 0;

  constructor() {
    super();
    for (let i = 0; i < MAX_VOICES; i++) this.voices.push(new Voice());
    this.port.onmessage = (e: MessageEvent) => this.onMessage(e.data);
  }

  private onMessage(m: any) {
    const v: Voice | undefined = this.voices[m.voice];
    switch (m.type) {
      case 'instruments':
        this.insts = m.list;
        break;
      case 'pluck':
        if (v && this.insts[m.inst]) this.pluck(v, m.inst, m.freq, m.vel, m.pos, m.pan);
        break;
      case 'retune':
        if (v?.active) this.tune(v, m.freq, false);
        break;
      case 'damp':
        if (v?.active) {
          v.damped = true;
          this.tune(v, v.freq, false);
        }
        break;
      case 'stop':
        if (v) this.silence(v);
        break;
    }
  }

  private silence(v: Voice) {
    v.active = false;
    v.env = 0;
    v.excLen = 0;
    v.buf.fill(0);
    v.re.fill(0);
    v.im.fill(0);
  }

  private tune(v: Voice, freq: number, fresh: boolean) {
    const def = this.insts[v.inst];
    v.freq = freq;
    if (def.engine === 'ks') {
      const p = def.ks!;
      v.target = Math.min(BUF - 8, Math.max(4, sampleRate / freq - p.damping));
      if (fresh) v.delay = v.target;
      const t60 = v.damped ? 0.07 : p.t60 * Math.min(2, Math.max(0.45, Math.pow(196 / freq, 0.45)));
      v.g = Math.pow(10, -3 / (t60 * freq));
    } else if (def.engine === 'modal') {
      const p = def.modal!;
      for (let k = 0; k < PARTIALS; k++) {
        const f = freq * (p.ratios[k] ?? 0);
        if (!p.ratios[k] || f > sampleRate * 0.45) {
          v.r[k] = 0;
          continue;
        }
        const w = (2 * Math.PI * f) / sampleRate;
        v.cw[k] = Math.cos(w);
        v.sw[k] = Math.sin(w);
        const t60 = v.damped ? 0.06 : p.decays[k] * Math.min(1.6, Math.max(0.35, Math.pow(262 / freq, 0.5)));
        v.r[k] = Math.pow(10, -3 / (t60 * sampleRate));
      }
    } else {
      const p = def.synth!;
      v.acoef = Math.pow(10, -3 / ((v.damped ? 0.08 : p.decay) * sampleRate));
    }
  }

  private pluck(v: Voice, inst: number, freq: number, vel: number, pos: number, pan: number) {
    const def = this.insts[inst];
    const wasActive = v.active && v.inst === inst && v.env > 0.002;
    if (!wasActive) this.silence(v);
    v.inst = inst;
    v.damped = false;
    v.vel = vel;
    this.tune(v, freq, !wasActive);
    const a = (pan + 1) * Math.PI * 0.25;
    v.panL = Math.cos(a);
    v.panR = Math.sin(a);
    v.active = true;
    v.quiet = 0;

    if (def.engine === 'ks') this.exciteKs(v, def.ks!, freq, vel, pos);
    else if (def.engine === 'modal') {
      const p = def.modal!;
      // Удар по язычку: тембр зависит от места удара, как у настоящей пластины.
      for (let k = 0; k < PARTIALS; k++) {
        if (!v.r[k]) continue;
        const shape = Math.abs(Math.sin(Math.PI * (k + 1) * (0.2 + pos * 0.6)));
        v.im[k] += (p.amps[k] ?? 0) * (0.25 + 0.75 * vel) * (0.5 + 0.5 * shape) * 0.5;
      }
      v.click = p.click * vel;
    } else {
      const p = def.synth!;
      v.fenv = 1;
      v.attack = 0;
      v.aenv = 0.35 + 0.65 * vel;
      v.fcoef = Math.pow(10, -3 / (p.envDecay * sampleRate));
    }
  }

  private exciteKs(v: Voice, p: KsParams, freq: number, vel: number, pos: number) {
    // Начальная форма: треугольник с вершиной в точке щипка плюс шум медиатора,
    // гребенка по точке щипка и сглаживание по жесткости.
    const n = Math.max(4, Math.min(BUF - 8, Math.round(sampleRate / freq)));
    const pp = Math.min(0.92, Math.max(0.08, pos));
    const peakAt = Math.max(1, Math.round(pp * n));
    const e = v.exc;
    for (let i = 0; i < n; i++) {
      const tri = i < peakAt ? i / peakAt : (n - i) / (n - peakAt);
      e[i] = (1 - p.noise) * tri + p.noise * (Math.random() * 2 - 1);
    }
    const comb = Math.round(pp * n * 0.5);
    if (comb > 0) for (let i = n - 1; i >= comb; i--) e[i] -= 0.6 * e[i - comb];
    const fc = 600 + 9000 * p.hardness * (0.35 + 0.65 * vel);
    const k = Math.exp((-2 * Math.PI * fc) / sampleRate);
    let s = 0;
    for (let pass = 0; pass < 2; pass++) {
      for (let i = 0; i < n; i++) {
        s = (1 - k) * e[i] + k * s;
        e[i] = s;
      }
    }
    let mean = 0;
    for (let i = 0; i < n; i++) mean += e[i];
    mean /= n;
    let mx = 1e-9;
    for (let i = 0; i < n; i++) {
      e[i] -= mean;
      mx = Math.max(mx, Math.abs(e[i]));
    }
    const amp = ((0.12 + 0.88 * vel * vel) * 0.5) / mx;
    for (let i = 0; i < n; i++) e[i] *= amp;
    v.excPos = 0;
    v.excLen = n;
    v.bend = p.bend;
  }

  process(_in: Float32Array[][], outputs: Float32Array[][]) {
    for (let vi = 0; vi < MAX_VOICES; vi++) {
      const v = this.voices[vi];
      if (!v.active) continue;
      const def = this.insts[v.inst];
      const out = outputs[v.inst];
      if (!def || !out) continue;
      const L = out[0];
      const R = out[1] ?? out[0];
      if (def.engine === 'ks') this.runKs(v, def, L, R);
      else if (def.engine === 'modal') this.runModal(v, def, L, R);
      else this.runSynth(v, def, L, R);

      v.env = Math.max(v.peak, v.env * 0.82);
      if (v.peak < 2e-5 && v.excPos >= v.excLen) {
        if (++v.quiet > 40) this.silence(v);
      } else v.quiet = 0;
    }

    if (++this.blocks >= ENV_EVERY) {
      this.blocks = 0;
      for (let i = 0; i < MAX_VOICES; i++) this.envOut[i] = this.voices[i].env;
      this.port.postMessage(this.envOut);
    }
    return true;
  }

  private runKs(v: Voice, def: InstDef, L: Float32Array, R: Float32Array) {
    const p = def.ks!;
    const buf = v.buf;
    const S = p.damping;
    const buzz = p.buzz;
    const gain = def.gain;
    const bendK = Math.exp(-1 / (0.08 * sampleRate));
    let w = v.w;
    let delay = v.delay;
    let prev = v.prev;
    let dcIn = v.dcIn;
    let dcOut = v.dcOut;
    let bend = v.bend;
    let peak = 0;
    for (let i = 0; i < L.length; i++) {
      delay += (v.target - delay) * 0.0015;
      let d = delay;
      // Кото: после щипка струна чуть выше и опускается к ноте.
      if (bend > 1e-4) {
        d /= Math.pow(2, bend / 12);
        bend *= bendK;
      }
      if (buzz > 0) d *= 1 - buzz * 0.035 * Math.min(1, Math.abs(prev) * 5);
      const rp = w - d;
      const ri = Math.floor(rp);
      const f = rp - ri;
      const x0 = buf[(ri - 1) & MASK];
      const x1 = buf[ri & MASK];
      const x2 = buf[(ri + 1) & MASK];
      const x3 = buf[(ri + 2) & MASK];
      const c1 = 0.5 * (x2 - x0);
      const c2 = x0 - 2.5 * x1 + 2 * x2 - 0.5 * x3;
      const c3 = 0.5 * (x3 - x0) + 1.5 * (x1 - x2);
      const y = ((c3 * f + c2) * f + c1) * f + x1;
      let fb = ((1 - S) * y + S * prev) * v.g;
      prev = y;
      if (v.excPos < v.excLen) fb += v.exc[v.excPos++];
      buf[w & MASK] = fb;
      w++;
      const o = y - dcIn + 0.995 * dcOut;
      dcIn = y;
      dcOut = o;
      const ab = o < 0 ? -o : o;
      if (ab > peak) peak = ab;
      L[i] += o * gain * v.panL;
      R[i] += o * gain * v.panR;
    }
    v.w = w & MASK;
    v.delay = delay;
    v.prev = prev;
    v.dcIn = dcIn;
    v.dcOut = dcOut;
    v.bend = bend;
    v.peak = peak;
  }

  private runModal(v: Voice, def: InstDef, L: Float32Array, R: Float32Array) {
    const gain = def.gain;
    const clickK = Math.exp(-1 / (0.0015 * sampleRate));
    let peak = 0;
    for (let i = 0; i < L.length; i++) {
      let s = 0;
      for (let k = 0; k < PARTIALS; k++) {
        const r = v.r[k];
        if (!r) continue;
        const re = v.re[k];
        const im = v.im[k];
        v.re[k] = (re * v.cw[k] - im * v.sw[k]) * r;
        v.im[k] = (re * v.sw[k] + im * v.cw[k]) * r;
        s += v.im[k];
      }
      if (v.click > 1e-4) {
        v.clickLp += 0.5 * ((Math.random() * 2 - 1) * v.click - v.clickLp);
        s += v.clickLp;
        v.click *= clickK;
      }
      const ab = s < 0 ? -s : s;
      if (ab > peak) peak = ab;
      L[i] += s * gain * v.panL;
      R[i] += s * gain * v.panR;
    }
    v.peak = peak;
  }

  private runSynth(v: Voice, def: InstDef, L: Float32Array, R: Float32Array) {
    const p = def.synth!;
    const gain = def.gain;
    const f = v.freq;
    const dt1 = (f * (1 + p.detune)) / sampleRate;
    const dt2 = (f * (1 - p.detune)) / sampleRate;
    const dt3 = (f * 0.5) / sampleRate;
    const k = 1 / p.res;
    const attackStep = 1 / (0.003 * sampleRate);
    let peak = 0;
    let a1 = 0;
    let a2 = 0;
    let a3 = 0;
    for (let i = 0; i < L.length; i++) {
      if ((i & 15) === 0) {
        const fc = Math.min(sampleRate * 0.45, p.cutoff * (1 + p.envAmt * v.fenv * (0.4 + 0.6 * v.vel)));
        const g = Math.tan((Math.PI * fc) / sampleRate);
        a1 = 1 / (1 + g * (g + k));
        a2 = g * a1;
        a3 = g * a2;
      }
      v.ph1 += dt1;
      if (v.ph1 >= 1) v.ph1 -= 1;
      v.ph2 += dt2;
      if (v.ph2 >= 1) v.ph2 -= 1;
      v.ph3 += dt3;
      if (v.ph3 >= 1) v.ph3 -= 1;
      const s1 = 2 * v.ph1 - 1 - blep(v.ph1, dt1);
      const s2 = 2 * v.ph2 - 1 - blep(v.ph2, dt2);
      const x = 0.4 * (s1 + s2) + 0.3 * Math.sin(2 * Math.PI * v.ph3);
      const v3 = x - v.ic2;
      const b1 = a1 * v.ic1 + a2 * v3;
      const b2 = v.ic2 + a2 * v.ic1 + a3 * v3;
      v.ic1 = 2 * b1 - v.ic1;
      v.ic2 = 2 * b2 - v.ic2;
      if (v.attack < 1) v.attack = Math.min(1, v.attack + attackStep);
      v.fenv *= v.fcoef;
      v.aenv *= v.acoef;
      const o = b2 * v.aenv * v.attack;
      const ab = o < 0 ? -o : o;
      if (ab > peak) peak = ab;
      L[i] += o * gain * v.panL;
      R[i] += o * gain * v.panR;
    }
    v.peak = peak;
  }
}

registerProcessor('voices', VoicesProcessor);
