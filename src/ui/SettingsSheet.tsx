import { useState } from 'preact/hooks';
import { LETTERS, SCALES, SOLFEGE, type NoteNaming } from '../core/notes';
import { WEB_URL, setHaptics } from '../platform';
import { LOOKS } from '../render/looks';
import * as S from '../state';
import { useStage } from './ctx';
import { Sheet } from './Sheet';

const css = (c: [number, number, number]) => `rgb(${c[0] * 255},${c[1] * 255},${c[2] * 255})`;

function Switch({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return <button class="switch" role="switch" aria-checked={on} aria-label={label} onClick={() => onChange(!on)} />;
}

function Help() {
  return (
    <dl class="help">
      <dt>Два режима</dt>
      <dd>В «Сборке» струны создаются, растягиваются, двигаются и получают звук. В «Игре» они закреплены: пальцы только играют, случайный щипок ничего не испортит.</dd>
      <dt>Пальцем по экрану</dt>
      <dd>Сборка: проведите по пустому месту, чтобы натянуть струну; тяните за край, чтобы сменить ноту; тап по струне открывает ее настройки. Игра: тап по струне или движение поперек струн.</dd>
      <dt>Руками в воздухе</dt>
      <dd>Поставьте телефон на подставку в 60–90 см, чтобы руки были в кадре. Сборка: сомкните большой и указательный пальцы обеих рук и разведите руки. Игра: проведите пальцем сквозь струну. Медленно: струна тянется и срывается. Быстро: звучит сразу.</dd>
      <dt>Жесты</dt>
      <dd>✌ и подержать: смена режима. 👍 и подержать: запись ролика с отсчетом.</dd>
      <dt>Нота</dt>
      <dd>Длиннее значит ниже: вдвое длиннее звучит на октаву ниже. Нота притягивается к выбранному ладу.</dd>
      <dt>Удалить струну</dt>
      <dd>В «Сборке» перетащите ее за середину к крестику вверху или сожмите совсем коротко.</dd>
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
      <Sheet title="Как играть" head={<button class="btn" style={{ height: 40 }} onClick={() => setHelp(false)}>Назад</button>}>
        <div class="sheet-body">
          <Help />
        </div>
      </Sheet>
    );

  return (
    <Sheet title="Настройки">
      <div class="sheet-body">
        <div class="group-title">Лад</div>
        <div class="chips">
          {SCALES.map((s) => (
            <button key={s.id} aria-pressed={st.scale === s.id} onClick={() => stage.setTuning(st.key, s.id)}>
              {s.name}
            </button>
          ))}
        </div>
        {!free && (
          <>
            <div class="group-title">Тональность</div>
            <div class="keys">
              {names.map((n, i) => (
                <button key={i} aria-pressed={st.key === i} onClick={() => stage.setTuning(i, st.scale)}>
                  {n}
                </button>
              ))}
            </div>
          </>
        )}

        <div class="group-title">Подписи нот</div>
        <div class="seg">
          {(
            [
              ['letters', 'C D E'],
              ['solfege', 'До Ре Ми'],
              ['off', 'Без подписей'],
            ] as [NoteNaming, string][]
          ).map(([v, label]) => (
            <button key={v} aria-pressed={st.naming === v} onClick={() => S.patch({ naming: v })}>
              {label}
            </button>
          ))}
        </div>

        <div class="group-title">Образ камеры и роликов</div>
        <div class="looks">
          {LOOKS.map((l) => (
            <button key={l.id} aria-pressed={st.look === l.id} onClick={() => S.patch({ look: l.id })}>
              <i style={{ background: l.duo ? `linear-gradient(135deg, ${css(l.shadow)} 20%, ${css(l.highlight)})` : 'linear-gradient(135deg, #2b3a4a, #c9a27e 60%, #e7e2d8)' }} />
              {l.name}
            </button>
          ))}
        </div>

        <div class="group-title">Прочее</div>
        <div class="setting">
          <span>Камера<small>Играть руками в воздухе</small></span>
          <Switch on={S.camera.value === 'on'} label="Камера" onChange={(v) => (v ? void stage.enableCamera() : stage.disableCamera())} />
        </div>
        <div class="setting">
          <span>Звук</span>
          <Switch
            on={!st.muted}
            label="Звук"
            onChange={(v) => {
              S.patch({ muted: !v });
              stage.engine.setMuted(!v);
            }}
          />
        </div>
        <div class="setting">
          <span>Вибрация<small>Отклик на касание струны</small></span>
          <Switch
            on={st.haptics}
            label="Вибрация"
            onChange={(v) => {
              S.patch({ haptics: v });
              setHaptics(v);
            }}
          />
        </div>

        <div class="actions">
          <button class="btn" onClick={() => setHelp(true)}>
            Как играть
          </button>
          <a class="btn" href={WEB_URL + 'privacy.html'} target="_blank" rel="noopener" style={{ textDecoration: 'none' }}>
            Конфиденциальность
          </a>
        </div>
        <p class="fine">Видео и звук обрабатываются только на устройстве и никуда не отправляются.</p>
      </div>
    </Sheet>
  );
}
