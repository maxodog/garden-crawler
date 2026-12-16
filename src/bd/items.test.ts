import { describe, expect, it } from 'vitest';
import { key, neighbors } from '../engine/hex';
import { bdContent } from './content';
import {
  answerItemAsk,
  attackItems,
  chooseCards,
  chooseLongRest,
  confirmShortRest,
  controlMoveOptions,
  createGame,
  damageOptions,
  equipError,
  heroLongRest,
  heroMoveOptions,
  heroPlayHalf,
  heroUseItem,
  itemsOwned,
  living,
  playableHalves,
  resolveDamage,
  runUntilInput,
  shortRest,
  skipRest,
  targetsInRange,
  turnItems,
  type State,
} from './engine';
import type { BdItem, ModTable } from './types';
import { toAxial } from './maps';

const ZERO: ModTable = Array.from({ length: 6 }, () => [{ m: '0' }, { m: '0' }, { m: '0' }]);
const I = (id: string): BdItem => bdContent.items![id];
const game = (n: number, items: string[], upgrades: string[] = [], seed = 7) => {
  const s = createGame(bdContent, n, 'tejon', upgrades, seed, { items });
  s.mods.hero.table = ZERO;
  s.mods.enemy.table = ZERO;
  return s;
};
const at = (s: State, col: number, row: number) => toAxial(s.scenario.layout, col, row);
/** Deja al héroe en su turno con dos cartas elegidas y el orden solo con él. */
const heroTurn = (s: State, cards = ['zarpazo-con-escudo', 'aguijon-de-repuesto']) => {
  s = chooseCards(s, cards, cards[0]);
  s.order = [{ kind: 'hero', initiative: 1 }];
  return runUntilInput(s);
};

describe('objetos: equipo según el manual', () => {
  it('bolsillos = mitad del nivel redondeada arriba, 2 manos o 1 a dos manos, uno por carta', () => {
    expect(equipError([I('colmillo-ponzonoso'), I('escudo-de-boton')], 2)).toBeNull();
    expect(equipError([I('clavo-de-hierro'), I('escudo-de-boton')], 2)).toMatch(/manos/);
    expect(equipError([I('gota-agua-pura'), I('migajas-de-festin')], 2)).toMatch(/bolsillo/);
    expect(equipError([I('gota-agua-pura'), I('migajas-de-festin')], 3)).toBeNull();
    expect(equipError([I('colmillo-ponzonoso'), I('daga-espina-rosal')], 1)).toMatch(/carta/);
    expect(() => createGame(bdContent, 1, 'tejon', [], 1, { items: ['clavo-de-hierro', 'colmillo-ponzonoso'] })).toThrow();
  });

  it('cada héroe tiene los objetos de las cartas resueltas o saltadas', () => {
    expect(itemsOwned(bdContent, [], 1)).toEqual([]);
    expect(itemsOwned(bdContent, [1], 2)).toEqual(['colmillo-ponzonoso', 'daga-espina-rosal']);
    // La ardilla va de 3 a 5: la carta 4 queda saltada y sus objetos también están.
    expect(itemsOwned(bdContent, [1, 2, 3], 5)).toContain('clavo-de-hierro');
    expect(itemsOwned(bdContent, [1, 2, 3, 5], 1)).toHaveLength(10);
  });
});

