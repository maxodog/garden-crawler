import { describe, expect, it } from 'vitest';
import { distance, key, neighbors, parseKey } from '../engine/hex';
import { bdContent } from './content';
import {
  answerItemAsk,
  attackItems,
  chooseCards,
  createGame,
  flipCandidates,
  hasteItems,
  infusions,
  heroMoveOptions,
  heroPlayHalf,
  heroUseItem,
  itemMoveBonus,
  living,
  moveItems,
  resolveDamage,
  runUntilInput,
  splashOptions,
  turnItems,
  type State,
} from './engine';
import { UPGRADES } from './testkit';
import type { Fx, ModTable } from './types';

const ZERO: ModTable = Array.from({ length: 6 }, () => [{ m: '0' }, { m: '0' }, { m: '0' }]);
const game = (n: number, items: string[], hero = 'tejon', seed = 7) => {
  const s = createGame(bdContent, n, hero, UPGRADES[hero][n], seed, { items });
  s.mods.hero.table = ZERO;
  s.mods.enemy.table = ZERO;
  s.hero.hp = s.hero.maxHp = 100;
  return s;
};
const evs = <T extends Fx['t']>(s: State, t: T) => (s.fx ?? []).filter((e) => e.t === t) as Extract<Fx, { t: T }>[];
const heroTurn = (s: State, cards: string[], lead = cards[0]) => {
  s = chooseCards(s, cards, lead);
  s.order = [{ kind: 'hero', initiative: 1 }];
  return runUntilInput(s);
};
const floorKeys = (s: State) => Object.keys(s.tiles).filter((k) => s.tiles[k].kind === 'floor');
const occupied = (s: State, k: string) => k === key(s.hero.pos) || living(s).some((e) => key(e.pos) === k);

