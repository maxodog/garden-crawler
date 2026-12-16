// Motor de reglas de Bugs Dungeon (modo equivalencia). Funciones puras: reciben un estado y devuelven uno nuevo.
import type { Hex } from '../engine/types';
import { distance, key, neighbors, parseKey, sameHex } from '../engine/hex';
import { randomInt, rollD6 } from '../engine/rng';
import { parseMap } from './maps';
import type {
  BdCard,
  BdCondition,
  BdEffect,
  BdElement,
  BdEnemy,
  BdHalf,
  BdHazard,
  BdHero,
  BdItem,
  BdScenario,
  Duration,
  ModCell,
  ModTable,
} from './types';

// ---------- Tipos del estado ----------

export type Side = 'A' | 'B';
export type HalfName = 'top' | 'bottom';
export type CardState = { id: string; side: Side };
export type Cond = { c: BdCondition; t: number };
export type Ret = { value: number; range: number; conditions: BdCondition[] };

export type Fig = {
  id: string;
  kind: 'hero' | 'enemy';
  defId: string;
  n: number;
  name: string;
  pos: Hex;
  hp: number;
  maxHp: number;
  conditions: Cond[];
  roundShield: number;
  roundRetaliate: Ret[];
  /** Bonificaciones de ronda de la columna del enemigo: se activan al terminar su turno. */
  afterTurn?: { shield: number; retaliate: Ret[] };
};

export type Active = { card: CardState; half: HalfName; duration: Duration; effects: BdEffect[] };
export type Tile = { kind: 'floor' | 'obstacle' | 'difficult' | 'hazard'; hazard?: BdHazard };
export type Actor = { kind: 'hero'; initiative: number } | { kind: 'enemy'; figureId: string; initiative: number };
export type Damage = { amount: number; conditions: BdCondition[]; source: string };
/** Sucesos para animar en pantalla (no afectan las reglas). */
export type Fx =
  | { n: number; t: 'move'; id: string; path: string[]; jump?: boolean; forced?: boolean }
  | { n: number; t: 'attack'; from: string; to: string; dmg: number; ranged: boolean }
  | { n: number; t: 'hit'; id: string; amount: number }
  | { n: number; t: 'die'; id: string; defId: string; pos: Hex }
  | { n: number; t: 'heal'; id: string }
  /** Tirada del dado de modificadores: tabla completa, fila en juego, columnas salidas (0-2) y cuál se usó. */
  | { n: number; t: 'mod'; id: string; to?: string; table: ModTable; row: number; rows: number; cells: ModCell[]; picks: number[]; used: number; value: number; total: number; two?: 'adv' | 'dis' };
type FxIn = Fx extends infer F ? (F extends Fx ? Omit<F, 'n'> : never) : never;
export type Phase = 'setup' | 'select' | 'turns' | 'endRound' | 'won' | 'lost';

export type BdContent = {
  scenarios: Record<number, BdScenario>;
  enemies: Record<string, BdEnemy>;
  heroes: Record<string, BdHero>;
  baseTable: ModTable;
  enemyTable: ModTable;
  /** Tablas de enemigos por dificultad (la clave «estandar» es la normal). */
  enemyTables?: Record<string, ModTable>;
  items?: Record<string, BdItem>;
};

/** Objeto equipado en el escenario: listo, gastado (se recupera con descanso largo) o perdido. */
export type ItemState = { id: string; status: 'ready' | 'spent' | 'lost' };
export type GameOptions = { items?: string[]; difficulty?: string };

/** Dificultad de los enemigos: cambia su tabla de modificadores; se elige al empezar cada escenario. */
export const DIFFICULTIES: { id: string; name: string }[] = [
  { id: 'muy-facil', name: 'Muy fácil' },
  { id: 'facil', name: 'Fácil' },
  { id: 'estandar', name: 'Estándar' },
  { id: 'dificil', name: 'Difícil' },
  { id: 'muy-dificil', name: 'Muy difícil' },
];

export type State = {
  version: 1;
  rng: number;
  scenario: { number: number; name: string; level: number; layout: BdScenario['layout'] };
  defs: { hero: BdHero; enemies: Record<string, BdEnemy>; items?: Record<string, BdItem> };
  /** Objetos equipados (partidas viejas no lo tienen). */
  items?: ItemState[];
  /** Efectos de objetos que duran hasta el fin de la ronda (p. ej. +1 a todos los ataques). */
  roundItems?: BdEffect[];
  /** Pregunta pendiente: ¿usar un objeto ahora? (p. ej. al recibir un ataque). */
  itemAsk?: null | { when: 'enemyAttack'; ids: string[]; attacker: string };
  /** Escudo de objetos contra el ataque en curso. */
  attackShield?: number;
  difficulty?: string;
  tiles: Record<string, Tile>;
  hero: Fig;
  enemies: Fig[];
  hand: CardState[];
  inPlay: CardState[];
  discard: CardState[];
  lost: CardState[];
  active: Active[];
  round: number;
  phase: Phase;
  objectiveMet: boolean;
  mods: { hero: { table: ModTable; row: number }; enemy: { table: ModTable; row: number } };
  enemyCols: Record<string, number>;
  consumed: string[];
  order: Actor[];
  orderIndex: number;
  selection: null | { cards: string[]; initiativeCard: string | null; longRest: boolean };
  heroTurn: null | { used: { cardId: string; half: HalfName; basic: boolean }[]; movedThrough: string[]; meleePierce?: number };
  turnCounter: number;
  current: null | { figureId: string; effectIndex: number; turnStart: number; askedAt?: number };
  damage: Damage[];
  restPick: null | { candidate: string; rerolled: boolean };
  log: string[];
  endReason?: string;
  /** Último resultado de modificador, para mostrarlo en pantalla. */
  lastMod?: { who: string; cells: ModCell[]; used: ModCell };
  fx?: Fx[];
  fxSeq?: number;
};

// ---------- Utilidades ----------

const clone = <T>(x: T): T => structuredClone(x);
function pure<A extends unknown[]>(fn: (s: State, ...a: A) => void) {
  return (state: State, ...a: A): State => {
    const s = clone(state);
    fn(s, ...a);
    return s;
  };
}
function fx(s: State, e: FxIn) {
  s.fxSeq = (s.fxSeq ?? 0) + 1;
  (s.fx ??= []).push({ ...e, n: s.fxSeq } as Fx);
  if (s.fx.length > 60) s.fx.splice(0, s.fx.length - 60);
}
function log(s: State, m: string) {
  s.log.push(m);
  if (s.log.length > 120) s.log.splice(0, s.log.length - 120);
}

export const COND_NAMES: Record<BdCondition, string> = {
  wound: 'Herida',
  poison: 'Veneno',
  immobilize: 'Inmovilizado',
  disarm: 'Desarmado',
  muddle: 'Aturdido',
  strengthen: 'Fortalecido',
  invisible: 'Invisible',
};
export const ELEMENT_NAMES: Record<BdElement, string> = {
  fire: 'fuego',
  ice: 'hielo',
  air: 'aire',
  earth: 'tierra',
  light: 'luz',
  dark: 'oscuridad',
};
const TIMED: BdCondition[] = ['immobilize', 'disarm', 'muddle', 'strengthen', 'invisible'];

export const cardDef = (s: State, id: string): BdCard => {
  const c = s.defs.hero.cards.find((x) => x.id === id);
  if (!c) throw new Error(`Carta desconocida: ${id}`);
  return c;
};
const removeCard = (list: CardState[], id: string): CardState => {
  const i = list.findIndex((c) => c.id === id);
  if (i < 0) throw new Error(`La carta ${id} no está ahí`);
  return list.splice(i, 1)[0];
};
export const has = (f: Fig, c: BdCondition) => f.conditions.some((x) => x.c === c);
function addConds(s: State, f: Fig, cs: BdCondition[]) {
  for (const c of cs) {
    const e = f.conditions.find((x) => x.c === c);
    if (e) e.t = s.turnCounter;
    else f.conditions.push({ c, t: s.turnCounter });
  }
}
const rm = (f: Fig, c: BdCondition) => (f.conditions = f.conditions.filter((x) => x.c !== c));
export const living = (s: State) => s.enemies.filter((e) => e.hp > 0);
export const figure = (s: State, id: string): Fig => (id === 'hero' ? s.hero : s.enemies.find((e) => e.id === id)!);
export function occupant(s: State, h: Hex): Fig | undefined {
  if (s.hero.hp > 0 && sameHex(s.hero.pos, h)) return s.hero;
  return living(s).find((e) => sameHex(e.pos, h));
}