describe('objetos: uso', () => {
  it('Colmillo ponzoñoso: se ofrece en el ataque cuerpo a cuerpo, envenena y queda gastado', () => {
    let s = game(1, ['colmillo-ponzonoso']);
    s.enemies[0].pos = at(s, 2, 5);
    s = heroTurn(s);
    expect(attackItems(s, { type: 'attack', value: 3 })).toEqual(['colmillo-ponzonoso']);
    expect(attackItems(s, { type: 'attack', value: 3, range: 3 })).toEqual([]);
    s = heroPlayHalf(s, { cardId: 'zarpazo-con-escudo', half: 'top', choices: { 0: { targets: ['e1'], items: ['colmillo-ponzonoso'] } } });
    expect(s.enemies[0].conditions.map((c) => c.c)).toContain('poison');
    expect(s.items![0].status).toBe('spent');
  });

  it('Escudo de botón: el juego pregunta antes del ataque enemigo y da Escudo 1 contra ese ataque', () => {
    let s = game(3, ['escudo-de-boton'], ['muralla-de-puas']);
    const e = s.enemies[0];
    e.pos = neighbors(s.hero.pos).find((x) => s.tiles[key(x)]?.kind === 'floor' && !s.enemies.some((o) => key(o.pos) === key(x)))!;
    s = chooseCards(s, ['aguijon-de-repuesto', 'tajo-saltarin'], 'tajo-saltarin');
    const col = s.defs.enemies[e.defId].actions.findIndex((a) => a.effects.some((x) => x.type === 'attack'));
    s.enemyCols[e.defId] = col;
    s.order = [{ kind: 'enemy', figureId: e.id, initiative: 1 }];
    s = runUntilInput(s);
    expect(s.itemAsk?.ids).toEqual(['escudo-de-boton']);
    const atk = s.defs.enemies[e.defId].actions[col].effects.find((x) => x.type === 'attack')!;
    s = answerItemAsk(s, ['escudo-de-boton']);
    expect(s.items![0].status).toBe('spent');
    const raw = atk.type === 'attack' ? atk.value : 0;
    expect(s.damage[0]?.amount ?? 0).toBe(Math.max(0, raw - 1));
  });

  it('decir que no: el ataque sigue sin escudo y el objeto queda listo', () => {
    let s = game(3, ['escudo-de-boton'], ['muralla-de-puas']);
    const e = s.enemies[0];
    e.pos = neighbors(s.hero.pos).find((x) => s.tiles[key(x)]?.kind === 'floor' && !s.enemies.some((o) => key(o.pos) === key(x)))!;
    s = chooseCards(s, ['aguijon-de-repuesto', 'tajo-saltarin'], 'tajo-saltarin');
    s.enemyCols[e.defId] = s.defs.enemies[e.defId].actions.findIndex((a) => a.effects.some((x) => x.type === 'attack'));
    s.order = [{ kind: 'enemy', figureId: e.id, initiative: 1 }];
    s = answerItemAsk(runUntilInput(s), []);
    expect(s.itemAsk).toBeNull();
    expect(s.items![0].status).toBe('ready');
  });

  it('Gota de néctar: +1 a los ataques de la ronda y se pierde', () => {
    let s = game(2, ['gota-nectar-vigorizante']);
    s = heroTurn(s);
    expect(turnItems(s)).toEqual(['gota-nectar-vigorizante']);
    s = heroUseItem(s, 'gota-nectar-vigorizante');
    expect(s.items![0].status).toBe('lost');
    expect(turnItems(s)).toEqual([]);
    const e = s.enemies[0];
    e.pos = neighbors(s.hero.pos).find((x) => s.tiles[key(x)]?.kind === 'floor' && !s.enemies.some((o) => key(o.pos) === key(x)))!;
    const hp = e.hp;
    s = heroPlayHalf(s, { cardId: 'zarpazo-con-escudo', half: 'top', choices: { 0: { targets: [e.id] } } });
    const shield = s.defs.enemies[e.defId].shield ?? 0;
    expect(hp - s.enemies[0].hp).toBe(Math.min(hp, Math.max(0, 3 + 1 - shield)));
  });

  it('Migajas: te curas 1 y se recupera con el descanso largo', () => {
    let s = game(5, ['migajas-de-festin'], ['estampida']);
    s.hero.hp -= 3;
    s = heroTurn(s);
    s = heroUseItem(s, 'migajas-de-festin');
    expect(s.hero.hp).toBe(s.hero.maxHp - 2);
    expect(s.items![0].status).toBe('spent');
    s.order = [{ kind: 'hero', initiative: 99 }];
    s.phase = 'select';
    s.inPlay = [];
    s.heroTurn = null;
    s.current = null;
    s = chooseLongRest(s);
    s.order = [{ kind: 'hero', initiative: 99 }];
    s = runUntilInput(s);
    s = heroLongRest(s, s.hand[0].id);
    expect(s.items![0].status).toBe('ready');
  });

  it('Aguja imantada: mueve 2 a un enemigo a distancia 5 o menos', () => {
    let s = game(5, ['aguja-imantada'], ['estampida']);
    s = heroTurn(s);
    const t = living(s).find((e) => !s.defs.enemies[e.defId].flying)!;
    t.pos = neighbors(s.hero.pos).find((x) => s.tiles[key(x)]?.kind === 'floor' && !s.enemies.some((o) => key(o.pos) === key(x)))!;
    const to = [...controlMoveOptions(s, t.id, 2)][0].split(',').map(Number);
    s = heroUseItem(s, 'aguja-imantada', { targets: [t.id], moveTo: { q: to[0], r: to[1] } });
    expect(key(s.enemies.find((e) => e.id === t.id)!.pos)).toBe(`${to[0]},${to[1]}`);
    expect(s.items![0].status).toBe('lost');
  });

  it('Gota de agua pura: gasta hielo u oscuridad para quitarte un estado negativo', () => {
    let s = createGame(bdContent, 2, 'comadreja', [], 7, { items: ['gota-agua-pura'] });
    s.hand = s.hand.filter((c) => c.id !== 'treta-larga');
    s = heroTurn(s, [s.hand[0].id, s.hand[1].id]);
    expect(turnItems(s)).toEqual([]); // sin estados negativos no se ofrece
    s.hero.conditions.push({ c: 'immobilize', t: 99 });
    expect(turnItems(s)).toEqual([]); // sin hielo ni oscuridad a la vista tampoco
    s.hand.push({ id: 'nube-de-polvo', side: 'B' }); // su lado B tiene oscuridad
    expect(turnItems(s)).toEqual(['gota-agua-pura']);
    s = heroUseItem(s, 'gota-agua-pura', { condition: 'immobilize' });
    expect(s.hero.conditions).toEqual([]);
    expect(s.consumed).toHaveLength(1);
    expect(s.items![0].status).toBe('ready'); // pasivo: sin límite de usos
  });

  it('Clavo de hierro: en tu turno, tus ataques cuerpo a cuerpo tienen Perforar 2', () => {
    let s = game(4, ['clavo-de-hierro'], ['empellon']);
    s = heroTurn(s);
    s = heroUseItem(s, 'clavo-de-hierro');
    expect(s.heroTurn!.meleePierce).toBe(2);
    expect(s.items![0].status).toBe('spent');
  });
});