describe('objetos de las cartas 6 a 10 (mitad de arriba)', () => {
  it('los cinco están en su escenario y cada uno tiene su efecto cargado', () => {
    const want: Record<number, string> = { 6: 'polen-de-dulcamara', 7: 'polvo-inestable', 8: 'rodela-de-castana', 9: 'aceite-de-engranes', 10: 'gota-de-brebaje-de-aguante' };
    for (const [n, id] of Object.entries(want)) {
      expect(bdContent.scenarios[Number(n)].items[0]).toBe(id);
      expect(bdContent.items![id].scenario).toBe(Number(n));
    }
  });

  it('Aceite de engranes: +2 de movimiento a un efecto de mover, se gasta solo si lo usas', () => {
    let s = game(2, ['aceite-de-engranes']);
    s = heroTurn(s, ['zarpazo-con-escudo', 'aguijon-de-repuesto']);
    expect(moveItems(s)).toEqual(['aceite-de-engranes']);
    expect(itemMoveBonus(s, ['aceite-de-engranes'])).toBe(2);
    const near = heroMoveOptions(s, 4);
    const far = [...heroMoveOptions(s, 6)].find((k) => !near.has(k))!;
    expect(far).toBeDefined();
    expect(() => heroPlayHalf(s, { cardId: 'zarpazo-con-escudo', half: 'bottom', choices: { 0: { moveTo: parseKey(far) } } })).toThrow();
    // Un destino dentro del alcance base no gasta el objeto aunque se ofrezca.
    const close = [...near].find((k) => k !== key(s.hero.pos))!;
    const free = heroPlayHalf(s, { cardId: 'zarpazo-con-escudo', half: 'bottom', choices: { 0: { moveTo: parseKey(close), items: ['aceite-de-engranes'] } } });
    expect(key(free.hero.pos)).toBe(close);
    expect(free.items![0].status).toBe('ready');
    // Sin moverse no se gasta.
    const idle = heroPlayHalf(s, { cardId: 'zarpazo-con-escudo', half: 'bottom', choices: { 0: { items: ['aceite-de-engranes'] } } });
    expect(idle.items![0].status).toBe('ready');
    const t = heroPlayHalf(s, { cardId: 'zarpazo-con-escudo', half: 'bottom', choices: { 0: { moveTo: parseKey(far), items: ['aceite-de-engranes'] } } });
    expect(key(t.hero.pos)).toBe(far);
    expect(t.items![0].status).toBe('spent');
  });

  it('Rodela de castaña: Escudo 1 y Represalia 1 contra el ataque del enemigo que la provoca', () => {
    let s = game(3, ['rodela-de-castana']);
    const e = s.enemies[0];
    e.hp = e.maxHp = 50;
    e.pos = neighbors(s.hero.pos).find((x) => s.tiles[key(x)]?.kind === 'floor' && !occupied(s, key(x)))!;
    s = chooseCards(s, ['aguijon-de-repuesto', 'tajo-saltarin'], 'tajo-saltarin');
    const col = s.defs.enemies[e.defId].actions.findIndex((a) => a.effects.some((x) => x.type === 'attack'));
    s.enemyCols[e.defId] = col;
    s.order = [{ kind: 'enemy', figureId: e.id, initiative: 1 }];
    s = runUntilInput(s);
    expect(s.itemAsk?.ids).toEqual(['rodela-de-castana']);
    s = answerItemAsk(s, ['rodela-de-castana']);
    expect(s.items![0].status).toBe('spent');
    while (s.damage.length) s = resolveDamage(s, { type: 'take' });
    const shieldEv = evs(s, 'shield').find((x) => x.op === 'gain' && x.id === 'hero');
    expect(shieldEv?.value).toBe(1);
    expect(evs(s, 'retaliate').filter((x) => x.id === 'hero').map((x) => x.op)).toEqual(['gain', 'end']);
    expect(s.enemies[0].hp).toBe(50 - 1);
    expect(s.attackRetaliate).toEqual([]);
  });

  it('Polvo inestable: el ataque a distancia de un objetivo golpea también a dos casillas contiguas; se pierde', () => {
    let s = game(4, ['polvo-inestable']);
    for (const e of s.enemies) e.hp = e.maxHp = 50;
    const ring = (h: { q: number; r: number }) => neighbors(h);
    const T = floorKeys(s).find((k) => distance(parseKey(k), s.hero.pos) === 3 && !occupied(s, k))!;
    const rt = ring(parseKey(T));
    const i = rt.findIndex((a, j) => {
      const b = rt[(j + 1) % 6];
      return [a, b].every((x) => s.tiles[key(x)]?.kind === 'floor' && key(x) !== key(s.hero.pos)) && distance(a, s.hero.pos) > 0;
    });
    expect(i).toBeGreaterThanOrEqual(0);
    s.enemies[0].pos = parseKey(T);
    s.enemies[1].pos = rt[i];
    s.enemies[2].pos = rt[(i + 1) % 6];
    s.enemies[3].pos = floorKeys(s).map(parseKey).find((h) => distance(h, parseKey(T)) >= 3 && !living(s).some((f) => key(f.pos) === key(h)) && key(h) !== key(s.hero.pos))!;
    s = heroTurn(s, ['aguijon-de-repuesto', 'zarpazo-con-escudo']);
    const eff = { type: 'attack' as const, value: 3, range: 3 };
    expect(attackItems(s, eff)).toEqual(['polvo-inestable']);
    expect(attackItems(s, { type: 'attack', value: 3 })).toEqual([]);
    expect(attackItems(s, { ...eff, targets: 2 })).toEqual([]);
    expect(splashOptions(s, 'e1').some((o) => o.targets.length === 2)).toBe(true);
    s = heroPlayHalf(s, { cardId: 'aguijon-de-repuesto', half: 'top', choices: { 0: { targets: ['e1'], items: ['polvo-inestable'] } } });
    expect(s.enemies.slice(0, 3).map((e) => e.hp < 50)).toEqual([true, true, true]);
    expect(s.enemies[3].hp).toBe(50);
    expect(s.items![0].status).toBe('lost');
  });

  it('Gota de brebaje de aguante: voltea a A una carta de nivel 1 de la mano o el descarte (no de nivel 2)', () => {
    let s = game(3, ['gota-de-brebaje-de-aguante']);
    s = heroTurn(s, ['aguijon-de-repuesto', 'tajo-saltarin']);
    expect(turnItems(s)).toEqual([]); // todo está en A
    const l2 = s.hand.find((c) => bdContent.heroes.tejon.cards.find((x) => x.id === c.id)!.level === 2)!;
    const l1 = s.hand.find((c) => bdContent.heroes.tejon.cards.find((x) => x.id === c.id)!.level === 1)!;
    l2.side = 'B';
    expect(flipCandidates(s, 1)).toEqual([]);
    expect(turnItems(s)).toEqual([]);
    l1.side = 'B';
    expect(flipCandidates(s, 1)).toEqual([l1.id]);
    expect(flipCandidates(s)).toEqual([l2.id, l1.id].sort((a, b) => s.hand.findIndex((c) => c.id === a) - s.hand.findIndex((c) => c.id === b)));
    expect(turnItems(s)).toEqual(['gota-de-brebaje-de-aguante']);
    expect(() => heroUseItem(s, 'gota-de-brebaje-de-aguante', { cardId: l2.id })).toThrow();
    expect(() => heroUseItem(s, 'gota-de-brebaje-de-aguante')).toThrow();
    const t = heroUseItem(s, 'gota-de-brebaje-de-aguante', { cardId: l1.id });
    expect(t.hand.find((c) => c.id === l1.id)!.side).toBe('A');
    expect(t.items![0].status).toBe('lost');
    expect(evs(t, 'card').some((x) => x.cardId === l1.id && x.side === 'A' && x.from === 'hand' && x.to === 'hand')).toBe(true);
    // Del descarte también.
    const d = game(3, ['gota-de-brebaje-de-aguante']);
    const dd = heroTurn(d, ['aguijon-de-repuesto', 'tajo-saltarin']);
    const c = dd.hand.splice(dd.hand.findIndex((x) => bdContent.heroes.tejon.cards.find((y) => y.id === x.id)!.level === 1), 1)[0];
    c.side = 'B';
    dd.discard.push(c);
    const used = heroUseItem(dd, 'gota-de-brebaje-de-aguante', { cardId: c.id });
    expect(used.discard.find((x) => x.id === c.id)!.side).toBe('A');
  });

  it('Polen de dulcamara: tras el ataque de un enemigo, gastar tierra u oscuridad lo envenena', () => {
    let s = game(12, ['polen-de-dulcamara']);
    s.hand = [];
    s.createdElements = 1;
    const e = s.enemies[0];
    s.enemies = [e];
    e.pos = neighbors(s.hero.pos).find((x) => s.tiles[key(x)]?.kind === 'floor')!;
    s.phase = 'turns';
    s.enemyCols = { [e.defId]: s.defs.enemies[e.defId].actions.findIndex((a) => a.effects.some((x) => x.type === 'attack')) };
    s.order = [{ kind: 'enemy', figureId: e.id, initiative: 10 }];
    s.orderIndex = 0;
    s.current = null;
    s = runUntilInput(s);
    while (s.damage.length) s = resolveDamage(s, { type: 'take' });
    expect(s.itemAsk?.ids).toEqual(['polen-de-dulcamara']);
    s = answerItemAsk(s, ['polen-de-dulcamara']);
    expect(s.enemies[0].conditions.map((c) => c.c)).toContain('poison');
    expect(s.items![0].status).toBe('ready');
  });
});

