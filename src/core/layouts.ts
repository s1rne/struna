import { midiToLength, scaleNotes, type Tuning } from './notes';
import type { StringSpec } from './strings';
import type { Vec } from './types';
import { t } from '../i18n';

export interface LayoutPreset {
  id: string;
  name: string;
  hint: string;
  build(w: number, h: number, tuning: Tuning, inst: string): StringSpec[];
}

const portrait = (w: number, h: number) => h > w * 1.1;

// Ряд струн по нотам: в портрете вертикально слева направо, в ландшафте горизонтально.
// align задает, какие концы выровнены: по центру или по основанию, как у арфы.
// lowFirst: низкая струна слева в портрете и сверху в ландшафте.
function row(midis: number[], insts: string[], w: number, h: number, align: 'center' | 'base', lowFirst = true): StringSpec[] {
  const diag = Math.hypot(w, h);
  const vert = portrait(w, h);
  const n = midis.length;
  const across = vert ? [w * 0.1, w * 0.9] : [h * 0.2, h * 0.74];
  const maxLen = vert ? h * 0.66 : w * 0.88;
  const mid = vert ? h * 0.46 : w / 2;
  const lens = midis.map((m) => Math.min(maxLen, midiToLength(m) * diag));
  // Выравнивание по основанию считается от самой длинной струны, чтобы набор стоял по центру.
  const longest = Math.max(...lens);
  return midis.map((_, i) => {
    const len = lens[i];
    const k = n > 1 ? i / (n - 1) : 0.5;
    const c = across[0] + (across[1] - across[0]) * (lowFirst ? k : 1 - k);
    let a: Vec;
    let b: Vec;
    if (vert) {
      const bottom = align === 'base' ? mid + longest / 2 : mid + len / 2;
      a = { x: c, y: bottom };
      b = { x: c, y: bottom - len };
    } else {
      const left = align === 'base' ? mid - longest / 2 : mid - len / 2;
      a = { x: left, y: c };
      b = { x: left + len, y: c };
    }
    return { a, b, inst: insts[i] ?? insts[0] };
  });
}

export const LAYOUTS: LayoutPreset[] = [
  {
    id: 'guitar',
    name: t('layout.guitar'),
    hint: t('layout.guitarHint'),
    // В ландшафте басовая струна сверху, как у гитары в руках.
    build: (w, h, _t, inst) => row([40, 45, 50, 55, 59, 64], [inst], w, h, 'center'),
  },
  {
    id: 'harp',
    name: t('layout.harp'),
    hint: t('layout.harpHint'),
    build: (w, h, t, inst) => row(scaleNotes(t, 48, 10), [inst], w, h, 'base', portrait(w, h)),
  },
  {
    id: 'kalimba',
    name: t('layout.kalimba'),
    hint: t('layout.kalimbaHint'),
    build: (w, h, t, inst) => {
      const diag = Math.hypot(w, h);
      const notes = scaleNotes(t, 60, 9);
      const n = notes.length;
      const top = portrait(w, h) ? h * 0.2 : h * 0.16;
      const spread = Math.min(w * 0.8, n * 64);
      // Самый низкий язычок в центре, остальные расходятся вправо и влево по очереди.
      return notes.map((m, i) => {
        const slot = i === 0 ? 0 : i % 2 ? (i + 1) / 2 : -i / 2;
        const x = w / 2 + (slot / ((n - 1) / 2)) * (spread / 2);
        const len = midiToLength(m) * diag;
        return { a: { x, y: top }, b: { x, y: top + len }, inst };
      });
    },
  },
  {
    id: 'duo',
    name: t('layout.bassMelody'),
    hint: t('layout.bassMelodyHint'),
    build: (w, h, t) => {
      const melody = scaleNotes(t, 60, 5);
      return row([48 + t.key, 55 + t.key, ...melody], ['bass', 'bass', 'harp', 'harp', 'harp', 'harp', 'harp'], w, h, 'base', portrait(w, h));
    },
  },
];

export const layoutById = (id: string) => LAYOUTS.find((l) => l.id === id);

export function songLayout(midis: number[], inst: string, w: number, h: number): StringSpec[] {
  const unique = [...new Set(midis)].sort((a, b) => a - b);
  return row(unique, [inst], w, h, 'base', portrait(w, h));
}
