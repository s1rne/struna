import { useState } from 'preact/hooks';
import * as S from '../state';
import { useStage } from './ctx';
import { IconHand, IconTouch } from './icons';
import { t } from '../i18n';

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
    else setError(S.camera.value === 'denied' ? t('onb.cameraDenied') : t('onb.cameraFailed'));
  };

  return (
    <div class={'onboard' + (leaving ? ' leaving' : '')}>
      <div class="onboard-inner">
        <svg class="hero" viewBox="0 0 400 120" aria-hidden="true">
          <path class="s3" d="M10 60 Q200 60 390 60" transform="translate(0 -34)" />
          <path class="s1" d="M10 60 Q200 60 390 60" />
          <path class="s2" d="M10 60 Q200 60 390 60" transform="translate(0 34)" />
        </svg>
        <h1>Struna</h1>
        {step === 0 ? (
          <>
            <p class="lead">{t('onb.lead')}</p>
            <button class="btn primary block" onClick={() => setStep(1)}>
              {t('onb.start')}
            </button>
          </>
        ) : (
          <>
            <p class="lead">{t('onb.how')}</p>
            <button class="choice" onClick={() => void touch()}>
              <span class="ico">
                <IconTouch />
              </span>
              <span>
                <b>{t('onb.touch')}</b>
                <small>{t('onb.touchHint')}</small>
              </span>
            </button>
            <button class="choice" onClick={() => void hands()} disabled={cam === 'loading'}>
              <span class="ico">
                <IconHand />
              </span>
              <span>
                <b>{cam === 'loading' ? t('onb.cameraLoading') : t('onb.hands')}</b>
                <small>{t('onb.handsHint')}</small>
              </span>
            </button>
            <p class={'fine' + (error ? ' error' : '')}>{error || t('onb.privacy')}</p>
          </>
        )}
      </div>
    </div>
  );
}
