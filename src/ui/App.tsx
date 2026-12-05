import { useEffect, useRef, useState } from 'preact/hooks';
import { SAMPLE_PREFIX, instrumentById } from '../audio/instruments';
import { PLAY_PUBLISHED, PLAY_URL, isAndroidBrowser } from '../platform';
import * as S from '../state';
import { useStage } from './ctx';
import { IconCamera, IconClose, IconLayouts, IconLoop, IconMore, IconPlay, IconRestart, IconStop, IconTrash, IconUndo } from './icons';
import { LayoutsSheet } from './LayoutsSheet';
import { Onboarding } from './Onboarding';
import { Preview } from './Preview';
import { SettingsSheet } from './SettingsSheet';
import { SoundSheet } from './SoundSheet';
import { StringSheet } from './StringSheet';
import { UnlockSheet } from './UnlockSheet';

export function instName(id: string): string {
  if (id.startsWith(SAMPLE_PREFIX)) return S.sounds.value.find((s) => SAMPLE_PREFIX + s.id === id)?.name ?? 'Свой звук';
  return instrumentById(id)?.name ?? id;
}

function TopBar() {
  const stage = useStage();
  const cam = S.camera.value;
  const rec = S.recording.value;
  const play = S.mode.value === 'play';

  const toggleCamera = () => {
    if (cam === 'on') stage.disableCamera();
    else if (cam !== 'loading') void stage.enableCamera();
  };

  return (
    <header class="topbar">
      <div class={'wordmark' + (play && S.stringCount.value ? ' quiet' : '')} style={{ visibility: rec.state === 'recording' ? 'hidden' : 'visible' }}>
        <span class="mark" />
        Struna
      </div>
      <div class="top-actions">
        <button class={'round' + (cam === 'on' ? ' on' : '')} onClick={toggleCamera} aria-label={cam === 'on' ? 'Выключить камеру' : 'Играть руками в воздухе'} aria-pressed={cam === 'on'}>
          <IconCamera />
        </button>
        <button class={'round rec-btn' + (rec.state === 'recording' ? ' live' : '')} onClick={() => void stage.requestRecording()} aria-label={rec.state === 'recording' ? 'Остановить запись' : 'Записать ролик'}>
          <span class="dot" />
        </button>
        <button class="round" onClick={() => (S.sheet.value = 'settings')} aria-label="Настройки">
          <IconMore />
        </button>
      </div>
    </header>
  );
}

function RecState() {
  const stage = useStage();
  const r = S.recording.value;
  const [, tick] = useState(0);
  useEffect(() => {
    if (r.state !== 'recording') return;
    const t = setInterval(() => tick((n) => n + 1), 250);
    return () => clearInterval(t);
  }, [r.state]);
  if (r.state === 'countdown')
    return (
      <div class="countdown">
        <span key={r.count}>{r.count}</span>
      </div>
    );
  if (r.state !== 'recording') return null;
  const sec = Math.floor((performance.now() - r.started) / 1000);
  return (
    <button class="rec-pill" onClick={() => void stage.stopRecording()}>
      <i />
      {Math.floor(sec / 60)}:{String(sec % 60).padStart(2, '0')} · Стоп
    </button>
  );
}

function SongPill() {
  const stage = useStage();
  const s = S.song.value;
  if (!s) return null;
  return (
    <div class="song-pill">
      <div class="row">
        <b>{s.done ? 'Сыграно!' : s.title}</b>
        <span class="count">
          {s.index} / {s.total}
        </span>
        <button class="mini" onClick={() => stage.restartSong()} aria-label="Сначала">
          <IconRestart />
        </button>
        <button class="mini" onClick={() => stage.exitSong()} aria-label="Выйти из песни">
          <IconClose />
        </button>
      </div>
      <div class="bar">
        <i style={{ width: `${(s.index / s.total) * 100}%` }} />
      </div>
    </div>
  );
}

function hintText(): string {
  const st = S.settings.value;
  const t = st.tips;
  const cam = S.camera.value;
  const hands = cam === 'on';
  if (cam === 'loading') return 'Загружаю распознавание рук…';
  const loop = S.loop.value.state;
  if (loop === 'armed') return 'Играйте: петля начнется с первой ноты';
  if (loop === 'recording') return hands ? 'Покажите 🤟 еще раз, и петля замкнется' : 'Нажмите петлю еще раз, и она замкнется';
  if (loop === 'overdub') return hands ? 'Играйте поверх петли, 🤟 закончит слой' : 'Играйте поверх петли, нажатие закончит слой';
  if (S.song.value) return S.song.value.done ? 'Получилось! Нажмите ●, чтобы снять ролик' : 'Играйте подсвеченную струну';
  if (S.recording.value.state !== 'idle') return '';
  const count = S.stringCount.value;
  if (S.mode.value === 'build') {
    if (!count) return hands ? 'Сомкните большой и указательный пальцы обеих рук и разведите руки' : 'Проведите пальцем по экрану: так натягивается струна';
    if (!t.includes('mode-play')) return hands ? 'Готово? Покажите ✌ или нажмите «Игра»' : 'Готово? Нажмите «Игра»';
    if (!t.includes('resized')) return hands ? 'Щипок за край струны меняет ноту: длиннее значит ниже' : 'Потяните струну за край: длиннее значит ниже';
    return '';
  }
  if (!t.includes('played')) return hands ? 'Проведите пальцем сквозь струну' : 'Коснитесь струны или проведите поперек струн';
  if (!t.includes('resized') && t.includes('played')) return 'В «Сборке» струны растягиваются и меняют ноту';
  if (!t.includes('recorded')) return hands ? 'Покажите 👍 и подержите: начнется запись ролика' : 'Нажмите ●, чтобы снять ролик';
  if (!t.includes('looped')) return hands ? 'Покажите 🤟 и подержите: сыгранное повторится по кругу' : 'Кнопка петли повторяет сыгранное по кругу';
  return '';
}

