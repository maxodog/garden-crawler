import { describe, expect, it } from 'vitest';
import { distance, key, neighbors, parseKey } from '../engine/hex';
import { bdContent } from './content';
import { legalActions, targetsFor } from './api';
import {
  attackItems,
  answerItemAsk,
  chooseCards,
  chooseLongRest,
  consumeCandidates,
  createGame,
  heroLongRest,
  heroPlayHalf,
  infusions,
  itemRangeBonus,
  living,
  resolveDamage,
  skipRest,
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
/** Deja al héroe jugando su turno con las dos primeras cartas, sin más actores. */
const heroTurn = (s: State) => {
  s = chooseCards(s, [s.hand[0].id, s.hand[1].id], s.hand[0].id);
  s.order = [{ kind: 'hero', initiative: 1 }];
  return runUntilInput(s);
};
const E = (s: State, id: string) => s.enemies.find((e) => e.id === id)!;
const freeNeighbor = (s: State, h: { q: number; r: number }) => neighbors(h).find((n) => (s.tiles[key(n)]?.kind === 'floor' || s.tiles[key(n)]?.kind === 'difficult') && !living(s).some((e) => key(e.pos) === key(n)))!;

describe('escenarios 11 a 15: preparación', () => {
  it('niveles, enemigos y objetivo', () => {
    const exp: Record<number, [number, string[]]> = {
      11: [3, ['ciempies-ponzonoso', 'ciempies-ponzonoso', 'ciempies-ponzonoso', 'rata-de-desague']],
      12: [3, ['mariposa-acida', 'mariposa-acida', 'rata-de-desague', 'rata-de-desague']],
      13: [4, ['rata-mosquera', 'rata-mosquera', 'mariposa-acida']],
      14: [4, ['peluche-panzon']],
      15: [4, ['trasgo-de-barro', 'trasgo-de-brasa', 'trasgo-de-escarcha']],
    };
    for (const [n, [lvl, en]] of Object.entries(exp)) {
      const s = game(Number(n));
      expect(s.scenario.level).toBe(lvl);
      expect(s.enemies.map((e) => e.defId)).toEqual(en);
    }
    expect(bdContent.scenarios[15].goal).toBe('ringBell');
    expect([11, 12, 13, 14, 15].map((n) => bdContent.scenarios[n].layout)).toEqual(['pointy', 'pointy', 'flat', 'flat', 'flat']);
  });
  it('bifurcaciones: el 10 va al 12 solo para el inventor; el 12 es solo suyo; el 14 y el 15 bifurcan', () => {
    const sc = bdContent.scenarios;
    expect(sc[10].next).toEqual([{ hero: 'heroe-inventor', scenario: 12 }, { scenario: 11 }]);
    expect(sc[11].next).toEqual([{ scenario: 13 }]);
    expect(sc[12].requiresHero).toBe('heroe-inventor');
    expect(sc[12].next).toEqual([{ scenario: 13 }]);
    expect(sc[14].next[0]).toEqual({ hero: 'heroe-hechicero', scenario: 16 });
    expect(sc[14].next.at(-1)).toEqual({ scenario: 15 });
    expect(sc[15].next[0]).toEqual({ hero: 'heroe-roca', scenario: 18 });
    expect(sc[15].next.at(-1)).toEqual({ scenario: 17 });
  });
});

describe('escenario 11: empiezas con un elemento comodín', () => {
  it('el comodín sirve para cualquier elemento, se gasta una vez y no se renueva', () => {
    let s = game(11);
    expect(evs(s, 'element').some((e) => e.op === 'infuse' && e.source === 'rule' && e.wild)).toBe(true);
    const inf = infusions(s).find((i) => i.key === 'r:0')!;
    expect(inf.elements).toHaveLength(6);
    for (const el of ['fire', 'ice', 'air', 'earth', 'light', 'dark'] as const) expect(consumeCandidates(s, [el]).map((i) => i.key)).toContain('r:0');
    s.consumed.push('r:0');
    s.hero.hp = s.hero.maxHp = 500;
    s.enemies.forEach((e) => (e.hp = 0));
    s.enemies.push({ ...s.enemies[0], id: 'e9', n: 9, hp: 500, maxHp: 500 });
    const rnd = rndOf(3);
    let guard = 0;
    while (s.round < 2 && guard++ < 300) s = randomAct(s, rnd);
    expect(s.consumed).toContain('r:0');
  });
});

describe('escenario 12: trampas de daño 2', () => {
  it('pisar una trampa quita 2 y no pone estado', () => {
    let s = game(12);
    const trap = Object.keys(s.tiles).find((k) => s.tiles[k].kind === 'hazard')!;
    expect(s.tiles[trap].hazard).toEqual({ damage: 2 });
    s.hero.pos = freeNeighbor(s, parseKey(trap));
    s.hero.hp = s.hero.maxHp = 40;
    s = heroTurn(s);
    s = heroPlayHalf(s, { cardId: s.inPlay[0].id, half: 'bottom', basic: true, choices: { 0: { moveTo: parseKey(trap) } } });
    while (s.damage.length) s = resolveDamage(s, { type: 'take' });
    expect(s.hero.hp).toBe(38);
    expect(s.hero.conditions).toHaveLength(0);
  });
});

describe('escenario 13: apariciones al caer una rata mosquera', () => {
  const kill = (s: State, id: string) => {
    s.hero.hp = s.hero.maxHp = 200;
    const e = s.enemies.find((x) => x.id === id)!;
    e.hp = 1;
    s.hero.pos = freeNeighbor(s, e.pos);
    s = heroTurn(s);
    s = heroPlayHalf(s, { cardId: s.inPlay[0].id, half: 'top', basic: true, choices: { 0: { targets: [id] } } });
    return s;
  };
  it('queda una aparición pendiente y la mariposa llega en A al empezar la ronda siguiente, luego en B', () => {
    let s = game(13);
    expect(s.rules!.spawnDeath!.points).toHaveLength(2);
    const [A, B] = s.rules!.spawnDeath!.points;
    s = kill(s, 'e1');
    expect(E(s, 'e1').hp).toBe(0);
    expect(s.rules!.spawnDeath!.queue).toBe(1);
    expect(s.enemies).toHaveLength(3); // aún no aparece
    // Al empezar la ronda siguiente aparece la primera en A.
    E(s, 'e2').hp = 1; // la otra rata, para la segunda aparición
    const rnd = rndOf(11);
    let guard = 0;
    while (s.round < 2 && guard++ < 300) s = randomAct(s, rnd);
    expect(s.round).toBe(2);
    const sp = evs(s, 'spawn');
    expect(sp).toHaveLength(1);
    expect(sp[0].point).toBe(A);
    expect(sp[0].defId).toBe('mariposa-acida');
    expect(sp[0].reason).toBe('death');
    expect(distance(sp[0].pos, parseKey(A))).toBeLessThanOrEqual(1);
    expect(s.rules!.spawnDeath!.queue).toBe(0);
    // La siguiente va a B.
    E(s, 'e2').hp = 0;
    s.rules!.spawnDeath!.queue = 1;
    s = { ...s, fx: [] };
    s.hero.hp = 500;
    const before = s.enemies.length;
    guard = 0;
    while (s.round < 3 && guard++ < 300) s = randomAct(s, rnd);
    expect(evs(s, 'spawn').some((e) => e.point === B)).toBe(true);
    expect(s.enemies.length).toBeGreaterThan(before);
  });
  it('si cae una mariposa no aparece nada', () => {
    let s = game(13);
    s = kill(s, 'e3');
    expect(s.rules!.spawnDeath!.queue).toBe(0);
  });
});

describe('escenario 14: el peluche andrajoso reemplaza al panzón', () => {
  it('aparece en la misma casilla, actúa en esa ronda y el objetivo no se cumple hasta vencerlo', () => {
    let s = game(14);
    s.hero.hp = s.hero.maxHp = 200;
    s.defs.enemies['peluche-panzon'] = { ...s.defs.enemies['peluche-panzon'], shield: 0 };
    s.enemies[0].hp = 1;
    const at = key(s.enemies[0].pos);
    s.hero.pos = freeNeighbor(s, s.enemies[0].pos);
    s = heroTurn(s);
    s = heroPlayHalf(s, { cardId: s.inPlay[0].id, half: 'top', basic: true, choices: { 0: { targets: ['e1'] } } });
    const nuevo = s.enemies.find((x) => x.defId === 'peluche-andrajoso')!;
    expect(nuevo).toBeDefined();
    expect(key(nuevo.pos)).toBe(at);
    expect(nuevo.hp).toBe(nuevo.maxHp);
    expect(evs(s, 'spawn')[0]).toMatchObject({ defId: 'peluche-andrajoso', reason: 'death' });
    expect(s.objectiveMet).toBe(false);
    expect(s.order.some((a) => a.kind === 'enemy' && a.figureId === nuevo.id)).toBe(true);
    // El resto del turno: termina el del héroe y el nuevo actúa antes de acabar la ronda.
    s.fx = [];
    const rnd = rndOf(2);
    let guard = 0;
    let acted = false;
    while (s.round < 2 && s.phase !== 'lost' && guard++ < 300) {
      s = randomAct(s, rnd);
      if (evs(s, 'turn').some((t) => t.actor === nuevo.id)) acted = true;
    }
    expect(acted).toBe(true);
  });
  it('matar al andrajoso (el último) cumple el objetivo', () => {
    let s = game(14);
    s.hero.hp = s.hero.maxHp = 200;
    s.enemies[0].hp = 0;
    s.defs.enemies['peluche-andrajoso'] = { ...bdContent.enemies['peluche-andrajoso'], shield: 0 };
    s.enemies.push({ ...s.enemies[0], id: 'e2', n: 2, defId: 'peluche-andrajoso', hp: 1, maxHp: 16 });
    s.defs.enemies['peluche-andrajoso'] = bdContent.enemies['peluche-andrajoso'];
    s.hero.pos = freeNeighbor(s, s.enemies[1].pos);
    s = heroTurn(s);
    s = heroPlayHalf(s, { cardId: s.inPlay[0].id, half: 'top', basic: true, choices: { 0: { targets: ['e2'] } } });
    expect(s.objectiveMet).toBe(true);
  });
  it('las trampas de herida y de veneno solo ponen el estado', () => {
    const s = game(14);
    const hz = Object.values(s.tiles).filter((t) => t.kind === 'hazard').map((t) => t.hazard!);
    expect(hz).toContainEqual({ damage: 0, conditions: ['wound'] });
    expect(hz).toContainEqual({ damage: 0, conditions: ['poison'] });
    expect(hz).toContainEqual({ damage: 2 });
  });
});

describe('escenario 15: campana y cartas en lado B', () => {
  it('todas las cartas empiezan por su lado B', () => {
    const s = game(15);
    expect(s.hand.every((c) => c.side === 'B')).toBe(true);
    expect(s.hand).toHaveLength(4);
  });
  it('la campana es un obstáculo; se puede elegir como blanco a alcance y la ve la API', () => {
    let s = game(15);
    const bell = s.rules!.bell!;
    expect(s.tiles[bell.key].kind).toBe('obstacle');
    s.hero.pos = freeNeighbor(s, parseKey(bell.key));
    s = heroTurn(s);
    const eff = { type: 'attack', value: 2 } as const;
    expect(targetsFor(s, eff)).toContain('bell');
    expect(legalActions(s).length).toBeGreaterThan(0);
    s.hero.pos = parseKey(Object.keys(s.tiles).find((k) => distance(parseKey(k), parseKey(bell.key)) === 4 && s.tiles[k].kind === 'floor')!);
    expect(targetsFor(s, eff)).not.toContain('bell');
    expect(() => heroPlayHalf(s, { cardId: s.inPlay[0].id, half: 'top', basic: true, choices: { 0: { targets: ['bell'] } } })).toThrow();
  });
  it('dos ataques a la campana (sin daño ni dado) fijan la ronda y hay que sobrevivir 5 más', () => {
    let s = game(15);
    s.hero.hp = s.hero.maxHp = 500;
    const bell0 = s.rules!.bell!;
    s.hero.pos = freeNeighbor(s, parseKey(bell0.key));
    s = heroTurn(s);
    const hp = s.enemies.map((e) => e.hp);
    const cards = s.inPlay.map((c) => c.id);
    s = heroPlayHalf(s, { cardId: cards[0], half: 'top', basic: true, choices: { 0: { targets: ['bell'] } } });
    expect(s.rules!.bell!.hits).toBe(1);
    expect(evs(s, 'bell').at(-1)).toMatchObject({ op: 'hit', hits: 1, need: 2 });
    expect(evs(s, 'mod')).toHaveLength(0);
    expect(s.enemies.map((e) => e.hp)).toEqual(hp);
    s = heroPlayHalf(s, { cardId: cards[1], half: 'bottom', basic: true, choices: {} }); // fin del turno
    expect(s.rules!.bell!.hits).toBe(1);
    // Segundo ataque en la ronda siguiente
    s.enemies.forEach((e) => (e.hp = 0));
    let guard = 0;
    const rnd = rndOf(4);
    while (s.round < 2 && guard++ < 300) s = randomAct(s, rnd);
    s.hero.hp = s.hero.maxHp = 500;
    s.hero.pos = freeNeighbor(s, parseKey(bell0.key));
    s = heroTurn(s);
    s = heroPlayHalf(s, { cardId: s.inPlay[0].id, half: 'top', basic: true, choices: { 0: { targets: ['bell'] } } });
    expect(s.rules!.bell!.hits).toBe(2);
    expect(s.rules!.bell!.hitRound).toBe(2);
    expect(s.objectiveMet).toBe(false);
    // Hay que sobrevivir las rondas 3 a 7.
    s.order = [];
    guard = 0;
    const seen: number[] = [];
    while (s.phase !== 'won' && s.phase !== 'lost' && guard++ < 3000) {
      // Descansa cada ronda (sin enemigos); se devuelven las cartas para no agotarse.
      s.hand = [...s.hand, ...s.discard, ...s.lost.splice(0)];
      s.discard = [];
      s = s.phase === 'endRound' ? skipRest(s) : s.phase === 'select' ? restTurn(s) : randomAct(s, rnd);
      for (const e of evs(s, 'bell')) if (e.op === 'survive' && !seen.includes(e.left!)) seen.push(e.left!);
    }
    expect(s.phase).toBe('won');
    expect(s.round).toBe(7);
    expect(seen).toEqual([4, 3, 2, 1, 0]);
  });
  it('matar a todos los enemigos no cumple el objetivo', () => {
    let s = game(15);
    s.enemies.forEach((e) => (e.hp = 0));
    s = restTurn(s);
    expect(s.objectiveMet).toBe(false);
  });
});

describe('objetos nuevos (11 a 15)', () => {
  const withItem = (n: number, items: string[], hero = 'comadreja') => game(n, { items }, hero);
  const hit = (s: State, id: string, items: string[] = [], half: 'top' | 'bottom' = 'top') =>
    heroPlayHalf(s, { cardId: s.inPlay[0].id, half, basic: true, choices: { 0: { targets: [id], items } } });
  it('agujas de coser suman Perforar 1 contra un escudo', () => {
    let s = withItem(11, ['agujas-de-coser'], 'tejon');
    s.hero.hp = s.hero.maxHp = 100;
    const e = s.enemies[0];
    e.hp = e.maxHp = 50;
    e.roundShield = 2;
    s.hero.pos = freeNeighbor(s, e.pos);
    s = heroTurn(s);
    expect(attackItems(s, { type: 'attack', value: 2 })).toEqual(['agujas-de-coser']);
    s = hit(s, e.id, ['agujas-de-coser']);
    expect(50 - E(s, e.id).hp).toBe(1); // ataque 2 − escudo (2 − perforar 1)
    expect(s.items![0].status).toBe('spent');
  });
  it('pizca de polvo ruinoso aturde y envenena, y se pierde', () => {
    let s = withItem(11, ['pizca-de-polvo-ruinoso'], 'tejon');
    s.hero.hp = s.hero.maxHp = 100;
    const e = s.enemies[0];
    s.hero.pos = freeNeighbor(s, e.pos);
    s = heroTurn(s);
    s = hit(s, e.id, ['pizca-de-polvo-ruinoso']);
    expect(E(s, e.id).conditions.map((c) => c.c).sort()).toEqual(['muddle', 'poison']);
    expect(s.items![0].status).toBe('lost');
  });
  it('escudo de moneda (2) y escudo de naipe (4) son escudos contra un ataque enemigo', () => {
    expect(bdContent.items!['escudo-de-moneda']).toMatchObject({ slot: 'hand', when: 'enemyAttack', effects: [{ type: 'shield', value: 2 }] });
    expect(bdContent.items!['escudo-de-naipe']).toMatchObject({ slot: 'twoHands', when: 'enemyAttack', effects: [{ type: 'shield', value: 4 }] });
    let s = game(15, { items: ['escudo-de-naipe'] }, 'tejon');
    s.hero.hp = s.hero.maxHp = 100;
    s.hand = [];
    const e = s.enemies[0];
    s.enemies = [e];
    e.pos = freeNeighbor(s, s.hero.pos);
    s.phase = 'turns';
    s.enemyCols = { [e.defId]: 0 };
    s.order = [{ kind: 'enemy', figureId: e.id, initiative: 10 }];
    s.orderIndex = 0;
    s.current = null;
    s = runUntilInput(s);
    expect(s.itemAsk?.ids).toEqual(['escudo-de-naipe']);
    s = answerItemAsk(s, ['escudo-de-naipe']);
    expect(s.attackShield === 0 || s.attackShield === undefined).toBe(true); // ya se aplicó al ataque
    expect(s.hero.hp).toBe(100);
  });
  it('lápiz afilado: el ataque cuerpo a cuerpo golpea también a los enemigos en línea detrás del objetivo', () => {
    let s = withItem(12, ['lapiz-afilado'], 'tejon');
    s.hero.hp = s.hero.maxHp = 100;
    const h = s.hero.pos;
    const line = [1, 2, 3].map((k) => ({ q: h.q + k, r: h.r }));
    for (const l of line) s.tiles[key(l)] = { kind: 'floor' };
    s.enemies.forEach((f, i) => {
      f.pos = i < 3 ? line[i] : { q: 99, r: 99 };
      if (i >= 3) f.hp = 0;
      else f.hp = f.maxHp = 50;
    });
    s = heroTurn(s);
    expect(attackItems(s, { type: 'attack', value: 2 })).toEqual(['lapiz-afilado']);
    expect(attackItems(s, { type: 'attack', value: 2, range: 3 })).toEqual([]);
    expect(attackItems(s, { type: 'attack', value: 2, targets: 2 })).toEqual([]);
    s = hit(s, 'e1', ['lapiz-afilado']);
    for (const id of ['e1', 'e2', 'e3']) expect(50 - E(s, id).hp, id).toBe(2);
    expect(s.items![0].status).toBe('spent');
  });
  it('lápiz afilado sin enemigos en línea golpea solo al objetivo', () => {
    let s = withItem(12, ['lapiz-afilado'], 'tejon');
    s.hero.hp = s.hero.maxHp = 100;
    for (const f of s.enemies) f.hp = f.maxHp = 50;
    const e = s.enemies[0];
    s.hero.pos = freeNeighbor(s, e.pos);
    s = heroTurn(s);
    const others = s.enemies.slice(1).map((f) => f.hp);
    s = hit(s, e.id, ['lapiz-afilado']);
    expect(50 - E(s, e.id).hp).toBe(2);
    expect(s.enemies.slice(1).map((f) => f.hp)).toEqual(others);
  });
  it('espadín encogido solo en cuerpo a cuerpo (+1); arco encogido solo a distancia (+1 y Perforar 1)', () => {
    const a = withItem(13, ['espadin-encogido'], 'tejon');
    expect(attackItems(a, { type: 'attack', value: 2 })).toEqual(['espadin-encogido']);
    expect(attackItems(a, { type: 'attack', value: 2, range: 3 })).toEqual([]);
    const b = withItem(13, ['arco-encogido'], 'tejon');
    expect(attackItems(b, { type: 'attack', value: 2 })).toEqual([]);
    expect(attackItems(b, { type: 'attack', value: 2, range: 3 })).toEqual(['arco-encogido']);
    expect(bdContent.items!['arco-encogido'].effects).toEqual([{ type: 'attack', value: 1, pierce: 1 }]);
    let s = a;
    s.hero.hp = s.hero.maxHp = 100;
    const e = s.enemies[0];
    e.hp = e.maxHp = 50;
    s.hero.pos = freeNeighbor(s, e.pos);
    s = heroTurn(s);
    s = hit(s, e.id, ['espadin-encogido']);
    expect(50 - E(s, e.id).hp).toBe(3);
  });
  it('esquirla de vidrio hiere al objetivo en cuerpo a cuerpo', () => {
    let s = withItem(15, ['esquirla-de-vidrio'], 'tejon');
    s.hero.hp = s.hero.maxHp = 100;
    const e = s.enemies[0];
    s.hero.pos = freeNeighbor(s, e.pos);
    s = heroTurn(s);
    s = hit(s, e.id, ['esquirla-de-vidrio']);
    expect(E(s, e.id).conditions.map((c) => c.c)).toContain('wound');
  });
  it('canica de la suerte: un modificador negativo cuenta como +0', () => {
    const NEG: ModTable = Array.from({ length: 6 }, () => [{ m: '-2' }, { m: '-2' }, { m: '-2' }]);
    const play = (items: string[]) => {
      let s = game(11, { items }, 'tejon');
      s.mods.hero.table = NEG;
      s.hero.hp = s.hero.maxHp = 100;
      const e = s.enemies[0];
      e.hp = e.maxHp = 50;
      s.hero.pos = freeNeighbor(s, e.pos);
      s = heroTurn(s);
      s = hit(s, e.id, items);
      return { s, loss: 50 - E(s, e.id).hp };
    };
    expect(play([]).loss).toBe(0);
    const w = play(['canica-de-la-suerte']);
    expect(w.loss).toBe(2);
    expect(evs(w.s, 'mod')[0].asZero).toBe(true);
    expect(w.s.items![0].status).toBe('spent');
  });
  it('ortiga de brasa: tras el ataque de un enemigo, gastar fuego o tierra lo hiere; sin elemento no pregunta', () => {
    const run = (withEl: boolean) => {
      let s = game(12, { items: ['ortiga-de-brasa'] }, 'tejon');
      s.hero.hp = s.hero.maxHp = 100;
      s.hand = [];
      s.createdElements = withEl ? 1 : 0;
      const e = s.enemies.find((x) => x.defId === 'rata-de-desague')!;
      s.enemies = [e];
      e.pos = freeNeighbor(s, s.hero.pos);
      s.phase = 'turns';
      s.enemyCols = { 'rata-de-desague': 1 };
      s.order = [{ kind: 'enemy', figureId: e.id, initiative: 10 }];
      s.orderIndex = 0;
      s.current = null;
      s.fx = [];
      s = runUntilInput(s);
      while (s.damage.length) s = resolveDamage(s, { type: 'take' });
      return s;
    };
    let a = run(true);
    expect(a.itemAsk?.when).toBe('afterEnemyAttack');
    expect(a.itemAsk?.ids).toEqual(['ortiga-de-brasa']);
    a = answerItemAsk(a, ['ortiga-de-brasa']);
    expect(a.enemies[0].conditions.map((c) => c.c)).toContain('wound');
    expect(a.items![0].status).toBe('ready'); // pasiva
    expect(a.itemAsk).toBeNull();
    expect(evs(a, 'element').some((e) => e.op === 'consume' && e.source === 'item')).toBe(true);
    // Rechazar: no hay herida y el elemento sigue.
    let c = run(true);
    c = answerItemAsk(c, []);
    expect(c.enemies[0].conditions.map((x) => x.c)).not.toContain('wound');
    const b = run(false);
    expect(b.itemAsk).toBeNull();
    expect(b.enemies[0].conditions.map((x) => x.c)).not.toContain('wound');
  });
});

describe('flechas de plumilla: +1 de alcance al gastar fuego o aire', () => {
  const setup = (spendFirst: boolean) => {
    let s = game(11, { items: ['flechas-de-plumilla'] }, 'comadreja');
    s.hero.hp = s.hero.maxHp = 100;
    if (spendFirst) s.consumed.push('r:0'); // el comodín de inicio ya se gastó
    const e = s.enemies[0];
    e.hp = e.maxHp = 50;
    for (const f of s.enemies.slice(1)) f.hp = 0;
    const far = Object.keys(s.tiles).find((k) => s.tiles[k].kind === 'floor' && distance(parseKey(k), s.hero.pos) === 4)!;
    e.pos = parseKey(far);
    s = chooseCards(s, ['cepo-de-ramitas', s.hand.find((c) => c.id !== 'cepo-de-ramitas')!.id], 'cepo-de-ramitas');
    s.order = [{ kind: 'hero', initiative: 1 }];
    return runUntilInput(s);
  };
  it('con un elemento a mano alcanza a 4 casillas (alcance 3 + 1), gasta el elemento y perfora 1', () => {
    let s = setup(false);
    const eff = { type: 'attack', value: 2, range: 3 } as const;
    expect(itemRangeBonus(s, ['flechas-de-plumilla'])).toBe(1);
    expect(targetsFor(s, eff)).toEqual([]);
    expect(targetsFor(s, eff, ['flechas-de-plumilla'])).toEqual(['e1']);
    s = heroPlayHalf(s, { cardId: 'cepo-de-ramitas', half: 'top', choices: { 0: { targets: ['e1'], items: ['flechas-de-plumilla'] } } });
    expect(E(s, 'e1').hp).toBeLessThan(50);
    expect(evs(s, 'element').some((x) => x.op === 'consume' && x.source === 'item')).toBe(true);
  });
  it('sin elemento no hay alcance extra', () => {
    const s = setup(true);
    s.consumed = infusions(s).map((i) => i.key); // no queda ningún elemento
    expect(itemRangeBonus(s, ['flechas-de-plumilla'])).toBe(0);
    expect(() => heroPlayHalf(s, { cardId: 'cepo-de-ramitas', half: 'top', choices: { 0: { targets: ['e1'], items: ['flechas-de-plumilla'] } } })).toThrow();
  });
});

describe('represalia de enemigo con empuje', () => {
  it('después del daño de la represalia, el atacante es empujado', () => {
    let s = game(11, {}, 'tejon');
    s.hero.hp = s.hero.maxHp = 100;
    const e = s.enemies[0];
    s.defs.enemies[e.defId] = { ...s.defs.enemies[e.defId], retaliate: { value: 1, push: 2 } };
    e.hp = e.maxHp = 50;
    s.hero.pos = freeNeighbor(s, e.pos);
    s = heroTurn(s);
    s = heroPlayHalf(s, { cardId: s.inPlay[0].id, half: 'top', basic: true, choices: { 0: { targets: [e.id] } } });
    while (s.damage.length) s = resolveDamage(s, { type: 'take' });
    expect(s.hero.hp).toBe(99);
    const moves = evs(s, 'move').filter((m) => m.id === 'hero' && m.forced);
    expect(moves.length).toBeGreaterThanOrEqual(1);
    expect(distance(s.hero.pos, E(s, e.id).pos)).toBeGreaterThan(1);
  });
});

describe('partidas al azar en 11 a 15', () => {
  const ITEMS: Record<number, string[]> = {
    11: ['agujas-de-coser', 'escudo-de-moneda'],
    12: ['lapiz-afilado'],
    13: ['arco-encogido'],
    14: ['canica-de-la-suerte', 'pizca-de-polvo-ruinoso'],
    15: ['esquirla-de-vidrio', 'ortiga-de-brasa'],
  };
  it('terminan o siguen sin romper reglas (vida, enemigos vivos, ids únicos)', () => {
    for (const n of [11, 12, 13, 14, 15])
      for (let seed = 1; seed <= 5; seed++) {
        const hero = seed % 2 ? 'tejon' : 'comadreja';
        let s = game(n, { items: ITEMS[n] }, hero, seed);
        const rnd = rndOf(seed);
        let guard = 0;
        while (s.phase !== 'won' && s.phase !== 'lost' && guard++ < 1500) {
          s = randomAct(s, rnd);
          expect(s.hero.hp).toBeGreaterThanOrEqual(0);
          expect(new Set(s.enemies.map((e) => e.id)).size).toBe(s.enemies.length);
          for (const e of living(s)) expect(s.tiles[key(e.pos)].kind).not.toBe('obstacle');
        }
        expect(guard).toBeLessThan(1500);
      }
  });
});