function heal(s: State, f: Fig, v: number) {
  if (has(f, 'poison')) {
    rm(f, 'poison');
    rm(f, 'wound');
    log(s, `${f.name} se cura del veneno.`);
    return;
  }
  rm(f, 'wound');
  fx(s, { t: 'heal', id: f.id });
  const b = f.hp;
  f.hp = Math.min(f.maxHp, f.hp + v);
  log(s, `${f.name} se cura ${f.hp - b}.`);
}

// ---------- Elementos ----------

export type Infusion = { key: string; elements: BdElement[]; label: string };

/** Elementos visibles: en cartas de la mano, en juego o activas, y en la columna de cada tipo de enemigo vivo. */
export function infusions(s: State): Infusion[] {
  const out: Infusion[] = [];
  for (const c of [...s.hand, ...s.inPlay, ...s.active.map((a) => a.card)]) {
    const side = cardDef(s, c.id).sides[c.side];
    if (side.element) out.push({ key: `c:${c.id}:${c.side}`, elements: [side.element], label: side.name });
  }
  for (const type of new Set(living(s).map((e) => e.defId))) {
    const col = s.enemyCols[type];
    if (col === undefined) continue;
    for (const eff of s.defs.enemies[type].actions[col].effects)
      if (eff.type === 'infuse') out.push({ key: `e:${type}`, elements: eff.elements, label: s.defs.enemies[type].name });
  }
  return out;
}
export const available = (s: State) => infusions(s).filter((i) => !s.consumed.includes(i.key));
function consume(s: State, elements: BdElement[]): boolean {
  const inf = available(s).find((i) => i.elements.some((e) => elements.includes(e)));
  if (!inf) return false;
  s.consumed.push(inf.key);
  const el = inf.elements.find((e) => elements.includes(e))!;
  log(s, `Se gasta ${ELEMENT_NAMES[el]}.`);
  return true;
}

// ---------- Bonificaciones del héroe ----------

const activeEffects = (s: State) => [...s.active.flatMap((a) => a.effects), ...(s.roundItems ?? [])];
export const heroShield = (s: State) =>
  activeEffects(s).reduce((n, e) => n + (e.type === 'shield' ? e.value : 0), 0);
export const heroAttackBonus = (s: State) =>
  activeEffects(s).reduce((n, e) => n + (e.type === 'attackBonus' ? e.value : 0), 0);
const heroRetaliate = (s: State): Ret[] =>
  activeEffects(s).flatMap((e) =>
    e.type === 'retaliate' ? [{ value: e.value, range: e.range ?? 1, conditions: e.conditions ?? [] }] : [],
  );
const heroAdvantage = (s: State) => activeEffects(s).some((e) => e.type === 'advantage');
const heroAttackConds = (s: State): BdCondition[] =>
  activeEffects(s).flatMap((e) => (e.type === 'attackConditions' ? e.conditions : []));

/** Quita una bonificación activa de un solo uso. Si la carta se jugó este turno, la retira el fin del turno. */
function useActive(s: State, a: Active) {
  s.active = s.active.filter((x) => x !== a);
  log(s, `Se usa ${cardDef(s, a.card.id).sides[a.card.side].name}.`);
  if (!s.inPlay.some((c) => c.id === a.card.id)) retire(s, a.card);
}
const findActive = (s: State, type: BdEffect['type']) => s.active.find((a) => a.effects.some((e) => e.type === type));

export const enemyShield = (s: State, f: Fig) => (s.defs.enemies[f.defId].shield ?? 0) + f.roundShield;
const enemyRetaliate = (s: State, f: Fig): Ret[] => {
  const d = s.defs.enemies[f.defId].retaliate;
  return [...(d ? [{ value: d.value, range: d.range ?? 1, conditions: [] }] : []), ...f.roundRetaliate];
};

// ---------- Creación ----------

export function heroCardsFor(hero: BdHero, upgrades: string[]): string[] {
  const base = hero.cards.filter((c) => c.level === 1).map((c) => c.id);
  return base.map((id) => upgrades.find((u) => hero.cards.find((c) => c.id === u)?.replaces === id) ?? id);
}

// ---------- Objetos: equipo ----------

/** Espacios según el manual: 2 manos (o un objeto a dos manos) y bolsillos = mitad del nivel, redondeada hacia arriba. */
export const equipSlots = (level: number) => ({ hands: 2, pockets: Math.ceil(level / 2) });
const handsOf = (d: BdItem) => (d.slot === 'twoHands' ? 2 : d.slot === 'hand' ? 1 : 0);

/** Motivo por el que no se puede llevar ese equipo, o null si vale. */
export function equipError(items: BdItem[], level: number): string | null {
  const sl = equipSlots(level);
  if (new Set(items.map((d) => d.id)).size !== items.length) return 'Objeto repetido';
  if (items.reduce((n, d) => n + handsOf(d), 0) > sl.hands) return 'Solo tienes 2 manos';
  const pockets = items.filter((d) => d.slot === 'pocket').length;
  if (pockets > sl.pockets) return `En el nivel ${level} solo puedes llevar ${sl.pockets} objeto(s) de bolsillo`;
  const cards = items.map((d) => d.scenario);
  if (new Set(cards).size !== cards.length) return 'Solo un objeto de cada carta de escenario a la vez';
  return null;
}

/**
 * Objetos que tiene un héroe al empezar un escenario: los de las cartas ya resueltas o saltadas
 * (las de número menor o igual al mayor escenario que ganó y las anteriores al que va a jugar).
 * Antes de ganar el escenario 1 no tiene ninguno.
 */
export function itemsOwned(ct: BdContent, done: number[], starting: number): string[] {
  if (!done.length) return [];
  const upTo = Math.max(...done, starting - 1);
  return Object.values(ct.scenarios)
    .filter((sc) => sc.number <= upTo)
    .sort((a, b) => a.number - b.number)
    .flatMap((sc) => sc.items)
    .filter((id) => !!ct.items?.[id]);
}

