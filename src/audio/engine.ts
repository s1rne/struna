import workletUrl from './voices.worklet.ts?worker&url';
import { INSTRUMENTS, SAMPLE_PREFIX, instrumentById } from './instruments';
import type { PlayableSound } from './library';

export const MAX_VOICES = 32;
const MASTER = 1.6;
const SAMPLE_REVERB = 0.22;

interface SampleVoice {
  src: AudioBufferSourceNode;
  gain: GainNode;
  startedAt: number;
  rate: number;
  amp: number;
  sound: PlayableSound;
}

export class AudioEngine {
  ctx!: AudioContext;
  private node!: AudioWorkletNode;
  private sampleBus!: GainNode;
  private master!: GainNode;
  private recordDest!: MediaStreamAudioDestinationNode;
  private synthEnv = new Float32Array(MAX_VOICES);
  private sampleVoices: (SampleVoice | null)[] = new Array(MAX_VOICES).fill(null);
  private muted = false;
  readonly env = new Float32Array(MAX_VOICES);
  readonly sounds = new Map<string, PlayableSound>();

  async init() {
    const ctx = new AudioContext({ latencyHint: 'interactive' });
    this.ctx = ctx;
    await ctx.audioWorklet.addModule(workletUrl);
    this.node = new AudioWorkletNode(ctx, 'voices', {
      numberOfInputs: 0,
      numberOfOutputs: INSTRUMENTS.length,
      outputChannelCount: INSTRUMENTS.map(() => 2),
    });
    this.node.port.onmessage = (e) => this.synthEnv.set(e.data as Float32Array);
    this.node.port.postMessage({
      type: 'instruments',
      list: INSTRUMENTS.map((i) => ({ engine: i.engine, gain: i.gain, ks: 'ks' in i ? i.ks : undefined, modal: 'modal' in i ? i.modal : undefined, synth: 'synth' in i ? i.synth : undefined })),
    });

    const dry = ctx.createGain();
    const reverb = ctx.createConvolver();
    reverb.buffer = makeImpulse(ctx, 2.6);
    const wet = ctx.createGain();
    this.master = ctx.createGain();
    this.master.gain.value = this.muted ? 0 : MASTER;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.knee.value = 10;
    comp.ratio.value = 4;
    comp.attack.value = 0.003;
    comp.release.value = 0.2;

    // Каждый инструмент: свой выход ворклета, свой корпус, своя доля реверберации.
    INSTRUMENTS.forEach((inst, i) => {
      let prev: AudioNode = ctx.createGain();
      this.node.connect(prev, i);
      for (const b of inst.body) {
        const f = ctx.createBiquadFilter();
        f.type = b.type;
        f.frequency.value = b.freq;
        if (b.q !== undefined) f.Q.value = b.q;
        if (b.gain !== undefined) f.gain.value = b.gain;
        prev.connect(f);
        prev = f;
      }
      const send = ctx.createGain();
      send.gain.value = inst.reverb;
      prev.connect(dry);
      prev.connect(send);
      send.connect(reverb);
    });

    this.sampleBus = ctx.createGain();
    const sampleSend = ctx.createGain();
    sampleSend.gain.value = SAMPLE_REVERB;
    this.sampleBus.connect(dry);
    this.sampleBus.connect(sampleSend);
    sampleSend.connect(reverb);

    dry.connect(this.master);
    reverb.connect(wet);
    wet.connect(this.master);
    this.master.connect(comp);
    comp.connect(ctx.destination);
    this.recordDest = ctx.createMediaStreamDestination();
    comp.connect(this.recordDest);
  }

  get ready() {
    return !!this.ctx;
  }

  resume() {
    if (this.ctx && this.ctx.state !== 'running') void this.ctx.resume();
  }

  setMuted(m: boolean) {
    this.muted = m;
    if (this.ctx) this.master.gain.setTargetAtTime(m ? 0 : MASTER, this.ctx.currentTime, 0.03);
  }

  get recordStream(): MediaStream {
    return this.recordDest.stream;
  }

