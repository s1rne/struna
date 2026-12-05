// Запись ролика: кадр WebGL и слой подписей сводятся в один холст 9:16 (или 16:9
// в ландшафте), звук берется прямо из движка, без микрофона.

const MAX_MS = 60_000;

export interface Recording {
  blob: Blob;
  ext: string;
  clean?: Blob;
}

const TYPES = ['video/mp4;codecs=avc1.42E01F,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm'];

export class Recorder {
  private canvas = document.createElement('canvas');
  private ctx = this.canvas.getContext('2d')!;
  private rec: MediaRecorder | null = null;
  private chunks: Blob[] = [];
  private startedAt = 0;
  // Второй ролик без подписи пишется параллельно, если его можно открыть за рекламу.
  private plain: { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D; rec: MediaRecorder; chunks: Blob[] } | null = null;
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

  start(audio: MediaStream, landscape: boolean, clean: boolean) {
    const [w, h] = landscape ? [1920, 1080] : [1080, 1920];
    this.canvas.width = w;
    this.canvas.height = h;
    const chunks: Blob[] = [];
    this.rec = this.capture(this.canvas, audio, chunks);
    this.chunks = chunks;
    this.plain = null;
    if (clean) {
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const plainChunks: Blob[] = [];
      try {
        this.plain = { canvas, ctx: canvas.getContext('2d')!, rec: this.capture(canvas, audio, plainChunks), chunks: plainChunks };
      } catch {
        /* второй кодировщик не поднялся: пишем только ролик с подписью */
      }
    }
    this.startedAt = performance.now();
  }

  private capture(canvas: HTMLCanvasElement, audio: MediaStream, chunks: Blob[]): MediaRecorder {
    const stream = canvas.captureStream(30);
    for (const t of audio.getAudioTracks()) stream.addTrack(t);
    const mimeType = TYPES.find((t) => MediaRecorder.isTypeSupported(t)) ?? '';
    const rec = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 9_000_000, audioBitsPerSecond: 192_000 });
    rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    rec.start(500);
    return rec;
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
    const base = this.plain?.ctx ?? c;
    base.fillStyle = '#000';
    base.fillRect(0, 0, W, H);
    for (const l of layers) {
      const s = Math.max(W / l.width, H / l.height);
      base.drawImage(l, (W - l.width * s) / 2, (H - l.height * s) / 2, l.width * s, l.height * s);
    }
    if (this.plain) c.drawImage(this.plain.canvas, 0, 0);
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
    const plain = this.plain;
    const stopped = (r: MediaRecorder) =>
      new Promise((done) => {
        r.onstop = done;
        r.stop();
      });
    await Promise.all(plain ? [stopped(rec), stopped(plain.rec)] : [stopped(rec)]);
    this.rec = null;
    this.plain = null;
    const type = rec.mimeType || 'video/webm';
    if (!this.chunks.length) return null;
    const clean = plain?.chunks.length ? new Blob(plain.chunks, { type }) : undefined;
    return { blob: new Blob(this.chunks, { type }), ext: type.includes('mp4') ? 'mp4' : 'webm', clean };
  }
}
