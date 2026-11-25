import { FilesetResolver, GestureRecognizer, type Category, type NormalizedLandmark } from '@mediapipe/tasks-vision';
import { dist, type HandGesture, type HandInput, type Vec } from '../core/types';
import { OneEuro } from './oneEuro';

const TIPS = [4, 8, 12, 16, 20];
const PINCH_ON = 0.3;
const PINCH_OFF = 0.45;
// Щипок засчитывается, только если пальцы сомкнуты дольше этого: при переборе
// большой и указательный касаются на мгновение, и это не должно хватать струну.
const PINCH_DWELL_MS = 120;
const LOST_GRACE_MS = 220;

const GESTURES: Record<string, HandGesture> = {
  Victory: 'victory',
  Thumb_Up: 'thumbs_up',
  Closed_Fist: 'fist',
  Open_Palm: 'palm',
  None: 'none',
};

interface Track {
  id: string;
  fx: OneEuro[];
  fy: OneEuro[];
  pts: Vec[];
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
  private recognizer: GestureRecognizer | null = null;
  private stream: MediaStream | null = null;
  private lastVideoTime = -1;
  private lastTs = 0;
  private tracks: Track[] = [];
  private nextId = 0;

  constructor() {
    this.video = document.createElement('video');
    this.video.playsInline = true;
    this.video.muted = true;
  }

  get loaded() {
    return this.recognizer !== null;
  }

  async init() {
    if (this.recognizer) return;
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
      this.recognizer = await make('GPU');
    } catch {
      this.recognizer = await make('CPU');
    }
  }

  async startCamera() {
    this.stream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 60 } },
    });
    this.video.srcObject = this.stream;
    await this.video.play();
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

  // Руки в экранных координатах. Распознавание идет только на новых кадрах камеры.
  update(now: number, map: ScreenMap): HandInput[] {
    if (this.recognizer && this.running && this.video.currentTime !== this.lastVideoTime) {
      this.lastVideoTime = this.video.currentTime;
      const ts = Math.max(now, this.lastTs + 1);
      const dt = this.lastTs ? (ts - this.lastTs) / 1000 : 1 / 30;
      this.lastTs = ts;
      const res = this.recognizer.recognizeForVideo(this.video, ts);
      this.ingest(res.landmarks, res.gestures, now, dt, map);
    }
    this.tracks = this.tracks.filter((t) => now - t.seenAt < LOST_GRACE_MS);
    return this.tracks.map((t) => ({
      id: t.id,
      kind: 'hand',
      present: t.present,
      grip: t.pinching,
      gripPos: mid(t.pts[4], t.pts[8]),
      pinchAmount: t.pinchAmount,
      tips: TIPS.map((i) => t.pts[i]),
      landmarks: t.pts,
      gesture: t.present ? t.gesture : 'none',
    }));
  }

  private ingest(hands: NormalizedLandmark[][], gestures: Category[][], now: number, dt: number, map: ScreenMap) {
    for (const t of this.tracks) t.present = false;
    const free = new Set(this.tracks);
    const vw = this.video.videoWidth;
    const vh = this.video.videoHeight;

    hands.forEach((lm, hi) => {
      const raw = lm.map((p) => map(p.x, p.y));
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
      t.raw = raw;
      t.pts = raw.map((p, i) => ({ x: t.fx[i].filter(p.x, dt), y: t.fy[i].filter(p.y, dt) }));
      t.seenAt = now;
      t.present = true;
      const g = gestures[hi]?.[0];
      t.gesture = g && g.score > 0.6 ? (GESTURES[g.categoryName] ?? 'other') : 'none';

      // Щипок меряется в 3D относительно размера ладони и не зависит от дистанции до камеры.
      const p3 = (i: number) => ({ x: lm[i].x * vw, y: lm[i].y * vh, z: lm[i].z * vw });
      const d3 = (a: number, b: number) => {
        const A = p3(a);
        const B = p3(b);
        return Math.hypot(A.x - B.x, A.y - B.y, A.z - B.z);
      };
      const ratio = d3(4, 8) / Math.max(1e-6, d3(0, 5));
      // Кулак тоже сводит большой и указательный, но это не щипок.
      const raw2 = t.gesture !== 'fist' && (t.pinchRaw ? ratio < PINCH_OFF : ratio < PINCH_ON);
      if (raw2 && !t.pinchRaw) t.pinchSince = now;
      t.pinchRaw = raw2;
      t.pinching = raw2 && (t.pinching || now - t.pinchSince >= PINCH_DWELL_MS);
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