export function createGame(ct: BdContent, number: number, heroId: string, upgrades: string[], seed: number, opts: GameOptions = {}): State {
  const sc = ct.scenarios[number];
  const hd = ct.heroes[heroId];
  if (!sc || !hd) throw new Error('Escenario o héroe desconocido');
  if (upgrades.length !== Math.min(4, sc.level - 1)) throw new Error(`Debes mejorar ${sc.level - 1} carta(s)`);
  const itemDefs: Record<string, BdItem> = {};
  for (const id of opts.items ?? []) {
    const d = ct.items?.[id];
    if (!d) throw new Error(`Objeto desconocido: ${id}`);
    itemDefs[id] = d;
  }
  const equipErr = equipError(Object.values(itemDefs), sc.level);
  if (equipErr) throw new Error(equipErr);
  const difficulty = opts.difficulty ?? 'estandar';
  const enemyTable = difficulty === 'estandar' ? ct.enemyTable : ct.enemyTables?.[difficulty];
  if (!enemyTable) throw new Error(`Dificultad desconocida: ${difficulty}`);
  const p = parseMap(sc);
  const tiles: Record<string, Tile> = {};
  for (const [k, t] of p.tiles)
    tiles[k] = t.kind === 'hazard' ? { kind: 'hazard', hazard: sc.hazards![t.ch] } : { kind: t.kind };
  const enemyDefs: Record<string, BdEnemy> = {};
  const enemies: Fig[] = p.enemies.map(({ n, id, pos }) => {
    const d = ct.enemies[id];
    enemyDefs[id] = d;
    return {
      id: `e${n}`,
      kind: 'enemy',
      defId: id,
      n,
      name: `${d.name} ${n}`,
      pos,
      hp: d.hp,
      maxHp: d.hp,
      conditions: [],
      roundShield: 0,
      roundRetaliate: [],
    };
  });
  const maxHp = hd.hp[Math.min(sc.level, hd.hp.length) - 1];
  const table = sc.level <= 1 ? ct.baseTable : hd.modifiers[String(Math.min(5, sc.level))];
  const s: State = {
    version: 1,
    rng: seed | 0,
    scenario: { number, name: sc.name, level: sc.level, layout: sc.layout },
    defs: { hero: hd, enemies: enemyDefs, items: itemDefs },
    items: Object.keys(itemDefs).map((id) => ({ id, status: 'ready' as const })),
    roundItems: [],
    itemAsk: null,
    attackShield: 0,
    difficulty,
    tiles,
    hero: {
      id: 'hero',
      kind: 'hero',
      defId: hd.id,
      n: 0,
      name: hd.name,
      pos: p.start[0],
      hp: maxHp,
      maxHp,
      conditions: [],
      roundShield: 0,
      roundRetaliate: [],
    },
    enemies,
    hand: heroCardsFor(hd, upgrades).map((id) => ({ id, side: 'A' as Side })),
    inPlay: [],
    discard: [],
    lost: [],
    active: [],
    round: 0,
    phase: 'select',
    objectiveMet: false,
    mods: { hero: { table, row: 0 }, enemy: { table: enemyTable, row: 0 } },
    enemyCols: {},
    consumed: [],
    order: [],
    orderIndex: 0,
    selection: null,
    heroTurn: null,
    turnCounter: 0,
    current: null,
    damage: [],
    restPick: null,
    log: [],
  };
  log(s, `${number}. ${sc.name} — nivel ${sc.level}.`);
  startRound(s);
  return s;
}

// ---------- Rondas ----------

export const canRest = (s: State) => s.hand.length + s.discard.length >= 2;

function startRound(s: State) {
  s.round += 1;
  s.selection = null;
  s.heroTurn = null;
  s.order = [];
  s.orderIndex = 0;
  s.enemyCols = {};
  s.consumed = [];
  if (s.hand.length < 2 && !canRest(s)) return lose(s, 'Agotamiento: no puedes jugar 2 cartas ni descansar.');
  s.phase = 'select';
  log(s, `— Ronda ${s.round} —`);
}

function lose(s: State, why: string) {
  s.phase = 'lost';
  s.endReason = why;
  s.current = null;
  s.damage = [];
  log(s, why);
}

function beginTurns(s: State, heroIni: number) {
  for (const t of new Set(living(s).map((e) => e.defId))) {
    s.enemyCols[t] = Math.floor((rollD6(s) - 1) / 2);
    const col = s.defs.enemies[t].actions[s.enemyCols[t]];
    log(s, `${s.defs.enemies[t].name}: iniciativa ${col.initiative}.`);
  }
  const actors: Actor[] = [{ kind: 'hero', initiative: heroIni }];
  for (const e of living(s))
    actors.push({ kind: 'enemy', figureId: e.id, initiative: s.defs.enemies[e.defId].actions[s.enemyCols[e.defId]].initiative });
  s.order = actors.sort((a, b) => {
    if (a.initiative !== b.initiative) return a.initiative - b.initiative;
    if (a.kind === 'hero') return -1;
    if (b.kind === 'hero') return 1;
    const fa = figure(s, a.figureId), fb = figure(s, b.figureId);
    return fa.defId === fb.defId ? fa.n - fb.n : fa.defId < fb.defId ? -1 : 1;
  });
  s.orderIndex = 0;
  s.phase = 'turns';
}

export const chooseCards = pure((s: State, cards: string[], initiativeCard: string) => {
  if (s.phase !== 'select') throw new Error('No es momento de elegir cartas');
  if (cards.length !== 2 || cards[0] === cards[1] || !cards.includes(initiativeCard)) throw new Error('Elige 2 cartas');
  for (const id of cards) s.inPlay.push(removeCard(s.hand, id));
  const ini = s.inPlay.find((c) => c.id === initiativeCard)!;
  s.selection = { cards: [...cards], initiativeCard, longRest: false };
  beginTurns(s, cardDef(s, ini.id).sides[ini.side].initiative);
});

export const chooseLongRest = pure((s: State) => {
  if (s.phase !== 'select' || !canRest(s)) throw new Error('No puedes descansar');
  s.selection = { cards: [], initiativeCard: null, longRest: true };
  beginTurns(s, 99);
});

/** Retira una carta activa persistente (vuelve como si terminara: A→mano por B, B→descarte). */
export const dismissActive = pure((s: State, cardId: string) => {
  if (s.phase !== 'select') throw new Error('Solo al elegir cartas');
  const i = s.active.findIndex((a) => a.card.id === cardId);
  if (i < 0) throw new Error('No está activa');
  const [a] = s.active.splice(i, 1);
  retire(s, a.card);
  log(s, `Retiras ${cardDef(s, cardId).sides[a.card.side].name}.`);
});

function retire(s: State, c: CardState) {
  if (c.side === 'A') s.hand.push({ id: c.id, side: 'B' });
  else s.discard.push({ id: c.id, side: 'B' });
}

export const canStep = (s: State) => s.phase === 'turns' && !s.damage.length && !s.current && !s.itemAsk;

export const step = pure((s: State) => {
  if (!canStep(s)) throw new Error('No se puede avanzar');
  while (s.orderIndex < s.order.length) {
    const a = s.order[s.orderIndex];
    if (a.kind === 'hero') return startHeroTurn(s);
    const f = s.enemies.find((e) => e.id === a.figureId);
    if (!f || f.hp <= 0) {
      s.orderIndex += 1;
      continue;
    }
    return startEnemyTurn(s, f);
  }
  endRound(s);
});

export function runUntilInput(state: State): State {
  let s = state;
  while (canStep(s)) s = step(s);
  return s;
}

function endTurn(s: State, f: Fig) {
  const start = s.current?.turnStart ?? s.turnCounter;
  f.conditions = f.conditions.filter((x) => !(TIMED.includes(x.c) && x.t < start));
  if (f.afterTurn) {
    f.roundShield += f.afterTurn.shield;
    f.roundRetaliate.push(...f.afterTurn.retaliate);
    f.afterTurn = undefined;
  }
  s.current = null;
  s.heroTurn = f.kind === 'hero' ? null : s.heroTurn;
  s.orderIndex += 1;
  checkObjective(s);
}

function checkObjective(s: State) {
  if (!s.objectiveMet && living(s).length === 0) {
    s.objectiveMet = true;
    log(s, '¡Objetivo cumplido! El escenario termina al final de la ronda.');
  }
}

function endRound(s: State) {
  s.hero.roundShield = 0;
  s.roundItems = [];
  for (const e of s.enemies) {
    e.roundShield = 0;
    e.roundRetaliate = [];
  }
  for (const a of s.active.filter((x) => x.duration === 'round')) retire(s, a.card);
  s.active = s.active.filter((x) => x.duration !== 'round');
  if (s.objectiveMet) {
    s.phase = 'won';
    s.endReason = '¡Ganaste el escenario!';
    log(s, s.endReason);
    return;
  }
  if (s.discard.length > 0 && canRest(s)) s.phase = 'endRound';
  else startRound(s);
}

// ---------- Descansos ----------

export const shortRest = pure((s: State) => {
  if (s.phase !== 'endRound' || !canRest(s)) throw new Error('No puedes descansar');
  for (const c of s.discard) s.hand.push({ id: c.id, side: 'A' });
  s.discard = [];
  for (const c of s.hand) c.side = 'A';
  s.restPick = { candidate: s.hand[randomInt(s, s.hand.length)].id, rerolled: false };
});

export const shortRestReroll = pure((s: State) => {
  const p = s.restPick;
  if (!p || p.rerolled) throw new Error('No puedes cambiarla');
  s.hero.hp -= 1;
  log(s, `${s.hero.name} sufre 1 de daño para cambiar la carta perdida.`);
  if (s.hero.hp <= 0) return lose(s, `${s.hero.name} cayó.`);
  const others = s.hand.filter((c) => c.id !== p.candidate);
  s.restPick = { candidate: others[randomInt(s, others.length)].id, rerolled: true };
});

