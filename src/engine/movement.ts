import type { Figure, GameState, Hex, Tile } from './types';
import { key, neighbors, parseKey, sameHex } from './hex';

export const tileAt = (s: GameState, h: Hex): Tile | undefined => s.tiles[key(h)];

export const livingEnemies = (s: GameState): Figure[] => s.enemies.filter((e) => e.hp > 0);

export function occupant(s: GameState, h: Hex): Figure | undefined {
  if (s.hero.hp > 0 && sameHex(s.hero.pos, h)) return s.hero;
  return livingEnemies(s).find((e) => sameHex(e.pos, h));
}

/**
 * Costo mínimo para llegar a cada casilla desde la posición de `mover`.
 * Sin saltar: no se cruzan obstáculos ni rivales (sí aliados) y el terreno difícil cuesta 2.
 * Saltando: cada casilla cuesta 1 y se ignora todo salvo la casilla final.
 */
export function pathCosts(s: GameState, mover: Figure, jump = false, maxCost = Infinity): Map<string, number> {
  const costs = new Map<string, number>([[key(mover.pos), 0]]);
  const open: Hex[] = [mover.pos];
  while (open.length) {
    open.sort((a, b) => costs.get(key(a))! - costs.get(key(b))!);
    const cur = open.shift()!;
    const base = costs.get(key(cur))!;
    for (const n of neighbors(cur)) {
      const t = tileAt(s, n);
      if (!t) continue;
      if (!jump) {
        if (t === 'obstacle') continue;
        const occ = occupant(s, n);
        if (occ && occ.kind !== mover.kind) continue;
      }
      const c = base + (!jump && t === 'difficult' ? 2 : 1);
      if (c > maxCost) continue;
      const k = key(n);
      if (!costs.has(k) || costs.get(k)! > c) {
        costs.set(k, c);
        open.push(n);
      }
    }
  }
  return costs;
}

/** Casillas donde `mover` puede terminar un movimiento de `move` puntos (incluye quedarse quieto). */
export function reachableHexes(s: GameState, mover: Figure, move: number, jump = false): Map<string, number> {
  const out = new Map<string, number>();
  for (const [k, c] of pathCosts(s, mover, jump, move)) {
    const h = parseKey(k);
    if (tileAt(s, h) === 'obstacle') continue;
    const occ = occupant(s, h);
    if (occ && occ !== mover) continue;
    out.set(k, c);
  }
  return out;
}