describe('objetos de la 16 a la 19', () => {
  it('Gota de elixir de aguante: voltea cualquier carta en B', () => {
    let s = game(2, ['gota-de-elixir-de-aguante']);
    s = heroTurn(s, ['aguijon-de-repuesto', 'tajo-saltarin']);
    s.hand[0].side = 'B';
    expect(turnItems(s)).toEqual(['gota-de-elixir-de-aguante']);
    s = heroUseItem(s, 'gota-de-elixir-de-aguante', { cardId: s.hand[0].id });
    expect(s.hand[0].side).toBe('A');
  });

  it('Gota de elixir de prisa: tras la acción de arriba haces también la de abajo de esa carta, y el segundo turno sigue libre', () => {
    let s = game(2, ['gota-de-elixir-de-prisa']);
    const e = s.enemies[0];
    e.hp = e.maxHp = 50;
    e.pos = neighbors(s.hero.pos).find((x) => s.tiles[key(x)]?.kind === 'floor' && !occupied(s, key(x)))!;
    s = heroTurn(s, ['zarpazo-con-escudo', 'aguijon-de-repuesto']);
    expect(hasteItems(s)).toEqual(['gota-de-elixir-de-prisa']);
    const dest = [...heroMoveOptions(s, 4)].find((k) => k !== key(s.hero.pos))!;
    // No vale con la mitad de abajo ni con las básicas.
    expect(() => heroPlayHalf(s, { cardId: 'aguijon-de-repuesto', half: 'bottom', haste: 'gota-de-elixir-de-prisa' })).toThrow();
    expect(() => heroPlayHalf(s, { cardId: 'zarpazo-con-escudo', half: 'top', basic: true, haste: 'gota-de-elixir-de-prisa' })).toThrow();
    s = heroPlayHalf(s, {
      cardId: 'zarpazo-con-escudo',
      half: 'top',
      choices: { 0: { targets: [e.id] } },
      haste: 'gota-de-elixir-de-prisa',
      hasteChoices: { 0: { moveTo: parseKey(dest) } },
    });
    expect(s.enemies[0].hp).toBe(50 - Math.max(0, 3 - (s.defs.enemies[e.defId].shield ?? 0)));
    expect(key(s.hero.pos)).toBe(dest);
    expect(s.items![0].status).toBe('lost');
    expect(s.heroTurn!.used).toHaveLength(1);
    // Queda libre la mitad de abajo de la otra carta.
    expect(playable(s)).toContain('aguijon-de-repuesto:bottom');
    expect(playable(s)).not.toContain('zarpazo-con-escudo:bottom');
  });

  it('Gota de brebaje de fuerza: quedas Fortalecido', () => {
    let s = game(2, ['gota-de-brebaje-de-fuerza']);
    s = heroTurn(s, ['aguijon-de-repuesto', 'tajo-saltarin']);
    expect(turnItems(s)).toEqual(['gota-de-brebaje-de-fuerza']);
    s = heroUseItem(s, 'gota-de-brebaje-de-fuerza');
    expect(s.hero.conditions.map((c) => c.c)).toContain('strengthen');
    expect(s.items![0].status).toBe('lost');
  });

  it('Gema de arcoíris: gastar un elemento cualquiera suma +1 de ataque; sin elemento no se ofrece', () => {
    const play = (withEl: boolean) => {
      let s = game(2, ['gema-de-arcoiris']);
      s.createdElements = withEl ? 1 : 0;
      const e = s.enemies[0];
      e.hp = e.maxHp = 50;
      e.pos = neighbors(s.hero.pos).find((x) => s.tiles[key(x)]?.kind === 'floor' && !occupied(s, key(x)))!;
      s = heroTurn(s, ['lomo-firme', 'aguijon-de-repuesto']);
      return { s, e };
    };
    const { s: a, e } = play(true);
    expect(attackItems(a, { type: 'attack', value: 3 })).toEqual(['gema-de-arcoiris']);
    const r = heroPlayHalf(a, { cardId: 'aguijon-de-repuesto', half: 'bottom', choices: { 0: { targets: [e.id], items: ['gema-de-arcoiris'] } } });
    expect(evs(r, 'mod')[0].total).toBe(2 + 1);
    expect(r.items![0].status).toBe('spent');
    const n = play(false).s;
    for (const i of infusions(n)) n.consumed.push(i.key);
    expect(attackItems(n, { type: 'attack', value: 3 })).toEqual([]);
  });

  it('Cortaplumas: ataque cuerpo a cuerpo con +1, Perforar 2 y Herida', () => {
    let s = game(2, ['cortaplumas']);
    const e = s.enemies[0];
    e.hp = e.maxHp = 50;
    e.pos = neighbors(s.hero.pos).find((x) => s.tiles[key(x)]?.kind === 'floor' && !occupied(s, key(x)))!;
    s = heroTurn(s, ['aguijon-de-repuesto', 'zarpazo-con-escudo']);
    expect(attackItems(s, { type: 'attack', value: 3 })).toEqual(['cortaplumas']);
    expect(attackItems(s, { type: 'attack', value: 3, range: 3 })).toEqual([]);
    s = heroPlayHalf(s, { cardId: 'aguijon-de-repuesto', half: 'bottom', choices: { 0: { targets: [e.id], items: ['cortaplumas'] } } });
    expect(evs(s, 'mod')[0].total).toBe(2 + 1);
    expect(s.enemies[0].conditions.map((c) => c.c)).toContain('wound');
    expect(s.items![0].status).toBe('spent');
  });

  it('Rodela de nácar: Escudo 1 de la ronda y un elemento comodín', () => {
    let s = game(2, ['rodela-de-nacar']);
    s = heroTurn(s, ['aguijon-de-repuesto', 'tajo-saltarin']);
    s = heroUseItem(s, 'rodela-de-nacar');
    expect(s.createdElements).toBe(1);
    expect(s.roundItems!.some((x) => x.type === 'shield')).toBe(true);
    expect(s.items![0].status).toBe('spent');
  });
});

const playable = (s: State) => {
  // Mitades jugables como «carta:mitad».
  const out: string[] = [];
  for (const cardId of s.selection!.cards)
    for (const half of ['top', 'bottom'] as const)
      if (!s.heroTurn!.used.some((x) => x.cardId === cardId) && !s.heroTurn!.used.some((x) => x.half === half)) out.push(`${cardId}:${half}`);
  return out;
};
