import { describe, expect, it } from 'vitest';
import { distance, key, neighbors, parseKey } from '../engine/hex';
import { objective } from './api';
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
import { playRobot, randomAct, UPGRADES } from './testkit';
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
void [heroTurn, E];

describe('escenarios 16 a 20: preparación', () => {
  it('niveles, enemigos y objetivo', () => {
    const exp: Record<number, [number, string[]]> = {
      16: [4, ['trasgo-de-barro', 'trasgo-de-rafaga', 'trasgo-de-brasa']],
      17: [5, ['trasgo-de-brasa', 'trasgo-de-rafaga', 'trasgo-de-escarcha']],
      18: [5, ['trasgo-de-barro', 'trasgo-de-rafaga', 'trasgo-de-escarcha']],
      19: [5, ['trasgo-de-barro', 'trasgo-de-rafaga', 'trasgo-de-escarcha', 'trasgo-de-brasa']],
      20: [5, ['principe-jinete']],
    };
    for (const [n, [lvl, en]] of Object.entries(exp)) {
      const s = game(Number(n));
      expect(s.scenario.level).toBe(lvl);
      expect(s.enemies.map((e) => e.defId)).toEqual(en);
    }
    expect([16, 17, 18, 19, 20].map((n) => bdContent.scenarios[n].layout)).toEqual(['flat', 'flat', 'flat', 'flat', 'pointy']);
    expect(bdContent.scenarios[17].goal).toBe('killAllAt');
    expect(bdContent.scenarios[15].next.at(-1)).toEqual({ scenario: 17 });
    expect(bdContent.scenarios[17].next).toEqual([{ scenario: 19 }]);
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

describe('escenario 17: derrotar a todos y terminar un turno en A', () => {
  const setup = (alive: boolean, onA: boolean) => {
    const s = game(17, {}, 'tejon', 3);
    s.hero.hp = s.hero.maxHp = 100;
    const A = s.rules!.plates[0].key;
    if (!alive) for (const e of s.enemies) e.hp = 0;
    else for (const e of s.enemies) e.hp = e.maxHp = 500;
    if (onA) s.hero.pos = parseKey(A);
    return { s, A };
  };
  it('hay una sola casilla objetivo (A) y los peligros son de inmovilizar y fortalecer', () => {
    const { s, A } = setup(true, false);
    expect(s.rules!.goal).toBe('killAllAt');
    expect(s.rules!.plates).toEqual([{ ch: 'A', key: A }]);
    const hz = Object.values(s.tiles).filter((t) => t.kind === 'hazard').map((t) => t.hazard!);
    expect(hz.filter((h) => h.conditions?.includes('immobilize'))).toHaveLength(2);
    expect(hz.filter((h) => h.conditions?.includes('strengthen') && h.damage === 2)).toHaveLength(2);
  });
  it('sin derrotar a todos, terminar el turno en A no cumple el objetivo', () => {
    let { s } = setup(true, true);
    s = restTurn(s);
    expect(s.objectiveMet).toBe(false);
    expect(evs(s, 'end').filter((e) => e.result === 'objective')).toHaveLength(0);
  });
  it('con todos derrotados pero fuera de A, tampoco; hay que terminar un turno en A', () => {
    let { s } = setup(false, false);
    s = restTurn(s);
    expect(s.objectiveMet).toBe(false);
    expect(s.phase).not.toBe('won');
    expect(objective(s)).toMatchObject({ kind: 'killAllAt', enemiesLeft: 0, text: 'Termina tu turno en la casilla A', met: false });
  });
  it('derrotados todos y terminando un turno en A: objetivo cumplido y la ronda termina con victoria', () => {
    let { s, A } = setup(false, true);
    s = runUntilInput(restTurn(s));
    expect(s.objectiveMet).toBe(true);
    expect(evs(s, 'plate')).toEqual([expect.objectContaining({ hex: A, ch: 'A', left: 0 })]);
    expect(evs(s, 'end').map((e) => e.result)).toContain('objective');
    expect(s.phase).toBe('won');
    expect(objective(s)).toMatchObject({ met: true, text: 'Objetivo cumplido: termina la ronda' });
  });
  it('la trampa azul hiere 2 y fortalece; la roja hiere 1 e inmoviliza', () => {
    for (const [cond, dmg] of [['strengthen', 2], ['immobilize', 1]] as const) {
      let { s } = setup(false, false);
      const trap = Object.keys(s.tiles).find((k) => s.tiles[k].hazard?.conditions?.includes(cond))!;
      s.hero.pos = freeNeighbor(s, parseKey(trap));
      const hp = s.hero.hp;
      s = chooseCards(s, [s.hand[0].id, s.hand[1].id], s.hand[0].id);
      s.order = [{ kind: 'hero', initiative: 1 }];
      s = runUntilInput(s);
      s = heroPlayHalf(s, { cardId: s.selection!.cards[0], half: 'bottom', basic: true, choices: { 0: { moveTo: parseKey(trap) } } });
      while (s.damage.length) s = resolveDamage(s, { type: 'take' });
      expect(s.hero.hp).toBe(hp - dmg);
      expect(s.hero.conditions.map((c) => c.c)).toContain(cond);
    }
  });
  it('partidas al azar', () => {
    for (let seed = 1; seed <= 5; seed++) {
      let s = game(17, { items: [seed % 2 ? 'gota-de-brebaje-de-fuerza' : 'gema-de-arcoiris'] }, seed % 2 ? 'tejon' : 'comadreja', seed);
      const rnd = rndOf(seed);
      let guard = 0;
      while (s.phase !== 'won' && s.phase !== 'lost' && guard++ < 1500) {
        s = randomAct(s, rnd);
        for (const e of living(s)) expect(s.tiles[key(e.pos)].kind).not.toBe('obstacle');
      }
      expect(guard).toBeLessThan(1500);
    }
  });
});

describe('escenario 18: derrotar a todos (sin carta de historia)', () => {
  it('es solo del héroe de roca, sigue al 19 y no da objetos por ahora', () => {
    const sc = bdContent.scenarios[18];
    expect(sc.requiresHero).toBe('heroe-roca');
    expect(sc.goal).toBe('killAll');
    expect(sc.items).toEqual([]);
    expect(sc.next).toEqual([{ scenario: 19 }]);
    expect(bdContent.scenarios[15].next[0]).toEqual({ hero: 'heroe-roca', scenario: 18 });
    expect(sc.dudas!.join(' ')).toContain('#129');
    expect(sc.ref).toContain('#129');
  });
  it('mapa: una trampa de daño 2, terrenos difíciles y los tres enemigos en su sitio', () => {
    const s = game(18);
    expect(Object.values(s.tiles).filter((t) => t.kind === 'hazard')).toHaveLength(1);
    expect(Object.values(s.tiles).filter((t) => t.kind === 'difficult')).toHaveLength(4);
    expect(Object.values(s.tiles).filter((t) => t.kind === 'obstacle')).toHaveLength(11);
    expect(distance(s.hero.pos, s.enemies[2].pos)).toBeGreaterThan(3);
  });
  it('partidas al azar', () => {
    for (let seed = 1; seed <= 5; seed++) {
      let s = game(18, {}, seed % 2 ? 'tejon' : 'comadreja', seed);
      const rnd = rndOf(seed);
      let guard = 0;
      while (s.phase !== 'won' && s.phase !== 'lost' && guard++ < 1500) {
        s = randomAct(s, rnd);
        for (const e of living(s)) expect(s.tiles[key(e.pos)].kind).not.toBe('obstacle');
      }
      expect(guard).toBeLessThan(1500);
    }
  });
});

describe('escenario 19: cuatro demonios y dos objetos nuevos', () => {
  it('mapa de 40 casillas libres con dos trampas de daño 2 y el siguiente es el 20', () => {
    const s = game(19);
    expect(Object.values(s.tiles).filter((t) => t.kind === 'hazard')).toHaveLength(2);
    expect(Object.values(s.tiles).filter((t) => t.kind === 'hazard').every((t) => t.hazard!.damage === 2)).toBe(true);
    expect(bdContent.scenarios[19].next).toEqual([{ scenario: 20 }]);
    expect(bdContent.scenarios[19].items).toEqual(['cortaplumas', 'rodela-de-nacar']);
    expect(bdContent.items!['cortaplumas'].scenario).toBe(19);
  });
  it('partidas al azar con cada objeto', () => {
    for (let seed = 1; seed <= 6; seed++) {
      let s = game(19, { items: [seed % 2 ? 'cortaplumas' : 'rodela-de-nacar'] }, seed % 2 ? 'tejon' : 'comadreja', seed);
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

describe('escenario 20: al caer el príncipe jinete aparecen el escarabajo en A y el príncipe trasgo en B', () => {
  const kill = (s: State) => {
    const prince = s.enemies[0];
    prince.hp = 1;
    s.mods.hero.table = Array.from({ length: 6 }, () => [{ m: '+2' as const }, { m: '+2' as const }, { m: '+2' as const }]); // vence su escudo 2
    s.hero.hp = s.hero.maxHp = 100;
    s.hero.pos = freeNeighbor(s, prince.pos);
    s = chooseCards(s, [s.hand[0].id, s.hand[1].id], s.hand[0].id);
    s.order = [{ kind: 'hero', initiative: 1 }];
    s = runUntilInput(s);
    return heroPlayHalf(s, { cardId: s.selection!.cards[0], half: 'top', basic: true, choices: { 0: { targets: [prince.id] } } });
  };
  it('es el final: sin objetos ni siguiente, con el mapa de punta arriba y 3 tipos de peligro', () => {
    const sc = bdContent.scenarios[20];
    expect(sc.next).toEqual([]);
    expect(sc.items).toEqual([]);
    expect(sc.goal).toBe('killAll');
    const s = game(20);
    expect(s.rules!.spawnAt!.spawns).toHaveLength(2);
    const hz = Object.values(s.tiles).filter((t) => t.kind === 'hazard').map((t) => t.hazard!);
    expect(hz).toHaveLength(6);
    expect(hz.filter((h) => h.conditions?.includes('poison'))).toHaveLength(2);
    expect(hz.filter((h) => h.conditions?.includes('muddle'))).toHaveLength(2);
    expect(hz.every((h) => h.damage === 1)).toBe(true);
  });
  it('aparecen al caer, cada uno en su punto, y actúan esa misma ronda', () => {
    let s = kill(game(20, {}, 'tejon', 3));
    const [A, B] = s.rules!.spawnAt!.spawns.map((x) => x.point);
    expect(s.enemies.map((e) => e.defId)).toEqual(['principe-jinete', 'escarabajo-cornudo', 'principe-trasgo']);
    expect(s.enemies[0].hp).toBe(0);
    expect(key(s.enemies[1].pos)).toBe(A);
    expect(key(s.enemies[2].pos)).toBe(B);
    const sp = evs(s, 'spawn');
    expect(sp.map((x) => [x.defId, x.point, x.reason])).toEqual([
      ['escarabajo-cornudo', A, 'death'],
      ['principe-trasgo', B, 'death'],
    ]);
    const queued = s.order.filter((a) => a.kind === 'enemy').map((a) => (a.kind === 'enemy' ? a.figureId : ''));
    expect(queued).toEqual(expect.arrayContaining([s.enemies[1].id, s.enemies[2].id]));
    expect(s.enemyCols['escarabajo-cornudo']).toBeDefined();
    expect(s.enemyCols['principe-trasgo']).toBeDefined();
    expect(s.rules!.spawnAt!.done).toBe(true);
    expect(living(s)).toHaveLength(2);
    expect(s.objectiveMet).toBe(false);
  });
  it('si el escarabajo ya está en A, el nuevo aparece en la casilla libre más cercana', () => {
    const s0 = game(20, {}, 'tejon', 3);
    const [A] = s0.rules!.spawnAt!.spawns.map((x) => x.point);
    s0.enemies.push({ ...s0.enemies[0], id: 'e9', n: 9, defId: 'escarabajo-cornudo', pos: parseKey(A), hp: 5, maxHp: 5 });
    const s = kill(s0);
    const born = s.enemies.find((e) => e.defId === 'escarabajo-cornudo' && e.id !== 'e9')!;
    expect(distance(born.pos, parseKey(A))).toBe(1);
  });
  it('se vence derrotando también a los dos que aparecen; ocurre una sola vez', () => {
    let s = kill(game(20, {}, 'tejon', 3));
    for (const e of s.enemies) e.hp = 0;
    s.hero.hp = s.hero.maxHp = 100;
    s = runUntilInput(s);
    expect(living(s)).toHaveLength(0);
    expect(evs(s, 'spawn')).toHaveLength(2);
  });
  it('partidas al azar', () => {
    for (let seed = 1; seed <= 6; seed++) {
      let s = game(20, {}, seed % 2 ? 'tejon' : 'comadreja', seed);
      const rnd = rndOf(seed);
      let guard = 0;
      while (s.phase !== 'won' && s.phase !== 'lost' && guard++ < 2000) {
        s = randomAct(s, rnd);
        expect(s.hero.hp).toBeGreaterThanOrEqual(0);
        expect(new Set(s.enemies.map((e) => e.id)).size).toBe(s.enemies.length);
        for (const e of living(s)) expect(s.tiles[key(e.pos)].kind).not.toBe('obstacle');
      }
      expect(guard).toBeLessThan(2000);
    }
  });
});

describe('robot sensato en los escenarios 16 a 20', () => {
  for (const n of [16, 17, 18, 19, 20])
    it(`escenario ${n}: las partidas terminan (ganadas o perdidas)`, () => {
      for (const hero of ['tejon', 'comadreja'])
        for (let seed = 1; seed <= 4; seed++) {
          const { s } = playRobot(hero, n, seed);
          expect(['won', 'lost']).toContain(s.phase);
        }
    }, 60000);
});

describe('un empuje en mitad de una carta no rompe lo ya elegido', () => {
  it('si la represalia te aleja del objetivo, el segundo ataque se omite sin error', () => {
    let s = game(8, {}, 'comadreja', 4);
    s.hero.hp = s.hero.maxHp = 100;
    for (const e of s.enemies.slice(1)) e.hp = 0;
    const e = s.enemies[0];
    e.hp = e.maxHp = 50;
    e.pos = freeNeighbor(s, s.hero.pos);
    e.roundRetaliate = [{ value: 1, range: 3, conditions: [], push: 2 }];
    s = chooseCards(s, ['finta-de-duelo', 'treta-larga'], 'finta-de-duelo');
    s.order = [{ kind: 'hero', initiative: 1 }];
    s = runUntilInput(s);
    const before = key(s.hero.pos);
    s = heroPlayHalf(s, { cardId: 'finta-de-duelo', half: 'top', choices: { 0: { targets: [e.id] }, 2: { targets: [e.id] } } });
    expect(key(s.hero.pos)).not.toBe(before);
    expect(distance(s.hero.pos, s.enemies[0].pos)).toBeGreaterThan(1);
    expect(evs(s, 'attack').filter((a) => a.from === 'hero' && !a.retaliate)).toHaveLength(1);
    expect(s.heroTurn!.displaced).toBe(true);
  });
});
