import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { sheet } from '../state';

const CLOSE_DIST = 0.28;
const CLOSE_SPEED = 0.5;

// Нижняя шторка как системная: тянется вниз за любое место, когда содержимое прокручено
// до верха; закрывается, если утянуть на четверть высоты или быстро смахнуть.
export function Sheet({ title, children, head, onClose, modal = true }: { title?: string; children: ComponentChildren; head?: ComponentChildren; onClose?: () => void; modal?: boolean }) {
  const [closing, setClosing] = useState(false);
  const el = useRef<HTMLElement>(null);
  const scrim = useRef<HTMLDivElement>(null);

  const close = () => {
    if (closing) return;
    setClosing(true);
    setTimeout(() => {
      onClose?.();
      sheet.value = null;
    }, 230);
  };

  useEffect(() => {
    const node = el.current!;
    let startY = 0;
    let startX = 0;
    let lastY = 0;
    let samples: { y: number; t: number }[] = [];
    let dragging = false;
    let decided = false;
    let fromScroll: HTMLElement | null = null;

    const set = (y: number, animate: boolean) => {
      node.style.transition = animate ? 'transform 0.32s cubic-bezier(0.2, 0.8, 0.2, 1)' : 'none';
      node.style.transform = y ? `translateY(${y}px)` : '';
      if (scrim.current) scrim.current.style.opacity = String(1 - Math.min(1, y / node.offsetHeight));
    };

    const start = (e: TouchEvent) => {
      if (e.touches.length !== 1) return;
      startY = lastY = e.touches[0].clientY;
      startX = e.touches[0].clientX;
      samples = [{ y: startY, t: performance.now() }];
      dragging = false;
      decided = false;
      fromScroll = (e.target as HTMLElement).closest('.sheet-body');
    };

    const move = (e: TouchEvent) => {
      const t = e.touches[0];
      const dy = t.clientY - startY;
      if (!decided) {
        if (Math.abs(dy) < 6 && Math.abs(t.clientX - startX) < 6) return;
        decided = true;
        // Горизонтальная лента чипов и прокрутка списка вверх остаются за ними.
        const horizontal = Math.abs(t.clientX - startX) > Math.abs(dy);
        dragging = !horizontal && dy > 0 && (!fromScroll || fromScroll.scrollTop <= 0);
      }
      if (!dragging) return;
      e.preventDefault();
      const now = performance.now();
      lastY = t.clientY;
      samples.push({ y: lastY, t: now });
      while (samples.length > 2 && now - samples[0].t > 80) samples.shift();
      set(Math.max(0, dy), false);
    };

    const end = () => {
      if (!dragging) return;
      dragging = false;
      const dy = lastY - startY;
      const first = samples[0];
      const speed = (lastY - first.y) / Math.max(1, performance.now() - first.t);
      if (dy > node.offsetHeight * CLOSE_DIST || (speed > CLOSE_SPEED && dy > 30)) {
        set(node.offsetHeight, true);
        setTimeout(() => {
          onClose?.();
          sheet.value = null;
        }, 280);
      } else set(0, true);
    };

    node.addEventListener('touchstart', start, { passive: true });
    node.addEventListener('touchmove', move, { passive: false });
    node.addEventListener('touchend', end);
    node.addEventListener('touchcancel', end);
    return () => {
      node.removeEventListener('touchstart', start);
      node.removeEventListener('touchmove', move);
      node.removeEventListener('touchend', end);
      node.removeEventListener('touchcancel', end);
    };
  }, []);

  return (
    <>
      {modal && <div ref={scrim} class={'scrim' + (closing ? ' closing' : '')} onClick={close} />}
      <section ref={el} class={'sheet' + (closing ? ' closing' : '')} role="dialog" aria-label={title}>
        <div class="grab" onClick={close} />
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
