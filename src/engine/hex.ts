import type { Hex } from './types';

// Coordenadas axiales con hexágonos de punta arriba.

export const key = (h: Hex): string => `${h.q},${h.r}`;

export const parseKey = (k: string): Hex => {
  const [q, r] = k.split(',').map(Number);
  return { q, r };
};

export const sameHex = (a: Hex, b: Hex): boolean => a.q === b.q && a.r === b.r;

const DIRS: Hex[] = [
  { q: 1, r: 0 },
  { q: 1, r: -1 },
  { q: 0, r: -1 },
  { q: -1, r: 0 },
  { q: -1, r: 1 },
  { q: 0, r: 1 },
];

export const neighbors = (h: Hex): Hex[] => DIRS.map((d) => ({ q: h.q + d.q, r: h.r + d.r }));

export const distance = (a: Hex, b: Hex): number => {
  const dq = a.q - b.q;
  const dr = a.r - b.r;
  return (Math.abs(dq) + Math.abs(dr) + Math.abs(dq + dr)) / 2;
};

/** Convierte columna/fila de un mapa odd-r (filas impares corridas a la derecha) a axial. */
export const fromOffset = (col: number, row: number): Hex => ({ q: col - (row - (row & 1)) / 2, r: row });

export const toOffset = (h: Hex): { col: number; row: number } => ({ col: h.q + (h.r - (h.r & 1)) / 2, row: h.r });
