import { describe, expect, it } from 'vitest';
import { parseKey } from '../engine/hex';
import {
  cmpKey,
  describeHex,
  elementStatus,
  enemyPlan,
  legalActions,
  objective,
  reachFor,
  targetsFor,
} from './api';
import { bdContent } from './content';
import {
  answerItemAsk,
  chooseCards,
  chooseLongRest,
  confirmShortRest,
  createGame,
  heroLongRest,
  heroPlayHalf,
  resolveDamage,
  runUntilInput,
  shortRest,
  skipRest,
  type State,
} from './engine';
import { playRandom } from './testkit';
import type { ModTable } from './types';

const ZERO: ModTable = Array.from({ length: 6 }, () => [{ m: '0' }, { m: '0' }, { m: '0' }]);
const game = () => {
  const s = createGame(bdContent, 1, 'tejon', [], 7);
  s.mods.hero.table = ZERO;
  s.mods.enemy.table = ZERO;
  return s;
};
const heroTurn = (s: State) => {
  s = chooseCards(s, ['lomo-firme', 'zarpazo-con-escudo'], 'lomo-firme');
  s.order = [{ kind: 'hero', initiative: 1 }];
  return runUntilInput(s);
};

describe('legalActions', () => {
  it('al elegir cartas: las 4 de la mano en orden, y el descanso largo', () => {
    const s = game();
    const a = legalActions(s);
    expect(a.map((x) => x.id)).toEqual([...s.hand.map((c) => `choose:${c.id}`), 'rest:long']);
    expect(a.every((x) => x.zone === 'hand' || x.zone === 'buttons')).toBe(true);
  });
  it('en tu turno: mitades, básicas y qué elección piden; es determinista', () => {
    const s = heroTurn(game());
    const a = legalActions(s);
    expect(a).toEqual(legalActions(structuredClone(s)));
    expect(a.map((x) => x.id)).toEqual([
      'half:lomo-firme:top',
      'half:lomo-firme:bottom',
      'half:zarpazo-con-escudo:top',
      'half:zarpazo-con-escudo:bottom',
      'basic:lomo-firme:top',
      'basic:lomo-firme:bottom',
      'basic:zarpazo-con-escudo:top',
      'basic:zarpazo-con-escudo:bottom',
    ]);
    expect(a.find((x) => x.id === 'basic:lomo-firme:bottom')!.needs).toBe('hex');
    expect(a.find((x) => x.id === 'basic:lomo-firme:top')!.needs).toBe('target');
  });
  it('con daño pendiente solo ofrece resolverlo; al terminar la ronda, los descansos', () => {
    let s = heroTurn(game());
    s.damage = [{ amount: 1, conditions: [], source: 'x' }];
    expect(legalActions(s).map((x) => x.id)[0]).toBe('damage:take');
    expect(legalActions(s).every((x) => x.id.startsWith('damage:'))).toBe(true);
    s = game();
    s.phase = 'endRound';
    s.discard = [{ id: 'lomo-firme', side: 'B' }];
    expect(legalActions(s).map((x) => x.id)).toEqual(['rest:short', 'rest:skip']);
  });
  it('ninguna acción ofrecida lanza error al ejecutarse (partidas al azar)', () => {
    for (const hero of ['tejon', 'comadreja'])
      for (const n of [1, 3, 5])
        playRandom(hero, n, 4, {}, (s) => {
          for (const a of legalActions(s)) {
            if (a.kind === 'half' || a.kind === 'basic') heroPlayHalf(s, { cardId: a.cardId!, half: a.half!, basic: a.kind === 'basic' });
            else if (a.kind === 'take') resolveDamage(s, { type: 'take' });
            else if (a.kind === 'discardA') resolveDamage(s, { type: 'discardA', cardId: a.cardId! });
            else if (a.kind === 'lose') resolveDamage(s, { type: 'lose', cardId: a.cardId! });
            else if (a.kind === 'longRest') chooseLongRest(s);
            else if (a.kind === 'loseForRest') heroLongRest(s, a.cardId!);
            else if (a.kind === 'shortRest') shortRest(s);
            else if (a.kind === 'confirmRest') confirmShortRest(s);
            else if (a.kind === 'skipRest') skipRest(s);
            else if (a.kind === 'step') runUntilInput(s);
            else if (a.kind === 'itemAsk') answerItemAsk(s, a.itemId ? [a.itemId] : []);
          }
        });
  });
});

