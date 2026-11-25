import { MIN_LENGTH, relate, type Str, type StringSet } from './strings';
import type { Tuning } from './notes';
import { add, clamp, dist, sub, type HandInput, type Vec } from './types';

export type Mode = 'play' | 'build';

const R_END = { hand: 44, touch: 36, mouse: 22 };
const R_BODY = { hand: 26, touch: 24, mouse: 12 };
const R_TAP = 20;
const CREATE_DRAG = { hand: 34, touch: 18, mouse: 12 };
const TRASH_R = 70;
const REARM = 10;
const TAP_MS = 300;
const SNAP_END = 16;
const SNAP_ALIGN = 8;
const SNAP_ANGLE = (5 * Math.PI) / 180;

type Grab =
  | { kind: 'none' }
  | { kind: 'pending'; start: Vec }
  | { kind: 'end'; id: number; end: 'a' | 'b'; off: Vec; at: number; startPos: Vec; moved: boolean }
  | { kind: 'move'; id: number; offA: Vec; offB: Vec; at: number; startPos: Vec; moved: boolean; origA: Vec; origB: Vec };

interface HandState {
  kind: HandInput['kind'];
  wasGrip: boolean;
  grab: Grab;
  pos: Vec;
  snapKey: string;
}

interface Finger {
  prev: Vec | null;
  engaged: { id: number; side: number } | null;
}

export interface Bend {
  id: number;
  t: number;
  d: number;
}

export interface Hover {
  id: number;
  part: 'a' | 'b' | 'body';
}

export interface Guide {
  a: Vec;
  b: Vec;
  dot?: boolean;
}

export interface GestureEvents {
  pluck(s: Str, vel: number, pos: number, at: Vec, delayMs: number): void;
  damp(s: Str): void;
  retune(s: Str, noteChanged: boolean): void;
  created(s: Str): void;
  removed(s: Str, reason: 'trash' | 'short'): void;
  moved(s: Str): void;
  select(s: Str): void;
  snap(): void;
  full(): void;
}

export class Gestures {
  mode: Mode = 'play';
  private hands = new Map<string, HandState>();
  private fingers = new Map<string, Finger>();
  private disarmed = new Set<string>();
  private creating = new Set<number>();
  bends: Bend[] = [];
  hovers: Hover[] = [];
  pendings: Vec[] = [];
  guides: Guide[] = [];
  trash = { visible: false, hot: false, pos: { x: 0, y: 0 } };

  constructor(
    private strings: StringSet,
    private ctx: { tuning: () => Tuning; inst: () => string },
    private ev: GestureEvents,
  ) {}

  setMode(m: Mode) {
    if (m === this.mode) return;
    for (const st of this.hands.values()) this.release(st, performance.now(), true);
    this.mode = m;
  }

  // Указатель в Сборке берет струну, если попал в нее; иначе тянет новую.
  targetAt(p: Vec, kind: HandInput['kind']): Hover | null {
    let best: Hover | null = null;
    let bestD = R_END[kind];
    for (const s of this.strings.alive) {
      for (const end of ['a', 'b'] as const) {
        const d = dist(p, s[end]);
        if (d < bestD) {
          bestD = d;
          best = { id: s.id, part: end };
        }
      }
    }
    if (best) return best;
    bestD = R_BODY[kind];
    for (const s of this.strings.alive) {
      const r = relate(s, p);
      if (r.t > 0 && r.t < 1 && Math.abs(r.d) < bestD) {
        bestD = Math.abs(r.d);
        best = { id: s.id, part: 'body' };
      }
    }
    return best;
  }