  transposeOf(inst: string): number {
    return instrumentById(inst)?.transpose ?? 0;
  }

  pluck(voice: number, inst: string, freq: number, vel: number, pos: number, pan: number) {
    if (!this.ctx) return;
    if (inst.startsWith(SAMPLE_PREFIX)) {
      this.node.port.postMessage({ type: 'stop', voice });
      this.pluckSample(voice, inst.slice(SAMPLE_PREFIX.length), freq, vel, pan);
      return;
    }
    const idx = INSTRUMENTS.findIndex((i) => i.id === inst);
    if (idx < 0) return;
    this.fadeSample(voice, 0.03);
    this.node.port.postMessage({ type: 'pluck', voice, inst: idx, freq, vel, pos, pan });
  }

  retune(voice: number, freq: number) {
    if (!this.ctx) return;
    const v = this.sampleVoices[voice];
    if (v) {
      v.rate = freq / v.sound.rootFreq;
      v.src.playbackRate.setTargetAtTime(v.rate, this.ctx.currentTime, 0.02);
    }
    this.node.port.postMessage({ type: 'retune', voice, freq });
  }

  damp(voice: number) {
    if (!this.ctx) return;
    this.node.port.postMessage({ type: 'damp', voice });
    this.fadeSample(voice, 0.06);
  }

  stop(voice: number) {
    if (!this.ctx) return;
    this.node.port.postMessage({ type: 'stop', voice });
    this.fadeSample(voice, 0.02);
  }

  private pluckSample(voice: number, id: string, freq: number, vel: number, pan: number) {
    const sound = this.sounds.get(id);
    if (!sound) return;
    this.fadeSample(voice, 0.03);
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = sound.buffer;
    const rate = freq / sound.rootFreq;
    src.playbackRate.value = rate;
    const gain = this.ctx.createGain();
    const amp = 0.15 + 0.85 * vel * vel;
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(amp, t + 0.004);
    const p = this.ctx.createStereoPanner();
    p.pan.value = pan;
    src.connect(gain).connect(p).connect(this.sampleBus);
    src.start(t);
    const sv: SampleVoice = { src, gain, startedAt: t, rate, amp, sound };
    this.sampleVoices[voice] = sv;
    src.onended = () => {
      if (this.sampleVoices[voice] === sv) this.sampleVoices[voice] = null;
      p.disconnect();
    };
  }

  private fadeSample(voice: number, time: number) {
    const v = this.sampleVoices[voice];
    if (!v) return;
    const t = this.ctx.currentTime;
    v.gain.gain.cancelScheduledValues(t);
    v.gain.gain.setValueAtTime(v.gain.gain.value, t);
    v.gain.gain.linearRampToValueAtTime(0, t + time);
    v.src.stop(t + time + 0.01);
    this.sampleVoices[voice] = null;
  }

  // Огибающая каждого голоса для анимации струн.
  updateEnv() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    for (let i = 0; i < MAX_VOICES; i++) {
      let e = this.synthEnv[i] * 2.2;
      const v = this.sampleVoices[i];
      if (v) {
        const k = Math.floor(((now - v.startedAt) * v.rate) / v.sound.hop);
        e = Math.max(e, k < v.sound.envelope.length ? v.sound.envelope[k] * v.amp : 0);
      }
      this.env[i] = Math.min(1, e);
    }
  }
}

function makeImpulse(ctx: BaseAudioContext, seconds: number): AudioBuffer {
  const sr = ctx.sampleRate;
  const len = Math.floor(sr * seconds);
  const buf = ctx.createBuffer(2, len, sr);
  for (let c = 0; c < 2; c++) {
    const d = buf.getChannelData(c);
    let lp = 0;
    for (let i = 0; i < len; i++) {
      const t = i / len;
      // С течением хвоста шум темнеет, как в настоящем зале.
      const k = 0.15 + 0.8 * t;
      lp = (1 - k) * (Math.random() * 2 - 1) + k * lp;
      d[i] = i < sr * 0.012 ? 0 : lp * Math.pow(1 - t, 3.2);
    }
  }
  return buf;
}