describe('dificultad de enemigos', () => {
  it('la estándar usa la tabla normal y una desconocida no se acepta', () => {
    const s = createGame(bdContent, 1, 'tejon', [], 1, { difficulty: 'estandar' });
    expect(s.mods.enemy.table).toEqual(bdContent.enemyTable);
    expect(() => createGame(bdContent, 1, 'tejon', [], 1, { difficulty: 'nada' })).toThrow();
  });
  it('difícil: los enemigos tiran en su tabla difícil (más golpes positivos)', () => {
    const s = createGame(bdContent, 1, 'tejon', [], 1, { difficulty: 'dificil' });
    expect(s.difficulty).toBe('dificil');
    expect(s.mods.enemy.table).toEqual(bdContent.enemyTables!.dificil);
    const sum = (t: ModTable) => t.flat().reduce((n, c) => n + (c.m === 'x2' ? 2 : c.m === 'null' ? -2 : Number(c.m)), 0);
    const T = bdContent.enemyTables!;
    expect(sum(T['muy-facil'])).toBeLessThan(sum(T.facil));
    expect(sum(T.facil)).toBeLessThan(sum(T.estandar));
    expect(sum(T.estandar)).toBeLessThan(sum(T.dificil));
    expect(sum(T.dificil)).toBeLessThan(sum(T['muy-dificil']));
  });
});

