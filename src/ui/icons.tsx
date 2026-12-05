import type { JSX } from 'preact';

const I = (d: JSX.Element) => () => (
  <svg viewBox="0 0 24 24" class="icon" aria-hidden="true">
    {d}
  </svg>
);

export const IconCamera = I(
  <>
    <path d="M4 8.5A1.5 1.5 0 0 1 5.5 7h9A1.5 1.5 0 0 1 16 8.5v7a1.5 1.5 0 0 1-1.5 1.5h-9A1.5 1.5 0 0 1 4 15.5z" />
    <path d="m16 10.5 4-2.5v8l-4-2.5" />
  </>,
);
export const IconMore = I(
  <>
    <circle cx="5.5" cy="12" r="1.2" fill="currentColor" />
    <circle cx="12" cy="12" r="1.2" fill="currentColor" />
    <circle cx="18.5" cy="12" r="1.2" fill="currentColor" />
  </>,
);
export const IconLayouts = I(
  <>
    <path d="M6 4v16M10 6v12M14 8v8M18 10v4" />
  </>,
);
export const IconClose = I(<path d="m6 6 12 12M18 6 6 18" />);
export const IconRestart = I(
  <>
    <path d="M5 12a7 7 0 1 0 2.1-5" />
    <path d="M5 4v4h4" />
  </>,
);
export const IconMic = I(
  <>
    <rect x="9" y="3.5" width="6" height="11" rx="3" />
    <path d="M6 11a6 6 0 0 0 12 0M12 17v3.5" />
  </>,
);
export const IconStop = I(<rect x="7" y="7" width="10" height="10" rx="2" fill="currentColor" stroke="none" />);
export const IconPlay = I(<path d="M8 5.5v13l10-6.5z" fill="currentColor" stroke="none" />);
export const IconTrash = I(
  <>
    <path d="M5 7h14M10 7V5h4v2M7 7l1 12h8l1-12" />
  </>,
);
export const IconFile = I(
  <>
    <path d="M7 3.5h7l4 4V20a.5.5 0 0 1-.5.5h-10A.5.5 0 0 1 7 20z" />
    <path d="M14 3.5V8h4" />
  </>,
);
export const IconShare = I(
  <>
    <path d="M12 15V4M8 8l4-4 4 4" />
    <path d="M6 12v7.5h12V12" />
  </>,
);
export const IconDownload = I(
  <>
    <path d="M12 4v11M8 11l4 4 4-4" />
    <path d="M5 19.5h14" />
  </>,
);
export const IconHand = I(
  <>
    <path d="M8 13V6.5a1.5 1.5 0 0 1 3 0V12M11 11V4.5a1.5 1.5 0 0 1 3 0V11M14 11V6a1.5 1.5 0 0 1 3 0v7c0 4-2.5 7-6 7-2.6 0-4-1.4-5.4-3.6L4 13.6a1.4 1.4 0 0 1 2.3-1.6L8 14" />
  </>,
);
export const IconTouch = I(
  <>
    <path d="M9 11V5.5a1.5 1.5 0 0 1 3 0V11l3.2.6a2 2 0 0 1 1.6 2.3l-.8 4.6H9.5L6.3 14a1.4 1.4 0 0 1 2-2z" />
    <path d="M4 4.5h1.5M15.5 4.5H17" />
  </>,
);
export const IconLink = I(
  <>
    <path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1" />
    <path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" />
  </>,
);
export const IconCopy = I(
  <>
    <rect x="8" y="8" width="11" height="11" rx="2" />
    <path d="M16 8V6a1 1 0 0 0-1-1H6a1 1 0 0 0-1 1v9a1 1 0 0 0 1 1h2" />
  </>,
);
export const IconLock = I(
  <>
    <rect x="6" y="11" width="12" height="9" rx="2" />
    <path d="M9 11V8a3 3 0 0 1 6 0v3" />
  </>,
);
export const IconLoop = I(
  <>
    <path d="M4.5 12v-1.5a3.5 3.5 0 0 1 3.5-3.5h11M16 4l3 3-3 3" />
    <path d="M19.5 12v1.5a3.5 3.5 0 0 1-3.5 3.5H5M8 20l-3-3 3-3" />
  </>,
);
export const IconUndo = I(
  <>
    <path d="M9 14 4.5 9.5 9 5" />
    <path d="M4.5 9.5H14a5.5 5.5 0 0 1 0 11h-3" />
  </>,
);
