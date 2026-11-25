import type { StringSpec } from '../core/strings';

// Миниатюра набора: струны в рамке, цвет по инструменту.
export function StringArt({ specs, colorOf, w = 160, h = 56 }: { specs: StringSpec[]; colorOf: (inst: string) => string; w?: number; h?: number }) {
  if (!specs.length) return <svg class="string-art" viewBox={`0 0 ${w} ${h}`} />;
  const xs = specs.flatMap((s) => [s.a.x, s.b.x]);
  const ys = specs.flatMap((s) => [s.a.y, s.b.y]);
  const minX = Math.min(...xs);
  const minY = Math.min(...ys);
  const sw = Math.max(1, Math.max(...xs) - minX);
  const sh = Math.max(1, Math.max(...ys) - minY);
  const k = Math.min((w - 8) / sw, (h - 8) / sh);
  const ox = (w - sw * k) / 2;
  const oy = (h - sh * k) / 2;
  const P = (x: number, y: number) => `${ox + (x - minX) * k},${oy + (y - minY) * k}`;
  return (
    <svg class="string-art" viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="xMidYMid meet">
      {specs.map((s, i) => (
        <polyline key={i} points={`${P(s.a.x, s.a.y)} ${P(s.b.x, s.b.y)}`} stroke={colorOf(s.inst)} stroke-width="1.4" stroke-linecap="round" style={{ filter: `drop-shadow(0 0 2px ${colorOf(s.inst)})` }} />
      ))}
    </svg>
  );
}
