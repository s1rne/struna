import { signal } from '@preact/signals';
import { hasAds } from './platform';
import * as S from './state';

// Особые звуки открываются коротким роликом на сутки. Только в Android-приложении:
// в браузере рекламы нет, и все звуки открыты.

const STORE = 'struna.unlock';
export const PREMIUM = ['sitar', 'koto', 'synth'];
export const DAY_MS = 24 * 3600_000;
export const HOUR_MS = 3600_000;

function read(): number {
  try {
    return Number(localStorage.getItem(STORE)) || 0;
  } catch {
    return 0;
  }
}

const until = signal(read());
// Что выбрать после открытия: звук новых струн или звук одной струны.
export const unlockFor = signal<{ inst: string; string?: number } | null>(null);

export function isLocked(inst: string): boolean {
  return hasAds && PREMIUM.includes(inst) && Date.now() > until.value;
}

export function unlock(ms: number) {
  until.value = Date.now() + ms;
  try {
    localStorage.setItem(STORE, String(until.value));
  } catch {
    /* без сохранения: откроется до перезапуска */
  }
}

export function askUnlock(inst: string, string?: number) {
  unlockFor.value = { inst, string };
  S.sheet.value = 'unlock';
}
