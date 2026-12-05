import { useState } from 'preact/hooks';
import { LETTERS, SCALES, SOLFEGE, type NoteNaming } from '../core/notes';
import { WEB_URL, setHaptics } from '../platform';
import { LOOKS } from '../render/looks';
import * as S from '../state';
import { useStage } from './ctx';
import { Sheet } from './Sheet';
import { lang, setLang, t, type Lang } from '../i18n';

const css = (c: [number, number, number]) => `rgb(${c[0] * 255},${c[1] * 255},${c[2] * 255})`;

function Switch({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return <button class="switch" role="switch" aria-checked={on} aria-label={label} onClick={() => onChange(!on)} />;
}

function Help() {
  return (
    <dl class="help">
      <dt>{t('help.modes')}</dt>
      <dd>{t('help.modesText')}</dd>
      <dt>{t('help.touch')}</dt>
      <dd>{t('help.touchText')}</dd>
      <dt>{t('help.hands')}</dt>
      <dd>{t('help.handsText')}</dd>
      <dt>{t('help.gestures')}</dt>
      <dd>{t('help.gesturesText')}</dd>
      <dt>{t('help.note')}</dt>
      <dd>{t('help.noteText')}</dd>
      <dt>{t('help.remove')}</dt>
      <dd>{t('help.removeText')}</dd>
    </dl>
  );
}

export function SettingsSheet() {
  const stage = useStage();
  const st = S.settings.value;
  const [help, setHelp] = useState(false);
  const names = st.naming === 'solfege' ? SOLFEGE : LETTERS;
  const free = SCALES.find((s) => s.id === st.scale)?.steps === null;

  if (help)
    return (
      <Sheet title={t('settings.howToPlay')} head={<button class="btn" style={{ height: 40 }} onClick={() => setHelp(false)}>{t('settings.back')}</button>}>
        <div class="sheet-body">
          <Help />
        </div>
      </Sheet>
    );

  return (
    <Sheet title={t('settings.title')}>
      <div class="sheet-body">
        <div class="group-title">{t('settings.scale')}</div>
        <div class="chips">
          {SCALES.map((s) => (
            <button key={s.id} aria-pressed={st.scale === s.id} onClick={() => stage.setTuning(st.key, s.id)}>
              {s.name}
            </button>
          ))}
        </div>
        {!free && (
          <>
            <div class="group-title">{t('settings.key')}</div>
            <div class="keys">
              {names.map((n, i) => (
                <button key={i} aria-pressed={st.key === i} onClick={() => stage.setTuning(i, st.scale)}>
                  {n}
                </button>
              ))}
            </div>
          </>
        )}

        <div class="group-title">{t('settings.naming')}</div>
        <div class="seg">
          {(
            [
              ['letters', 'C D E'],
              ['solfege', t('settings.solfege')],
              ['off', t('settings.namingOff')],
            ] as [NoteNaming, string][]
          ).map(([v, label]) => (
            <button key={v} aria-pressed={st.naming === v} onClick={() => S.patch({ naming: v })}>
              {label}
            </button>
          ))}
        </div>

        <div class="group-title">{t('lang.title')}</div>
        <div class="seg">
          {(
            [
              ['ru', 'Русский'],
              ['en', 'English'],
            ] as [Lang, string][]
          ).map(([v, label]) => (
            <button key={v} aria-pressed={lang === v} onClick={() => setLang(v)}>
              {label}
            </button>
          ))}
        </div>

        <div class="group-title">{t('settings.look')}</div>
        <div class="looks">
          {LOOKS.map((l) => (
            <button key={l.id} aria-pressed={st.look === l.id} onClick={() => S.patch({ look: l.id })}>
              <i style={{ background: l.duo ? `linear-gradient(135deg, ${css(l.shadow)} 20%, ${css(l.highlight)})` : 'linear-gradient(135deg, #2b3a4a, #c9a27e 60%, #e7e2d8)' }} />
              {l.name}
            </button>
          ))}
        </div>

        <div class="group-title">{t('settings.other')}</div>
        <div class="setting">
          <span>{t('settings.camera')}<small>{t('settings.cameraHint')}</small></span>
          <Switch on={S.camera.value === 'on'} label={t('settings.camera')} onChange={(v) => (v ? void stage.enableCamera() : stage.disableCamera())} />
        </div>
        <div class="setting">
          <span>{t('settings.sound')}</span>
          <Switch
            on={!st.muted}
            label={t('settings.sound')}
            onChange={(v) => {
              S.patch({ muted: !v });
              stage.engine.setMuted(!v);
            }}
          />
        </div>
        <div class="setting">
          <span>{t('settings.haptics')}<small>{t('settings.hapticsHint')}</small></span>
          <Switch
            on={st.haptics}
            label={t('settings.haptics')}
            onChange={(v) => {
              S.patch({ haptics: v });
              setHaptics(v);
            }}
          />
        </div>

        <div class="actions">
          <button class="btn" onClick={() => setHelp(true)}>
            {t('settings.howToPlay')}
          </button>
          <a class="btn" href={WEB_URL + 'privacy.html'} target="_blank" rel="noopener" style={{ textDecoration: 'none' }}>
            {t('settings.privacy')}
          </a>
        </div>
        <p class="fine">{t('settings.privacyNote')}</p>
      </div>
    </Sheet>
  );
}
