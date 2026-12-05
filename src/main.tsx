import '@fontsource/cormorant-garamond/cyrillic-500.css';
import '@fontsource/cormorant-garamond/latin-500.css';
import '@fontsource/cormorant-garamond/cyrillic-600.css';
import '@fontsource/cormorant-garamond/latin-600.css';
import '@fontsource-variable/manrope';
import './styles/app.css';
import { render } from 'preact';
import { onBack, onDeepLink } from './platform';
import { Stage } from './stage';
import * as S from './state';
import { App } from './ui/App';
import { StageCtx } from './ui/ctx';
import { t } from './i18n';

const stage = new Stage(document.getElementById('gl') as HTMLCanvasElement, document.getElementById('overlay') as HTMLCanvasElement);

render(
  <StageCtx.Provider value={stage}>
    <App />
  </StageCtx.Provider>,
  document.getElementById('app')!,
);

// Кнопка «Назад» на Android: закрывает шторку, выходит из песни. Свернуть можно только
// двойным нажатием: при бое пальцем от края экрана система ловит жест «Назад» случайно.
let lastBack = 0;
onBack(() => {
  if (S.sheet.value) {
    S.sheet.value = null;
    return true;
  }
  if (S.song.value) {
    stage.exitSong();
    return true;
  }
  const now = Date.now();
  if (now - lastBack < 2000) return false;
  lastBack = now;
  S.showToast(t('toast.backAgain'));
  return true;
});

onDeepLink((url) => {
  if (stage.loadFromUrl(url) && !S.settings.value.onboarded) S.patch({ onboarded: true });
  if (location.search.includes('l=')) history.replaceState(null, '', location.pathname);
});

// Камера включается сама, если в прошлый раз играли руками.
if (S.settings.value.onboarded && S.settings.value.camera) void stage.enableCamera();

window.addEventListener('keydown', (e) => {
  if (e.target instanceof HTMLInputElement) return;
  if (e.code === 'Space' || e.code === 'Tab') {
    e.preventDefault();
    stage.setMode(S.mode.value === 'play' ? 'build' : 'play');
  }
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') stage.undo();
  if (e.code === 'Escape') S.sheet.value = null;
});
