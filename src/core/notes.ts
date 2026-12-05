import { t } from '../i18n';

export const LETTERS = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];
export const SOLFEGE = t('notes.solfege').split(' ');

export type NoteNaming = 'letters' | 'solfege' | 'off';

export interface Scale {
  id: string;
  name: string;
  steps: number[] | null;
}

export const SCALES: Scale[] = [
  { id: 'pent', name: t('scale.pent'), steps: [0, 2, 4, 7, 9] },
  { id: 'major', name: t('scale.major'), steps: [0, 2, 4, 5, 7, 9, 11] },
  { id: 'minor', name: t('scale.minor'), steps: [0, 2, 3, 5, 7, 8, 10] },
  { id: 'minpent', name: t('scale.minpent'), steps: [0, 3, 5, 7, 10] },
  { id: 'chrom', name: t('scale.chrom'), steps: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11] },
  { id: 'free', name: t('scale.free'), steps: null },
];

export const scaleById = (id: string) => SCALES.find((s) => s.id === id) ?? SCALES[0];

export interface Tuning {
  scale: Scale;
  key: number;
}

// Длина струны относительно диагонали экрана задает высоту, как у настоящей струны
// при одном натяжении: вдвое короче значит на октаву выше. 0.62 диагонали дает E2:
// так шестиструнная гитара помещается и на экран телефона.
const R_REF = 0.62;
const MIDI_REF = 40;
export const MIDI_MIN = 28;
export const MIDI_MAX = 96;

export function lengthToMidi(ratio: number): number {
  const m = MIDI_REF + 12 * Math.log2(R_REF / Math.max(ratio, 1e-3));
  return Math.min(MIDI_MAX, Math.max(MIDI_MIN, m));
}

export function midiToLength(midi: number): number {
  return R_REF / Math.pow(2, (midi - MIDI_REF) / 12);
}

export const midiToFreq = (m: number) => 440 * Math.pow(2, (m - 69) / 12);
export const freqToMidi = (f: number) => 69 + 12 * Math.log2(f / 440);

// Ближайшая нота лада с гистерезисом: пока струну тянут, нота не дребезжит на границе.
export function snapMidi(raw: number, tuning: Tuning, current?: number): number {
  const { scale, key } = tuning;
  if (!scale.steps) return raw;
  const inScale = (n: number) => scale.steps!.includes((((n - key) % 12) + 12) % 12);
  if (current !== undefined && Number.isInteger(current) && inScale(current)) {
    let lo = current - 1;
    while (!inScale(lo)) lo--;
    let hi = current + 1;
    while (!inScale(hi)) hi++;
    if (raw > current - (current - lo) / 2 - 0.18 && raw < current + (hi - current) / 2 + 0.18) return current;
  }
  let best = Math.round(raw);
  let bestD = Infinity;
  for (let n = Math.floor(raw) - 6; n <= Math.ceil(raw) + 6; n++) {
    if (!inScale(n)) continue;
    const d = Math.abs(n - raw);
    if (d < bestD) {
      bestD = d;
      best = n;
    }
  }
  return best;
}

export function noteParts(midi: number) {
  const n = Math.round(midi);
  return { pc: ((n % 12) + 12) % 12, octave: Math.floor(n / 12) - 1, cents: Math.round((midi - n) * 100) };
}

export function noteLabel(midi: number, naming: NoteNaming): string {
  if (naming === 'off') return '';
  const { pc, octave } = noteParts(midi);
  return naming === 'solfege' ? SOLFEGE[pc] : LETTERS[pc] + octave;
}

// Ноты лада от тоники вверх, включая октаву.
export function scaleNotes(tuning: Tuning, base: number, count: number): number[] {
  const steps = tuning.scale.steps ?? [0, 2, 4, 5, 7, 9, 11];
  const out: number[] = [];
  for (let oct = 0; out.length < count; oct++) {
    for (const s of steps) {
      if (out.length >= count) break;
      out.push(base + tuning.key + oct * 12 + s);
    }
  }
  return out;
}
