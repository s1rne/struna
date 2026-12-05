import type { Guide, Hover } from '../core/gestures';
import type { Str } from '../core/strings';
import type { HandInput, Vec } from '../core/types';
import { HAND_EDGES } from '../vision/tracker';
import { t } from '../i18n';

export interface Ripple {
  at: Vec;
  t0: number;
  rgb: [number, number, number];
  vel: number;
  gold?: boolean;
}

export interface HoldRing {
  at: Vec;
  progress: number;
  icon: 'mode' | 'record' | 'loop';
}

export interface LabelDraw {
  s: Str;
  a: Vec;
  b: Vec;
  text: string;
  rgb: [number, number, number];
  alpha: number;
  env: number;
  big: boolean;
  cents: number;
}

export interface OverlayFrame {
  now: number;
  build: boolean;
  labels: LabelDraw[];
  hovers: Hover[];
  selected: number | null;
  target: number | null;
  next: number | null;
  guides: Guide[];
  pendings: Vec[];
  trash: { visible: boolean; hot: boolean; pos: Vec };
  ripples: Ripple[];
  hands: HandInput[];
  rings: HoldRing[];
}

const css = (rgb: [number, number, number], a: number, lift = 0) =>
  `rgba(${Math.round((rgb[0] + (1 - rgb[0]) * lift) * 255)},${Math.round((rgb[1] + (1 - rgb[1]) * lift) * 255)},${Math.round((rgb[2] + (1 - rgb[2]) * lift) * 255)},${a})`;

const GOLD: [number, number, number] = [0.9, 0.77, 0.53];
const RING_LABEL = { mode: t('overlay.mode'), record: t('overlay.record'), loop: t('overlay.loop') };
const UI_FONT = '"Manrope Variable", Manrope, ui-sans-serif, system-ui, sans-serif';

export class Overlay {
  private ctx: CanvasRenderingContext2D;
  private w = 0;
  private h = 0;
  private dpr = 1;

  constructor(readonly canvas: HTMLCanvasElement) {
    this.ctx = canvas.getContext('2d')!;
  }

  resize(w: number, h: number, dpr: number) {
    this.w = w;
    this.h = h;
    this.dpr = dpr;
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
    this.canvas.style.width = w + 'px';
    this.canvas.style.height = h + 'px';
  }

  draw(f: OverlayFrame) {
    const c = this.ctx;
    c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    c.clearRect(0, 0, this.w, this.h);
    c.lineCap = 'round';
    c.lineJoin = 'round';

    for (const g of f.guides) this.guide(g);
    for (const l of f.labels) this.string(l, f);
    this.ripples(f);
    this.trash(f);
    for (const p of f.pendings) this.pending(p, f.now);
    for (const h of f.hands) this.hand(h, f.build);
    for (const r of f.rings) this.ring(r);
  }

