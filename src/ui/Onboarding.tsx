import { useState } from 'preact/hooks';
import * as S from '../state';
import { useStage } from './ctx';
import { IconHand, IconTouch } from './icons';

export function Onboarding() {
  const stage = useStage();
  const [step, setStep] = useState(0);
  const [leaving, setLeaving] = useState(false);
  const [error, setError] = useState('');
  const cam = S.camera.value;

  const finish = () => {
    if (!S.stringCount.value) stage.applyPreset('harp');
    stage.setMode('build');
    setLeaving(true);
    setTimeout(() => S.patch({ onboarded: true }), 380);
  };

  const touch = async () => {
    await stage.initAudio();
    finish();
  };

  const hands = async () => {
    setError('');
    await stage.enableCamera();
    if (S.camera.value === 'on') finish();
    else setError(S.camera.value === 'denied' ? 'Камера запрещена. Разрешите ее в настройках телефона или играйте пальцами.' : 'Камера не запустилась. Можно играть пальцами по экрану.');
  };

  return (
    <div class={'onboard' + (leaving ? ' leaving' : '')}>
      <div class="onboard-inner">
        <svg class="hero" viewBox="0 0 400 120" aria-hidden="true">
          <path class="s3" d="M10 60 Q200 60 390 60" transform="translate(0 -34)" />
          <path class="s1" d="M10 60 Q200 60 390 60" />
          <path class="s2" d="M10 60 Q200 60 390 60" transform="translate(0 34)" />
        </svg>
        <h1>Струна</h1>
        {step === 0 ? (
          <>
            <p class="lead">Инструмент, который вы строите сами. Натяните струны пальцами или руками в воздухе. Длина задает ноту, звук выбираете вы.</p>
            <button class="btn primary block" onClick={() => setStep(1)}>
              Начать
            </button>
          </>
        ) : (
          <>
            <p class="lead">Как будете играть? Переключиться можно в любой момент.</p>
            <button class="choice" onClick={() => void touch()}>
              <span class="ico">
                <IconTouch />
              </span>
              <span>
                <b>Пальцами по экрану</b>
                <small>Касайтесь струн, проводите поперек, играйте аккорды</small>
              </span>
            </button>
            <button class="choice" onClick={() => void hands()} disabled={cam === 'loading'}>
              <span class="ico">
                <IconHand />
              </span>
              <span>
                <b>{cam === 'loading' ? 'Включаю камеру…' : 'Руками в воздухе'}</b>
                <small>Телефон на подставке в 60–90 см, обе руки в кадре</small>
              </span>
            </button>
            <p class={'fine' + (error ? ' error' : '')}>{error || 'Видео обрабатывается на телефоне и никуда не отправляется.'}</p>
          </>
        )}
      </div>
    </div>
  );
}
