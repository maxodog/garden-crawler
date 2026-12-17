import { describe, expect, it } from 'vitest';
import { key, neighbors } from '../engine/hex';
import { bdContent } from './content';
import {
  chooseCards,
  createGame,
  damageOptions,
  heroPlayHalf,
  resolveDamage,
  runUntilInput,
  shortRest,
  shortRestReroll,
  skipRest,
  type State,
} from './engine';
import { playRandom } from './testkit';
import type { Fx, ModTable } from './types';

const ZERO: ModTable = Array.from({ length: 6 }, () => [{ m: '0' }, { m: '0' }, { m: '0' }]);
const game = (n = 1, upgrades: string[] = [], seed = 7) => {
  const s = createGame(bdContent, n, 'tejon', upgrades, seed);
  s.mods.hero.table = ZERO;
  s.mods.enemy.table = ZERO;
  return s;
};
const freeNear = (s: State, h: { q: number; r: number }) =>
  neighbors(h).find((x) => s.tiles[key(x)]?.kind === 'floor' && !s.enemies.some((e) => key(e.pos) === key(x)))!;
/** Elige 2 cartas y deja solo el turno del héroe (los enemigos no actúan). */
const heroOnly = (s: State, cards: [string, string], ini: string) => {
  s = chooseCards(s, cards, ini);
  s.order = [{ kind: 'hero', initiative: 1 }];
  return runUntilInput(s);
};
const kinds = (s: State) => (s.fx ?? []).map((e) => e.t);

/** El enemigo 1 (hormiga, columna 1: mover 1 y atacar 2) ataca al héroe pegado a él. */
function enemyAttacks(hp: number, retaliate = false) {
  let s = game();
  s.hero.hp = hp;
  s.enemies[0].pos = freeNear(s, s.hero.pos);
  s.enemies[1].pos = { q: 90, r: 90 };
  s = chooseCards(s, ['lomo-firme', 'zarpazo-con-escudo'], 'zarpazo-con-escudo');
  s.enemyCols['hormiga-guardiana'] = 1;
  s.order = [{ kind: 'enemy', figureId: 'e1', initiative: 1 }];
  s.orderIndex = 0;
  if (retaliate) s.active.push({ card: { id: 'zarpazo-con-escudo', side: 'A' }, half: 'top', duration: 'round', effects: [{ type: 'retaliate', value: 2 }] });
  return runUntilInput(s);
}

describe('vida nunca negativa y agotamiento', () => {
  it('recibir más daño que la vida deja 0, pierdes y el suceso trae el daño real', () => {
    let s = enemyAttacks(1);
    expect(s.damage[0].amount).toBe(2);
    expect(damageOptions(s)).toMatchObject({ amount: 2, lethal: true });
    s = resolveDamage(s, { type: 'take' });
    expect(s.hero.hp).toBe(0);
    expect(s.phase).toBe('lost');
    const hit = s.fx!.find((e) => e.t === 'hit' && e.id === 'hero')!;
    expect(hit).toMatchObject({ amount: 1, hp: 0, source: 'attack', fromId: 'e1', base: 2, mod: 0 });
    expect(kinds(s).slice(-2)).toEqual(['die', 'end']);
  });
  it('no es letal si sobrevives', () => {
    expect(damageOptions(enemyAttacks(5)).lethal).toBe(false);
  });
  it('si el ataque te agota, la represalia no ocurre y pierdes en ese momento', () => {
    let s = enemyAttacks(2, true);
    expect(damageOptions(s).lethal).toBe(true);
    s = resolveDamage(s, { type: 'take' });
    expect(s.phase).toBe('lost');
    expect(s.enemies[0].hp).toBe(8);
    expect(s.fx!.some((e) => e.t === 'attack' && e.from === 'hero' && e.retaliate)).toBe(false);
  });
  it('si sobrevives, la represalia ocurre después de resolver el daño', () => {
    let s = enemyAttacks(5, true);
    expect(s.enemies[0].hp).toBe(8);
    s = resolveDamage(s, { type: 'take' });
    expect(s.hero.hp).toBe(3);
    expect(s.enemies[0].hp).toBe(6);
    const order = s.fx!.filter((e) => e.t === 'hit').map((e) => (e as Extract<Fx, { t: 'hit' }>).source);
    expect(order).toEqual(['attack', 'retaliate']);
  });
  it('si evitas el daño con una carta, la represalia también ocurre', () => {
    let s = enemyAttacks(5, true);
    s = resolveDamage(s, { type: 'discardA', cardId: s.hand[0].id });
    expect(s.hero.hp).toBe(5);
    expect(s.enemies[0].hp).toBe(6);
  });
  it('cambiar la carta del descanso con 1 de vida te agota con 0, no negativo', () => {
    let s = game();
    s.phase = 'endRound';
    s.discard = [{ id: 'lomo-firme', side: 'B' }];
    s.hero.hp = 1;
    s = shortRestReroll(shortRest(s));
    expect(s.hero.hp).toBe(0);
    expect(s.phase).toBe('lost');
  });
  it('en 200 partidas al azar la vida siempre está entre 0 y el máximo', () => {
    let lost = 0;
    for (const hero of ['tejon', 'comadreja'])
      for (const n of [1, 2, 3, 4, 5, 6, 7, 8, 9, 10])
        for (let seed = 1; seed <= 20; seed++) {
          const { s } = playRandom(hero, n, seed, {}, (st) => {
            expect(st.hero.hp).toBeGreaterThanOrEqual(0);
            expect(st.hero.hp).toBeLessThanOrEqual(st.hero.maxHp);
            for (const e of st.enemies) expect(e.hp).toBeGreaterThanOrEqual(0);
          });
          if (s.phase === 'lost') lost++;
        }
    expect(lost).toBeGreaterThan(0);
  }, 60000);
});

