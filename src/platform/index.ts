import { App } from '@capacitor/app';
import { Capacitor, registerPlugin } from '@capacitor/core';
import { Directory, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import { t } from '../i18n';

// Различия Android-приложения и браузера собраны здесь, остальной код о них не знает.

export const isNative = Capacitor.isNativePlatform();
export const WEB_URL = 'https://s1rne.github.io/struna/';
export const PLAY_URL = 'https://play.google.com/store/apps/details?id=io.github.s1rne.struna';
// Включить после публикации в Google Play: на веб-версии появится кнопка установки.
export const PLAY_PUBLISHED = false;

interface NativePlugin {
  saveVideo(o: { path: string; name: string; mime: string }): Promise<{ uri: string }>;
  haptic(o: { kind: 'pluck' | 'snap' | 'mode' }): Promise<void>;
  openSettings(): Promise<void>;
}
const Native = registerPlugin<NativePlugin>('Native');

interface AdsPlugin {
  preload(): Promise<void>;
  showRewarded(): Promise<{ rewarded: boolean }>;
}
const Ads = registerPlugin<AdsPlugin>('Ads');

// Реклама есть только в Android-приложении; веб-версия бесплатна целиком.
export const hasAds = isNative;

export function preloadAd() {
  if (hasAds) void Ads.preload();
}

// Ролик с наградой. 'unavailable': нет сети или рекламы, тогда пользователя не наказываем.
export async function showRewarded(): Promise<'rewarded' | 'skipped' | 'unavailable'> {
  try {
    return (await Ads.showRewarded()).rewarded ? 'rewarded' : 'skipped';
  } catch {
    return 'unavailable';
  }
}

const CHUNK = 768 * 1024;

async function blobToBase64(b: Blob): Promise<string> {
  const buf = new Uint8Array(await b.arrayBuffer());
  let s = '';
  for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode(...buf.subarray(i, i + 0x8000));
  return btoa(s);
}

// Большой ролик пишется в кэш кусками, чтобы не держать в памяти одну огромную строку.
async function writeCache(blob: Blob, name: string): Promise<{ path: string; uri: string }> {
  for (let o = 0; o < blob.size; o += CHUNK) {
    const data = await blobToBase64(blob.slice(o, o + CHUNK));
    if (o === 0) await Filesystem.writeFile({ path: name, data, directory: Directory.Cache });
    else await Filesystem.appendFile({ path: name, data, directory: Directory.Cache });
  }
  const { uri } = await Filesystem.getUri({ path: name, directory: Directory.Cache });
  return { path: name, uri };
}

function download(blob: Blob, name: string) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}

export async function shareVideo(blob: Blob, name: string, text: string): Promise<'shared' | 'saved' | 'cancelled'> {
  if (isNative) {
    const { uri } = await writeCache(blob, name);
    try {
      await Share.share({ title: 'Struna', text, files: [uri], dialogTitle: t('share.videoDialog') });
      return 'shared';
    } catch {
      return 'cancelled';
    }
  }
  const file = new File([blob], name, { type: blob.type });
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], text });
      return 'shared';
    } catch {
      return 'cancelled';
    }
  }
  download(blob, name);
  return 'saved';
}

export async function saveVideo(blob: Blob, name: string): Promise<void> {
  if (isNative) {
    const { path } = await writeCache(blob, name);
    const { uri } = await Filesystem.getUri({ path, directory: Directory.Cache });
    await Native.saveVideo({ path: uri, name, mime: blob.type || 'video/mp4' });
    return;
  }
  download(blob, name);
}

export async function shareLink(url: string, text: string): Promise<'shared' | 'copied' | 'cancelled'> {
  if (isNative) {
    try {
      await Share.share({ title: 'Struna', text, url, dialogTitle: t('share.linkDialog') });
      return 'shared';
    } catch {
      return 'cancelled';
    }
  }
  if (navigator.share) {
    try {
      await navigator.share({ title: 'Struna', text, url });
      return 'shared';
    } catch {
      return 'cancelled';
    }
  }
  await navigator.clipboard.writeText(`${text} ${url}`);
  return 'copied';
}

let hapticsOn = true;
export function setHaptics(on: boolean) {
  hapticsOn = on;
}

export function haptic(kind: 'pluck' | 'snap' | 'mode') {
  if (!hapticsOn) return;
  if (isNative) {
    void Native.haptic({ kind });
  } else if ('vibrate' in navigator && matchMedia('(pointer: coarse)').matches) {
    navigator.vibrate(kind === 'mode' ? 18 : 6);
  }
}

// В браузере экран держит Wake Lock; в приложении это делает MainActivity.
let wake: WakeLockSentinel | null = null;
export async function keepAwake() {
  if (isNative || !('wakeLock' in navigator) || wake) return;
  try {
    wake = await navigator.wakeLock.request('screen');
    wake.addEventListener('release', () => (wake = null));
  } catch {
    /* браузер отказал: экран погаснет по таймауту системы */
  }
}

export function onBack(fn: () => boolean) {
  if (!isNative) return;
  void App.addListener('backButton', () => {
    if (!fn()) void App.minimizeApp();
  });
}

export function onDeepLink(fn: (url: string) => void) {
  if (isNative) void App.addListener('appUrlOpen', (e) => fn(e.url));
  else fn(location.href);
}

export function openAppSettings() {
  if (isNative) void Native.openSettings();
}

export const isAndroidBrowser = !isNative && /Android/i.test(navigator.userAgent);