  private string(l: LabelDraw, f: OverlayFrame) {
    const c = this.ctx;
    const { s, a, b, rgb, alpha } = l;
    const hover = f.hovers.find((h) => h.id === s.id)?.part;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = Math.hypot(dx, dy) || 1;
    const ux = dx / len;
    const uy = dy / len;
    const nx = -uy;
    const ny = ux;

    // Цель в режиме песни: пульсирующая золотая рамка вокруг струны.
    if (s.id === f.target || s.id === f.selected) {
      const pulse = s.id === f.target ? 0.5 + 0.5 * Math.sin(f.now / 170) : 1;
      c.save();
      c.strokeStyle = s.id === f.target ? css(GOLD, 0.35 + 0.45 * pulse) : 'rgba(255,255,255,0.55)';
      c.lineWidth = 1.2;
      c.setLineDash(s.id === f.target ? [] : [5, 6]);
      const r = 16;
      c.beginPath();
      c.moveTo(a.x + nx * r, a.y + ny * r);
      c.lineTo(b.x + nx * r, b.y + ny * r);
      c.arc(b.x, b.y, r, Math.atan2(ny, nx), Math.atan2(-ny, -nx), true);
      c.lineTo(a.x - nx * r, a.y - ny * r);
      c.arc(a.x, a.y, r, Math.atan2(-ny, -nx), Math.atan2(ny, nx), true);
      c.stroke();
      c.restore();
    } else if (s.id === f.next) {
      c.save();
      c.strokeStyle = css(GOLD, 0.18);
      c.lineWidth = 1;
      c.setLineDash([2, 6]);
      c.beginPath();
      c.moveTo(a.x + nx * 14, a.y + ny * 14);
      c.lineTo(b.x + nx * 14, b.y + ny * 14);
      c.stroke();
      c.restore();
    }

    if (f.build || hover) {
      for (const end of ['a', 'b'] as const) {
        const P = end === 'a' ? a : b;
        const hot = hover === end || s.held;
        if (hot) {
          c.beginPath();
          c.arc(P.x, P.y, hover === end ? 17 : 12, 0, Math.PI * 2);
          c.fillStyle = css(rgb, 0.18 * alpha);
          c.fill();
        }
        c.beginPath();
        c.arc(P.x, P.y, f.build ? 5.5 : 3.5, 0, Math.PI * 2);
        c.fillStyle = `rgba(8,8,10,${0.9 * alpha})`;
        c.fill();
        c.lineWidth = 1.6;
        c.strokeStyle = css(rgb, alpha, 0.5);
        c.stroke();
      }
    } else {
      for (const P of [a, b]) {
        c.beginPath();
        c.arc(P.x, P.y, 2.4, 0, Math.PI * 2);
        c.fillStyle = css(rgb, 0.8 * alpha, 0.5);
        c.fill();
      }
    }

    if (!l.text) return;
    c.textBaseline = 'middle';
    if (l.big) {
      const side = ny > 0 ? -1 : 1;
      const cx = (a.x + b.x) / 2 + nx * side * 38;
      const cy = (a.y + b.y) / 2 + ny * side * 38;
      c.textAlign = 'center';
      c.font = `600 28px ${UI_FONT}`;
      c.fillStyle = css(rgb, alpha, 0.65);
      c.fillText(l.text, cx, cy);
      if (l.cents) {
        c.font = `500 12px ${UI_FONT}`;
        c.fillStyle = `rgba(255,255,255,${0.5 * alpha})`;
        c.fillText((l.cents > 0 ? '+' : '') + l.cents + '¢', cx, cy + 22);
      }
      return;
    }
    // Подпись у начала струны, снаружи: середина свободна для игры.
    const first = a.y > b.y + 1 || (Math.abs(a.y - b.y) <= 1 && a.x < b.x) ? a : b;
    const dir = first === a ? -1 : 1;
    const vertical = Math.abs(uy) > 0.7;
    c.font = `600 11px ${UI_FONT}`;
    c.textAlign = vertical ? 'center' : 'right';
    c.fillStyle = css(rgb, (0.5 + 0.5 * l.env) * alpha, 0.55);
    const off = vertical ? 26 : 22;
    c.fillText(l.text, first.x + ux * dir * off, first.y + uy * dir * off);
  }

  private guide(g: Guide) {
    const c = this.ctx;
    c.save();
    c.strokeStyle = css(GOLD, 0.5);
    c.fillStyle = css(GOLD, 0.9);
    if (g.dot) {
      c.beginPath();
      c.arc(g.a.x, g.a.y, 9, 0, Math.PI * 2);
      c.lineWidth = 1.5;
      c.stroke();
    } else {
      c.setLineDash([3, 5]);
      c.lineWidth = 1;
      c.beginPath();
      c.moveTo(g.a.x, g.a.y);
      c.lineTo(g.b.x, g.b.y);
      c.stroke();
    }
    c.restore();
  }

  private ripples(f: OverlayFrame) {
    const c = this.ctx;
    c.save();
    c.globalCompositeOperation = 'lighter';
    for (const r of f.ripples) {
      const t = (f.now - r.t0) / (r.gold ? 700 : 520);
      if (t < 0 || t >= 1) continue;
      const e = 1 - Math.pow(1 - t, 3);
      c.beginPath();
      c.arc(r.at.x, r.at.y, 4 + e * (r.gold ? 40 : 8 + 10 * r.vel), 0, Math.PI * 2);
      c.strokeStyle = css(r.gold ? GOLD : r.rgb, (1 - t) * 0.5, 0.3);
      c.lineWidth = r.gold ? 2 : 1.4;
      c.stroke();
    }
    c.restore();
  }

