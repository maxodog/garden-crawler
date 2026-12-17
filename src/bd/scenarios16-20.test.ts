import { describe, expect, it } from 'vitest';
import { distance, key, neighbors, parseKey } from '../engine/hex';
import { bdContent } from './content';
import {
  chooseCards,
  chooseLongRest,
  createGame,
  heroLongRest,
  heroPlayHalf,
  living,
  resolveDamage,
  runUntilInput,
  type State,
} from './engine';
import { randomAct, UPGRADES } from './testkit';
import type { Fx, ModTable } from './types';

const ZERO: ModTable = Array.from({ length: 6 }, () => [{ m: '0' }, { m: '0' }, { m: '0' }]);
const game = (n: number, opts = {}, hero = 'tejon', seed = 5) => {
  const s = createGame(bdContent, n, hero, UPGRADES[hero][n], seed, opts);
  s.mods.hero.table = ZERO;
  s.mods.enemy.table = ZERO;
  return s;
};
const evs = <T extends Fx['t']>(s: State, t: T) => (s.fx ?? []).filter((e) => e.t === t) as Extract<Fx, { t: T }>[];
const rndOf = (seed: number) => {
  let r = seed;
  return (k: number) => ((r = (r * 1103515245 + 12345) % 2147483648), r % k);
};
const restTurn = (s: State) => {
  s = chooseLongRest(s);
  s.order = [{ kind: 'hero', initiative: 99 }];
  s = runUntilInput(s);
  return heroLongRest(s, s.hand[0].id);
};
const heroTurn = (s: State) => {
  s = chooseCards(s, [s.hand[0].id, s.hand[1].id], s.hand[0].id);
  s.order = [{ kind: 'hero', initiative: 1 }];
  return runUntilInput(s);
};
const E = (s: State, id: string) => s.enemies.find((e) => e.id === id)!;
const freeNeighbor = (s: State, h: { q: number; r: number }) =>
  neighbors(h).find((n) => (s.tiles[key(n)]?.kind === 'floor' || s.tiles[key(n)]?.kind === 'difficult') && !living(s).some((e) => key(e.pos) === key(n)))!;
void [distance, parseKey, heroPlayHalf, resolveDamage, evs, rndOf, restTurn, heroTurn, E, freeNeighbor, randomAct];

describe('escenarios 16 a 20: preparación', () => {
  it('niveles, enemigos y objetivo', () => {
    const exp: Record<number, [number, string[]]> = {
      16: [4, ['trasgo-de-barro', 'trasgo-de-rafaga', 'trasgo-de-brasa']],
    };
    for (const [n, [lvl, en]] of Object.entries(exp)) {
      const s = game(Number(n));
      expect(s.scenario.level).toBe(lvl);
      expect(s.enemies.map((e) => e.defId)).toEqual(en);
    }
    expect(bdContent.scenarios[16].layout).toBe('flat');
  });
});

describe('escenario 16: trampa de daño 2 y objetos de la carta', () => {
  it('una trampa de daño 2, 3 obstáculos de vela/mancha y los dos objetos', () => {
    const sc = bdContent.scenarios[16];
    expect(sc.hazards).toEqual({ t: { damage: 2 } });
    const s = game(16);
    expect(Object.values(s.tiles).filter((t) => t.kind === 'hazard')).toHaveLength(1);
    expect(sc.items).toEqual(['gota-de-elixir-de-aguante', 'gota-de-elixir-de-prisa']);
    expect(bdContent.scenarios[14].next[0]).toEqual({ hero: 'heroe-hechicero', scenario: 16 });
  });

  it('partidas al azar terminan sin romper reglas', () => {
    for (let seed = 1; seed <= 5; seed++) {
      let s = game(16, { items: [seed % 2 ? 'gota-de-elixir-de-aguante' : 'gota-de-elixir-de-prisa'] }, seed % 2 ? 'tejon' : 'comadreja', seed);
      const rnd = rndOf(seed);
      let guard = 0;
      while (s.phase !== 'won' && s.phase !== 'lost' && guard++ < 1500) {
        s = randomAct(s, rnd);
        expect(s.hero.hp).toBeGreaterThanOrEqual(0);
        for (const e of living(s)) expect(s.tiles[key(e.pos)].kind).not.toBe('obstacle');
      }
      expect(guard).toBeLessThan(1500);
    }
  });
});