describe('partidas al azar con objetos (no se rompe)', () => {
  const UPG: Record<number, string[]> = { 1: [], 2: [], 3: ['muralla-de-puas'], 4: ['empellon'], 5: ['estampida'] };
  const KITS: Record<number, string[]> = {
    1: [],
    2: ['colmillo-ponzonoso', 'gota-nectar-vigorizante'],
    3: ['escudo-de-boton', 'daga-espina-rosal', 'gota-agua-pura'],
    4: ['clavo-de-hierro', 'gota-nectar-vigorizante'],
    5: ['latigo-enredadera', 'martillo-de-resorte', 'aguja-imantada'],
  };
  for (const n of [2, 3, 4, 5])
    it(`escenario ${n}: 25 partidas usando objetos terminan sin errores`, () => {
      const kit = KITS[n].filter((_id, i, a) => !equipError(a.slice(0, i + 1).map(I), bdContent.scenarios[n].level));
      for (let seed = 1; seed <= 25; seed++) {
        let s = createGame(bdContent, n, 'tejon', UPG[n], seed * 31, { items: kit });
        let r = seed;
        const rnd = (k: number) => {
          r = (r * 1103515245 + 12345) % 2147483648;
          return r % k;
        };
        let guard = 0;
        while (s.phase !== 'won' && s.phase !== 'lost' && guard++ < 2000) {
          if (s.itemAsk) s = answerItemAsk(s, rnd(2) ? s.itemAsk.ids : []);
          else if (s.damage.length) {
            const o = damageOptions(s);
            s = resolveDamage(s, o.discardA.length && rnd(3) === 0 ? { type: 'discardA', cardId: o.discardA[0] } : { type: 'take' });
          } else if (s.phase === 'select') {
            if (s.hand.length >= 2 && rnd(6) > 0) s = chooseCards(s, [s.hand[0].id, s.hand[1].id], s.hand[rnd(2)].id);
            else s = chooseLongRest(s);
          } else if (s.phase === 'endRound') s = rnd(2) ? skipRest(s) : confirmShortRest(shortRest(s));
          else if (s.phase === 'turns' && s.current?.figureId === 'hero') {
            const ti = turnItems(s);
            if (ti.length && rnd(3) === 0) {
              const id = ti[0];
              const d = I(id);
              if (!Array.isArray(d.effects) && 'control' in d.effects) {
                const t = targetsInRange(s, d.effects.control.range)[0];
                const m = [...controlMoveOptions(s, t.id, 2)];
                const to = m.length ? m[0].split(',').map(Number) : null;
                s = heroUseItem(s, id, { targets: [t.id], ...(to ? { moveTo: { q: to[0], r: to[1] } } : {}) });
              } else s = heroUseItem(s, id);
              continue;
            }
            if (s.selection?.longRest) {
              s = heroLongRest(s, s.hand.length ? s.hand[0].id : s.discard[0].id);
              continue;
            }
            const p = playableHalves(s)[0];
            const card = s.inPlay.find((c) => c.id === p.cardId)!;
            const half = bdContent.heroes.tejon.cards.find((c) => c.id === card.id)!.sides[card.side][p.half];
            const choices: Record<number, { moveTo?: { q: number; r: number }; targets?: string[]; area?: number; items?: string[] }> = {};
            half.effects.forEach((e, i) => {
              if (e.type === 'move') {
                const m = [...heroMoveOptions(s, e.value, !!e.jump)];
                if (m.length) {
                  const [q, rr] = m[rnd(m.length)].split(',').map(Number);
                  choices[i] = { moveTo: { q, r: rr } };
                }
              }
              if (e.type === 'attack' && !e.targetMovedThrough && !e.allAdjacent && !e.area && !Object.values(choices).some((c) => c.moveTo)) {
                const t = targetsInRange(s, e.range ?? 1);
                if (t.length) choices[i] = { targets: t.slice(0, e.targets ?? 1).map((f) => f.id), items: rnd(2) ? attackItems(s, e) : [] };
              }
            });
            s = heroPlayHalf(s, { cardId: p.cardId, half: p.half, choices });
          } else s = runUntilInput(s);
        }
        expect(guard).toBeLessThan(2000);
        expect(living(s).length === 0 || s.phase === 'lost').toBe(true);
      }
    });
});
