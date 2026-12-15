import type { Modifier, ModTable } from './types';
import { rollD6, shuffle, type RngHolder } from './rng';

/** Tabla inicial de 18 casillas: seis 0, cuatro +1, cuatro −1, un +2, un −2, un ×2 y un Nulo. */
export const BASE_TABLE: Modifier[] = [
  ...Array<Modifier>(6).fill('0'),
  ...Array<Modifier>(4).fill('+1'),
  ...Array<Modifier>(4).fill('-1'),
  '+2',
  '-2',
  'x2',
  'null',
];

export const newTable = (s: RngHolder, cells: Modifier[] = BASE_TABLE): ModTable => ({ cells: shuffle(s, cells), row: 0 });

export function applyModifier(value: number, m: Modifier): number {
  if (m === 'null') return 0;
  if (m === 'x2') return value * 2;
  return Math.max(0, value + Number(m));
}

/** Columna según el dado: 1–2 primera, 3–4 segunda, 5–6 tercera. */
export const columnForDie = (die: number): number => Math.floor((die - 1) / 2);

function readCell(s: RngHolder, t: ModTable): Modifier {
  return t.cells[t.row * 3 + columnForDie(rollD6(s))];
}

function advanceRow(s: RngHolder, t: ModTable): void {
  t.row += 1;
  if (t.row * 3 >= t.cells.length) {
    t.row = 0;
    t.cells = shuffle(s, t.cells);
  }
}

export type DrawResult = { mods: Modifier[]; used: Modifier; damage: number };

/**
 * Tira el dado sobre la fila actual y baja una fila. Con ventaja o desventaja se leen
 * dos resultados de la misma fila y se usa el mejor o el peor.
 */
export function drawModifier(s: RngHolder, t: ModTable, value: number, advantage: boolean, disadvantage: boolean): DrawResult {
  const two = advantage !== disadvantage;
  const mods = two ? [readCell(s, t), readCell(s, t)] : [readCell(s, t)];
  advanceRow(s, t);
  let used = mods[0];
  if (two) {
    const [a, b] = mods.map((m) => applyModifier(value, m));
    const pickFirst = advantage ? a >= b : a <= b;
    used = pickFirst ? mods[0] : mods[1];
  }
  return { mods, used, damage: applyModifier(value, used) };
}

export const modifierLabel = (m: Modifier): string =>
  m === 'null' ? 'Nulo' : m === 'x2' ? '×2' : m.startsWith('-') ? `−${m.slice(1)}` : m;
