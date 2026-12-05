import { effect, signal } from '@preact/signals';
import type { Mode } from './core/gestures';
import type { LoopState } from './core/looper';
import type { NoteNaming } from './core/notes';
import type { SavedLayout } from './core/strings';

const STORE = 'struna.v2';

export interface Settings {
  inst: string;
  key: number;
  scale: string;
  naming: NoteNaming;
  look: string;
  haptics: boolean;
  muted: boolean;
  camera: boolean;
  onboarded: boolean;
  tips: string[];
}

interface Persisted {
  settings: Settings;
  layout: SavedLayout | null;
  mine: { id: string; name: string; layout: SavedLayout }[];
}

const DEFAULTS: Settings = {
  inst: 'nylon',
  key: 0,
  scale: 'pent',
  naming: 'letters',
  look: 'night',
  haptics: true,
  muted: false,
  camera: false,
  onboarded: false,
  tips: [],
};

function read(): Persisted {
  try {
    const p = JSON.parse(localStorage.getItem(STORE) ?? 'null');
    if (p) return { settings: { ...DEFAULTS, ...p.settings }, layout: p.layout ?? null, mine: p.mine ?? [] };
  } catch {
    /* приватный режим или битые данные: начинаем с чистого листа */
  }
  return { settings: { ...DEFAULTS }, layout: null, mine: [] };
}

const initial = read();

export const settings = signal<Settings>(initial.settings);
export const savedLayout = signal<SavedLayout | null>(initial.layout);
export const myLayouts = signal(initial.mine);

export type CameraState = 'off' | 'loading' | 'on' | 'denied' | 'error';
export type Sheet = null | 'sound' | 'layouts' | 'settings' | 'string' | 'preview' | 'unlock';

export const mode = signal<Mode>('build');
export const camera = signal<CameraState>('off');
export const sheet = signal<Sheet>(null);
export const selected = signal<number | null>(null);
export const stringCount = signal(0);
export const recording = signal<{ state: 'idle' | 'countdown' | 'recording'; count: number; started: number }>({ state: 'idle', count: 0, started: 0 });
export const lastVideo = signal<{ blob: Blob; url: string; ext: string; clean?: Blob } | null>(null);
export const loop = signal<{ state: LoopState; layers: number; start: number; length: number }>({ state: 'empty', layers: 0, start: 0, length: 0 });
export const song = signal<{ id: string; title: string; index: number; total: number; done: boolean } | null>(null);
export const toast = signal<{ text: string; action?: string; run?: () => void; id: number } | null>(null);
export const sounds = signal<{ id: string; name: string; pitched: boolean; root: number }[]>([]);

export function patch(p: Partial<Settings>) {
  settings.value = { ...settings.value, ...p };
}

export function tip(id: string) {
  if (!settings.value.tips.includes(id)) patch({ tips: [...settings.value.tips, id] });
}

let toastId = 0;
export function showToast(text: string, action?: string, run?: () => void) {
  const id = ++toastId;
  toast.value = { text, action, run, id };
  setTimeout(() => {
    if (toast.value?.id === id) toast.value = null;
  }, action ? 5000 : 2600);
}

let timer = 0;
effect(() => {
  const data: Persisted = { settings: settings.value, layout: savedLayout.value, mine: myLayouts.value };
  clearTimeout(timer);
  timer = window.setTimeout(() => {
    try {
      localStorage.setItem(STORE, JSON.stringify(data));
    } catch {
      /* без сохранения, если хранилище недоступно */
    }
  }, 250);
});
