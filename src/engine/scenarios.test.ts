import { describe, expect, it } from 'vitest';
import { content } from '../content';
import { createGame } from './game';
import { key, neighbors } from './hex';

const scenarios = Object.values(content.scenarios).sort((a, b) => a.number - b.number);

describe('escenarios', () => {
  it('hay 20 escenarios numerados del 1 al 20, con ids únicos', () => {
    expect(scenarios.map((s) => s.number)).toEqual(Array.from({ length: 20 }, (_, i) => i + 1));
    expect(new Set(scenarios.map((s) => s.id)).size).toBe(20);
  });

  it('el nivel nunca baja de un escenario al siguiente', () => {
    for (let i = 1; i < scenarios.length; i++) expect(scenarios[i].level).toBeGreaterThanOrEqual(scenarios[i - 1].level);
  });

  for (const sc of scenarios) {
    describe(`${sc.number}. ${sc.name}`, () => {
      it('tiene un solo inicio de héroe y cada letra de enemigo se usa y existe', () => {
        const chars = sc.map.join('');
        expect([...chars].filter((c) => c === 'H')).toHaveLength(1);
        for (const [letter, enemyId] of Object.entries(sc.enemies)) {
          expect(content.enemies[enemyId], enemyId).toBeDefined();
          expect(chars, `letra ${letter}`).toContain(letter);
          expect(['R', 'd', 'H', '.', ' ']).not.toContain(letter);
        }
        for (const c of chars) expect(['R', 'd', 'H', '.', ' ', ...Object.keys(sc.enemies)], `carácter "${c}"`).toContain(c);
      });

      it('el héroe puede llegar a cada enemigo y a toda casilla libre', () => {
        const s = createGame(content, sc.id, 'oso-guerrero', 1);
        expect(s.enemies.length).toBeGreaterThan(0);
        const open = Object.keys(s.tiles).filter((k) => s.tiles[k] !== 'obstacle');
        const seen = new Set([key(s.hero.pos)]);
        const queue = [s.hero.pos];
        while (queue.length) {
          for (const n of neighbors(queue.shift()!)) {
            const k = key(n);
            if (seen.has(k) || !s.tiles[k] || s.tiles[k] === 'obstacle') continue;
            seen.add(k);
            queue.push(n);
          }
        }
        expect(open.filter((k) => !seen.has(k))).toEqual([]);
      });
    });
  }
});
