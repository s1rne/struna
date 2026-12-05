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
import { t } from '../i18n';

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
    const res = await shareLink(stage.shareUrl(), t('share.linkText'));
    if (res === 'copied') S.showToast(t('toast.linkCopied'));
  };

  return (
    <Sheet title={t('layouts.title')}>
      <div class="tabs" role="tablist">
        <button role="tab" aria-selected={tab === 'sets'} onClick={() => setTab('sets')}>
          {t('layouts.presets')}
        </button>
        <button role="tab" aria-selected={tab === 'songs'} onClick={() => setTab('songs')}>
          {t('layouts.songs')}
        </button>
        <button role="tab" aria-selected={tab === 'mine'} onClick={() => setTab('mine')}>
          {t('layouts.mine')}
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
              {t('layouts.songsHint')}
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
                      {t('layouts.songMeta', { author: s.author, strings: new Set(s.notes).size, notes: s.notes.length })}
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
                <input class="field" placeholder={t('layouts.namePlaceholder')} value={name} maxLength={28} onInput={(e) => setName((e.target as HTMLInputElement).value)} />
                <button
                  class="btn primary"
                  onClick={() => {
                    stage.saveMine(name.trim() || t('layouts.defaultName', { n: S.myLayouts.value.length + 1 }));
                    setName('');
                  }}
                >
                  {t('layouts.save')}
                </button>
              </div>
            )}
            {S.myLayouts.value.length === 0 && <div class="empty">{t('layouts.empty')}</div>}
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
                      <small>{t('layouts.strings', { n: m.layout.strings.length })}</small>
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
                      {t('layouts.delete')}
                    </button>
                  ) : (
                    <button class="mini" onClick={() => setConfirm(m.id)} aria-label={t('layouts.deleteAria')}>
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
              <IconLink /> {t('layouts.sendLink')}
            </button>
            <button
              class="btn danger"
              onClick={() => {
                stage.clear();
                close();
              }}
            >
              {t('layouts.clear')}
            </button>
          </div>
        )}
      </div>
    </Sheet>
  );
}
