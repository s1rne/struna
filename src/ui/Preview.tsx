import { useState } from 'preact/hooks';
import { saveVideo, shareVideo, isNative } from '../platform';
import * as S from '../state';
import { IconClose, IconDownload, IconShare } from './icons';

const CAPTION = 'Сыграно руками в воздухе в «Струне» #струнавоздух';

export function Preview() {
  const v = S.lastVideo.value;
  const [busy, setBusy] = useState<'' | 'share' | 'save'>('');
  if (!v) return null;
  const name = `struna-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.${v.ext}`;

  const share = async () => {
    setBusy('share');
    try {
      const r = await shareVideo(v.blob, name, CAPTION);
      if (r === 'saved') S.showToast('Ролик скачан');
    } catch {
      S.showToast('Не получилось поделиться. Попробуйте сохранить ролик');
    }
    setBusy('');
  };

  const save = async () => {
    setBusy('save');
    try {
      await saveVideo(v.blob, name);
      S.showToast(isNative ? 'Ролик сохранен в галерею, альбом «Струна»' : 'Ролик скачан');
    } catch {
      S.showToast('Не удалось сохранить ролик');
    }
    setBusy('');
  };

  return (
    <div class="preview" role="dialog" aria-label="Ваш ролик">
      <div class="preview-head">
        <h2>Ваш ролик</h2>
        <button class="round" onClick={() => (S.sheet.value = null)} aria-label="Закрыть">
          <IconClose />
        </button>
      </div>
      <video src={v.url} autoPlay loop playsInline controls={false} onClick={(e) => ((e.target as HTMLVideoElement).muted = !(e.target as HTMLVideoElement).muted)} />
      <div class="actions">
        <button class="btn primary" disabled={!!busy} onClick={() => void share()}>
          <IconShare /> {busy === 'share' ? 'Готовлю…' : 'Поделиться'}
        </button>
        <button class="btn" disabled={!!busy} onClick={() => void save()}>
          <IconDownload /> {busy === 'save' ? 'Сохраняю…' : 'Сохранить'}
        </button>
      </div>
    </div>
  );
}