export const confirmShortRest = pure((s: State) => {
  if (!s.restPick) throw new Error('Sin descanso corto');
  s.lost.push(removeCard(s.hand, s.restPick.candidate));
  log(s, `Descanso corto: pierdes ${cardDef(s, s.restPick.candidate).sides.A.name}.`);
  s.restPick = null;
  startRound(s);
});

export const skipRest = pure((s: State) => {
  if (s.phase !== 'endRound' || s.restPick) throw new Error('No es fin de ronda');
  startRound(s);
});

export const heroLongRest = pure((s: State, loseId: string) => {
  if (!s.selection?.longRest || s.current?.figureId !== 'hero' || s.damage.length) throw new Error('No puedes');
  for (const c of s.discard) s.hand.push({ id: c.id, side: 'A' });
  s.discard = [];
  for (const c of s.hand) c.side = 'A';
  s.lost.push(removeCard(s.hand, loseId));
  log(s, `Descanso largo: pierdes ${cardDef(s, loseId).sides.A.name}.`);
  heal(s, s.hero, 2);
  for (const it of s.items ?? [])
    if (it.status === 'spent') {
      it.status = 'ready';
      log(s, `Recuperas ${itemDef(s, it.id).name}.`);
    }
  endTurn(s, s.hero);
});

// ---------- Daño al héroe ----------

function hurtHero(s: State, amount: number, conditions: BdCondition[], source: string, attack = false) {
  if (amount > 0) {
    const neg = findActive(s, 'negateNext');
    if (neg) {
      const e = neg.effects.find((x) => x.type === 'negateNext') as Extract<BdEffect, { type: 'negateNext' }>;
      log(s, `${s.hero.name} anula el daño (${source}).`);
      useActive(s, neg);
      if (!(e.effects && attack)) addConds(s, s.hero, conditions);
      return;
    }
  }
  if (amount <= 0) {
    addConds(s, s.hero, conditions);
    return;
  }
  s.damage.push({ amount, conditions, source });
}

export function damageOptions(s: State) {
  return {
    discardA: s.hand.filter((c) => c.side === 'A').map((c) => c.id),
    discardB: s.hand.filter((c) => c.side === 'B').map((c) => c.id),
    lose: [...s.hand, ...s.discard].map((c) => c.id),
  };
}

export type DamageChoice =
  | { type: 'take' }
  | { type: 'discardA'; cardId: string }
  | { type: 'discardB'; cardIds: string[] }
  | { type: 'lose'; cardId: string };

export const resolveDamage = pure((s: State, ch: DamageChoice) => {
  const d = s.damage[0];
  if (!d) throw new Error('No hay daño pendiente');
  const h = s.hero;
  if (ch.type === 'take') {
    h.hp -= d.amount;
    log(s, `${h.name} sufre ${d.amount} (${d.source}).`);
  } else if (ch.type === 'discardA') {
    const c = s.hand.find((x) => x.id === ch.cardId && x.side === 'A');
    if (!c) throw new Error('Debe ser una carta A de la mano');
    s.discard.push(removeCard(s.hand, c.id));
    log(s, `Evitas el daño descartando ${cardDef(s, c.id).sides.A.name}.`);
  } else if (ch.type === 'discardB') {
    if (ch.cardIds.length !== 2 || ch.cardIds.some((id) => s.hand.find((x) => x.id === id)?.side !== 'B'))
      throw new Error('Deben ser 2 cartas B de la mano');
    for (const id of ch.cardIds) s.discard.push(removeCard(s.hand, id));
    log(s, 'Evitas el daño descartando 2 cartas.');
  } else {
    const from = s.hand.find((x) => x.id === ch.cardId) ? s.hand : s.discard;
    s.lost.push(removeCard(from, ch.cardId));
    log(s, `Evitas el daño perdiendo ${cardDef(s, ch.cardId).sides.A.name}.`);
  }
  if (h.hp > 0) addConds(s, h, d.conditions);
  s.damage.shift();
  if (h.hp <= 0) return lose(s, `${h.name} cayó.`);
  if (s.damage.length) return;
  if (s.current && s.current.figureId !== 'hero') continueEnemy(s);
  else if (s.current?.figureId === 'hero' && s.heroTurn && s.heroTurn.used.length === 2) finishHeroTurn(s);
});

// ---------- Movimiento ----------

type PathInfo = { cost: number; hazards: number; prev: string | null };

/** Dijkstra por (peligros, costo). Saltar/volar ignora figuras, obstáculos, terreno difícil y peligros. */
function paths(s: State, mover: Fig, mode: 'walk' | 'jump' | 'fly', limit = Infinity): Map<string, PathInfo> {
  const startK = key(mover.pos);
  const out = new Map<string, PathInfo>([[startK, { cost: 0, hazards: 0, prev: null }]]);
  const open = [startK];
  const better = (a: PathInfo, b: PathInfo) => a.hazards < b.hazards || (a.hazards === b.hazards && a.cost < b.cost);
  while (open.length) {
    open.sort((a, b) => {
      const x = out.get(a)!, y = out.get(b)!;
      return x.hazards - y.hazards || x.cost - y.cost;
    });
    const cur = open.shift()!;
    const base = out.get(cur)!;
    for (const n of neighbors(parseKey(cur))) {
      const k = key(n);
      const t = s.tiles[k];
      if (!t) continue;
      if (mode === 'walk') {
        if (t.kind === 'obstacle') continue;
        const occ = occupant(s, n);
        if (occ && occ.kind !== mover.kind) continue;
      }
      const cost = base.cost + (mode === 'walk' && t.kind === 'difficult' ? 2 : 1);
      if (cost > limit) continue;
      const hz = base.hazards + (mode === 'walk' && t.kind === 'hazard' ? 1 : 0);
      const info = { cost, hazards: hz, prev: cur };
      if (!out.has(k) || better(info, out.get(k)!)) {
        out.set(k, info);
        open.push(k);
      }
    }
  }
  return out;
}

const canEnd = (s: State, mover: Fig, k: string) => {
  const t = s.tiles[k];
  if (!t || t.kind === 'obstacle') return false;
  const o = occupant(s, parseKey(k));
  return !o || o === mover;
};

/**
 * Rutas del héroe: para cada casilla y cada costo exacto ≤ movimiento, el camino con menos trampas.
 * Así llega a todo lo que alcanza y, entre caminos posibles, pisa las menos trampas.
 */
function heroRoutes(s: State, value: number, jump: boolean): Map<string, string[]> {
  return figureRoutes(s, s.hero, value, jump, 'min');
}

/** Rutas de una figura (héroe, o enemigo controlado: el jugador prefiere pasar por trampas, sin repetir casillas). */
export function figureRoutes(s: State, mover: Fig, value: number, jump: boolean, prefer: 'min' | 'max'): Map<string, string[]> {
  type Node = { hz: number; path: string[] };
  const startK = key(mover.pos);
  const layers: Map<string, Node>[] = [new Map([[startK, { hz: 0, path: [] }]])];
  const worse = (cur: Node | undefined, hz: number) => !cur || (prefer === 'min' ? cur.hz > hz : cur.hz < hz);
  const best = new Map<string, Node>();
  for (let c = 1; c <= value; c++) layers.push(new Map());
  for (let c = 0; c < value; c++)
    for (const [k, node] of layers[c])
      for (const n of neighbors(parseKey(k))) {
        const nk = key(n);
        const t = s.tiles[nk];
        if (!t) continue;
        if (!jump) {
          if (t.kind === 'obstacle') continue;
          const o = occupant(s, n);
          if (o && o.kind !== mover.kind) continue;
        }
        if (prefer === 'max' && (nk === startK || node.path.includes(nk))) continue;
        const nc = c + (!jump && t.kind === 'difficult' ? 2 : 1);
        if (nc > value) continue;
        const hz = node.hz + (!jump && t.kind === 'hazard' ? 1 : 0);
        if (worse(layers[nc].get(nk), hz)) layers[nc].set(nk, { hz, path: [...node.path, nk] });
      }
  for (let c = 1; c <= value; c++)
    for (const [k, node] of layers[c]) {
      if (!canEnd(s, mover, k) || k === startK) continue;
      const hz = jump ? (s.tiles[k].kind === 'hazard' ? 1 : 0) : node.hz;
      if (worse(best.get(k), hz)) best.set(k, { hz, path: node.path });
    }
  return new Map([...best].map(([k, v]) => [k, v.path]));
}

