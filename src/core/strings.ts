import { lengthToMidi, snapMidi, type Tuning } from './notes';
import { dist, type Vec } from './types';

export const MAX_STRINGS = 24;
export const MIN_LENGTH = 80;

export interface Str {
  id: number;
  a: Vec;
  b: Vec;
  midi: number;
  inst: string;
  voice: number;
  born: number;
  dying: number;
  held: number;
}

export interface StringSpec {
  a: Vec;
  b: Vec;
  inst: string;
}

export class StringSet {
  list: Str[] = [];
  private nextId = 1;

  constructor(readonly viewport: () => { w: number; h: number }) {}

  get diag() {
    const { w, h } = this.viewport();
    return Math.hypot(w, h);
  }

  get alive() {
    return this.list.filter((s) => !s.dying);
  }

  get full() {
    return this.alive.length >= MAX_STRINGS;
  }

  add(spec: StringSpec, tuning: Tuning, now: number): Str | null {
    // Голос 31 занят прослушиванием инструментов; голоса уходящих струн уже заглушены.
    const used = new Set(this.alive.map((s) => s.voice));
    let voice = -1;
    for (let i = 0; i < 31; i++) {
      if (!used.has(i)) {
        voice = i;
        break;
      }
    }
    if (voice < 0 || this.full) return null;
    const s: Str = { id: this.nextId++, a: { ...spec.a }, b: { ...spec.b }, inst: spec.inst, midi: 0, voice, born: now, dying: 0, held: 0 };
    s.midi = this.pitchOf(s, tuning);
    this.list.push(s);
    return s;
  }

  byId(id: number) {
    return this.list.find((s) => s.id === id);
  }

  kill(s: Str, now: number) {
    s.dying = now;
    s.held = 0;
  }

  killAll(now: number) {
    for (const s of this.alive) this.kill(s, now);
  }

  sweep(now: number) {
    this.list = this.list.filter((s) => !s.dying || now - s.dying < 320);
  }

  pitchOf(s: Str, tuning: Tuning, keep = false): number {
    return snapMidi(lengthToMidi(dist(s.a, s.b) / this.diag), tuning, keep ? s.midi : undefined);
  }

  retuneAll(tuning: Tuning) {
    for (const s of this.list) s.midi = this.pitchOf(s, tuning);
  }

  rescale(sx: number, sy: number) {
    for (const s of this.list) {
      s.a = { x: s.a.x * sx, y: s.a.y * sy };
      s.b = { x: s.b.x * sx, y: s.b.y * sy };
    }
  }

  specs(): StringSpec[] {
    return this.alive.map((s) => ({ a: { ...s.a }, b: { ...s.b }, inst: s.inst }));
  }

  replace(specs: StringSpec[], tuning: Tuning, now: number) {
    this.killAll(now);
    specs.forEach((sp, i) => this.add(sp, tuning, now + i * 35));
  }
}

// Геометрия точки относительно струны: t вдоль (0..1), d со знаком поперек.
export function relate(s: { a: Vec; b: Vec }, p: Vec) {
  const dx = s.b.x - s.a.x;
  const dy = s.b.y - s.a.y;
  const len = Math.hypot(dx, dy) || 1;
  const px = p.x - s.a.x;
  const py = p.y - s.a.y;
  return { t: (px * dx + py * dy) / (len * len), d: (dx * py - dy * px) / len, len };
}

// Набор хранится в долях диагонали от центра экрана: на другом экране струны
// сохраняют длину относительно диагонали, а значит и ноты.
export interface SavedLayout {
  strings: { a: [number, number]; b: [number, number]; inst: string }[];
}

export function toSaved(specs: StringSpec[], w: number, h: number): SavedLayout {
  const d = Math.hypot(w, h);
  const r = (v: number) => Math.round(v * 1e4) / 1e4;
  const p = (v: Vec): [number, number] => [r((v.x - w / 2) / d), r((v.y - h / 2) / d)];
  return { strings: specs.map((s) => ({ a: p(s.a), b: p(s.b), inst: s.inst })) };
}

export function fromSaved(l: SavedLayout, w: number, h: number): StringSpec[] {
  const d = Math.hypot(w, h);
  const pts = l.strings.flatMap((s) => [s.a, s.b]);
  const span = (k: 0 | 1) => (pts.length ? (Math.max(...pts.map((p) => p[k])) - Math.min(...pts.map((p) => p[k]))) * d : 0);
  const fits = (sw: number, sh: number) => Math.min((w * 0.94) / Math.max(sw, 1), (h * 0.8) / Math.max(sh, 1));
  // Набор из портрета на широком экране (и наоборот) поворачивается, если так он влезает лучше.
  const rotate = fits(span(1), span(0)) > fits(span(0), span(1)) && fits(span(0), span(1)) < 1;
  const p = ([x, y]: [number, number]): Vec => (rotate ? { x: w / 2 - y * d, y: h / 2 + x * d } : { x: w / 2 + x * d, y: h / 2 + y * d });
  return l.strings.map((s) => ({ a: p(s.a), b: p(s.b), inst: s.inst }));
}
