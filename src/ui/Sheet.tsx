import type { ComponentChildren } from 'preact';
import { useRef, useState } from 'preact/hooks';
import { sheet } from '../state';

// Нижняя шторка: закрывается тапом по фону, свайпом вниз за ручку и кнопкой «Назад».
export function Sheet({ title, children, head, onClose, modal = true }: { title?: string; children: ComponentChildren; head?: ComponentChildren; onClose?: () => void; modal?: boolean }) {
  const [closing, setClosing] = useState(false);
  const [drag, setDrag] = useState(0);
  const start = useRef<number | null>(null);

  const close = () => {
    setClosing(true);
    setTimeout(() => {
      onClose?.();
      sheet.value = null;
    }, 230);
  };

  const down = (e: PointerEvent) => {
    start.current = e.clientY;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };
  const move = (e: PointerEvent) => {
    if (start.current !== null) setDrag(Math.max(0, e.clientY - start.current));
  };
  const up = () => {
    if (drag > 90) close();
    else setDrag(0);
    start.current = null;
  };

  return (
    <>
      {modal && <div class={'scrim' + (closing ? ' closing' : '')} onClick={close} />}
      <section class={'sheet' + (closing ? ' closing' : '')} style={drag ? { transform: `translateY(${drag}px)`, animation: 'none' } : undefined} role="dialog" aria-label={title}>
        <div class="grab" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} />
        {(title || head) && (
          <div class="sheet-head">
            {title && <h2>{title}</h2>}
            {head}
          </div>
        )}
        {children}
      </section>
    </>
  );
}