export function controlMoveOptions(s: State, enemyId: string, value: number): Set<string> {
  const f = s.enemies.find((e) => e.id === enemyId);
  if (!f || f.hp <= 0 || has(f, 'immobilize')) return new Set();
  return new Set(figureRoutes(s, f, value, !!s.defs.enemies[f.defId].flying, 'max').keys());
}

export function heroMoveOptions(s: State, value: number, jump = false): Set<string> {
  if (has(s.hero, 'immobilize')) return new Set();
  return new Set(heroRoutes(s, value, jump).keys());
}

function pathTo(map: Map<string, PathInfo>, k: string): string[] {
  const out: string[] = [];
  let cur: string | null = k;
  while (cur && map.get(cur)!.prev !== null) {
    out.unshift(cur);
    cur = map.get(cur)!.prev;
  }
  return out;
}

function enterHazard(s: State, f: Fig, k: string) {
  const t = s.tiles[k];
  if (t?.kind !== 'hazard' || !t.hazard) return;
  if (f.kind === 'enemy' && s.defs.enemies[f.defId].flying) return;
  log(s, `${f.name} pisa una trampa.`);
  fx(s, { t: 'hit', id: f.id, amount: t.hazard.damage });
  if (f.kind === 'hero') hurtHero(s, t.hazard.damage, t.hazard.conditions ?? [], 'trampa');
  else damageEnemy(s, f, t.hazard.damage, t.hazard.conditions ?? []);
}

/** Un enemigo entra en una casilla: trampas y emboscadas del héroe. */
function enemyEnters(s: State, f: Fig, k: string) {
  enterHazard(s, f, k);
  if (f.hp <= 0) return;
  const amb = findActive(s, 'ambush');
  if (!amb) return;
  const e = amb.effects.find((x) => x.type === 'ambush') as Extract<BdEffect, { type: 'ambush' }>;
  if (distance(parseKey(k), s.hero.pos) > e.range) return;
  log(s, `¡Emboscada! ${f.name} sufre ${e.damage}.`);
  fx(s, { t: 'hit', id: f.id, amount: e.damage });
  useActive(s, amb);
  damageEnemy(s, f, e.damage, []);
}

function damageEnemy(s: State, f: Fig, amount: number, conds: BdCondition[]) {
  f.hp -= amount;
  if (f.hp <= 0) {
    f.hp = 0;
    f.conditions = [];
    fx(s, { t: 'die', id: f.id, defId: f.defId, pos: { ...f.pos } });
    log(s, `${f.name} fue derrotado.`);
    checkObjective(s);
    return;
  }
  addConds(s, f, conds);
}

// ---------- Ataques ----------

const ROT = (h: [number, number], times: number): [number, number] => {
  let [q, r] = h;
  for (let i = 0; i < times; i++) [q, r] = [-r, q + r];
  return [q, r];
};
const MIRROR = ([q, r]: [number, number]): [number, number] => [q + r, -r];

/** Orientaciones posibles de un área (6 giros × espejo) con los enemigos que toca cada una. */
export function areaOptions(s: State, area: [number, number][]): { hexes: string[]; targets: string[] }[] {
  const seen = new Set<string>();
  const out: { hexes: string[]; targets: string[] }[] = [];
  for (const m of [false, true])
    for (let r = 0; r < 6; r++) {
      const hexes = area.map((o) => {
        const [dq, dr] = ROT(m ? MIRROR(o) : o, r);
        return key({ q: s.hero.pos.q + dq, r: s.hero.pos.r + dr });
      });
      const targets = living(s)
        .filter((e) => hexes.includes(key(e.pos)))
        .map((e) => e.id)
        .sort();
      const sig = targets.join(',');
      if (!targets.length || seen.has(sig)) continue;
      seen.add(sig);
      out.push({ hexes, targets });
    }
  return out;
}

export function targetsInRange(s: State, range: number): Fig[] {
  return living(s).filter((e) => distance(e.pos, s.hero.pos) <= range);
}

const cellBonus = (c: ModCell, v: number) => (c.m === 'null' ? 0 : c.m === 'x2' ? v * 2 : Math.max(0, v + Number(c.m)));

function drawMod(s: State, who: 'hero' | 'enemy', value: number, adv: boolean, dis: boolean) {
  const tb = s.mods[who];
  const rowIndex = tb.row;
  const row = tb.table[rowIndex];
  const two = adv !== dis;
  const picks = two ? [randomInt(s, 3), randomInt(s, 3)] : [randomInt(s, 3)];
  const cells = picks.map((i) => row[i]);
  tb.row = (tb.row + 1) % tb.table.length;
  let usedAt = 0;
  if (two) {
    const [a, b] = cells.map((c) => cellBonus(c, value));
    usedAt = adv ? (a >= b ? 0 : 1) : a <= b ? 0 : 1;
  }
  const used = cells[usedAt];
  const damage = cellBonus(used, value);
  return { cells, used, damage, fx: { table: tb.table, row: rowIndex, rows: tb.table.length, cells: row, picks, used: usedAt, value, total: damage, ...(two ? { two: adv ? ('adv' as const) : ('dis' as const) } : {}) } };
}

function forceMove(s: State, from: Fig, target: Fig, n: number, pull: boolean) {
  let moved = false;
  const path = [key(target.pos)];
  for (let i = 0; i < n; i++) {
    const d = distance(from.pos, target.pos);
    const opts = neighbors(target.pos).filter((h) => {
      const k = key(h);
      const t = s.tiles[k];
      if (!t || t.kind === 'obstacle' || occupant(s, h)) return false;
      return pull ? distance(from.pos, h) < d && !sameHex(h, from.pos) : distance(from.pos, h) > d;
    });
    if (!opts.length) break;
    // Al empujar se prefiere una trampa; al atraer se evita.
    opts.sort((a, b) => {
      const ha = s.tiles[key(a)].kind === 'hazard' ? 1 : 0, hb = s.tiles[key(b)].kind === 'hazard' ? 1 : 0;
      return pull ? ha - hb : hb - ha;
    });
    target.pos = opts[0];
    moved = true;
    path.push(key(opts[0]));
    if (path.length === 2) fx(s, { t: 'move', id: target.id, path, forced: true });
    enemyEnters(s, target, key(opts[0]));
    if (target.hp <= 0) return;
  }
  if (moved) log(s, `${target.name} es ${pull ? 'atraído' : 'empujado'}.`);
}

type AttackEff = Extract<BdEffect, { type: 'attack' }>;

type Extra = { bonus: number; pierce: number; push: number; conds: BdCondition[] };

function heroAttack(s: State, eff: AttackEff, target: Fig, extra: Extra) {
  const h = s.hero;
  const value = eff.value + heroAttackBonus(s) + extra.bonus + (has(target, 'poison') ? 1 : 0);
  const ranged = (eff.range ?? 1) > 1 && !eff.area;
  const adv = has(h, 'strengthen') || heroAdvantage(s);
  const dis = has(h, 'muddle') || (ranged && distance(h.pos, target.pos) === 1);
  const d = drawMod(s, 'hero', value, adv, dis);
  s.lastMod = { who: h.name, cells: d.cells, used: d.used };
  fx(s, { t: 'mod', id: h.id, to: target.id, ...d.fx });
  const pierce = (eff.pierce ?? 0) + extra.pierce + (d.used.pierce ?? 0);
  const shield = Math.max(0, enemyShield(s, target) - pierce);
  const dmg = Math.max(0, d.damage - shield);
  log(s, `${h.name} ataca a ${target.name}: ${value} ${modLabel(d.used)}${shield ? `, escudo ${shield}` : ''} → ${dmg}.`);
  fx(s, { t: 'attack', from: h.id, to: target.id, dmg, ranged: distance(h.pos, target.pos) > 1 });
  if (d.used.self) addConds(s, h, d.used.self);
  damageEnemy(s, target, dmg, [...(eff.conditions ?? []), ...extra.conds, ...heroAttackConds(s), ...(d.used.conditions ?? [])]);
  if (target.hp > 0) {
    const push = (eff.push ?? 0) + extra.push + (d.used.push ?? 0);
    if (push) forceMove(s, h, target, push, false);
    if (eff.pull && target.hp > 0) forceMove(s, h, target, eff.pull, true);
  }
  if (target.hp > 0)
    for (const r of enemyRetaliate(s, target))
      if (distance(target.pos, h.pos) <= r.range) {
        log(s, `${target.name} devuelve ${r.value}.`);
        fx(s, { t: 'attack', from: target.id, to: h.id, dmg: r.value, ranged: false });
        hurtHero(s, r.value, r.conditions, `represalia de ${target.name}`);
      }
}