describe('sucesos completos', () => {
  it('un ataque deja turn → column → mod → attack → hit en orden causal', () => {
    let s = game();
    s.enemies[0].pos = freeNear(s, s.hero.pos);
    s = heroOnly(s, ['lomo-firme', 'zarpazo-con-escudo'], 'lomo-firme');
    s = heroPlayHalf(s, { cardId: 'zarpazo-con-escudo', half: 'top', choices: { 0: { targets: ['e1'] } } });
    const k = kinds(s);
    expect(k.slice(0, 3)).toEqual(['round', 'card', 'card']);
    expect(k).toContain('turn');
    const i = k.indexOf('mod');
    expect(k.slice(i, i + 4)).toEqual(['mod', 'attack', 'shield', 'hit']); // la hormiga tiene escudo 1
    expect(s.fx!.find((e) => e.t === 'turn')).toMatchObject({ actor: 'hero', kind: 'hero' });
    const hit = s.fx!.find((e) => e.t === 'hit') as Extract<Fx, { t: 'hit' }>;
    expect(hit).toMatchObject({ id: 'e1', source: 'attack', fromId: 'hero', animated: true });
    expect(hit.amount).toBe(hit.base! + hit.mod! - hit.shielded!);
  });
  it('el escudo de la hormiga deja un suceso absorb y el desglose', () => {
    let s = game();
    s.enemies[0].pos = freeNear(s, s.hero.pos);
    s = heroOnly(s, ['lomo-firme', 'zarpazo-con-escudo'], 'lomo-firme');
    s = heroPlayHalf(s, { cardId: 'zarpazo-con-escudo', half: 'top', choices: { 0: { targets: ['e1'] } } });
    const sh = s.fx!.find((e) => e.t === 'shield') as Extract<Fx, { t: 'shield' }> | undefined;
    expect(sh).toMatchObject({ id: 'e1', op: 'absorb', absorbed: 1 });
  });
  it('un empuje de varias casillas deja un suceso move forzado por casilla, con quién lo causa', () => {
    let s = game();
    const h = s.hero.pos;
    const line = [1, 2, 3].map((i) => ({ q: h.q + i, r: h.r }));
    s.enemies[0].pos = line[0];
    for (const p of line) s.tiles[key(p)] = { kind: 'floor' };
    s.tiles[key({ q: h.q + 4, r: h.r })] = { kind: 'floor' };
    s = heroOnly(s, ['lomo-firme', 'zarpazo-con-escudo'], 'lomo-firme');
    s = heroPlayHalf(s, { cardId: 'lomo-firme', half: 'top', choices: { 0: { targets: ['e1'] } } });
    const moves = s.fx!.filter((e) => e.t === 'move' && e.id === 'e1') as Extract<Fx, { t: 'move' }>[];
    expect(moves.length).toBeGreaterThanOrEqual(1);
    for (const m of moves) {
      expect(m.forced).toBe(true);
      expect(m.from).toBe('hero');
      expect(m.path).toHaveLength(2);
    }
    for (let i = 1; i < moves.length; i++) expect(moves[i].path[0]).toBe(moves[i - 1].path[1]);
    expect(moves[moves.length - 1].path[1]).toBe(key(s.enemies[0].pos));
  });
  it('descansos y rondas dejan sucesos round, rest y card', () => {
    let s = game();
    s.phase = 'endRound';
    s.discard = [{ id: 'lomo-firme', side: 'B' }];
    s = skipRest(s);
    expect(kinds(s)).toContain('rest');
    expect(s.fx!.filter((e) => e.t === 'round').pop()).toMatchObject({ op: 'start', round: 2 });
  });
  it('el tope de sucesos es 400 y n siempre crece', () => {
    const { s } = playRandom('tejon', 5, 3);
    const ns = (s.fx ?? []).map((e) => e.n);
    expect(ns.length).toBeLessThanOrEqual(400);
    for (let i = 1; i < ns.length; i++) expect(ns[i]).toBeGreaterThan(ns[i - 1]);
  });
});

