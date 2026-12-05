// Подмена камеры и распознавания рук для съемки магазинных кадров.
// window.__pose(t) -> [{side:'L'|'R', x, y, s, rot, curl:[5]}], x/y в долях экрана, s в долях ширины.
(() => {
  const VW = 720, VH = 1280;
  const BASE = [[0,0],[-.35,-.15],[-.6,-.35],[-.78,-.55],[-.92,-.72],[-.28,-.95],[-.34,-1.35],[-.37,-1.6],[-.39,-1.82],[-.05,-1],[-.06,-1.45],[-.07,-1.72],[-.08,-1.95],[.17,-.93],[.21,-1.33],[.24,-1.57],[.26,-1.77],[.36,-.8],[.45,-1.1],[.5,-1.28],[.54,-1.44]];
  window.__pose = window.__pose || (() => []);
  function handPts(h) {
    const W = innerWidth, H = innerHeight, unit = h.s * W;
    const sx = h.side === 'L' ? -1 : 1, c = Math.cos(h.rot || 0), s = Math.sin(h.rot || 0);
    const curl = h.curl || [0, 0, 0, 0, 0];
    return BASE.map(([x, y], i) => {
      const f = i === 0 ? -1 : Math.floor((i - 1) / 4), k = i === 0 ? 0 : (i - 1) % 4;
      if (f >= 0 && k >= 1) {
        const mcp = BASE[f * 4 + 1];
        const a = curl[f] * k * 0.3;
        y = mcp[1] + (y - mcp[1]) * (1 - a);
        x = mcp[0] + (x - mcp[0]) * (1 - a * 0.3);
      }
      x *= sx;
      return [h.x * W + (x * c - y * s) * unit, h.y * H + (x * s + y * c) * unit];
    });
  }
  function fit() {
    const W = innerWidth, H = innerHeight, sc = Math.max(W / VW, H / VH);
    return { W, H, sc, ox: (W - VW * sc) / 2, oy: (H - VH * sc) / 2 };
  }
  const toNorm = ([px, py]) => {
    const { W, sc, ox, oy } = fit();
    return [(W - px - ox) / (VW * sc), (py - oy) / (VH * sc)];
  };
  const t0 = performance.now();
  const now = () => (performance.now() - t0) / 1000;
  window.__now = now;

  // Камера: темная комната, в кадре теплый силуэт тех же рук.
  const cv = document.createElement('canvas');
  cv.width = VW;
  cv.height = VH;
  const g = cv.getContext('2d');
  function paint() {
    const { W, sc, ox, oy } = fit();
    const bg = g.createRadialGradient(VW * 0.5, VH * 0.45, 40, VW * 0.5, VH * 0.5, VH * 0.75);
    bg.addColorStop(0, '#1d1813');
    bg.addColorStop(1, '#050404');
    g.fillStyle = bg;
    g.fillRect(0, 0, VW, VH);
    for (const h of window.__pose(now())) {
      // в кадре камеры рука не зеркальна
      const P = handPts(h).map(([px, py]) => [(W - px - ox) / sc, (py - oy) / sc]);
      const unit = (h.s * W) / sc;
      g.save();
      g.filter = `blur(${unit * 0.06}px)`;
      g.lineCap = 'round';
      g.lineJoin = 'round';
      const fill = g.createLinearGradient(P[0][0], P[0][1] + unit * 1.4, P[12][0], P[12][1]);
      fill.addColorStop(0, 'rgba(110,76,52,0)');
      fill.addColorStop(0.4, 'rgba(170,120,86,0.9)');
      fill.addColorStop(1, 'rgba(235,178,128,1)');
      g.strokeStyle = fill;
      g.fillStyle = fill;
      g.lineWidth = unit * 0.66;
      g.beginPath();
      const dx = P[0][0] - P[9][0], dy = P[0][1] - P[9][1];
      g.moveTo(P[0][0] + dx * 1.8, P[0][1] + dy * 1.8);
      g.lineTo(P[0][0], P[0][1]);
      g.stroke();
      g.beginPath();
      for (const i of [0, 1, 2, 5, 9, 13, 17]) g.lineTo(P[i][0], P[i][1]);
      g.closePath();
      g.fill();
      g.lineWidth = unit * 0.34;
      g.stroke();
      const fw = [0.21, 0.19, 0.2, 0.185, 0.16];
      for (let f = 0; f < 5; f++) {
        g.lineWidth = unit * fw[f];
        g.beginPath();
        [f * 4 + 1, f * 4 + 2, f * 4 + 3, f * 4 + 4].forEach((i, j) => (j ? g.lineTo(P[i][0], P[i][1]) : g.moveTo(P[i][0], P[i][1])));
        g.stroke();
      }
      g.restore();
    }
    requestAnimationFrame(paint);
  }
  paint();
  const stream = cv.captureStream(30);
  navigator.mediaDevices.getUserMedia = async () => stream;

  // Распознавание: вместо модели отдаем позы из window.__pose.
  const RealWorker = window.Worker;
  window.Worker = function (url, opts) {
    if (!String(url).includes('vision-worker')) return new RealWorker(url, opts);
    const w = { onmessage: null, onerror: null, terminate() {} };
    w.postMessage = (m) => {
      if (m.type === 'init') setTimeout(() => w.onmessage({ data: { type: 'ready' } }), 50);
      if (m.type === 'frame') {
        m.bitmap.close();
        const hands = window.__pose(now());
        setTimeout(() => w.onmessage({ data: { type: 'result', ts: m.ts,
          landmarks: hands.map((h) => handPts(h).map((p) => { const [x, y] = toNorm(p); return [x, y, -0.02]; })),
          gestures: hands.map(() => ['None', 0.9]) } }), 4);
      }
    };
    return w;
  };
})();