export const modLabel = (c: ModCell) =>
  (c.m === 'null' ? 'Nulo' : c.m === 'x2' ? '×2' : c.m === '0' ? '+0' : c.m) +
  (c.pierce ? ` Perf ${c.pierce}` : '') +
  (c.push ? ` Emp ${c.push}` : '') +
  (c.conditions?.length ? ' ' + c.conditions.map((x) => COND_NAMES[x]).join(', ') : '') +
  (c.self?.length ? ' ' + c.self.map((x) => COND_NAMES[x]).join(', ') + ' propio' : '');

// ---------- Turno del héroe ----------

function startHeroTurn(s: State) {
  s.turnCounter += 1;
  s.current = { figureId: 'hero', effectIndex: 0, turnStart: s.turnCounter };
  s.heroTurn = { used: [], movedThrough: [] };
  if (has(s.hero, 'wound')) hurtHero(s, 1, [], 'herida');
}

export const BASIC: Record<HalfName, BdHalf> = {
  top: { effects: [{ type: 'attack', value: 2 }] },
  bottom: { effects: [{ type: 'move', value: 2 }] },
};

export function halfDef(s: State, cardId: string, half: HalfName, basic: boolean): BdHalf {
  if (basic) return BASIC[half];
  const c = s.inPlay.find((x) => x.id === cardId)!;
  return cardDef(s, cardId).sides[c.side][half];
}

export function playableHalves(s: State): { cardId: string; half: HalfName }[] {
  if (!s.heroTurn || !s.selection || s.selection.longRest || s.damage.length || s.current?.figureId !== 'hero') return [];
  const u = s.heroTurn.used;
  const out: { cardId: string; half: HalfName }[] = [];
  for (const cardId of s.selection.cards) {
    if (u.some((x) => x.cardId === cardId)) continue;
    for (const half of ['top', 'bottom'] as HalfName[]) if (!u.some((x) => x.half === half)) out.push({ cardId, half });
  }
  return out;
}

/** Elección para cada efecto de la mitad, por índice. */
export type EffectChoice = { moveTo?: Hex; targets?: string[]; area?: number; items?: string[] };
export type HalfPlay = { cardId: string; half: HalfName; basic?: boolean; choices?: Record<number, EffectChoice> };

export const heroPlayHalf = pure((s: State, play: HalfPlay) => {
  if (!playableHalves(s).some((p) => p.cardId === play.cardId && p.half === play.half)) throw new Error('No puedes jugar esa mitad');
  const h = s.hero;
  const hd = halfDef(s, play.cardId, play.half, !!play.basic);
  const halfDuration: Duration | undefined = play.basic ? undefined : hd.active;
  const kept: BdEffect[] = [];
  hd.effects.forEach((eff, i) => {
    if (s.phase !== 'turns') return;
    const ch = play.choices?.[i] ?? {};
    switch (eff.type) {
      case 'move': {
        if (!ch.moveTo || sameHex(ch.moveTo, h.pos)) return;
        if (has(h, 'immobilize')) throw new Error('Estás inmovilizado');
        const k = key(ch.moveTo);
        const route = heroRoutes(s, eff.value, !!eff.jump).get(k);
        if (!route) throw new Error('No llegas ahí');
        if (eff.jump) {
          // Enemigos atravesados: el camino más corto que pase por más enemigos.
          s.heroTurn!.movedThrough = enemiesOnBestJump(s, h.pos, ch.moveTo, eff.value);
        }
        fx(s, { t: 'move', id: 'hero', path: [key(h.pos), ...route], jump: !!eff.jump });
        h.pos = { ...ch.moveTo };
        if (eff.jump) enterHazard(s, h, k);
        else for (const step of route) enterHazard(s, h, step);
        return;
      }
      case 'attack': {
        if (has(h, 'disarm')) return;
        let targets: Fig[] = [];
        if (eff.targetMovedThrough) targets = s.heroTurn!.movedThrough.map((id) => figure(s, id)).filter((f) => f.hp > 0);
        else if (eff.allAdjacent) targets = living(s).filter((e) => distance(e.pos, h.pos) === 1);
        else if (eff.area) {
          const opts = areaOptions(s, eff.area);
          if (ch.area === undefined) return;
          const o = opts[ch.area];
          if (!o) throw new Error('Área inválida');
          targets = o.targets.map((id) => figure(s, id));
        } else {
          const ids = ch.targets ?? [];
          if (!ids.length) return;
          if (ids.length > (eff.targets ?? 1)) throw new Error('Demasiados objetivos');
          targets = ids.map((id) => figure(s, id));
          if (targets.some((t) => t.kind !== 'enemy' || t.hp <= 0 || distance(t.pos, h.pos) > (eff.range ?? 1)))
            throw new Error('Objetivo fuera de alcance');
        }
        if (!targets.length) return;
        const okItems = attackItems(s, eff);
        if ((ch.items ?? []).some((id) => !okItems.includes(id))) throw new Error('No puedes usar ese objeto en este ataque');
        const extra: Extra = { bonus: 0, pierce: 0, push: 0, conds: [] };
        for (const c of eff.consume ?? [])
          if (consume(s, c.elements)) {
            extra.bonus += c.bonus ?? 0;
            extra.pierce += c.pierce ?? 0;
            extra.conds.push(...(c.conditions ?? []));
          }
        if (eff.invisibleBonus && has(h, 'invisible')) extra.bonus += eff.invisibleBonus;
        if (isMelee(eff)) extra.pierce += s.heroTurn!.meleePierce ?? 0;
        for (const id of ch.items ?? []) applyAttackItem(s, id, extra);
        for (const k of kept) if (k.type === 'attackConditions') extra.conds.push(...k.conditions);
        for (const a of s.active.filter((x) =>
          x.effects.some((e) => e.type === 'nextAttackBonus' && (!e.whileInvisible || has(h, 'invisible'))),
        )) {
          for (const e of a.effects) if (e.type === 'nextAttackBonus') extra.bonus += e.value;
          useActive(s, a);
        }
        for (const t of targets) {
          if (s.phase !== 'turns') break;
          if (t.hp > 0) heroAttack(s, eff, t, extra);
        }
        return;
      }
      case 'shield':
      case 'retaliate':
      case 'attackBonus':
      case 'nextAttackBonus':
      case 'negateNext':
      case 'ambush':
      case 'attackConditions':
      case 'advantage':
        kept.push(eff);
        return;
      case 'control':
        controlEnemy(s, eff.range, eff.move, eff.conditions ?? [], ch);
        return;
      case 'heal':
        heal(s, h, eff.value);
        return;
      case 'condition':
        if (eff.target === 'self') addConds(s, h, eff.conditions);
        else if (eff.target === 'enemyInRange') {
          const id = ch.targets?.[0];
          if (!id) return;
          const f = figure(s, id);
          if (!f || f.kind !== 'enemy' || f.hp <= 0 || distance(f.pos, h.pos) > (eff.range ?? 1)) throw new Error('Objetivo fuera de alcance');
          addConds(s, f, eff.conditions);
          log(s, `${f.name}: ${eff.conditions.map((c) => COND_NAMES[c]).join(', ')}.`);
        } else
          for (const e of living(s).filter((e) => distance(e.pos, h.pos) === 1)) {
            addConds(s, e, eff.conditions);
            log(s, `${e.name}: ${eff.conditions.map((c) => COND_NAMES[c]).join(', ')}.`);
          }
        return;
      case 'infuse':
        return;
    }
  });
  if (s.phase !== 'turns') return;
  const card = s.inPlay.find((x) => x.id === play.cardId)!;
  if (kept.length) {
    const effDur = kept.map((e) => ('duration' in e ? e.duration : undefined)).find(Boolean);
    const dur: Duration = halfDuration ?? effDur ?? 'round';
    s.active.push({ card: { ...card }, half: play.half, duration: dur, effects: kept });
    log(s, `Activa (${dur === 'round' ? 'esta ronda' : 'persistente'}): ${cardDef(s, card.id).sides[card.side].name}.`);
  }
  s.heroTurn!.used.push({ cardId: play.cardId, half: play.half, basic: !!play.basic });
  if (s.heroTurn!.used.length === 2 && !s.damage.length) finishHeroTurn(s);
});

