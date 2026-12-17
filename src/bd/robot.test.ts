import { describe, expect, it } from 'vitest';
import { playRobot } from './testkit';

// Tasa de victoria del robot sensato en dificultad estándar (mismas semillas siempre: el resultado es estable).
const SEEDS = Array.from({ length: 40 }, (_, i) => i + 1);
const MIN_ESC1: Record<string, number> = { tejon: 0.6, comadreja: 0.3 };

describe('robot sensato', () => {
  for (const hero of ['tejon', 'comadreja'])
    for (const n of [1, 2, 3, 4, 5]) {
      it(`${hero} en el escenario ${n}: termina (escenario 1: tejón ≥ 60 %, comadreja ≥ 30 %)`, () => {
        const res = SEEDS.map((seed) => playRobot(hero, n, seed, { difficulty: 'estandar' }));
        const wins = res.filter((r) => r.s.phase === 'won').length;
        console.log(`RATE ${hero} esc ${n}: ${wins}/${SEEDS.length}`);
        expect(res.every((r) => r.s.phase === 'won' || r.s.phase === 'lost')).toBe(true);
        if (n === 1) expect(wins / SEEDS.length).toBeGreaterThanOrEqual(MIN_ESC1[hero]);
      });
    }
});