  update(now: number, dt: number, inputs: HandInput[]) {
    const seen = new Set<string>();
    this.bends = [];
    this.hovers = [];
    this.pendings = [];
    this.guides = [];
    const build = this.mode === 'build';

    for (const h of inputs) {
      seen.add(h.id);
      let st = this.hands.get(h.id);
      const fresh = !st;
      if (!st) {
        st = { kind: h.kind, wasGrip: false, grab: { kind: 'none' }, pos: h.gripPos, snapKey: '' };
        this.hands.set(h.id, st);
      }
      st.pos = h.gripPos;
      const grip = build && h.grip;
      if (grip && !st.wasGrip) this.gripStart(h, st, now);
      else if (grip) this.gripMove(h, st, now);
      else if (st.wasGrip) this.release(st, now, false);

      // Касание или клик в Игре сразу играет струну под пальцем.
      if (!build && h.kind !== 'hand' && h.grip && (fresh || !st.wasGrip)) this.tap(h.id, h.gripPos);
      st.wasGrip = grip || (!build && h.grip);

      if (st.grab.kind === 'pending') this.pendings.push(st.grab.start);
      if (build && !grip && h.present && (h.kind === 'mouse' || h.pinchAmount > 0.45)) {
        const t = this.targetAt(h.gripPos, h.kind);
        if (t) this.hovers.push(t);
      }
    }

    for (const [id, st] of this.hands) {
      if (seen.has(id)) continue;
      this.release(st, now, false);
      this.hands.delete(id);
    }

    this.trash.visible = [...this.hands.values()].some((s) => s.grab.kind === 'move' && s.grab.moved);
    if (!this.trash.visible) this.trash.hot = false;

    for (const h of inputs) {
      const st = this.hands.get(h.id)!;
      const plays = h.present && st.grab.kind === 'none' && this.playsNow(h);
      h.tips.forEach((tip, i) => this.finger(h.id + ':' + i, plays ? tip : null, dt));
    }
    for (const key of this.fingers.keys()) {
      if (!seen.has(key.slice(0, key.lastIndexOf(':')))) this.fingers.delete(key);
    }
  }

  // Кто играет: рука в Игре всегда; рука в Сборке, пока не щипает;
  // палец на экране только в Игре; мышь при наведении всегда.
  private playsNow(h: HandInput) {
    if (h.kind === 'hand') return this.mode === 'play' || !h.grip;
    if (h.kind === 'touch') return this.mode === 'play' && h.grip;
    return this.mode === 'play' || !h.grip;
  }

  private tap(handId: string, p: Vec) {
    let best: Str | null = null;
    let bestD = R_TAP;
    let pos = 0.5;
    for (const s of this.strings.alive) {
      if (s.held) continue;
      const r = relate(s, p);
      if (r.t > 0.02 && r.t < 0.98 && Math.abs(r.d) < bestD) {
        bestD = Math.abs(r.d);
        best = s;
        pos = r.t;
      }
    }
    if (!best) return;
    this.disarmed.add(handId + ':0/' + best.id);
    this.ev.pluck(best, 0.62, pos, p, 0);
  }

  private gripStart(h: HandInput, st: HandState, now: number) {
    const p = h.gripPos;
    const t = this.targetAt(p, h.kind);
    if (t) {
      const s = this.strings.byId(t.id)!;
      s.held++;
      this.ev.damp(s);
      st.grab =
        t.part === 'body'
          ? { kind: 'move', id: s.id, offA: sub(s.a, p), offB: sub(s.b, p), at: now, startPos: p, moved: false, origA: { ...s.a }, origB: { ...s.b } }
          : { kind: 'end', id: s.id, end: t.part, off: sub(s[t.part], p), at: now, startPos: p, moved: false };
      return;
    }
    // Вторая рука или второй палец в пустоте, пока первый ждет: струна между ними.
    for (const other of this.hands.values()) {
      if (other === st || other.grab.kind !== 'pending') continue;
      const s = this.spawn(other.pos, p, now);
      if (!s) break;
      s.held = 2;
      other.grab = { kind: 'end', id: s.id, end: 'a', off: { x: 0, y: 0 }, at: now, startPos: other.pos, moved: true };
      st.grab = { kind: 'end', id: s.id, end: 'b', off: { x: 0, y: 0 }, at: now, startPos: p, moved: true };
      return;
    }
    st.grab = { kind: 'pending', start: { ...p } };
  }