/** Controlar a un enemigo a distancia ≤ range: moverlo hasta move casillas y luego darle estados. */
function controlEnemy(s: State, range: number, move: number, conditions: BdCondition[], ch: EffectChoice) {
  const h = s.hero;
  const id = ch.targets?.[0];
  if (!id) return;
  const f = figure(s, id);
  if (!f || f.kind !== 'enemy' || f.hp <= 0 || distance(f.pos, h.pos) > range) throw new Error('Objetivo fuera de alcance');
  if (ch.moveTo && !sameHex(ch.moveTo, f.pos) && !has(f, 'immobilize')) {
    const route = figureRoutes(s, f, move, !!s.defs.enemies[f.defId].flying, 'max').get(key(ch.moveTo));
    if (!route) throw new Error('No llega ahí');
    fx(s, { t: 'move', id: f.id, path: [key(f.pos), ...route] });
    f.pos = { ...ch.moveTo };
    log(s, `${h.name} controla a ${f.name}.`);
    for (const k of route) {
      enemyEnters(s, f, k);
      if (f.hp <= 0) break;
    }
  }
  if (f.hp > 0 && conditions.length) addConds(s, f, conditions);
}

// ---------- Objetos: uso ----------

export const NEGATIVE: BdCondition[] = ['wound', 'poison', 'immobilize', 'disarm', 'muddle'];
export const itemDef = (s: State, id: string): BdItem => {
  const d = s.defs.items?.[id];
  if (!d) throw new Error(`Objeto desconocido: ${id}`);
  return d;
};
const isMelee = (eff: AttackEff) => (eff.range ?? 1) <= 1;
const attackEffOf = (d: BdItem): AttackEff | undefined =>
  Array.isArray(d.effects) ? (d.effects.find((e) => e.type === 'attack') as AttackEff | undefined) : undefined;
const readyItems = (s: State) => (s.items ?? []).filter((i) => i.status === 'ready').map((i) => i.id);
const canConsume = (s: State, elements: BdElement[]) => available(s).some((i) => i.elements.some((e) => elements.includes(e)));

function spendItem(s: State, id: string) {
  const it = s.items!.find((i) => i.id === id)!;
  const d = itemDef(s, id);
  if (d.use === 'spent') it.status = 'spent';
  else if (d.use === 'lost') it.status = 'lost';
  log(s, `${s.hero.name} usa ${d.name}.`);
}

/** Objetos listos que se pueden usar en este ataque (los que gastan un elemento, solo si hay uno a mano). */
export function attackItems(s: State, eff: AttackEff): string[] {
  return readyItems(s).filter((id) => {
    const d = itemDef(s, id);
    if (d.when !== 'yourAttack' && !(d.when === 'yourMeleeAttack' && isMelee(eff))) return false;
    const a = attackEffOf(d);
    return !a?.consume?.length || a.consume.some((c) => canConsume(s, c.elements));
  });
}

function applyAttackItem(s: State, id: string, extra: Extra) {
  const a = attackEffOf(itemDef(s, id));
  if (!a) return;
  let ok = true;
  if (a.consume?.length) {
    ok = false;
    for (const c of a.consume)
      if (consume(s, c.elements)) {
        extra.bonus += c.bonus ?? 0;
        extra.pierce += c.pierce ?? 0;
        extra.conds.push(...(c.conditions ?? []));
        ok = true;
      }
  }
  if (!ok) return;
  extra.bonus += a.value;
  extra.pierce += a.pierce ?? 0;
  extra.push += a.push ?? 0;
  extra.conds.push(...(a.conditions ?? []));
  spendItem(s, id);
}

const heroTurnOpen = (s: State) => s.phase === 'turns' && s.current?.figureId === 'hero' && !!s.heroTurn && !s.damage.length;

/** Objetos de «en tu turno» que se pueden usar ahora. */
export function turnItems(s: State): string[] {
  if (!heroTurnOpen(s)) return [];
  return readyItems(s).filter((id) => {
    const d = itemDef(s, id);
    if (d.when !== 'yourTurn') return false;
    const e = d.effects;
    if (Array.isArray(e)) return true;
    if ('control' in e) return living(s).some((f) => distance(f.pos, s.hero.pos) <= e.control.range);
    return s.hero.conditions.some((c) => NEGATIVE.includes(c.c)) && canConsume(s, e.consume);
  });
}

/** Usar un objeto en tu turno. Para mover a un enemigo: targets y moveTo; para quitar un estado: condition. */
export const heroUseItem = pure((s: State, id: string, ch: EffectChoice & { condition?: BdCondition } = {}) => {
  if (!turnItems(s).includes(id)) throw new Error('No puedes usar ese objeto ahora');
  const d = itemDef(s, id);
  const e = d.effects;
  const h = s.hero;
  if (Array.isArray(e)) {
    for (const x of e) {
      if (x.type === 'attack') s.heroTurn!.meleePierce = (s.heroTurn!.meleePierce ?? 0) + (x.pierce ?? 0);
      else if (x.type === 'attackBonus') (s.roundItems ??= []).push(x);
      else if (x.type === 'heal') heal(s, h, x.value);
      else if (x.type === 'shield') (s.roundItems ??= []).push(x);
    }
  } else if ('control' in e) {
    if (!ch.targets?.length) throw new Error('Elige a un enemigo');
    const mv = e.control.effects.find((x) => x.type === 'move');
    controlEnemy(s, e.control.range, mv?.type === 'move' ? mv.value : 0, [], ch);
  } else {
    const c = ch.condition ?? h.conditions.find((x) => NEGATIVE.includes(x.c))?.c;
    if (!c || !NEGATIVE.includes(c) || !has(h, c)) throw new Error('No tienes ese estado');
    if (!consume(s, e.consume)) throw new Error('No hay elemento para gastar');
    rm(h, c);
    log(s, `${h.name} se quita ${COND_NAMES[c]}.`);
  }
  spendItem(s, id);
  if (h.hp <= 0) lose(s, `${h.name} cayó.`);
});

/** Respuesta a «¿usar un objeto ahora?» (lista vacía = no usar ninguno). */
export const answerItemAsk = pure((s: State, ids: string[]) => {
  const ask = s.itemAsk;
  if (!ask) throw new Error('No hay pregunta pendiente');
  if (ids.some((id) => !ask.ids.includes(id))) throw new Error('Ese objeto no sirve ahora');
  for (const id of ids) {
    const d = itemDef(s, id);
    if (Array.isArray(d.effects))
      for (const x of d.effects) if (x.type === 'shield') s.attackShield = (s.attackShield ?? 0) + x.value;
    spendItem(s, id);
  }
  s.itemAsk = null;
  continueEnemy(s);
});