function Hint() {
  const text = S.sheet.value || !S.settings.value.onboarded ? '' : hintText();
  const [shown, setShown] = useState('');
  useEffect(() => {
    if (text === shown) return;
    const t = setTimeout(() => setShown(text), shown ? 300 : 0);
    return () => clearTimeout(t);
  }, [text]);
  return (
    <div class={'hint' + (text && text === shown ? ' show' : '')} aria-live="polite">
      {shown}
    </div>
  );
}

function Toast() {
  const t = S.toast.value;
  return (
    <div class={'toast' + (t ? ' show' : '') + (t?.action ? '' : ' plain') + (S.song.value ? ' low' : '')} role="status">
      <span>{t?.text}</span>
      {t?.action && <button onClick={() => t.run?.()}>{t.action}</button>}
    </div>
  );
}

const LOOP_LABEL = {
  empty: 'Записать петлю',
  armed: 'Отменить петлю',
  recording: 'Замкнуть петлю',
  playing: 'Добавить слой',
  overdub: 'Закончить слой',
  stopped: 'Запустить петлю',
};

const RING = 2 * Math.PI * 23;

function Looper() {
  const stage = useStage();
  const l = S.loop.value;
  const ring = useRef<SVGCircleElement>(null);
  const moving = l.state === 'recording' || l.state === 'playing' || l.state === 'overdub';
  useEffect(() => {
    const el = ring.current;
    if (!el) return;
    if (!moving) {
      el.style.strokeDashoffset = String(RING);
      return;
    }
    let raf = 0;
    const tick = () => {
      el.style.strokeDashoffset = String(RING * (1 - stage.looper.phase(performance.now())));
      raf = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(raf);
  }, [moving, l.start, l.length]);
  const tools = l.layers > 0 && l.state !== 'recording';
  return (
    <div class="looper">
      {tools && (
        <div class="loop-tools">
          <button class="mini" onClick={() => stage.loopToggle()} aria-label={l.state === 'stopped' ? 'Запустить петлю' : 'Остановить петлю'}>
            {l.state === 'stopped' ? <IconPlay /> : <IconStop />}
          </button>
          <button class="mini" onClick={() => stage.loopUndo()} aria-label="Убрать последний слой">
            <IconUndo />
          </button>
          <button class="mini" onClick={() => stage.loopClear()} aria-label="Стереть петлю">
            <IconTrash />
          </button>
        </div>
      )}
      <button class={'round loop-btn ' + l.state} onClick={() => stage.loopTap()} aria-label={LOOP_LABEL[l.state]}>
        <svg viewBox="0 0 48 48" class="loop-ring" aria-hidden="true">
          <circle ref={ring} cx="24" cy="24" r="23" style={{ strokeDasharray: RING, strokeDashoffset: RING }} />
        </svg>
        <IconLoop />
        {l.layers > 1 && <b class="layers">{l.layers}</b>}
      </button>
    </div>
  );
}

function Dock() {
  const stage = useStage();
  const m = S.mode.value;
  const inst = S.settings.value.inst;
  const [r, g, b] = stage.rgbOf(inst);
  return (
    <nav class="dock">
      <button class="chip" onClick={() => (S.sheet.value = 'sound')} aria-label="Звук новых струн">
        <i class="swatch" style={{ color: `rgb(${r * 255},${g * 255},${b * 255})` }} />
        <span>{instName(inst)}</span>
      </button>
      <div class={'modes ' + m} role="group" aria-label="Режим">
        <span class="thumb" />
        <button aria-pressed={m === 'build'} onClick={() => stage.setMode('build')}>
          Сборка
        </button>
        <button aria-pressed={m === 'play'} onClick={() => stage.setMode('play')}>
          Игра
        </button>
      </div>
      <button class="round" style={{ width: 48, height: 48 }} onClick={() => (S.sheet.value = 'layouts')} aria-label="Наборы и песни">
        <IconLayouts />
      </button>
    </nav>
  );
}

export function App() {
  const sheet = S.sheet.value;
  return (
    <>
      <TopBar />
      <SongPill />
      <RecState />
      <Hint />
      <Looper />
      <Dock />
      <Toast />
      {PLAY_PUBLISHED && isAndroidBrowser && (
        <a class="install" href={`${PLAY_URL}&referrer=utm_source%3Dshare`}>
          Установить
        </a>
      )}
      {sheet === 'sound' && <SoundSheet />}
      {sheet === 'layouts' && <LayoutsSheet />}
      {sheet === 'settings' && <SettingsSheet />}
      {sheet === 'string' && <StringSheet />}
      {sheet === 'preview' && <Preview />}
      {sheet === 'unlock' && <UnlockSheet />}
      {!S.settings.value.onboarded && <Onboarding />}
    </>
  );
}
