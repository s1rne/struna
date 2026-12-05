import type { GestureRecognizer } from '@mediapipe/tasks-vision';
import { dist, type HandGesture, type HandInput, type Vec } from '../core/types';
import { OneEuro } from './oneEuro';

const TIPS = [4, 8, 12, 16, 20];
const PINCH_ON = 0.3;
const PINCH_OFF = 0.45;
// Щипок засчитывается, только если пальцы сомкнуты дольше этого: при переборе
// большой и указательный касаются на мгновение, и это не должно хватать струну.
const PINCH_DWELL_MS = 120;
const LOST_GRACE_MS = 220;
// Камера дает 30 кадров, экран рисует 60–120: скелет руки между кадрами камеры
// продолжает движение по скорости, но не дальше этого времени.
const PREDICT_MS = 40;
// Модели хватает уменьшенного кадра: меньше копировать в фоновый поток.
const FRAME_W = 640;
const WORKER_TIMEOUT_MS = 20000;

const GESTURES: Record<string, HandGesture> = {
  Victory: 'victory',
  Thumb_Up: 'thumbs_up',
  ILoveYou: 'rock',
  Closed_Fist: 'fist',
  Open_Palm: 'palm',
  None: 'none',
};

type Point3 = [number, number, number];

interface Track {
  id: string;
  fx: OneEuro[];
  fy: OneEuro[];
  pts: Vec[];
  vel: Vec[];
  raw: Vec[];
  pinchRaw: boolean;
  pinchSince: number;
  pinching: boolean;
  pinchAmount: number;
  gesture: HandGesture;
  seenAt: number;
  present: boolean;
}

export type ScreenMap = (x: number, y: number) => Vec;

export class HandTracker {
  readonly video: HTMLVideoElement;
  private worker: Worker | null = null;
  // Запасной путь: если фоновый поток не поднялся, распознавание идет в основном.
  private local: GestureRecognizer | null = null;
  private ready: Promise<void> | null = null;
  private stream: MediaStream | null = null;
  private lastVideoTime = -1;
  private busy = false;
  private lastResultTs = 0;
  private resultAt = 0;
  private tracks: Track[] = [];
  private nextId = 0;
  private map: ScreenMap = (x, y) => ({ x, y });

  constructor() {
    this.video = document.createElement('video');
    this.video.playsInline = true;
    this.video.muted = true;
  }

  init(): Promise<void> {
    if (this.ready) return this.ready;
    this.ready = this.startWorker().catch(() => this.startLocal());
    this.ready.catch(() => (this.ready = null));
    return this.ready;
  }

