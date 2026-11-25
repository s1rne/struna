import { HOP, prepareSound, rmsEnvelope, type PreparedSound } from './analysis';

export interface Sound {
  id: string;
  name: string;
  created: number;
  sampleRate: number;
  rootFreq: number;
  pitched: boolean;
  pcm: Float32Array;
}

export interface PlayableSound {
  buffer: AudioBuffer;
  rootFreq: number;
  envelope: Float32Array;
  hop: number;
}

const DB = 'struna';
const STORE = 'sounds';

function open(): Promise<IDBDatabase> {
  return new Promise((res, rej) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE, { keyPath: 'id' });
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}

async function tx<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  return new Promise((res, rej) => {
    const req = fn(db.transaction(STORE, mode).objectStore(STORE));
    req.onsuccess = () => res(req.result);
    req.onerror = () => rej(req.error);
  });
}

// Свои звуки живут только на устройстве, в IndexedDB.
export const library = {
  async list(): Promise<Sound[]> {
    const all = await tx<Sound[]>('readonly', (s) => s.getAll());
    return all.sort((a, b) => b.created - a.created);
  },
  async save(name: string, p: PreparedSound): Promise<Sound> {
    const sound: Sound = { id: crypto.randomUUID().slice(0, 8), name, created: Date.now(), sampleRate: p.sampleRate, rootFreq: p.rootFreq, pitched: p.pitched, pcm: p.pcm };
    await tx('readwrite', (s) => s.put(sound));
    return sound;
  },
  async rename(sound: Sound, name: string) {
    await tx('readwrite', (s) => s.put({ ...sound, name }));
  },
  async remove(id: string) {
    await tx('readwrite', (s) => s.delete(id));
  },
};

export function playable(ctx: BaseAudioContext, s: Sound): PlayableSound {
  const buffer = ctx.createBuffer(1, s.pcm.length, s.sampleRate);
  buffer.copyToChannel(new Float32Array(s.pcm), 0);
  return { buffer, rootFreq: s.rootFreq, envelope: rmsEnvelope(s.pcm), hop: HOP / s.sampleRate };
}

export async function decodeFile(ctx: BaseAudioContext, file: Blob): Promise<PreparedSound | null> {
  const buf = await ctx.decodeAudioData(await file.arrayBuffer());
  return prepareSound(buf);
}

// Запись с микрофона: без шумоподавления и автоусиления, иначе телефон съедает атаку звука.
export class MicRecorder {
  private stream: MediaStream | null = null;
  private rec: MediaRecorder | null = null;
  private chunks: Blob[] = [];
  private analyser: AnalyserNode | null = null;
  private data = new Float32Array(1024);

  constructor(private ctx: AudioContext) {}

  async start() {
    this.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
    const src = this.ctx.createMediaStreamSource(this.stream);
    this.analyser = this.ctx.createAnalyser();
    this.analyser.fftSize = 1024;
    src.connect(this.analyser);
    this.chunks = [];
    this.rec = new MediaRecorder(this.stream);
    this.rec.ondataavailable = (e) => e.data.size && this.chunks.push(e.data);
    this.rec.start();
  }

  level(): number {
    if (!this.analyser) return 0;
    this.analyser.getFloatTimeDomainData(this.data);
    let p = 0;
    for (const v of this.data) p = Math.max(p, Math.abs(v));
    return p;
  }

  async stop(): Promise<PreparedSound | null> {
    const rec = this.rec;
    if (!rec) return null;
    const done = new Promise((r) => (rec.onstop = r));
    rec.stop();
    await done;
    this.cancel();
    return decodeFile(this.ctx, new Blob(this.chunks, { type: rec.mimeType }));
  }

  cancel() {
    if (this.rec?.state === 'recording') this.rec.stop();
    this.stream?.getTracks().forEach((t) => t.stop());
    this.stream = null;
    this.rec = null;
    this.analyser = null;
  }
}
