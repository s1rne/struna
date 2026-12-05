import { useEffect, useRef, useState } from 'preact/hooks';
import { INSTRUMENTS, SAMPLE_PREFIX, type Instrument } from '../audio/instruments';
import { MicRecorder, decodeFile, library } from '../audio/library';
import type { PreparedSound } from '../audio/analysis';
import { freqToMidi, noteLabel } from '../core/notes';
import { askUnlock, isLocked } from '../premium';
import * as S from '../state';
import { useStage } from './ctx';
import { IconFile, IconLock, IconMic, IconPlay, IconStop, IconTrash } from './icons';
import { Sheet } from './Sheet';
import { t } from '../i18n';

export const HINTS: Record<string, string> = {
  nylon: t('inst.nylonHint'),
  steel: t('inst.steelHint'),
  harp: t('inst.harpHint'),
  bass: t('inst.bassHint'),
  sitar: t('inst.sitarHint'),
  koto: t('inst.kotoHint'),
  kalimba: t('inst.kalimbaHint'),
  bell: t('inst.bellHint'),
  synth: t('inst.synthHint'),
};

const MAX_REC_MS = 4000;

export function rgbCss([r, g, b]: [number, number, number]) {
  return `rgb(${Math.round(r * 255)},${Math.round(g * 255)},${Math.round(b * 255)})`;
}

function Instruments() {
  const stage = useStage();
  const current = S.settings.value.inst;
  const groups = [...new Set(INSTRUMENTS.map((i) => i.group))];
  const card = (i: Instrument) => {
    const c = rgbCss(stage.rgbOf(i.id));
    const locked = isLocked(i.id);
    return (
      <button key={i.id} class="card" aria-pressed={current === i.id} onClick={() => (locked ? askUnlock(i.id) : stage.setInst(i.id))}>
        {locked && (
          <span class="lock" aria-label={t('unlock.lock')}>
            <IconLock />
          </span>
        )}
        <svg class="string-art" viewBox="0 0 120 24">
          <path d="M6 12 Q60 4 114 12" stroke={c} stroke-width="1.6" fill="none" stroke-linecap="round" style={{ filter: `drop-shadow(0 0 3px ${c})` }} />
        </svg>
        <b>{i.name}</b>
        <small>{HINTS[i.id]}</small>
      </button>
    );
  };
  return (
    <>
      {groups.map((g) => (
        <div key={g}>
          <div class="group-title">{g}</div>
          <div class="grid">{INSTRUMENTS.filter((i) => i.group === g).map(card)}</div>
        </div>
      ))}
    </>
  );
}