function enemiesOnBestJump(s: State, from: Hex, to: Hex, max: number): string[] {
  // BFS por capas sin obstáculos; guarda el mejor conteo de enemigos por casilla.
  const best = new Map<string, { d: number; ids: string[] }>([[key(from), { d: 0, ids: [] }]]);
  let frontier = [key(from)];
  for (let d = 1; d <= max && frontier.length; d++) {
    const next: string[] = [];
    for (const k of frontier)
      for (const n of neighbors(parseKey(k))) {
        const nk = key(n);
        if (!s.tiles[nk]) continue;
        const o = occupant(s, n);
        const ids = [...best.get(k)!.ids, ...(o && o.kind === 'enemy' && !sameHex(n, to) ? [o.id] : [])];
        const cur = best.get(nk);
        if (!cur || (cur.d === d && cur.ids.length < ids.length)) {
          if (!cur) next.push(nk);
          best.set(nk, { d, ids });
        }
      }
    frontier = next;
  }
  return [...new Set(best.get(key(to))?.ids ?? [])];
}

function finishHeroTurn(s: State) {
  const used = s.heroTurn!.used;
  for (const id of s.selection!.cards) {
    const card = removeCard(s.inPlay, id);
    const u = used.find((x) => x.cardId === id);
    const half = u && !u.basic ? cardDef(s, id).sides[card.side][u.half] : null;
    const act = s.active.find((a) => a.card.id === id);
    if (half?.lost) {
      s.lost.push(card);
      s.active = s.active.filter((a) => a.card.id !== id);
    } else if (act) continue; // queda en el área activa
    else retire(s, card);
  }
  endTurn(s, s.hero);
}

// ---------- Turno de los enemigos ----------

function startEnemyTurn(s: State, f: Fig) {
  s.turnCounter += 1;
  s.current = { figureId: f.id, effectIndex: 0, turnStart: s.turnCounter };
  if (has(f, 'wound')) {
    log(s, `${f.name} sufre 1 por herida.`);
    fx(s, { t: 'hit', id: f.id, amount: 1 });
    damageEnemy(s, f, 1, []);
    if (f.hp <= 0) return endTurn(s, f);
  }
  continueEnemy(s);
}

function continueEnemy(s: State) {
  const cur = s.current!;
  const f = figure(s, cur.figureId);
  const def = s.defs.enemies[f.defId];
  const effects = def.actions[s.enemyCols[f.defId]].effects;
  while (cur.effectIndex < effects.length) {
    if (f.hp <= 0) break;
    const eff = effects[cur.effectIndex];
    cur.effectIndex += 1;
    switch (eff.type) {
      case 'move': {
        if (has(f, 'immobilize')) break;
        const next = effects.slice(cur.effectIndex).find((e) => e.type === 'attack') as AttackEff | undefined;
        const range = next && !has(f, 'disarm') ? (next.range ?? 1) : 1;
        enemyMove(s, f, eff.value, range);
        break;
      }
      case 'attack': {
        if (has(f, 'disarm') || has(s.hero, 'invisible')) break;
        if (distance(f.pos, s.hero.pos) > (eff.range ?? 1)) break;
        const asks = readyItems(s).filter((id) => itemDef(s, id).when === 'enemyAttack');
        if (asks.length && cur.askedAt !== cur.effectIndex) {
          // Se pregunta antes de la tirada si usar un objeto contra este ataque.
          cur.askedAt = cur.effectIndex;
          cur.effectIndex -= 1;
          s.itemAsk = { when: 'enemyAttack', ids: asks, attacker: f.id };
          return;
        }
        enemyAttack(s, f, eff);
        if (s.phase !== 'turns') return;
        if (s.damage.length) return;
        break;
      }
      case 'shield':
        f.afterTurn = { shield: (f.afterTurn?.shield ?? 0) + eff.value, retaliate: f.afterTurn?.retaliate ?? [] };
        break;
      case 'retaliate':
        f.afterTurn = {
          shield: f.afterTurn?.shield ?? 0,
          retaliate: [...(f.afterTurn?.retaliate ?? []), { value: eff.value, range: eff.range ?? 1, conditions: eff.conditions ?? [] }],
        };
        break;
      case 'heal':
        heal(s, f, eff.value);
        break;
      default:
        break;
    }
  }
  endTurn(s, f);
}

function enemyAttack(s: State, f: Fig, eff: AttackEff) {
  const def = s.defs.enemies[f.defId];
  const h = s.hero;
  const extra = { bonus: 0, pierce: 0, conds: [] as BdCondition[] };
  for (const c of eff.consume ?? [])
    if (consume(s, c.elements)) {
      extra.bonus += c.bonus ?? 0;
      extra.pierce += c.pierce ?? 0;
      extra.conds.push(...(c.conditions ?? []));
    }
  const value = eff.value + extra.bonus + (has(h, 'poison') ? 1 : 0);
  const ranged = (eff.range ?? 1) > 1;
  const d = drawMod(s, 'enemy', value, has(f, 'strengthen'), has(f, 'muddle') || (ranged && distance(f.pos, h.pos) === 1));
  s.lastMod = { who: f.name, cells: d.cells, used: d.used };
  fx(s, { t: 'mod', id: f.id, to: h.id, ...d.fx });
  const shield = Math.max(0, heroShield(s) + (s.attackShield ?? 0) - (eff.pierce ?? 0) - extra.pierce - (d.used.pierce ?? 0));
  s.attackShield = 0;
  const dmg = Math.max(0, d.damage - shield);
  log(s, `${f.name} ataca: ${value} ${modLabel(d.used)}${shield ? `, escudo ${shield}` : ''} → ${dmg}.`);
  fx(s, { t: 'attack', from: f.id, to: h.id, dmg, ranged: distance(f.pos, h.pos) > 1 });
  const conds = [...(eff.conditions ?? []), ...extra.conds, ...(def.attackConditions ?? []), ...(d.used.conditions ?? [])];
  hurtHero(s, dmg, conds, f.name, true);
  // Represalia del héroe (si sobrevive): se aplica ya, el daño al héroe queda pendiente de su decisión.
  for (const r of heroRetaliate(s))
    if (distance(f.pos, h.pos) <= r.range && h.hp > 0) {
      log(s, `${h.name} devuelve ${r.value} a ${f.name}.`);
      fx(s, { t: 'attack', from: h.id, to: f.id, dmg: r.value, ranged: false });
      damageEnemy(s, f, r.value, r.conditions);
    }
}

/** Movimiento automático hacia una casilla desde donde atacar, evitando trampas. */
export function enemyMove(s: State, f: Fig, move: number, range: number) {
  if (has(s.hero, 'invisible')) return;
  const def = s.defs.enemies[f.defId];
  const mode = def.flying ? 'fly' : 'walk';
  const all = paths(s, f, mode);
  // El héroe bloquea su casilla aunque se vuele (no se puede terminar ahí).
  const goals = [...all.keys()].filter((k) => canEnd(s, f, k) && distance(parseKey(k), s.hero.pos) <= range && k !== key(s.hero.pos));
  if (!goals.length) return;
  let pool = goals;
  if (range > 1) {
    const far = goals.filter((k) => distance(parseKey(k), s.hero.pos) > 1);
    if (far.length) pool = far;
  }
  const rank = (k: string) => {
    const p = all.get(k)!;
    return p.hazards * 1000 + p.cost;
  };
  pool.sort((a, b) => rank(a) - rank(b));
  const goal = pool[0];
  if (goal === key(f.pos)) return;
  const route = pathTo(all, goal);
  let spent = 0;
  let stop = key(f.pos);
  const steps: string[] = [];
  for (const k of route) {
    const c = mode === 'walk' && s.tiles[k].kind === 'difficult' ? 2 : 1;
    if (spent + c > move) break;
    spent += c;
    steps.push(k);
    if (canEnd(s, f, k)) stop = k;
  }
  if (stop === key(f.pos)) return;
  const walked = steps.slice(0, steps.indexOf(stop) + 1);
  fx(s, { t: 'move', id: f.id, path: [key(f.pos), ...walked], jump: mode === 'fly' });
  f.pos = parseKey(stop);
  log(s, `${f.name} se mueve.`);
  for (const k of walked) {
    enemyEnters(s, f, k);
    if (f.hp <= 0) break;
  }
}

// ---------- Consultas para la pantalla ----------

export const currentActor = (s: State): Actor | null => s.order[s.orderIndex] ?? null;