  private startWorker(): Promise<void> {
    const base = new URL('.', document.baseURI).href;
    const worker = new Worker(base + 'vision-worker.js');
    let started = false;
    const fail = () => {
      worker.terminate();
      if (this.worker === worker) this.worker = null;
    };
    return new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => {
        fail();
        reject(new Error('worker timeout'));
      }, WORKER_TIMEOUT_MS);
      worker.onmessage = (e) => {
        const m = e.data;
        if (m.type === 'ready') {
          clearTimeout(timer);
          started = true;
          this.worker = worker;
          resolve();
        } else if (m.type === 'error') {
          clearTimeout(timer);
          fail();
          reject(new Error(m.message));
        } else if (m.type === 'result') this.onResult(m.landmarks, m.gestures, m.ts);
      };
      worker.onerror = (e) => {
        clearTimeout(timer);
        fail();
        // Поток упал уже во время игры: продолжаем в основном потоке, камера не гаснет.
        if (started) void this.startLocal();
        else reject(new Error(e.message));
      };
      worker.postMessage({ type: 'init', base });
    });
  }

  private async startLocal() {
    const { FilesetResolver, GestureRecognizer } = await import('@mediapipe/tasks-vision');
    const base = new URL('.', document.baseURI).href;
    const fileset = await FilesetResolver.forVisionTasks(base + 'wasm');
    const make = (delegate: 'GPU' | 'CPU') =>
      GestureRecognizer.createFromOptions(fileset, {
        baseOptions: { modelAssetPath: base + 'models/gesture_recognizer.task', delegate },
        runningMode: 'VIDEO',
        numHands: 2,
        minHandDetectionConfidence: 0.6,
        minHandPresenceConfidence: 0.55,
        minTrackingConfidence: 0.5,
      });
    try {
      this.local = await make('GPU');
    } catch {
      this.local = await make('CPU');
    }
    this.busy = false;
  }

  async startCamera() {
    this.stream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 60 } },
    });
    this.video.srcObject = this.stream;
    await this.video.play();
  }

  // После сворачивания Android забирает камеру: при возврате поток перезапускается.
  async ensureCamera() {
    const track = this.stream?.getVideoTracks()[0];
    if (!this.stream || track?.readyState === 'live') {
      if (this.video.paused && this.stream) await this.video.play().catch(() => {});
      return;
    }
    await this.startCamera();
  }

  stopCamera() {
    this.stream?.getTracks().forEach((t) => t.stop());
    this.stream = null;
    this.video.srcObject = null;
    this.tracks = [];
  }

  get running() {
    return this.stream !== null && this.video.readyState >= 2 && this.video.videoWidth > 0;
  }

  // Новый кадр камеры уходит в фоновый поток, только когда прошлый уже разобран:
  // очередь не копится, задержка не растет.
  update(now: number, map: ScreenMap): HandInput[] {
    this.map = map;
    if (this.local && this.running && this.video.currentTime !== this.lastVideoTime) {
      this.lastVideoTime = this.video.currentTime;
      const ts = Math.max(now, this.lastResultTs + 1);
      const res = this.local.recognizeForVideo(this.video, ts);
      this.onResult(
        res.landmarks.map((hand) => hand.map((p) => [p.x, p.y, p.z] as Point3)),
        res.gestures.map((g) => (g[0] ? [g[0].categoryName, g[0].score] : ['None', 0])),
        ts,
      );
    } else if (this.worker && this.running && !this.busy && this.video.currentTime !== this.lastVideoTime) {
      this.lastVideoTime = this.video.currentTime;
      this.busy = true;
      const v = this.video;
      const h = Math.round((FRAME_W * v.videoHeight) / v.videoWidth);
      createImageBitmap(v, { resizeWidth: FRAME_W, resizeHeight: h, resizeQuality: 'low' })
        .then((bitmap) => this.worker!.postMessage({ type: 'frame', bitmap, ts: Math.max(now, this.lastResultTs + 1) }, [bitmap]))
        .catch(() => (this.busy = false));
    }
    this.tracks = this.tracks.filter((t) => now - t.seenAt < LOST_GRACE_MS);
    const ahead = Math.min(PREDICT_MS, now - this.resultAt) / 1000;
    return this.tracks.map((t) => {
      const shown = t.present ? t.pts.map((p, i) => ({ x: p.x + t.vel[i].x * ahead, y: p.y + t.vel[i].y * ahead })) : t.pts;
      return {
        id: t.id,
        kind: 'hand',
        present: t.present,
        grip: t.pinching,
        gripPos: mid(t.pts[4], t.pts[8]),
        pinchAmount: t.pinchAmount,
        tips: TIPS.map((i) => t.pts[i]),
        landmarks: shown,
        gesture: t.present ? t.gesture : 'none',
      };
    });
  }

  private onResult(hands: Point3[][], gestures: [string, number][], ts: number) {
    this.busy = false;
    const now = performance.now();
    const dt = this.lastResultTs ? Math.max(1e-3, (ts - this.lastResultTs) / 1000) : 1 / 30;
    this.lastResultTs = ts;
    this.resultAt = now;
    for (const t of this.tracks) t.present = false;
    const free = new Set(this.tracks);
    const vw = this.video.videoWidth;
    const vh = this.video.videoHeight;

    hands.forEach((lm, hi) => {
      const raw = lm.map((p) => this.map(p[0], p[1]));
      // Сопоставление с прошлыми руками по запястью: метки left/right у модели скачут.
      let best: Track | null = null;
      let bestD = Infinity;
      for (const t of free) {
        const d = dist(t.raw[0], raw[0]) + dist(t.raw[9], raw[9]);
        if (d < bestD) {
          bestD = d;
          best = t;
        }
      }
      if (!best || bestD > dist(raw[0], raw[9]) * 3) {
        best = {
          id: 'h' + this.nextId++,
          fx: raw.map(() => new OneEuro()),
          fy: raw.map(() => new OneEuro()),
          pts: raw,
          vel: raw.map(() => ({ x: 0, y: 0 })),
          raw,
          pinchRaw: false,
          pinchSince: 0,
          pinching: false,
          pinchAmount: 0,
          gesture: 'none',
          seenAt: now,
          present: true,
        };
        this.tracks.push(best);
      }
      free.delete(best);
      const t = best;
      const prev = t.pts;
      t.raw = raw;
      t.pts = raw.map((p, i) => ({ x: t.fx[i].filter(p.x, dt), y: t.fy[i].filter(p.y, dt) }));
      t.vel = t.pts.map((p, i) => ({ x: (p.x - prev[i].x) / dt, y: (p.y - prev[i].y) / dt }));
      t.seenAt = now;
      t.present = true;
      const g = gestures[hi];
      t.gesture = g && g[1] > 0.6 ? (GESTURES[g[0]] ?? 'other') : 'none';

      // Щипок меряется в 3D относительно размера ладони и не зависит от дистанции до камеры.
      const d3 = (a: number, b: number) => Math.hypot((lm[a][0] - lm[b][0]) * vw, (lm[a][1] - lm[b][1]) * vh, (lm[a][2] - lm[b][2]) * vw);
      const ratio = d3(4, 8) / Math.max(1e-6, d3(0, 5));
      // Кулак тоже сводит большой и указательный, но это не щипок.
      const closed = t.gesture !== 'fist' && (t.pinchRaw ? ratio < PINCH_OFF : ratio < PINCH_ON);
      if (closed && !t.pinchRaw) t.pinchSince = now;
      t.pinchRaw = closed;
      t.pinching = closed && (t.pinching || now - t.pinchSince >= PINCH_DWELL_MS);
      t.pinchAmount = Math.min(1, Math.max(0, (0.9 - ratio) / (0.9 - PINCH_ON)));
    });
  }
}

const mid = (a: Vec, b: Vec): Vec => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });

export const HAND_EDGES: [number, number][] = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [0, 17], [17, 18], [18, 19], [19, 20],
];
