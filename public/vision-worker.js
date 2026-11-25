// Распознавание рук в фоновом потоке: модель не тормозит отрисовку струн.
// Обычный (не модульный) воркер: MediaPipe подгружает свой загрузчик через importScripts.
self.exports = {};
self.module = { exports: self.exports };
importScripts('wasm/vision_bundle.cjs');
const { FilesetResolver, GestureRecognizer } = self.module.exports;

let recognizer = null;

async function init(base) {
  const fileset = await FilesetResolver.forVisionTasks(base + 'wasm');
  const options = (delegate) => ({
    baseOptions: { modelAssetPath: base + 'models/gesture_recognizer.task', delegate },
    runningMode: 'VIDEO',
    numHands: 2,
    minHandDetectionConfidence: 0.6,
    minHandPresenceConfidence: 0.55,
    minTrackingConfidence: 0.5,
  });
  try {
    recognizer = await GestureRecognizer.createFromOptions(fileset, { ...options('GPU'), canvas: new OffscreenCanvas(1, 1) });
  } catch {
    recognizer = await GestureRecognizer.createFromOptions(fileset, options('CPU'));
  }
}

self.onmessage = async (e) => {
  const m = e.data;
  if (m.type === 'init') {
    try {
      await init(m.base);
      self.postMessage({ type: 'ready' });
    } catch (err) {
      self.postMessage({ type: 'error', message: String(err) });
    }
    return;
  }
  if (m.type === 'frame') {
    const res = recognizer.recognizeForVideo(m.bitmap, m.ts);
    m.bitmap.close();
    self.postMessage({
      type: 'result',
      ts: m.ts,
      landmarks: res.landmarks.map((hand) => hand.map((p) => [p.x, p.y, p.z])),
      gestures: res.gestures.map((g) => (g[0] ? [g[0].categoryName, g[0].score] : ['None', 0])),
    });
  }
};
