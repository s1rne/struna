// Запись ролика: кадр WebGL и слой подписей сводятся в один холст 9:16 (или 16:9
// в ландшафте), звук берется прямо из движка, без микрофона.

const MAX_MS = 60_000;

export interface Recording {
  blob: Blob;
  ext: string;
}

const TYPES = ['video/mp4;codecs=avc1.42E01F,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm'];

export class Recorder {
  private canvas = document.createElement('canvas');
  private ctx = this.canvas.getContext('2d')!;
  private rec: MediaRecorder | null = null;
  private chunks: Blob[] = [];
  private startedAt = 0;
  private mark = new Image();
  onAutoStop: (() => void) | null = null;

  constructor() {
    this.mark.src =
      "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 34 16'%3E%3Cpath d='M3 13 Q17 1 31 4' stroke='%23e6c486' stroke-width='1.6' fill='none' stroke-linecap='round'/%3E%3Ccircle cx='3' cy='13' r='2.4' fill='%23e6c486'/%3E%3Ccircle cx='31' cy='4' r='2.4' fill='%23e6c486'/%3E%3C/svg%3E";
  }

  get active() {
    return this.rec?.state === 'recording';
  }

  get elapsed() {
    return this.active ? performance.now() - this.startedAt : 0;
  }

  start(audio: MediaStream, landscape: boolean) {
    const [w, h] = landscape ? [1920, 1080] : [1080, 1920];
    this.canvas.width = w;
    this.canvas.height = h;
    const stream = this.canvas.captureStream(30);
    for (const t of audio.getAudioTracks()) stream.addTrack(t);
    const mimeType = TYPES.find((t) => MediaRecorder.isTypeSupported(t)) ?? '';
    this.rec = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 9_000_000, audioBitsPerSecond: 192_000 });
    this.chunks = [];
    this.rec.ondataavailable = (e) => e.data.size && this.chunks.push(e.data);
    this.rec.start(500);
    this.startedAt = performance.now();
  }

  // Каждый кадр: оба слоя по принципу cover, подпись в углу.
  frame(layers: HTMLCanvasElement[]) {
    if (!this.active) return;
    if (this.elapsed > MAX_MS) {
      this.onAutoStop?.();
      return;
    }
    const { width: W, height: H } = this.canvas;
    const c = this.ctx;
    c.fillStyle = '#000';
    c.fillRect(0, 0, W, H);
    for (const l of layers) {
      const s = Math.max(W / l.width, H / l.height);
      c.drawImage(l, (W - l.width * s) / 2, (H - l.height * s) / 2, l.width * s, l.height * s);
    }
    const u = W / 1080;
    c.globalAlpha = 0.85;
    c.drawImage(this.mark, W - 236 * u, H - 92 * u, 44 * u, 21 * u);
    c.font = `500 ${34 * u}px "Cormorant Garamond", Georgia, serif`;
    c.fillStyle = '#ece6da';
    c.textBaseline = 'middle';
    c.fillText('Struna', W - 182 * u, H - 81 * u);
    c.globalAlpha = 1;
  }

  async stop(): Promise<Recording | null> {
    const rec = this.rec;
    if (!rec) return null;
    const done = new Promise((r) => (rec.onstop = r));
    rec.stop();
    await done;
    this.rec = null;
    const type = rec.mimeType || 'video/webm';
    if (!this.chunks.length) return null;
    return { blob: new Blob(this.chunks, { type }), ext: type.includes('mp4') ? 'mp4' : 'webm' };
  }
}
