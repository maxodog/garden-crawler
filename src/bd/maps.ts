import type { Hex } from '../engine/types';
import { key } from '../engine/hex';
import type { BdScenario } from './types';

export type BdTile = { kind: 'floor' | 'obstacle' | 'difficult' | 'hazard'; ch: string };

/** Columna/fila del mapa a axial según el tipo de hexágono del escenario. */
export function toAxial(layout: BdScenario['layout'], col: number, row: number): Hex {
  if (layout === 'pointy') return { q: col - (row - (row & 1)) / 2, r: row }; // odd-r
  return { q: col, r: row - (col + (col & 1)) / 2 }; // even-q
}

export type ParsedMap = {
  tiles: Map<string, BdTile>;
  start: Hex[];
  enemies: { n: number; id: string; pos: Hex }[];
  marks: Record<string, Hex>;
};

export function parseMap(sc: BdScenario): ParsedMap {
  const tiles = new Map<string, BdTile>();
  const start: Hex[] = [];
  const enemies: ParsedMap['enemies'] = [];
  const marks: Record<string, Hex> = {};
  sc.map.forEach((line, row) => {
    [...line].forEach((ch, col) => {
      if (ch === ' ') return;
      const h = toAxial(sc.layout, col, row);
      let kind: BdTile['kind'] = 'floor';
      if (ch === 'R') kind = 'obstacle';
      else if (ch === 'd') kind = 'difficult';
      else if (/[a-z]/.test(ch)) kind = 'hazard';
      else if (ch === 'H') start.push(h);
      else if (/[1-9]/.test(ch)) enemies.push({ n: Number(ch), id: sc.enemies[ch], pos: h });
      else if (/[A-Z]/.test(ch)) marks[ch] = h;
      tiles.set(key(h), { kind, ch });
    });
  });
  enemies.sort((a, b) => a.n - b.n);
  return { tiles, start, enemies, marks };
}
