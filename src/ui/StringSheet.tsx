import { useEffect, useState } from 'preact/hooks';
import { INSTRUMENTS, SAMPLE_PREFIX } from '../audio/instruments';
import { noteLabel } from '../core/notes';
import { askUnlock, isLocked } from '../premium';
import * as S from '../state';
import { instName } from './App';
import { useStage } from './ctx';
import { IconLock } from './icons';
import { Sheet } from './Sheet';
import { t } from '../i18n';

// Настройки одной струны. Шторка без затемнения: можно дальше двигать струны и тапать другие.
export function StringSheet() {
  const stage = useStage();
  const id = S.selected.value;
  // Нота меняется, пока струну тянут: шторка перечитывает ее несколько раз в секунду.
  const [, tick] = useState(0);
  useEffect(() => {
    const t = setInterval(() => tick((n) => n + 1), 120);
    return () => clearInterval(t);
  }, []);
  const s = id !== null ? stage.strings.byId(id) : undefined;
  if (!s) return null;
  const naming = S.settings.value.naming === 'off' ? 'letters' : S.settings.value.naming;
  const sounding = s.midi + stage.engine.transposeOf(s.inst);
  const options = [...INSTRUMENTS.map((i) => i.id), ...S.sounds.value.map((x) => SAMPLE_PREFIX + x.id)];

  return (
    <Sheet modal={false} onClose={() => (S.selected.value = null)} head={<span class="note-big">{noteLabel(sounding, naming)}</span>} title={t('string.title')}>
      <div class="sheet-body">
        <div class="group-title">{t('string.sound')}</div>
        <div class="chips">
          {options.map((o) => {
            const [r, g, b] = stage.rgbOf(o);
            const locked = isLocked(o);
            return (
              <button key={o} aria-pressed={s.inst === o} onClick={() => (locked ? askUnlock(o, s.id) : stage.setStringInst(s.id, o))}>
                <i class="swatch" style={{ color: `rgb(${r * 255},${g * 255},${b * 255})` }} />
                {instName(o)}
                {locked && <IconLock />}
              </button>
            );
          })}
        </div>
        <p class="muted" style={{ textAlign: 'left', marginTop: 10 }}>
          {t('string.hint')}
        </p>
        <div class="actions">
          <button class="btn" onClick={() => stage.duplicate(s.id)}>
            {t('string.duplicate')}
          </button>
          <button class="btn danger" onClick={() => stage.remove(s.id)}>
            {t('string.delete')}
          </button>
        </div>
      </div>
    </Sheet>
  );
}