  private gripMove(h: HandInput, st: HandState, now: number) {
    const p = h.gripPos;
    const g = st.grab;
    if (g.kind === 'pending') {
      if (dist(p, g.start) > CREATE_DRAG[h.kind]) {
        const s = this.spawn(g.start, p, now);
        if (!s) {
          st.grab = { kind: 'none' };
          return;
        }
        s.held = 1;
        st.grab = { kind: 'end', id: s.id, end: 'b', off: { x: 0, y: 0 }, at: now, startPos: g.start, moved: true };
      }
      return;
    }
    if (g.kind === 'none') return;
    const s = this.strings.byId(g.id);
    if (!s || s.dying) return;
    if (!g.moved && dist(p, g.startPos) > 8) g.moved = true;
    if (!g.moved) return;

    if (g.kind === 'end') {
      const raw = add(p, g.off);
      const other = g.end === 'a' ? s.b : s.a;
      const { pos, key } = this.snapEnd(s, raw, other);
      s[g.end] = pos;
      this.snapFeedback(st, key);
      this.reshaped(s);
    } else {
      let a = add(p, g.offA);
      let b = add(p, g.offB);
      const shift = this.alignShift(s, [a, b]);
      a = add(a, shift.d);
      b = add(b, shift.d);
      s.a = a;
      s.b = b;
      this.snapFeedback(st, shift.key);
      this.trash.hot = dist(p, this.trash.pos) < TRASH_R;
    }
  }

  private release(st: HandState, now: number, cancel: boolean) {
    const g = st.grab;
    st.grab = { kind: 'none' };
    st.wasGrip = false;
    st.snapKey = '';
    if (g.kind === 'none' || g.kind === 'pending') return;
    const s = this.strings.byId(g.id);
    if (!s || s.dying) return;
    s.held = Math.max(0, s.held - 1);

    if (!g.moved && !this.creating.has(s.id)) {
      if (!cancel && st.kind !== 'hand' && now - g.at < TAP_MS) this.ev.select(s);
      return;
    }
    if (g.kind === 'move' && this.trash.hot && !cancel) {
      this.trash.hot = false;
      this.strings.kill(s, now);
      this.ev.removed(s, 'trash');
      return;
    }
    if (s.held > 0) return;
    if (dist(s.a, s.b) < MIN_LENGTH) {
      this.strings.kill(s, now);
      if (!this.creating.has(s.id)) this.ev.removed(s, 'short');
      this.creating.delete(s.id);
      return;
    }
    if (this.creating.delete(s.id)) this.ev.created(s);
    else this.ev.moved(s);
  }

  private spawn(a: Vec, b: Vec, now: number): Str | null {
    if (this.strings.full) {
      this.ev.full();
      return null;
    }
    const s = this.strings.add({ a, b, inst: this.ctx.inst() }, this.ctx.tuning(), now);
    if (s) this.creating.add(s.id);
    return s;
  }

  private reshaped(s: Str) {
    const before = s.midi;
    s.midi = this.strings.pitchOf(s, this.ctx.tuning(), true);
    if (s.midi !== before) this.ev.retune(s, Number.isInteger(s.midi) && Math.round(before) !== s.midi);
  }

  private snapFeedback(st: HandState, key: string) {
    if (key && key !== st.snapKey) this.ev.snap();
    st.snapKey = key;
  }

  // Притяжение конца: к концу другой струны, к горизонтали и вертикали, к линии соседних концов.
  private snapEnd(s: Str, p: Vec, other: Vec): { pos: Vec; key: string } {
    const ends = this.strings.alive.filter((x) => x.id !== s.id).flatMap((x) => [x.a, x.b]);
    for (const q of ends) {
      if (dist(p, q) < SNAP_END) {
        this.guides.push({ a: q, b: q, dot: true });
        return { pos: { ...q }, key: `e${q.x}:${q.y}` };
      }
    }
    const v = sub(p, other);
    const len = Math.hypot(v.x, v.y);
    const ang = Math.atan2(v.y, v.x);
    const axis = Math.round(ang / (Math.PI / 2)) * (Math.PI / 2);
    if (len > 40 && Math.abs(ang - axis) < SNAP_ANGLE) {
      const pos = { x: other.x + Math.cos(axis) * len, y: other.y + Math.sin(axis) * len };
      const far = { x: other.x + Math.cos(axis) * len * 1.25, y: other.y + Math.sin(axis) * len * 1.25 };
      this.guides.push({ a: other, b: far });
      return { pos, key: `a${axis.toFixed(2)}` };
    }
    let pos = { ...p };
    let key = '';
    for (const q of ends) {
      if (Math.abs(pos.x - q.x) < SNAP_ALIGN) {
        pos.x = q.x;
        this.guides.push({ a: q, b: pos });
        key += `x${q.x}`;
        break;
      }
    }
    for (const q of ends) {
      if (Math.abs(pos.y - q.y) < SNAP_ALIGN) {
        pos.y = q.y;
        this.guides.push({ a: q, b: pos });
        key += `y${q.y}`;
        break;
      }
    }
    return { pos, key };
  }

