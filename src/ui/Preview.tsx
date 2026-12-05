import { useEffect, useState } from 'preact/hooks';
import { preloadAd, saveVideo, shareVideo, showRewarded, isNative } from '../platform';
import * as S from '../state';
import { IconClose, IconDownload, IconShare } from './icons';
import { t } from '../i18n';

const CAPTION = t('share.caption');

export function Preview() {
  const v = S.lastVideo.value;
  const [busy, setBusy] = useState<'' | 'share' | 'save' | 'clean'>('');
  useEffect(() => {
    if (v?.clean) preloadAd();
  }, []);
  if (!v) return null;
  const name = `struna-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.${v.ext}`;

  const share = async () => {
    setBusy('share');
    try {
      const r = await shareVideo(v.blob, name, CAPTION);
      if (r === 'saved') S.showToast(t('toast.videoDownloaded'));
    } catch {
      S.showToast(t('toast.shareFailed'));
    }
    setBusy('');
  };

  const save = async () => {
    setBusy('save');
    try {
      await saveVideo(v.blob, name);
      S.showToast(isNative ? t('toast.videoSavedGallery') : t('toast.videoDownloaded'));
    } catch {
      S.showToast(t('toast.saveFailed'));
    }
    setBusy('');
  };

  // Подпись убирается за один ролик с наградой; если рекламы нет, тоже не отказываем.
  const saveClean = async () => {
    if (!v.clean) return;
    setBusy('clean');
    const r = await showRewarded();
    if (r === 'skipped') {
      S.showToast(t('preview.cleanEarly'));
      setBusy('');
      return;
    }
    URL.revokeObjectURL(v.url);
    S.lastVideo.value = { blob: v.clean, ext: v.ext, url: URL.createObjectURL(v.clean) };
    try {
      await saveVideo(v.clean, name);
      S.showToast(t('preview.cleanSaved'));
    } catch {
      S.showToast(t('preview.saveFailed'));
    }
    setBusy('');
  };

  return (
    <div class="preview" role="dialog" aria-label={t('preview.title')}>
      <div class="preview-head">
        <h2>{t('preview.title')}</h2>
        <button class="round" onClick={() => (S.sheet.value = null)} aria-label={t('preview.close')}>
          <IconClose />
        </button>
      </div>
      <video src={v.url} autoPlay loop playsInline controls={false} onClick={(e) => ((e.target as HTMLVideoElement).muted = !(e.target as HTMLVideoElement).muted)} />
      <div class="actions">
        <button class="btn primary" disabled={!!busy} onClick={() => void share()}>
          <IconShare /> {busy === 'share' ? t('preview.preparing') : t('preview.share')}
        </button>
        <button class="btn" disabled={!!busy} onClick={() => void save()}>
          <IconDownload /> {busy === 'save' ? t('preview.saving') : t('preview.save')}
        </button>
        {v.clean && (
          <button class="btn block" disabled={!!busy} onClick={() => void saveClean()}>
            {busy === 'clean' ? t('preview.preparing') : t('preview.noMark')}
          </button>
        )}
      </div>
    </div>
  );
}
