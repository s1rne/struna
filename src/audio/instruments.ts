import { t } from '../i18n';

export interface BodyFilter {
  type: BiquadFilterType;
  freq: number;
  q?: number;
  gain?: number;
}

export interface KsParams {
  t60: number;
  damping: number;
  hardness: number;
  noise: number;
  buzz: number;
  bend: number;
}

export interface ModalParams {
  ratios: number[];
  amps: number[];
  decays: number[];
  click: number;
}

export interface SynthParams {
  detune: number;
  cutoff: number;
  envAmt: number;
  envDecay: number;
  res: number;
  decay: number;
}

export type EngineParams = { engine: 'ks'; ks: KsParams } | { engine: 'modal'; modal: ModalParams } | { engine: 'synth'; synth: SynthParams };

export type Instrument = EngineParams & {
  id: string;
  name: string;
  group: string;
  hue: number;
  sat: number;
  transpose: number;
  gain: number;
  reverb: number;
  body: BodyFilter[];
};

export const INSTRUMENTS: Instrument[] = [
  {
    id: 'nylon',
    name: t('inst.nylon'),
    group: t('inst.groupStrings'),
    hue: 38,
    sat: 80,
    transpose: 0,
    gain: 0.55,
    reverb: 0.2,
    engine: 'ks',
    ks: { t60: 3.4, damping: 0.5, hardness: 0.42, noise: 0.3, buzz: 0, bend: 0 },
    body: [
      { type: 'peaking', freq: 105, q: 1.4, gain: 5 },
      { type: 'peaking', freq: 230, q: 1.2, gain: 3 },
      { type: 'peaking', freq: 2600, q: 0.8, gain: -2 },
      { type: 'highshelf', freq: 6000, gain: -6 },
    ],
  },
  {
    id: 'steel',
    name: t('inst.steel'),
    group: t('inst.groupStrings'),
    hue: 205,
    sat: 25,
    transpose: 0,
    gain: 0.45,
    reverb: 0.2,
    engine: 'ks',
    ks: { t60: 5, damping: 0.3, hardness: 0.72, noise: 0.42, buzz: 0, bend: 0 },
    body: [
      { type: 'peaking', freq: 98, q: 1.3, gain: 4 },
      { type: 'peaking', freq: 210, q: 1, gain: 2 },
      { type: 'peaking', freq: 3200, q: 0.9, gain: 2.5 },
      { type: 'highshelf', freq: 9000, gain: -3 },
    ],
  },
  {
    id: 'harp',
    name: t('inst.harp'),
    group: t('inst.groupStrings'),
    hue: 14,
    sat: 70,
    transpose: 12,
    gain: 0.5,
    reverb: 0.34,
    engine: 'ks',
    ks: { t60: 4.5, damping: 0.45, hardness: 0.28, noise: 0.12, buzz: 0, bend: 0 },
    body: [
      { type: 'peaking', freq: 190, q: 0.9, gain: 2 },
      { type: 'highshelf', freq: 4500, gain: -8 },
    ],
  },
  {
    id: 'bass',
    name: t('inst.bass'),
    group: t('inst.groupStrings'),
    hue: 24,
    sat: 85,
    transpose: -12,
    gain: 0.8,
    reverb: 0.08,
    engine: 'ks',
    ks: { t60: 3.6, damping: 0.5, hardness: 0.35, noise: 0.22, buzz: 0, bend: 0 },
    body: [
      { type: 'lowshelf', freq: 90, gain: 4 },
      { type: 'peaking', freq: 700, q: 0.9, gain: 2 },
      { type: 'highshelf', freq: 3500, gain: -9 },
    ],
  },
  {
    id: 'sitar',
    name: t('inst.sitar'),
    group: t('inst.groupStrings'),
    hue: 46,
    sat: 95,
    transpose: 0,
    gain: 0.38,
    reverb: 0.26,
    engine: 'ks',
    ks: { t60: 5, damping: 0.18, hardness: 0.8, noise: 0.35, buzz: 0.7, bend: 0 },
    body: [
      { type: 'peaking', freq: 300, q: 1, gain: 2 },
      { type: 'peaking', freq: 2200, q: 1.5, gain: 3 },
      { type: 'highshelf', freq: 8000, gain: -4 },
    ],
  },
  {
    id: 'koto',
    name: t('inst.koto'),
    group: t('inst.groupStrings'),
    hue: 152,
    sat: 55,
    transpose: 12,
    gain: 0.45,
    reverb: 0.3,
    engine: 'ks',
    ks: { t60: 2.6, damping: 0.25, hardness: 0.85, noise: 0.4, buzz: 0.12, bend: 0.35 },
    body: [
      { type: 'peaking', freq: 420, q: 1.2, gain: 3 },
      { type: 'peaking', freq: 1800, q: 1.4, gain: 2 },
      { type: 'highshelf', freq: 7000, gain: -5 },
    ],
  },
  {
    id: 'kalimba',
    name: t('inst.kalimba'),
    group: t('inst.groupMetal'),
    hue: 178,
    sat: 60,
    transpose: 12,
    gain: 0.5,
    reverb: 0.3,
    engine: 'modal',
    modal: { ratios: [1, 5.43, 14.7], amps: [1, 0.22, 0.06], decays: [2.2, 0.45, 0.16], click: 0.25 },
    body: [
      { type: 'peaking', freq: 520, q: 1, gain: 2 },
      { type: 'highshelf', freq: 6000, gain: -4 },
    ],
  },
  {
    id: 'bell',
    name: t('inst.bell'),
    group: t('inst.groupMetal'),
    hue: 198,
    sat: 70,
    transpose: 24,
    gain: 0.32,
    reverb: 0.42,
    engine: 'modal',
    modal: { ratios: [1, 2.76, 5.4, 8.93, 13.34], amps: [1, 0.5, 0.28, 0.16, 0.09], decays: [3.6, 2.2, 1.3, 0.85, 0.55], click: 0.12 },
    body: [{ type: 'highshelf', freq: 9000, gain: -3 }],
  },
  {
    id: 'synth',
    name: t('inst.synth'),
    group: t('inst.groupSynth'),
    hue: 288,
    sat: 75,
    transpose: 12,
    gain: 0.3,
    reverb: 0.36,
    engine: 'synth',
    synth: { detune: 0.006, cutoff: 380, envAmt: 14, envDecay: 0.22, res: 1.6, decay: 1.4 },
    body: [{ type: 'peaking', freq: 140, q: 0.8, gain: 2 }],
  },
];

export const SAMPLE_PREFIX = 'smp:';
export const SAMPLE_HUE = 6;

export const instrumentById = (id: string) => INSTRUMENTS.find((i) => i.id === id);
export const INSTRUMENT_IDS = INSTRUMENTS.map((i) => i.id);