  private alignShift(s: Str, pts: Vec[]): { d: Vec; key: string } {
    const ends = this.strings.alive.filter((x) => x.id !== s.id).flatMap((x) => [x.a, x.b]);
    const d = { x: 0, y: 0 };
    let key = '';
    outerX: for (const p of pts) {
      for (const q of ends) {
        if (Math.abs(p.x - q.x) < SNAP_ALIGN) {
          d.x = q.x - p.x;
          key += `x${q.x}`;
          this.guides.push({ a: q, b: { x: q.x, y: p.y } });
          break outerX;
        }
      }
    }
    outerY: for (const p of pts) {
      for (const q of ends) {
        if (Math.abs(p.y - q.y) < SNAP_ALIGN) {
          d.y = q.y - p.y;
          key += `y${q.y}`;
          this.guides.push({ a: q, b: { x: p.x, y: q.y } });
          break outerY;
        }
      }
    }
    return { d, key };
  }

  // Палец задевает струну, ведет ее за собой и срывается, как при настоящем щипке.
  private finger(key: string, p: Vec | null, dt: number) {
    let f = this.fingers.get(key);
    if (!f) {
      f = { prev: null, engaged: null };
      this.fingers.set(key, f);
    }
    if (!p) {
      f.prev = null;
      f.engaged = null;
      return;
    }
    const prev = f.prev;
    f.prev = { ...p };
    if (!prev) return;

    // Пара «палец и струна» после щипка взводится заново, только когда палец отошел от струны.
    for (const s of this.strings.alive) {
      const k = key + '/' + s.id;
      if (!this.disarmed.has(k)) continue;
      const r = relate(s, p);
      if (Math.abs(r.d) > REARM || r.t < 0 || r.t > 1) this.disarmed.delete(k);
    }

    if (f.engaged) {
      const s = this.strings.byId(f.engaged.id);
      if (!s || s.held || s.dying) {
        f.engaged = null;
        return;
      }
      const r = relate(s, p);
      const r0 = relate(s, prev);
      const past = -r.d * f.engaged.side;
      const maxDisp = clamp(r.len * 0.08, 14, 40);
      const speed = Math.abs(r.d - r0.d) / Math.max(dt, 1e-3);
      if (past <= 0) {
        f.engaged = null;
      } else if (past > maxDisp || r.t < 0.01 || r.t > 0.99) {
        f.engaged = null;
        this.disarmed.add(key + '/' + s.id);
        this.ev.pluck(s, clamp(0.4 + 0.6 * Math.min(1, speed / 1600), 0.25, 1), clamp(r.t, 0, 1), p, 0);
      } else {
        this.bends.push({ id: s.id, t: r.t, d: r.d });
      }
      return;
    }

    const engagedIds = new Set<number>();
    for (const fi of this.fingers.values()) if (fi.engaged) engagedIds.add(fi.engaged.id);

    for (const s of this.strings.alive) {
      if (s.held || engagedIds.has(s.id) || this.disarmed.has(key + '/' + s.id)) continue;
      const r0 = relate(s, prev);
      const r1 = relate(s, p);
      if (r0.d === 0 || Math.sign(r0.d) === Math.sign(r1.d)) continue;
      const k = r0.d / (r0.d - r1.d);
      const tc = r0.t + (r1.t - r0.t) * k;
      if (tc < 0.02 || tc > 0.98) continue;

      const maxDisp = clamp(r1.len * 0.08, 14, 40);
      if (Math.abs(r1.d) > maxDisp) {
        const speed = Math.abs(r1.d - r0.d) / Math.max(dt, 1e-3);
        this.disarmed.add(key + '/' + s.id);
        const at = { x: prev.x + (p.x - prev.x) * k, y: prev.y + (p.y - prev.y) * k };
        // Задержка по моменту пересечения внутри кадра: быстрый бой звучит как бой, а не аккорд.
        this.ev.pluck(s, clamp(0.3 + 0.7 * Math.min(1, speed / 1800), 0.2, 1), tc, at, k * dt * 1000);
      } else {
        f.engaged = { id: s.id, side: Math.sign(r0.d) };
        this.bends.push({ id: s.id, t: r1.t, d: r1.d });
        return;
      }
    }
  }
}
