import { SCALES, type Tuning } from './notes';
import type { SavedLayout } from './strings';

// Короткий код набора для ссылки: версия, тональность, лад, затем на каждую струну
// четыре координаты int16 в десятитысячных диагонали и номер инструмента.
const VERSION = 1;

export function encodeLayout(layout: SavedLayout, tuning: Tuning, instIds: string[]): string {
  const n = layout.strings.length;
  const buf = new DataView(new ArrayBuffer(3 + n * 9));
  buf.setUint8(0, VERSION);
  buf.setUint8(1, tuning.key);
  buf.setUint8(2, Math.max(0, SCALES.indexOf(tuning.scale)));
  layout.strings.forEach((s, i) => {
    const o = 3 + i * 9;
    [s.a[0], s.a[1], s.b[0], s.b[1]].forEach((v, k) => buf.setInt16(o + k * 2, Math.round(v * 1e4)));
    buf.setUint8(o + 8, Math.max(0, instIds.indexOf(s.inst)));
  });
  let bin = '';
  new Uint8Array(buf.buffer).forEach((b) => (bin += String.fromCharCode(b)));
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function decodeLayout(code: string, instIds: string[]): { layout: SavedLayout; key: number; scaleId: string } | null {
  try {
    const bin = atob(code.replace(/-/g, '+').replace(/_/g, '/'));
    const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
    const buf = new DataView(bytes.buffer);
    if (buf.getUint8(0) !== VERSION || (bytes.length - 3) % 9) return null;
    const strings: SavedLayout['strings'] = [];
    for (let o = 3; o < bytes.length; o += 9) {
      const v = (k: number) => buf.getInt16(o + k * 2) / 1e4;
      strings.push({ a: [v(0), v(1)], b: [v(2), v(3)], inst: instIds[buf.getUint8(o + 8)] ?? instIds[0] });
    }
    return { layout: { strings }, key: buf.getUint8(1) % 12, scaleId: (SCALES[buf.getUint8(2)] ?? SCALES[0]).id };
  } catch {
    return null;
  }
}
