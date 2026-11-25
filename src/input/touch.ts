import type { HandInput, Vec } from '../core/types';

interface PointerState {
  id: number;
  kind: 'touch' | 'mouse';
  pos: Vec;
  down: boolean;
  hover: boolean;
  seen: boolean;
  upPending: boolean;
}

// Касания и мышь как «виртуальные руки». Что делает касание, решает режим в Gestures.
export class PointerInput {
  private pointers = new Map<number, PointerState>();

  constructor(el: HTMLElement) {
    const kindOf = (e: PointerEvent) => (e.pointerType === 'mouse' ? 'mouse' : 'touch');
    el.addEventListener('pointerdown', (e) => {
      el.setPointerCapture(e.pointerId);
      this.pointers.set(e.pointerId, { id: e.pointerId, kind: kindOf(e), pos: { x: e.clientX, y: e.clientY }, down: true, hover: true, seen: false, upPending: false });
    });
    el.addEventListener('pointermove', (e) => {
      let p = this.pointers.get(e.pointerId);
      if (!p) {
        if (e.pointerType !== 'mouse') return;
        p = { id: e.pointerId, kind: 'mouse', pos: { x: 0, y: 0 }, down: false, hover: true, seen: false, upPending: false };
        this.pointers.set(e.pointerId, p);
      }
      // Быстрый палец дает несколько точек между кадрами: берем последнюю, пересечения
      // ловятся по отрезку между кадрами.
      p.pos = { x: e.clientX, y: e.clientY };
      p.hover = true;
    });
    const up = (e: PointerEvent) => {
      const p = this.pointers.get(e.pointerId);
      if (!p) return;
      // Короткий тап может начаться и закончиться между кадрами: такой указатель
      // отдается один раз прижатым и только потом отпускается.
      if (!p.seen) p.upPending = true;
      else this.release(p);
    };
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
    el.addEventListener('pointerleave', (e) => {
      const p = this.pointers.get(e.pointerId);
      if (p?.kind === 'mouse' && !p.down) p.hover = false;
    });
  }

  private release(p: PointerState) {
    if (p.kind === 'mouse') p.down = false;
    else this.pointers.delete(p.id);
  }

  update(): HandInput[] {
    const out = [...this.pointers.values()].map((p) => ({
      id: 'p' + p.id,
      kind: p.kind,
      present: p.hover,
      grip: p.down,
      gripPos: p.pos,
      pinchAmount: p.down ? 1 : 0,
      tips: [p.pos],
      gesture: 'none' as const,
    }));
    for (const p of [...this.pointers.values()]) {
      p.seen = true;
      if (p.upPending) {
        p.upPending = false;
        this.release(p);
      }
    }
    return out;
  }
}