describe('regla de oro de los sucesos (partidas al azar)', () => {
  for (const hero of ['tejon', 'comadreja'])
    for (const n of [1, 3, 5])
      it(`${hero} escenario ${n}: hit = vida perdida, cond coincide con el estado, die y end consistentes`, () => {
        for (let seed = 1; seed <= 12; seed++) {
          let last = 0;
          let lost = 0;
          let healed = 0;
          const conds = new Map<string, Set<string>>();
          let hasEnd = false;
          const { s } = playRandom(hero, n, seed, { difficulty: seed % 2 ? 'estandar' : 'dificil' }, (st) => {
            for (const e of (st.fx ?? []).filter((x) => x.n > last)) {
              last = e.n;
              const set = (id: string) => conds.get(id) ?? conds.set(id, new Set()).get(id)!;
              if (e.t === 'hit') {
                expect(e.amount).toBeGreaterThan(0);
                if (e.id === 'hero') lost += e.amount;
              } else if (e.t === 'heal' && e.id === 'hero') healed += e.amount;
              else if (e.t === 'cond') {
                if (e.op === 'add') expect(set(e.id).has(e.c)).toBe(false);
                else expect(set(e.id).has(e.c)).toBe(true);
                if (e.op === 'add') set(e.id).add(e.c);
                if (e.op === 'remove' || e.op === 'expire') set(e.id).delete(e.c);
              } else if (e.t === 'die') conds.delete(e.id);
              else if (e.t === 'end' && e.result !== 'objective') hasEnd = true;
            }
          });
          expect(s.hero.maxHp - lost + healed).toBe(s.hero.hp);
          for (const f of [s.hero, ...s.enemies].filter((x) => x.hp > 0))
            expect([...(conds.get(f.id) ?? [])].sort()).toEqual(f.conditions.map((c) => c.c).sort());
          expect(hasEnd).toBe(s.phase === 'won' || s.phase === 'lost');
        }
      });
  it('misma semilla = mismos sucesos', () => {
    const a = playRandom('tejon', 3, 5).s;
    const b = playRandom('tejon', 3, 5).s;
    expect(a.fx).toEqual(b.fx);
  });
});

describe('estados en la columna del enemigo', () => {
  it('aplica a sí mismo o al héroe a alcance, con suceso cond', () => {
    let s = enemyAttacks(9);
    expect(s.hero.conditions).toEqual([]);
    s = game();
    s.enemies[0].pos = freeNear(s, s.hero.pos);
    s.enemies[1].pos = { q: 90, r: 90 };
    s.defs.enemies['hormiga-guardiana'].actions[1].effects = [
      { type: 'condition', conditions: ['strengthen'], target: 'self' },
      { type: 'condition', conditions: ['immobilize'], target: 'enemyInRange', range: 1 },
    ];
    s = chooseCards(s, ['lomo-firme', 'zarpazo-con-escudo'], 'zarpazo-con-escudo');
    s.enemyCols['hormiga-guardiana'] = 1;
    s.order = [{ kind: 'enemy', figureId: 'e1', initiative: 1 }];
    s = runUntilInput(s);
    expect(s.hero.conditions.map((c) => c.c)).toEqual(['immobilize']);
    expect(s.fx!.filter((e) => e.t === 'cond').map((e) => (e as Extract<Fx, { t: 'cond' }>).id)).toEqual(['e1', 'hero']);
  });
});
