export interface Vec {
  x: number;
  y: number;
}

export type InputKind = 'hand' | 'touch' | 'mouse';

export type HandGesture = 'none' | 'victory' | 'thumbs_up' | 'rock' | 'fist' | 'palm' | 'other';

export interface HandInput {
  id: string;
  kind: InputKind;
  // Рука видна в кадре или указатель над экраном.
  present: boolean;
  // Рука: щипок держится дольше порога. Указатель: кнопка или палец прижаты.
  grip: boolean;
  gripPos: Vec;
  // 0: пальцы разведены, 1: сомкнуты. Для кольца-подсказки.
  pinchAmount: number;
  tips: Vec[];
  landmarks?: Vec[];
  gesture: HandGesture;
}

export const dist = (a: Vec, b: Vec) => Math.hypot(a.x - b.x, a.y - b.y);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
export const add = (a: Vec, b: Vec): Vec => ({ x: a.x + b.x, y: a.y + b.y });
export const sub = (a: Vec, b: Vec): Vec => ({ x: a.x - b.x, y: a.y - b.y });
