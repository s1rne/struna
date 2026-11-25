import { useState } from 'preact/hooks';
import { LAYOUTS } from '../core/layouts';
import { SONGS } from '../core/songs';
import { fromSaved } from '../core/strings';
import { shareLink } from '../platform';
import * as S from '../state';
import { StringArt } from './art';
import { useStage } from './ctx';
import { IconLink, IconTrash } from './icons';
import { Sheet } from './Sheet';

const ART_W = 360;
const ART_H = 640;

export function LayoutsSheet() {
  const stage = useStage();
  const [tab, setTab] = useState<'sets' | 'songs' | 'mine'>('sets');
  const [name, setName] = useState('');
  const [confirm, setConfirm] = useState<string | null>(null);
  const color = (inst: string) => {
    const [r, g, b] = stage.rgbOf(inst || S.settings.value.inst);
    return `rgb(${r * 255},${g * 255},${b * 255})`;
  };
  const close = () => (S.sheet.value = null);
  const count = S.stringCount.value;

  const share = async () => {
    const res = await shareLink(stage.shareUrl(), 'Сыграй на моем инструменте в «Струне»:');
    if (res === 'copied') S.showToast('Ссылка скопирована');
  };

  return (
    <Sheet title="Наборы">
      <div class="tabs" role="tablist">
        <button role="tab" aria-selected={tab === 'sets'} onClick={() => setTab('sets')}>
          Готовые
        </button>
        <button role="tab" aria-selected={tab === 'songs'} onClick={() => setTab('songs')}>
          Песни
        </button>
        <button role="tab" aria-selected={tab === 'mine'} onClick={() => setTab('mine')}>
          Мои
        </button>
      </div>
      <div class="sheet-body">
        {tab === 'sets' && (
          <div class="grid">
            {LAYOUTS.map((l) => (
              <button
                key={l.id}
                class="card"
                onClick={() => {
                  stage.applyPreset(l.id);
                  close();
                }}
              >
                <StringArt specs={l.build(ART_W, ART_H, stage.tuning, S.settings.value.inst)} colorOf={color} w={120} h={36} />
                <b>{l.name}</b>
                <small>{l.hint}</small>
              </button>
            ))}
          </div>
        )}

        {tab === 'songs' && (
          <>
            <p class="muted" style={{ textAlign: 'left' }}>
              Струны встанут под мелодию, следующая подсвечивается. Торопиться некуда: мелодия ждет вас.
            </p>
            <div class="list" style={{ marginTop: 8 }}>
              {SONGS.map((s) => (
                <button
                  key={s.id}
                  class="row-item"
                  onClick={() => {
                    stage.startSong(s.id);
                    close();
                  }}
                >
                  <span class="grow">
                    <b>{s.title}</b>
                    <small>
                      {s.author} · {new Set(s.notes).size} струн, {s.notes.length} нот
                    </small>
                  </span>
                </button>
              ))}
            </div>
          </>
        )}

        {tab === 'mine' && (
          <>
            {count > 0 && (
              <div style={{ display: 'flex', gap: 10, marginBottom: 8 }}>
                <input class="field" placeholder="Название набора" value={name} maxLength={28} onInput={(e) => setName((e.target as HTMLInputElement).value)} />
                <button
                  class="btn primary"
                  onClick={() => {
                    stage.saveMine(name.trim() || `Набор ${S.myLayouts.value.length + 1}`);
                    setName('');
                  }}
                >
                  Сохранить
                </button>
              </div>
            )}
            {S.myLayouts.value.length === 0 && <div class="empty">Соберите инструмент и сохраните его здесь.</div>}
            <div class="list">
              {S.myLayouts.value.map((m) => (
                <div key={m.id} class="row-item">
                  <button
                    class="grow"
                    style={{ display: 'flex', alignItems: 'center', gap: 12, textAlign: 'left' }}
                    onClick={() => {
                      stage.applySaved(m.layout, m.name);
                      close();
                    }}
                  >
                    <span style={{ width: 64, flex: 'none' }}>
                      <StringArt specs={fromSaved(m.layout, ART_W, ART_H)} colorOf={color} w={64} h={36} />
                    </span>
                    <span class="grow">
                      <b>{m.name}</b>
                      <small>{m.layout.strings.length} струн</small>
                    </span>
                  </button>
                  {confirm === m.id ? (
                    <button
                      class="btn danger"
                      style={{ height: 40 }}
                      onClick={() => {
                        S.myLayouts.value = S.myLayouts.value.filter((x) => x.id !== m.id);
                        setConfirm(null);
                      }}
                    >
                      Удалить
                    </button>
                  ) : (
                    <button class="mini" onClick={() => setConfirm(m.id)} aria-label="Удалить набор">
                      <IconTrash />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </>
        )}

        {count > 0 && (
          <div class="actions">
            <button class="btn" onClick={() => void share()}>
              <IconLink /> Отправить ссылку
            </button>
            <button
              class="btn danger"
              onClick={() => {
                stage.clear();
                close();
              }}
            >
              Убрать все струны
            </button>
          </div>
        )}
      </div>
    </Sheet>
  );
}