function OwnSounds() {
  const stage = useStage();
  const current = S.settings.value.inst;
  const [rec, setRec] = useState<MicRecorder | null>(null);
  const [level, setLevel] = useState(0);
  const [draft, setDraft] = useState<PreparedSound | null>(null);
  const [name, setName] = useState('');
  const [confirm, setConfirm] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const started = useRef(0);

  useEffect(() => {
    if (!rec) return;
    let raf = 0;
    const loop = () => {
      setLevel(Math.min(1, rec.level() * 1.6));
      if (performance.now() - started.current > MAX_REC_MS) void stop();
      else raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [rec]);

  const live = useRef<MicRecorder | null>(null);
  live.current = rec;
  useEffect(() => () => live.current?.cancel(), []);

  const begin = async () => {
    await stage.initAudio();
    const r = new MicRecorder(stage.engine.ctx);
    try {
      await r.start();
    } catch {
      S.showToast(t('toast.noMic'));
      return;
    }
    started.current = performance.now();
    setRec(r);
  };

  const stop = async () => {
    const r = rec;
    if (!r) return;
    setRec(null);
    setLevel(0);
    setBusy(true);
    const p = await r.stop().catch(() => null);
    setBusy(false);
    accept(p);
  };

  const accept = (p: PreparedSound | null) => {
    if (!p) {
      S.showToast(t('toast.tooQuiet'));
      return;
    }
    setDraft(p);
    setName(t('sound.defaultName', { n: S.sounds.value.length + 1 }));
    audition(p);
  };

  const audition = (p: PreparedSound) => {
    const ctx = stage.engine.ctx;
    const b = ctx.createBuffer(1, p.pcm.length, p.sampleRate);
    b.copyToChannel(new Float32Array(p.pcm), 0);
    const src = ctx.createBufferSource();
    src.buffer = b;
    src.connect(ctx.destination);
    src.start();
  };

  const onFile = async (e: Event) => {
    const f = (e.target as HTMLInputElement).files?.[0];
    (e.target as HTMLInputElement).value = '';
    if (!f) return;
    await stage.initAudio();
    setBusy(true);
    const p = await decodeFile(stage.engine.ctx, f).catch(() => null);
    setBusy(false);
    if (!p) {
      S.showToast(t('toast.badFile'));
      return;
    }
    setName(f.name.replace(/\.[^.]+$/, '').slice(0, 24));
    setDraft(p);
    audition(p);
  };

  const save = async () => {
    if (!draft) return;
    const s = await library.save(name.trim() || t('sound.custom'), draft);
    setDraft(null);
    await stage.loadSounds();
    stage.setInst(SAMPLE_PREFIX + s.id);
  };

  const remove = async (id: string) => {
    await library.remove(id);
    stage.engine.sounds.delete(id);
    setConfirm(null);
    if (current === SAMPLE_PREFIX + id) S.patch({ inst: 'nylon' });
    await stage.loadSounds();
  };

  if (draft) {
    return (
      <div class="mic">
        <p class="muted">{draft.pitched ? t('sound.pitched', { note: noteLabel(freqToMidi(draft.rootFreq), 'letters') }) : t('sound.unpitched')}</p>
        <input class="field" value={name} maxLength={24} onInput={(e) => setName((e.target as HTMLInputElement).value)} aria-label={t('sound.nameAria')} />
        <div class="actions" style={{ width: '100%' }}>
          <button class="btn" onClick={() => audition(draft)}>
            <IconPlay /> {t('sound.listen')}
          </button>
          <button class="btn primary" onClick={() => void save()}>
            {t('sound.save')}
          </button>
        </div>
        <button class="btn danger" onClick={() => setDraft(null)}>
          {t('sound.deleteRecording')}
        </button>
      </div>
    );
  }

  return (
    <>
      <div class="mic">
        <button class={'mic-btn' + (rec ? ' live' : '')} style={{ '--lvl': level } as never} onClick={() => (rec ? void stop() : void begin())} disabled={busy} aria-label={rec ? t('sound.stopRecording') : t('sound.record')}>
          {rec ? <IconStop /> : <IconMic />}
        </button>
        <p class="muted">{busy ? t('sound.processing') : rec ? t('sound.recording') : t('sound.recordHint')}</p>
        <button class="btn" onClick={() => file.current?.click()}>
          <IconFile /> {t('sound.loadFile')}
        </button>
        <input ref={file} type="file" accept="audio/*" hidden onChange={onFile} />
      </div>
      <div class="group-title">{t('sound.mine')}</div>
      {S.sounds.value.length === 0 && <div class="empty">{t('sound.empty')}</div>}
      <div class="list">
        {S.sounds.value.map((s) => (
          <div key={s.id} class="row-item" aria-pressed={current === SAMPLE_PREFIX + s.id}>
            <button class="grow" style={{ textAlign: 'left' }} onClick={() => stage.setInst(SAMPLE_PREFIX + s.id)}>
              <b>{s.name}</b>
              <small>{s.pitched ? t('sound.note', { note: noteLabel(freqToMidi(s.root), 'letters') }) : t('sound.noPitch')}</small>
            </button>
            {confirm === s.id ? (
              <button class="btn danger" style={{ height: 40 }} onClick={() => void remove(s.id)}>
                {t('sound.delete')}
              </button>
            ) : (
              <button class="mini" onClick={() => setConfirm(s.id)} aria-label={t('sound.deleteAria')}>
                <IconTrash />
              </button>
            )}
          </div>
        ))}
      </div>
    </>
  );
}

export function SoundSheet() {
  const stage = useStage();
  const [tab, setTab] = useState<'inst' | 'own'>(S.settings.value.inst.startsWith(SAMPLE_PREFIX) ? 'own' : 'inst');
  const count = S.stringCount.value;
  return (
    <Sheet title={t('sound.title')}>
      <div class="tabs" role="tablist">
        <button role="tab" aria-selected={tab === 'inst'} onClick={() => setTab('inst')}>
          {t('sound.instruments')}
        </button>
        <button role="tab" aria-selected={tab === 'own'} onClick={() => setTab('own')}>
          {t('sound.own')}
        </button>
      </div>
      <div class="sheet-body">
        <p class="muted" style={{ textAlign: 'left', marginBottom: 6 }}>
          {t('sound.newStringsHint')}
        </p>
        {tab === 'inst' ? <Instruments /> : <OwnSounds />}
        {count > 0 && (
          <div class="actions">
            <button class="btn block" onClick={() => stage.applyInstToAll(S.settings.value.inst)}>
              {t('sound.applyAll')}
            </button>
          </div>
        )}
      </div>
    </Sheet>
  );
}
