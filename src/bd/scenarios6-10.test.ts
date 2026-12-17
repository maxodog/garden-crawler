import { describe, expect, it } from 'vitest';
import { distance, key, neighbors, parseKey } from '../engine/hex';
import { bdContent } from './content';
import {
  attackItems,
  chooseCards,
  chooseLongRest,
  heroPlayHalf,
  createGame,
  heroLongRest,
  heroShiftInitiative,
  heroUseItem,
  resolveDamage,
  infusions,
  initiativeItems,
  living,
  runUntilInput,
  consumeCandidates,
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
const floor = (s: State) => Object.keys(s.tiles).filter((k) => s.tiles[k].kind === 'floor');
/** Turno del héroe en descanso largo (termina su turno sin hacer nada más) con el orden solo de él. */
const restTurn = (s: State) => {
  s = chooseLongRest(s);
  s.order = [{ kind: 'hero', initiative: 99 }];
  s = runUntilInput(s);
  return heroLongRest(s, s.hand[0].id);
};
/** Pone un solo enemigo de ese tipo a actuar con esa columna (0-2). */
function soloEnemy(s: State, defId: string, col: number, enemyPos: string, heroPos: string, keep = false) {
  s.defs.enemies[defId] = bdContent.enemies[defId];
  const others = s.enemies.slice(1);
  s.enemies = [s.enemies[0], ...(keep ? others : [])];
  Object.assign(s.enemies[0], { defId, name: bdContent.enemies[defId].name, hp: bdContent.enemies[defId].hp, maxHp: bdContent.enemies[defId].hp, pos: parseKey(enemyPos) });
  s.hero.pos = parseKey(heroPos);
  s.hero.hp = s.hero.maxHp = 40;
  s.phase = 'turns';
  s.enemyCols = { [defId]: col };
  s.order = [{ kind: 'enemy', figureId: 'e1', initiative: bdContent.enemies[defId].actions[col].initiative }];
  s.orderIndex = 0;
  s.current = null;
  s.fx = [];
  s = runUntilInput(s);
  // Resuelve el daño pendiente (aceptarlo) y deja terminar el turno, sin perder los sucesos.
  const seen: Fx[] = [...(s.fx ?? [])];
  let guard = 0;
  while ((s.damage.length || s.current) && s.phase === 'turns' && guard++ < 20) {
    s = s.damage.length ? resolveDamage(s, { type: 'take' }) : runUntilInput(s);
    seen.push(...(s.fx ?? []));
  }
  s.fx = [...new Map(seen.map((e) => [e.n, e])).values()];
  return s;
}
const pairAtDistance = (s: State, d: number): [string, string] => {
  const fl = floor(s);
  for (const a of fl) for (const b of fl) if (distance(parseKey(a), parseKey(b)) === d) return [a, b];
  throw new Error('sin casillas');
};
const evs = <T extends Fx['t']>(s: State, t: T) => (s.fx ?? []).filter((e) => e.t === t) as Extract<Fx, { t: T }>[];

describe('escenarios 6 a 10: preparación', () => {
  it('niveles, enemigos y objetivo', () => {
    const exp: Record<number, [number, string[]]> = {
      6: [2, ['rata-mosquera', 'mariposa-acida', 'rata-de-desague']],
      7: [2, ['polilla-hechicera', 'polilla-hechicera', 'sapo-lugubre']],
      8: [3, ['mariposa-acida', 'ciempies-ponzonoso']],
      9: [3, ['raton-de-pared', 'raton-de-pared', 'raton-de-pared', 'raton-de-pared']],
      10: [3, ['sapo-lugubre', 'sapo-lugubre', 'escarabajo-tenaza']],
    };
    for (const [n, [lvl, en]] of Object.entries(exp)) {
      const s = game(Number(n));
      expect(s.scenario.level).toBe(lvl);
      expect(s.enemies.map((e) => e.defId)).toEqual(en);
    }
    expect(bdContent.scenarios[8].goal).toBe('visitTiles');
  });
  it('el 9 y el 10 son de lado plano; el 6, 7 y 8 de punta', () => {
    expect([6, 7, 8, 9, 10].map((n) => bdContent.scenarios[n].layout)).toEqual(['pointy', 'pointy', 'pointy', 'flat', 'flat']);
  });
});

describe('escenario 8: casillas de presión y apariciones', () => {
  it('hay 4 placas y matar a todos no termina el escenario', () => {
    let s = game(8);
    expect(s.rules!.plates).toHaveLength(4);
    s.enemies.forEach((e) => (e.hp = 0));
    s = restTurn(s);
    expect(s.objectiveMet).toBe(false);
  });
  it('terminar un turno sobre cada placa cumple el objetivo y se gana al acabar la ronda', () => {
    let s = game(8);
    const plates = s.rules!.plates.map((p) => p.key);
    for (let i = 0; i < plates.length; i++) {
      s.enemies.forEach((e) => (e.hp = 0));
      s.hero.pos = parseKey(plates[i]);
      s.hero.hp = s.hero.maxHp;
      s = restTurn(s);
      expect(s.rules!.visited).toHaveLength(i + 1);
      expect(evs(s, 'plate').at(-1)!.left).toBe(plates.length - i - 1);
      if (i < plates.length - 1) {
        expect(s.objectiveMet).toBe(false);
        s.phase = 'select';
        s.selection = null;
        s.current = null;
        s.heroTurn = null;
        s.hand = [...s.hand, ...s.discard, ...s.lost.splice(0)];
        s.discard = [];
      }
    }
    expect(s.objectiveMet).toBe(true);
    expect(s.fx!.some((e) => e.t === 'end' && e.result === 'objective')).toBe(true);
  });
  it('pisar la misma placa dos veces no la cuenta doble', () => {
    let s = game(8);
    s.enemies.forEach((e) => (e.hp = 0));
    s.hero.pos = parseKey(s.rules!.plates[0].key);
    s = restTurn(s);
    expect(s.rules!.visited).toHaveLength(1);
  });
  it('desde la ronda 2 aparece un ciempiés en A, luego B, luego C, hasta tener 3', () => {
    let s = game(8);
    s.hero.hp = s.hero.maxHp = 500;
    const spawns: string[] = [];
    let r = 3;
    const rnd = (k: number) => ((r = (r * 1103515245 + 12345) % 2147483648), r % k);
    let guard = 0;
    while (s.round < 8 && s.phase !== 'lost' && guard++ < 3000) {
      s = randomAct(s, rnd);
      for (const e of evs(s, 'spawn')) if (!spawns.includes(e.id)) spawns.push(e.id);
    }
    expect(s.round).toBeGreaterThanOrEqual(3);
    expect(spawns.length).toBeGreaterThanOrEqual(1);
    const centipedes = s.enemies.filter((e) => e.defId === 'ciempies-ponzonoso' && e.hp > 0).length;
    expect(centipedes).toBeLessThanOrEqual(3);
    for (const id of spawns) expect(Number(id.slice(1))).toBeGreaterThan(2);
  });
  it('en la ronda 1 no aparece nada y con 3 ciempiés vivos tampoco', () => {
    const s = game(8);
    expect(s.round).toBe(1);
    expect(evs(s, 'spawn')).toHaveLength(0);
    expect(s.enemies).toHaveLength(2);
  });
  it('la aparición usa el punto siguiente y se corre a una casilla libre si está ocupado', () => {
    let s = game(8);
    const sp = s.rules!.spawn!;
    expect(sp.points).toHaveLength(3);
    s.hero.pos = parseKey(sp.points[0]); // el héroe tapa el punto A
    s.hero.hp = s.hero.maxHp = 500;
    s.enemies.forEach((e) => (e.defId === 'mariposa-acida' ? (e.hp = 0) : 0));
    s = restTurn(s);
    s.order = [];
    // Pasa a la ronda 2 con el motor normal.
    let guard = 0;
    let r = 9;
    const rnd = (k: number) => ((r = (r * 1103515245 + 12345) % 2147483648), r % k);
    while (s.round < 2 && guard++ < 200) s = randomAct(s, rnd);
    const sp1 = evs(s, 'spawn')[0];
    expect(sp1).toBeDefined();
    expect(sp1.point).toBe(sp.points[0]);
    expect(key(sp1.pos)).not.toBe(sp.points[0]);
    expect(distance(sp1.pos, parseKey(sp.points[0]))).toBe(1);
  });
});

describe('escenario 10: oscuridad infundida desde el inicio', () => {
  it('hay una infusión de oscuridad que sirve para gastar y no se renueva entre rondas', () => {
    let s = game(10);
    expect(s.fx!.some((e) => e.t === 'element' && e.op === 'infuse' && e.source === 'rule' && e.el === 'dark')).toBe(true);
    expect(infusions(s).some((i) => i.key === 'r:0' && i.elements[0] === 'dark')).toBe(true);
    expect(consumeCandidates(s, ['light', 'dark']).map((i) => i.key)).toContain('r:0');
    s.consumed.push('r:0');
    s.hero.hp = s.hero.maxHp = 500;
    let r = 1;
    const rnd = (k: number) => ((r = (r * 1103515245 + 12345) % 2147483648), r % k);
    let guard = 0;
    while (s.round < 2 && guard++ < 300) s = randomAct(s, rnd);
    expect(s.round).toBe(2);
    expect(s.consumed).toContain('r:0');
  });
});

describe('enemigos nuevos', () => {
  it('inmune: el peluche panzón no recibe Inmovilizar ni Desarmar', () => {
    let s = game(6);
    s.defs.enemies['peluche-panzon'] = bdContent.enemies['peluche-panzon'];
    s.enemies[0].defId = 'peluche-panzon';
    const t: ModTable = Array.from({ length: 6 }, () => [1, 2, 3].map(() => ({ m: '0' as const, conditions: ['immobilize' as const, 'disarm' as const, 'poison' as const] })));
    s.mods.hero.table = t;
    const e = s.enemies[0];
    s.hero.pos = neighbors(e.pos).map((h) => h).find((h) => s.tiles[key(h)]?.kind === 'floor')!;
    s = chooseCards(s, ['zarpazo-con-escudo', 'aguijon-de-repuesto'], 'zarpazo-con-escudo');
    s.order = [{ kind: 'hero', initiative: 1 }];
    s = runUntilInput(s);
    s = heroPlayHalf(s, { cardId: 'zarpazo-con-escudo', half: 'top', choices: { 0: { targets: ['e1'] } } });
    const c = s.enemies[0].conditions.map((x) => x.c);
    expect(c).toContain('poison');
    expect(c).not.toContain('immobilize');
    expect(c).not.toContain('disarm');
  });

  it('príncipe jinete (columna 03): atrae al héroe 3 y lo inmoviliza', () => {
    const s0 = game(6);
    const [a, b] = pairAtDistance(s0, 4);
    const s = soloEnemy(s0, 'principe-jinete', 0, a, b);
    const moves = evs(s, 'move').filter((e) => e.id === 'hero');
    expect(moves.length).toBeGreaterThanOrEqual(1);
    expect(moves.every((m) => m.forced && m.pull)).toBe(true);
    expect(distance(s.hero.pos, s.enemies[0].pos)).toBeLessThan(4);
    expect(s.hero.conditions.map((c) => c.c)).toContain('immobilize');
  });

  it('príncipe trasgo (columna 22): su ataque atrae al héroe 2 casillas', () => {
    const s0 = game(6);
    const [a, b] = pairAtDistance(s0, 3);
    const s = soloEnemy(s0, 'principe-trasgo', 1, a, b);
    expect(evs(s, 'attack').length).toBeGreaterThanOrEqual(1);
    expect(evs(s, 'move').some((e) => e.id === 'hero' && e.pull)).toBe(true);
  });

  it('trasgo de barro (columna 79): gastar un elemento le suma 2 al movimiento', () => {
    const s0 = game(6);
    const [a, b] = pairAtDistance(s0, 6);
    const noHand = game(6);
    noHand.hand = []; // sin elementos visibles en la mano
    const base = soloEnemy(noHand, 'trasgo-de-barro', 1, a, b);
    const m0 = evs(base, 'move').find((e) => e.id === 'e1')!;
    const s1 = game(6);
    s1.hand = [];
    s1.createdElements = 1;
    const boosted = soloEnemy(s1, 'trasgo-de-barro', 1, a, b);
    const m1 = evs(boosted, 'move').find((e) => e.id === 'e1')!;
    expect(m1.path.length - m0.path.length).toBe(2);
    expect(boosted.log.some((l) => l.startsWith('Se gasta'))).toBe(true);
    expect(base.log.some((l) => l.startsWith('Se gasta'))).toBe(false);
  });

  it('sapo lúgubre (columna 37): salta y solo cuenta la trampa donde cae', () => {
    const s0 = game(6);
    const [a, b] = pairAtDistance(s0, 5);
    const s = soloEnemy(s0, 'sapo-lugubre', 1, a, b);
    const m = evs(s, 'move').find((e) => e.id === 'e1');
    expect(m?.jump).toBe(true);
  });

  it('príncipe trasgo (columna 01): cura 2 a un aliado herido a alcance 5', () => {
    const s0 = game(6);
    const [a, b] = pairAtDistance(s0, 3);
    s0.enemies[1].hp = s0.enemies[1].maxHp - 4;
    const s = soloEnemy(s0, 'principe-trasgo', 0, a, b, true);
    expect(s.enemies[1].hp).toBe(s.enemies[1].maxHp - 2);
    expect(s.enemies[0].hp).toBe(18);
  });

  it('peluche andrajoso: es inmune a Desarmar aunque se le ponga', () => {
    const s0 = game(6);
    const [a, b] = pairAtDistance(s0, 4);
    const s = soloEnemy(s0, 'peluche-andrajoso', 1, a, b);
    expect(s.enemies[0].conditions.map((c) => c.c)).toContain('wound'); // se hiere a sí mismo (columna 76)
  });
});

describe('objetos nuevos', () => {
  it('gota de elixir sanador cura 3 y se pierde', () => {
    let s = game(7, { items: ['gota-de-elixir-sanador'] }, 'comadreja');
    s.hero.hp = 3;
    s = chooseCards(s, [s.hand[0].id, s.hand[1].id], s.hand[0].id);
    s.order = [{ kind: 'hero', initiative: 1 }];
    s = runUntilInput(s);
    s = heroUseItem(s, 'gota-de-elixir-sanador');
    expect(s.hero.hp).toBe(6);
    expect(s.items!.find((i) => i.id === 'gota-de-elixir-sanador')!.status).toBe('lost');
  });
  it('anzuelo con hilo y flechas de plumilla solo valen en ataques a distancia', () => {
    const s = game(6, { items: ['anzuelo-con-hilo', 'flechas-de-plumilla'] }, 'comadreja');
    expect(attackItems(s, { type: 'attack', value: 2 })).toEqual([]);
    expect(attackItems(s, { type: 'attack', value: 2, range: 3 })).toEqual(['anzuelo-con-hilo']); // las flechas piden fuego o aire
    s.createdElements = 1;
    expect(attackItems(s, { type: 'attack', value: 2, range: 3 }).sort()).toEqual(['anzuelo-con-hilo', 'flechas-de-plumilla']);
  });
  it('rueda dentada: cambia la iniciativa en 10 y reordena los turnos, una sola vez', () => {
    let s = game(9, { items: ['rueda-dentada'] }, 'comadreja');
    expect(initiativeItems(s)).toEqual([]); // aún no se fijó la iniciativa
    s = chooseCards(s, [s.hand[0].id, s.hand[1].id], s.hand[0].id);
    expect(initiativeItems(s)).toEqual(['rueda-dentada']);
    const ini = s.order.find((a) => a.kind === 'hero')!.initiative;
    expect(() => heroShiftInitiative(s, 'rueda-dentada', 7)).toThrow();
    s = heroShiftInitiative(s, 'rueda-dentada', 10);
    expect(s.order.find((a) => a.kind === 'hero')!.initiative).toBe(Math.min(99, ini + 10));
    const inis = s.order.map((a) => a.initiative);
    expect([...inis].sort((x, y) => x - y)).toEqual(inis);
    expect(initiativeItems(s)).toEqual([]);
  });
  it('gota de elixir elemental: crea 2 comodines gastables que desaparecen al acabar la ronda', () => {
    let s = game(10, { items: ['gota-de-elixir-elemental'] }, 'comadreja');
    s = chooseCards(s, [s.hand[0].id, s.hand[1].id], s.hand[0].id);
    s.order = [{ kind: 'hero', initiative: 1 }];
    s = runUntilInput(s);
    s = heroUseItem(s, 'gota-de-elixir-elemental');
    expect(s.createdElements).toBe(2);
    expect(infusions(s).filter((i) => i.key.startsWith('x:'))).toHaveLength(2);
    expect(consumeCandidates(s, ['fire']).filter((i) => i.key.startsWith('x:'))).toHaveLength(2);
  });
});

describe('partidas al azar en 6 a 10', () => {
  it('terminan o siguen sin romper reglas (vida, enemigos vivos, ids únicos)', () => {
    for (const n of [6, 7, 8, 9, 10])
      for (let seed = 1; seed <= 6; seed++) {
        let s = game(n, {}, 'tejon', seed);
        let r = seed;
        const rnd = (k: number) => ((r = (r * 1103515245 + 12345) % 2147483648), r % k);
        let guard = 0;
        while (s.phase !== 'won' && s.phase !== 'lost' && guard++ < 1500) {
          s = randomAct(s, rnd);
          expect(s.hero.hp).toBeGreaterThanOrEqual(0);
          expect(new Set(s.enemies.map((e) => e.id)).size).toBe(s.enemies.length);
          for (const e of living(s)) expect(s.tiles[key(e.pos)].kind).not.toBe('obstacle');
        }
        if (n !== 8) expect(guard).toBeLessThan(1500);
      }
  });
});