  private trash(f: OverlayFrame) {
    const t = f.trash;
    if (!t.visible) return;
    const c = this.ctx;
    const r = t.hot ? 38 : 30;
    c.save();
    c.beginPath();
    c.arc(t.pos.x, t.pos.y, r, 0, Math.PI * 2);
    c.fillStyle = t.hot ? 'rgba(232, 72, 64, 0.32)' : 'rgba(255,255,255,0.06)';
    c.fill();
    c.lineWidth = 1.5;
    c.setLineDash(t.hot ? [] : [4, 5]);
    c.strokeStyle = t.hot ? 'rgba(255, 120, 110, 0.9)' : 'rgba(255,255,255,0.35)';
    c.stroke();
    c.setLineDash([]);
    const s = 7;
    c.beginPath();
    c.moveTo(t.pos.x - s, t.pos.y - s);
    c.lineTo(t.pos.x + s, t.pos.y + s);
    c.moveTo(t.pos.x + s, t.pos.y - s);
    c.lineTo(t.pos.x - s, t.pos.y + s);
    c.strokeStyle = t.hot ? '#fff' : 'rgba(255,255,255,0.6)';
    c.lineWidth = 2;
    c.stroke();
    c.restore();
  }

  private pending(p: Vec, now: number) {
    const c = this.ctx;
    const pulse = 0.5 + 0.5 * Math.sin(now / 160);
    c.save();
    c.beginPath();
    c.arc(p.x, p.y, 16 + 4 * pulse, 0, Math.PI * 2);
    c.setLineDash([3, 5]);
    c.strokeStyle = css(GOLD, 0.5 + 0.3 * pulse);
    c.lineWidth = 1.5;
    c.stroke();
    c.restore();
  }

  private hand(h: HandInput, build: boolean) {
    const c = this.ctx;
    if (h.landmarks && h.present) {
      const L = h.landmarks;
      c.strokeStyle = 'rgba(255,255,255,0.2)';
      c.lineWidth = 1.4;
      c.beginPath();
      for (const [a, b] of HAND_EDGES) {
        c.moveTo(L[a].x, L[a].y);
        c.lineTo(L[b].x, L[b].y);
      }
      c.stroke();
      if (!h.grip || !build) {
        c.fillStyle = 'rgba(255,255,255,0.92)';
        for (const t of [L[4], L[8], L[12], L[16], L[20]]) {
          c.beginPath();
          c.arc(t.x, t.y, 3.2, 0, Math.PI * 2);
          c.fill();
        }
      }
    }
    if (!build || (!h.present && h.kind === 'hand')) return;
    const p = h.gripPos;
    if (h.grip) {
      c.beginPath();
      c.arc(p.x, p.y, 6, 0, Math.PI * 2);
      c.fillStyle = css(GOLD, 1);
      c.fill();
      c.beginPath();
      c.arc(p.x, p.y, 13, 0, Math.PI * 2);
      c.strokeStyle = css(GOLD, 0.55);
      c.lineWidth = 1.5;
      c.stroke();
    } else if (h.kind === 'hand' && h.pinchAmount > 0.25) {
      const a = (h.pinchAmount - 0.25) / 0.75;
      c.beginPath();
      c.arc(p.x, p.y, 26 - 12 * a, 0, Math.PI * 2);
      c.strokeStyle = css(GOLD, 0.15 + 0.5 * a);
      c.lineWidth = 1.5;
      c.stroke();
    }
  }

  // Кольцо удержания жеста: заполняется, пока рука держит ✌, 🤟 или большой палец.
  private ring(r: HoldRing) {
    const c = this.ctx;
    const R = 34;
    c.save();
    c.lineWidth = 3;
    c.strokeStyle = 'rgba(255,255,255,0.14)';
    c.beginPath();
    c.arc(r.at.x, r.at.y, R, 0, Math.PI * 2);
    c.stroke();
    c.strokeStyle = r.icon === 'record' ? 'rgba(255, 92, 92, 0.95)' : css(GOLD, 0.95);
    c.beginPath();
    c.arc(r.at.x, r.at.y, R, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * r.progress);
    c.stroke();
    c.font = `600 12px ${UI_FONT}`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillStyle = 'rgba(255,255,255,0.9)';
    c.fillText(RING_LABEL[r.icon], r.at.x, r.at.y + R + 16);
    c.restore();
  }
}
