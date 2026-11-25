// Разбор своего звука: обрезка тишины, громкость, высота исходника, огибающая для анимации.

export const HOP = 256;
const MAX_SECONDS = 4;

export interface PreparedSound {
  pcm: Float32Array;
  sampleRate: number;
  rootFreq: number;
  pitched: boolean;
  envelope: Float32Array;
}

export function prepareSound(b: AudioBuffer): PreparedSound | null {
  const sr = b.sampleRate;
  const mono = mixDown(b);
  let mx = 0;
  for (let i = 0; i < mono.length; i++) mx = Math.max(mx, Math.abs(mono[i]));
  if (mx < 0.003) return null;

  const th = mx * 0.04;
  let start = 0;
  while (start < mono.length && Math.abs(mono[start]) < th) start++;
  start = Math.max(0, start - Math.round(sr * 0.003));
  // Конец там, где окно 20 мс тише -46 дБ от пика.
  const win = Math.round(sr * 0.02);
  let end = mono.length;
  for (let o = mono.length - win; o > start; o -= win) {
    let s = 0;
    for (let i = 0; i < win; i++) s = Math.max(s, Math.abs(mono[o + i]));
    if (s > mx * 0.005) {
      end = Math.min(mono.length, o + win * 2);
      break;
    }
  }
  end = Math.min(end, start + sr * MAX_SECONDS);
  const pcm = mono.slice(start, end);
  const gain = 0.9 / mx;
  const fade = Math.min(pcm.length, Math.round(sr * 0.03));
  for (let i = 0; i < pcm.length; i++) pcm[i] *= gain;
  for (let i = 0; i < fade; i++) pcm[pcm.length - 1 - i] *= i / fade;

  const f0 = detectPitch(pcm, sr);
  return { pcm, sampleRate: sr, rootFreq: f0 ?? 261.63, pitched: f0 !== null, envelope: rmsEnvelope(pcm) };
}

export function rmsEnvelope(x: Float32Array): Float32Array {
  const n = Math.max(1, Math.floor(x.length / HOP));
  const env = new Float32Array(n);
  let mx = 1e-9;
  for (let k = 0; k < n; k++) {
    let s = 0;
    for (let i = 0; i < HOP; i++) {
      const v = x[k * HOP + i] ?? 0;
      s += v * v;
    }
    env[k] = Math.sqrt(s / HOP);
    mx = Math.max(mx, env[k]);
  }
  for (let k = 0; k < n; k++) env[k] /= mx;
  return env;
}

function mixDown(b: AudioBuffer): Float32Array {
  const out = new Float32Array(b.length);
  for (let c = 0; c < b.numberOfChannels; c++) {
    const d = b.getChannelData(c);
    for (let i = 0; i < d.length; i++) out[i] += d[i] / b.numberOfChannels;
  }
  return out;
}

// Нормированная автокорреляция по окну сразу после атаки.
function detectPitch(x: Float32Array, sr: number): number | null {
  const size = Math.min(4096, x.length - 1);
  const from = Math.min(Math.floor(sr * 0.04), Math.max(0, x.length - size - 1));
  if (size < 1024) return null;
  const minLag = Math.floor(sr / 1200);
  const maxLag = Math.min(Math.floor(sr / 45), size >> 1);
  const nsdf = new Float32Array(maxLag + 2);
  let globalMax = 0;
  for (let lag = minLag; lag <= maxLag; lag++) {
    let ac = 0;
    let m = 0;
    for (let i = 0; i < size - lag; i++) {
      const a = x[from + i];
      const b = x[from + i + lag];
      ac += a * b;
      m += a * a + b * b;
    }
    nsdf[lag] = m > 0 ? (2 * ac) / m : 0;
    globalMax = Math.max(globalMax, nsdf[lag]);
  }
  if (globalMax < 0.6) return null;
  for (let lag = minLag + 1; lag < maxLag; lag++) {
    if (nsdf[lag] > nsdf[lag - 1] && nsdf[lag] >= nsdf[lag + 1] && nsdf[lag] > 0.88 * globalMax) {
      const a = nsdf[lag - 1];
      const b = nsdf[lag];
      const c = nsdf[lag + 1];
      return sr / (lag + (a - c) / (2 * (a - 2 * b + c) || 1));
    }
  }
  return null;
}
