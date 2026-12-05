import { useEffect, useState } from 'preact/hooks';
import { instrumentById } from '../audio/instruments';
import { preloadAd, showRewarded } from '../platform';
import { DAY_MS, HOUR_MS, PREMIUM, unlock, unlockFor } from '../premium';
import * as S from '../state';
import { useStage } from './ctx';
import { Sheet } from './Sheet';
import { HINTS, rgbCss } from './SoundSheet';

// Особые звуки за короткий ролик. Если ролика нет, звуки все равно открываются на час.
export function UnlockSheet() {
  const stage = useStage();
  const target = unlockFor.value;
  const [busy, setBusy] = useState(false);
  useEffect(() => preloadAd(), []);

  const back = () => {
    S.sheet.value = target?.string !== undefined ? 'string' : 'sound';
  };

  const watch = async () => {
    setBusy(true);
    const r = await showRewarded();
    setBusy(false);
    if (r === 'skipped') {
      S.showToast('Ролик закрыт раньше конца, звуки пока закрыты');
      return;
    }
    unlock(r === 'rewarded' ? DAY_MS : HOUR_MS);
    S.showToast(r === 'rewarded' ? 'Ситар, Кото и Синт-щипок открыты на 24 часа' : 'Ролик не загрузился. Звуки открыты на час');
    // Сразу к игре: звук уже выбран, сообщение видно поверх струн.
    if (target?.string !== undefined && stage.strings.byId(target.string)) {
      stage.setStringInst(target.string, target.inst);
      S.sheet.value = 'string';
    } else {
      if (target) stage.setInst(target.inst);
      S.sheet.value = null;
    }
  };

  return (
    <Sheet title="Особые звуки">
      <div class="sheet-body">
        <div class="grid">
          {PREMIUM.map((id) => {
            const c = rgbCss(stage.rgbOf(id));
            return (
              <div key={id} class="card">
                <svg class="string-art" viewBox="0 0 120 24">
                  <path d="M6 12 Q60 4 114 12" stroke={c} stroke-width="1.6" fill="none" stroke-linecap="round" style={{ filter: `drop-shadow(0 0 3px ${c})` }} />
                </svg>
                <b>{instrumentById(id)?.name}</b>
                <small>{HINTS[id]}</small>
              </div>
            );
          })}
        </div>
        <p class="muted" style={{ marginTop: 16 }}>
          Один короткий ролик открывает все три звука на 24 часа. Во время игры реклама не появляется.
        </p>
        <div class="actions">
          <button class="btn primary block" disabled={busy} onClick={() => void watch()}>
            {busy ? 'Загружаю ролик…' : 'Посмотреть короткий ролик'}
          </button>
          <button class="btn block" disabled={busy} onClick={back}>
            Отмена
          </button>
        </div>
      </div>
    </Sheet>
  );
}
