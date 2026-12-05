import { t } from '../i18n';

export interface Look {
  id: string;
  name: string;
  shadow: [number, number, number];
  highlight: [number, number, number];
  // 0: натуральный цвет, 1: полный дуотон.
  duo: number;
  dim: number;
  contrast: number;
  saturation: number;
  grain: number;
  bloom: number;
}

const rgb = (hex: string): [number, number, number] => {
  const n = parseInt(hex.slice(1), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
};

export const LOOKS: Look[] = [
  { id: 'night', name: t('look.night'), shadow: rgb('#05070f'), highlight: rgb('#9c875f'), duo: 0.85, dim: 0.52, contrast: 1.12, saturation: 0.7, grain: 0.05, bloom: 1 },
  { id: 'film', name: t('look.film'), shadow: rgb('#140d08'), highlight: rgb('#e9cf9f'), duo: 0.7, dim: 0.7, contrast: 1.08, saturation: 0.8, grain: 0.09, bloom: 0.9 },
  { id: 'neon', name: t('look.neon'), shadow: rgb('#0c0418'), highlight: rgb('#5fd6e0'), duo: 0.9, dim: 0.58, contrast: 1.2, saturation: 1, grain: 0.04, bloom: 1.25 },
  { id: 'clean', name: t('look.clean'), shadow: rgb('#000000'), highlight: rgb('#ffffff'), duo: 0, dim: 0.55, contrast: 1, saturation: 0.85, grain: 0.02, bloom: 0.85 },
];

export const lookById = (id: string) => LOOKS.find((l) => l.id === id) ?? LOOKS[0];