describe('reachFor y targetsFor', () => {
  it('mover 2: las casillas salen ordenadas con su costo; la básica ataca a lo que está a alcance', () => {
    const s = heroTurn(game());
    const m = reachFor(s, { cardId: 'lomo-firme', half: 'bottom', basic: true });
    expect(m.hexes.length).toBeGreaterThan(5);
    expect([...m.hexes].sort(cmpKey)).toEqual(m.hexes);
    expect(Math.max(...Object.values(m.cost!))).toBeLessThanOrEqual(2);
    const t = reachFor(s, { cardId: 'lomo-firme', half: 'top', basic: true });
    expect(t.targets).toEqual([]);
    s.enemies[0].pos = { q: s.hero.pos.q + 1, r: s.hero.pos.r };
    expect(reachFor(s, { cardId: 'lomo-firme', half: 'top', basic: true }).targets).toEqual(['e1']);
  });
  it('cada casilla de reachFor es un destino válido para el motor', () => {
    const s = heroTurn(game());
    const r = reachFor(s, { cardId: 'zarpazo-con-escudo', half: 'bottom' });
    const eff = r.effects.find((e) => e.type === 'move');
    for (const k of eff?.hexes ?? []) heroPlayHalf(s, { cardId: 'zarpazo-con-escudo', half: 'bottom', choices: { [eff!.index]: { moveTo: parseKey(k) } } });
  });
  it('targetsFor de un ataque cuerpo a cuerpo trae solo al enemigo pegado', () => {
    const s = heroTurn(game());
    s.enemies[0].pos = { q: s.hero.pos.q + 1, r: s.hero.pos.r };
    s.enemies[1].pos = { q: s.hero.pos.q + 3, r: s.hero.pos.r };
    expect(targetsFor(s, { type: 'attack', value: 2 })).toEqual(['e1']);
    expect(targetsFor(s, { type: 'attack', value: 2, range: 3 })).toEqual(['e1', 'e2']);
  });
});

describe('objetivo, elementos y casillas', () => {
  it('objective cuenta los enemigos vivos', () => {
    const s = game();
    expect(objective(s)).toMatchObject({ kind: 'killAll', remaining: 2, total: 2, met: false });
    s.enemies[0].hp = 0;
    expect(objective(s)).toMatchObject({ remaining: 1, text: 'Derrota al último enemigo' });
    s.enemies[1].hp = 0;
    expect(objective(s).met).toBe(true);
  });
  it('elementStatus marca disponible y gastado', () => {
    const s = game();
    const air = elementStatus(s).find((e) => e.el === 'air')!;
    expect(air).toMatchObject({ available: true, consumed: false });
    s.consumed.push(air.sources[0]);
    expect(elementStatus(s).find((e) => e.el === 'air')).toMatchObject({ available: false, consumed: true });
    expect(elementStatus(s).map((e) => e.el)).toEqual([...elementStatus(s).map((e) => e.el)].sort((a, b) => 'fire ice air earth light dark'.indexOf(a) - 'fire ice air earth light dark'.indexOf(b)));
  });
  it('describeHex cuenta terreno, trampa y ocupante', () => {
    const s = game();
    expect(describeHex(s, `${s.hero.pos.q},${s.hero.pos.r}`)).toMatchObject({ terrain: 'floor', occupant: { id: 'hero' } });
    expect(describeHex(s, '999,999')).toEqual({ terrain: 'none' });
    const s3 = createGame(bdContent, 3, 'tejon', ['muralla-de-puas'], 1);
    const hz = Object.keys(s3.tiles).find((k) => s3.tiles[k].kind === 'hazard');
    expect(hz).toBeDefined();
    expect(describeHex(s3, hz!).hazard?.damage).toBeGreaterThan(0);
  });
  it('enemyPlan da la columna de la ronda', () => {
    const s = heroTurn(game());
    expect(enemyPlan(s, 'e1')).toMatchObject({ column: s.enemyCols['hormiga-guardiana'] });
    expect(enemyPlan(s, 'nadie')).toBeNull();
  });
});
