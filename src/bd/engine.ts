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
  CardZone,
  Duration,
  Fx,
  HitSource,
  ModCell,
  ModTable,
} from './types';

// ---------- Tipos del estado ----------

export type Side = 'A' | 'B';
export type HalfName = 'top' | 'bottom';
export type CardState = { id: string; side: Side };
export type Cond = { c: BdCondition; t: number };
export type Ret = { value: number; range: number; conditions: BdCondition[]; push?: number };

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
export type Damage = {
  amount: number;
  conditions: BdCondition[];
  source: string;
  /** Origen para el suceso `hit` (viene con el daño pendiente del héroe). */
  info?: HitInfo;
  /** Enemigo que recibe la represalia del héroe cuando este daño ya se resolvió (y el héroe sigue en pie). */
  retaliateVs?: string;
};
export type { Fx };
/** Datos del daño para el suceso `hit`. */
type HitInfo = { source: HitSource; fromId?: string; base?: number; mod?: number; shielded?: number };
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
export type GameOptions = { items?: string[]; difficulty?: string; askElements?: boolean };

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
  itemAsk?: null | { when: 'enemyAttack' | 'afterEnemyAttack'; ids: string[]; attacker: string };
  /** Si es true, cuando un enemigo gasta un elemento mixto con varias fuentes posibles, el jugador elige cuál (`elementAsk`). */
  askElements?: boolean;
  /** Elementos comodín creados por objetos en esta ronda (se acaban al empezar la siguiente). */
  createdElements?: number;
  /** Pregunta pendiente: ¿qué infusión se gasta? (`answerElementAsk`). */
  elementAsk?: null | { attacker: string; index: number; options: Infusion[] };
  /** Escudo de objetos contra el ataque en curso. */
  attackShield?: number;
  /** Represalia de objetos contra el ataque enemigo en curso (se aplica con la del héroe y se vacía). */
  attackRetaliate?: Ret[];
  difficulty?: string;
  /** Reglas del escenario: objetivo de casillas, apariciones y elementos de inicio. */
  rules?: {
    goal: BdScenario['goal'];
    plates: { ch: string; key: string }[];
    visited: string[];
    spawn?: { enemy: string; points: string[]; max: number; fromRound: number; next: number };
    startElements: (BdElement | 'any')[];
    /** Campana: casilla (obstáculo atacable), ataques que faltan, ronda en que se tocó la última vez y rondas por sobrevivir. */
    bell?: { key: string; need: number; hits: number; survive: number; hitRound?: number };
    /** Aparición al caer un enemigo: `queue` = apariciones pendientes al empezar la ronda siguiente. */
    /** Aparición inmediata en puntos fijos al caer un enemigo (el escenario 20). */
    spawnAt?: { when: string; spawns: { enemy: string; point: string }[]; done: boolean };
    spawnDeath?: { when: string; spawn: string; where: 'sameHex' | 'points'; points: string[]; queue: number; next: number };
  };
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
  heroTurn: null | { used: { cardId: string; half: HalfName; basic: boolean; also?: boolean }[]; movedThrough: string[]; meleePierce?: number; displaced?: boolean };
  turnCounter: number;
  current: null | { figureId: string; effectIndex: number; turnStart: number; askedAt?: number; attacked?: boolean; elPicks?: Record<number, string> };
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
/** Tope de sucesos guardados (no se vacían por acción: la pantalla filtra por `n`). */
export const FX_MAX = 400;
function fx(s: State, e: FxIn) {
  s.fxSeq = (s.fxSeq ?? 0) + 1;
  (s.fx ??= []).push({ ...e, n: s.fxSeq } as Fx);
  if (s.fx.length > FX_MAX) s.fx.splice(0, s.fx.length - FX_MAX);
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
function addConds(s: State, f: Fig, cs: BdCondition[], source?: string) {
  const immune = f.kind === 'enemy' ? s.defs.enemies[f.defId].immune : undefined;
  for (const c of cs) {
    if (immune?.includes(c)) continue;
    const e = f.conditions.find((x) => x.c === c);
    if (e) {
      e.t = s.turnCounter;
      fx(s, { t: 'cond', id: f.id, c, op: 'refresh', ...(source ? { source } : {}) });
    } else {
      f.conditions.push({ c, t: s.turnCounter });
      fx(s, { t: 'cond', id: f.id, c, op: 'add', ...(source ? { source } : {}) });
    }
  }
}
function rm(s: State, f: Fig, c: BdCondition) {
  if (!has(f, c)) return;
  f.conditions = f.conditions.filter((x) => x.c !== c);
  fx(s, { t: 'cond', id: f.id, c, op: 'remove' });
}
export const living = (s: State) => s.enemies.filter((e) => e.hp > 0);
export const figure = (s: State, id: string): Fig => (id === 'hero' ? s.hero : s.enemies.find((e) => e.id === id)!);
export function occupant(s: State, h: Hex): Fig | undefined {
  if (s.hero.hp > 0 && sameHex(s.hero.pos, h)) return s.hero;
  return living(s).find((e) => sameHex(e.pos, h));
}

function heal(s: State, f: Fig, v: number) {
  if (has(f, 'poison')) {
    rm(s, f, 'poison');
    rm(s, f, 'wound');
    fx(s, { t: 'heal', id: f.id, amount: 0, blockedByPoison: true });
    log(s, `${f.name} se cura del veneno.`);
    return;
  }
  rm(s, f, 'wound');
  const b = f.hp;
  f.hp = Math.min(f.maxHp, f.hp + v);
  fx(s, { t: 'heal', id: f.id, amount: f.hp - b });
  log(s, `${f.name} se cura ${f.hp - b}.`);
}

// ---------- Elementos ----------

export type Infusion = { key: string; elements: BdElement[]; label: string };

/** Elementos visibles: en cartas de la mano, en juego o activas, y en la columna de cada tipo de enemigo vivo. */
export function infusions(s: State): Infusion[] {
  const ALL: BdElement[] = ['fire', 'ice', 'air', 'earth', 'light', 'dark'];
  const out: Infusion[] = (s.rules?.startElements ?? []).map((el, i) => ({ key: `r:${i}`, elements: el === 'any' ? ALL : [el], label: 'Escenario' }));
  for (let i = 0; i < (s.createdElements ?? 0); i++) out.push({ key: `x:${i}`, elements: ['fire', 'ice', 'air', 'earth', 'light', 'dark'], label: 'Elixir' });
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
/** Infusiones disponibles que sirven para gastar alguno de esos elementos (sin contar las de `exclude`). */
export function consumeCandidates(s: State, elements: BdElement[], exclude: string[] = []): Infusion[] {
  return available(s).filter((i) => !exclude.includes(i.key) && i.elements.some((e) => elements.includes(e)));
}
/** Gasta una infusión (la elegida `pick` si sirve; si no, la primera). */
function consume(s: State, elements: BdElement[], by = 'hero', pick?: string, viaItem = false): boolean {
  const cands = consumeCandidates(s, elements);
  const inf = cands.find((i) => i.key === pick) ?? cands[0];
  if (!inf) return false;
  s.consumed.push(inf.key);
  const el = inf.elements.find((e) => elements.includes(e))!;
  fx(s, { t: 'element', key: inf.key, el, op: 'consume', source: viaItem ? 'item' : inf.key.startsWith('c:') ? 'card' : inf.key.startsWith('r:') ? 'rule' : 'enemy', by });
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
  bonusFx(s, 'hero', a.effects, 'use');
  log(s, `Se usa ${cardDef(s, a.card.id).sides[a.card.side].name}.`);
  if (!s.inPlay.some((c) => c.id === a.card.id)) retire(s, a.card, 'active');
}
/** Sucesos de bonificaciones (escudo, represalia, +X, ventaja…) al ganarlas, usarlas o terminarlas. */
function bonusFx(s: State, id: string, effs: BdEffect[], op: 'gain' | 'use' | 'end') {
  for (const e of effs) {
    if (e.type === 'shield') fx(s, { t: 'shield', id, value: e.value, op: op === 'gain' ? 'gain' : 'end' });
    else if (e.type === 'retaliate') fx(s, { t: 'retaliate', id, value: e.value, range: e.range ?? 1, op: op === 'gain' ? 'gain' : 'end' });
    else if (e.type === 'attackBonus') fx(s, { t: 'bonus', id, kind: 'attack', value: e.value, op });
    else if (e.type === 'nextAttackBonus') fx(s, { t: 'bonus', id, kind: 'nextAttack', value: e.value, op });
    else if (e.type === 'advantage') fx(s, { t: 'bonus', id, kind: 'advantage', op });
    else if (e.type === 'negateNext') fx(s, { t: 'bonus', id, kind: 'negateNext', op });
    else if (e.type === 'ambush') fx(s, { t: 'bonus', id, kind: 'ambush', value: e.damage, op });
    else if (e.type === 'attackConditions') fx(s, { t: 'bonus', id, kind: 'conds', op });
  }
}
const cardFx = (s: State, cardId: string, from: CardZone, to: CardZone, side: Side) => fx(s, { t: 'card', cardId, from, to, side });
const findActive = (s: State, type: BdEffect['type']) => s.active.find((a) => a.effects.some((e) => e.type === type));

export const enemyShield = (s: State, f: Fig) => (s.defs.enemies[f.defId].shield ?? 0) + f.roundShield;
const enemyRetaliate = (s: State, f: Fig): Ret[] => {
  const d = s.defs.enemies[f.defId].retaliate;
  return [...(d ? [{ value: d.value, range: d.range ?? 1, conditions: d.conditions ?? [], ...(d.push ? { push: d.push } : {}) }] : []), ...f.roundRetaliate];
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
  let rules: State['rules'];
  if (sc.goal !== 'killAll' || sc.spawns || sc.startElements?.length || sc.spawnOnDeath || sc.spawnOnDeathAt) {
    if (sc.spawns) {
      if (!ct.enemies[sc.spawns.enemy]) throw new Error(`Enemigo de aparición desconocido: ${sc.spawns.enemy}`);
      enemyDefs[sc.spawns.enemy] = ct.enemies[sc.spawns.enemy];
    }
    rules = {
      goal: sc.goal,
      plates: sc.goal === 'ringBell' ? [] : [...p.tiles].filter(([, tl]) => (sc.goalTiles ?? []).includes(tl.ch)).map(([k, tl]) => ({ ch: tl.ch, key: k })),
      visited: [],
      ...(sc.spawns ? { spawn: { enemy: sc.spawns.enemy, points: sc.spawns.points.map((ch) => key(p.marks[ch])), max: sc.spawns.max, fromRound: sc.spawns.fromRound ?? 2, next: 0 } } : {}),
      startElements: sc.startElements ?? [],
      ...(sc.goal === 'ringBell' && sc.bell && sc.goalTiles?.[0] && p.marks[sc.goalTiles[0]]
        ? { bell: { key: key(p.marks[sc.goalTiles[0]]), need: sc.bell.hits, hits: 0, survive: sc.bell.survive } }
        : {}),
      ...(sc.spawnOnDeathAt
        ? { spawnAt: { when: sc.spawnOnDeathAt.when, spawns: sc.spawnOnDeathAt.spawns.map((x) => ({ enemy: x.enemy, point: key(p.marks[x.point]) })), done: false } }
        : {}),
      ...(sc.spawnOnDeath
        ? {
            spawnDeath: {
              when: sc.spawnOnDeath.when,
              spawn: sc.spawnOnDeath.spawn,
              where: sc.spawnOnDeath.where,
              points: (sc.spawnOnDeath.points ?? []).map((ch) => key(p.marks[ch])),
              queue: 0,
              next: 0,
            },
          }
        : {}),
    };
    for (const x of sc.spawnOnDeathAt?.spawns ?? []) {
      if (!ct.enemies[x.enemy]) throw new Error(`Enemigo de aparición desconocido: ${x.enemy}`);
      if (!p.marks[x.point]) throw new Error(`Punto de aparición desconocido: ${x.point}`);
      enemyDefs[x.enemy] = ct.enemies[x.enemy];
    }
    if (sc.spawnOnDeath) {
      if (!ct.enemies[sc.spawnOnDeath.spawn]) throw new Error(`Enemigo de aparición desconocido: ${sc.spawnOnDeath.spawn}`);
      enemyDefs[sc.spawnOnDeath.spawn] = ct.enemies[sc.spawnOnDeath.spawn];
    }
  }
  if (rules?.bell) tiles[rules.bell.key] = { kind: 'obstacle' };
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
    attackRetaliate: [],
    difficulty,
    rules,
    askElements: !!opts.askElements,
    elementAsk: null,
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
  (rules?.startElements ?? []).forEach((el, i) =>
    fx(s, { t: 'element', key: `r:${i}`, el: el === 'any' ? 'fire' : el, op: 'infuse', source: 'rule', ...(el === 'any' ? { wild: true } : {}) }),
  );
  if (sc.startSide === 'B') {
    for (const c of s.hand) c.side = 'B';
    log(s, 'Todas tus cartas empiezan por su lado B.');
  }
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
  for (const k of s.consumed) {
    if (k.startsWith('r:') || k.startsWith('x:')) continue; // los del escenario no se renuevan; los creados se acaban
    const inf = infusions(s).find((i) => i.key === k) ?? { elements: [] as BdElement[] };
    if (inf.elements[0]) fx(s, { t: 'element', key: k, el: inf.elements[0], op: 'refresh', source: k.startsWith('c:') ? 'card' : 'enemy' });
  }
  s.consumed = s.consumed.filter((k) => k.startsWith('r:'));
  s.createdElements = 0;
  spawnEnemies(s);
  if (s.hand.length < 2 && !canRest(s)) return lose(s, 'Agotamiento: no puedes jugar 2 cartas ni descansar.');
  s.phase = 'select';
  fx(s, { t: 'round', round: s.round, op: 'start' });
  log(s, `— Ronda ${s.round} —`);
}

/** Pone un enemigo nuevo en la casilla libre más cercana a `point` (sin obstáculo; prefiere no pisar trampas). */
function placeEnemy(s: State, defId: string, point: string, reason: 'round' | 'death'): Fig | null {
  const target = parseKey(point);
  const free = Object.keys(s.tiles)
    .filter((k) => s.tiles[k].kind !== 'obstacle' && !occupant(s, parseKey(k)))
    .sort((a, b) => distance(parseKey(a), target) - distance(parseKey(b), target) || (s.tiles[a].kind === 'hazard' ? 1 : 0) - (s.tiles[b].kind === 'hazard' ? 1 : 0) || (a < b ? -1 : 1));
  if (!free.length) return null;
  const n = Math.max(0, ...s.enemies.map((e) => e.n)) + 1;
  const d = s.defs.enemies[defId];
  const f: Fig = { id: `e${n}`, kind: 'enemy', defId, n, name: `${d.name} ${n}`, pos: parseKey(free[0]), hp: d.hp, maxHp: d.hp, conditions: [], roundShield: 0, roundRetaliate: [] };
  s.enemies.push(f);
  fx(s, { t: 'spawn', id: f.id, defId: f.defId, pos: { ...f.pos }, point, ...(reason === 'death' ? { reason } : {}) });
  log(s, `${f.name} aparece.`);
  return f;
}

/** Reglas de aparición al empezar la ronda: por número máximo (`spawns`) y las pendientes por muerte (`spawnOnDeath`). */
function spawnEnemies(s: State) {
  const sd = s.rules?.spawnDeath;
  while (sd && sd.queue > 0) {
    sd.queue -= 1;
    const point = sd.points[sd.next % sd.points.length];
    sd.next += 1;
    placeEnemy(s, sd.spawn, point, 'death');
  }
  const sp = s.rules?.spawn;
  if (!sp || s.round < sp.fromRound || living(s).filter((e) => e.defId === sp.enemy).length >= sp.max) return;
  const point = sp.points[sp.next % sp.points.length];
  sp.next += 1;
  placeEnemy(s, sp.enemy, point, 'round');
}

/** Un enemigo cayó: según el escenario aparece otro en su casilla (y actúa esa ronda) o queda uno pendiente para la ronda siguiente. */
function onEnemyDeath(s: State, dead: Fig) {
  const at = s.rules?.spawnAt;
  if (at && !at.done && dead.defId === at.when) {
    at.done = true;
    for (const x of at.spawns) {
      const f = placeEnemy(s, x.enemy, x.point, 'death');
      if (f && s.phase === 'turns') actThisRound(s, f);
    }
  }
  const sd = s.rules?.spawnDeath;
  if (!sd || dead.defId !== sd.when) return;
  if (sd.where === 'points') {
    sd.queue += 1;
    log(s, `Al empezar la ronda siguiente aparecerá ${s.defs.enemies[sd.spawn].name}.`);
    return;
  }
  const f = placeEnemy(s, sd.spawn, key(dead.pos), 'death');
  if (!f || s.phase !== 'turns') return;
  actThisRound(s, f);
}

/** Actúa en esta misma ronda: se tira su columna si aún no salió y entra en el orden según su iniciativa (nunca antes del turno en curso). */
function actThisRound(s: State, f: Fig) {
  if (s.enemyCols[f.defId] === undefined) rollColumn(s, f.defId);
  const ini = s.defs.enemies[f.defId].actions[s.enemyCols[f.defId]].initiative;
  let at = s.orderIndex + (s.current ? 1 : 0);
  const rest = s.order.slice(at);
  const idx = rest.findIndex((a) => a.initiative > ini || (a.initiative === ini && a.kind === 'enemy' && figure(s, a.figureId).defId > f.defId));
  at += idx < 0 ? rest.length : idx;
  s.order.splice(at, 0, { kind: 'enemy', figureId: f.id, initiative: ini });
}

function lose(s: State, why: string) {
  s.hero.hp = Math.max(0, s.hero.hp);
  if (s.hero.hp <= 0 && !s.fx?.some((e) => e.t === 'die' && e.id === 'hero'))
    fx(s, { t: 'die', id: 'hero', defId: s.hero.defId, pos: { ...s.hero.pos } });
  fx(s, { t: 'end', result: 'lost', why });
  s.phase = 'lost';
  s.elementAsk = null;
  s.itemAsk = null;
  s.endReason = why;
  s.current = null;
  s.damage = [];
  log(s, why);
}

/** Tira la columna de un tipo de enemigo para esta ronda. */
function rollColumn(s: State, t: string) {
  s.enemyCols[t] = Math.floor((rollD6(s) - 1) / 2);
  const col = s.defs.enemies[t].actions[s.enemyCols[t]];
  log(s, `${s.defs.enemies[t].name}: iniciativa ${col.initiative}.`);
  fx(s, { t: 'column', defId: t, col: s.enemyCols[t], initiative: col.initiative });
  for (const eff of col.effects)
    if (eff.type === 'infuse') fx(s, { t: 'element', key: `e:${t}`, el: eff.elements[0], op: 'infuse', source: 'enemy', by: t });
}

function beginTurns(s: State, heroIni: number) {
  for (const t of new Set(living(s).map((e) => e.defId))) rollColumn(s, t);
  const actors: Actor[] = [{ kind: 'hero', initiative: heroIni }];
  for (const e of living(s))
    actors.push({ kind: 'enemy', figureId: e.id, initiative: s.defs.enemies[e.defId].actions[s.enemyCols[e.defId]].initiative });
  s.order = sortActors(s, actors);
  s.orderIndex = 0;
  s.phase = 'turns';
}

const sortActors = (s: State, actors: Actor[]) =>
  actors.sort((a, b) => {
    if (a.initiative !== b.initiative) return a.initiative - b.initiative;
    if (a.kind === 'hero') return -1;
    if (b.kind === 'hero') return 1;
    const fa = figure(s, a.figureId), fb = figure(s, b.figureId);
    return fa.defId === fb.defId ? fa.n - fb.n : fa.defId < fb.defId ? -1 : 1;
  });

/** Objetos listos que se pueden usar justo después de fijar la iniciativa (antes de que empiece cualquier turno). */
export function initiativeItems(s: State): string[] {
  if (s.phase !== 'turns' || s.orderIndex !== 0 || s.current || s.damage.length) return [];
  return readyItems(s).filter((id) => itemDef(s, id).when === 'afterInitiative');
}

/** Rueda dentada: suma o resta 10 a la iniciativa del héroe y reordena los turnos. */
export const heroShiftInitiative = pure((s: State, id: string, delta: number) => {
  if (!initiativeItems(s).includes(id)) throw new Error('No puedes usar ese objeto ahora');
  const e = (itemDef(s, id).effects as BdEffect[]).find((x) => x.type === 'initiativeShift');
  if (!e || e.type !== 'initiativeShift' || Math.abs(delta) !== e.value) throw new Error(`Solo puedes cambiarla en ${e && e.type === 'initiativeShift' ? e.value : 0}`);
  const a = s.order.find((x) => x.kind === 'hero')!;
  a.initiative = Math.max(1, Math.min(99, a.initiative + delta));
  s.order = sortActors(s, s.order);
  spendItem(s, id);
  log(s, `Tu iniciativa pasa a ${a.initiative}.`);
});

export const chooseCards = pure((s: State, cards: string[], initiativeCard: string) => {
  if (s.phase !== 'select') throw new Error('No es momento de elegir cartas');
  if (cards.length !== 2 || cards[0] === cards[1] || !cards.includes(initiativeCard)) throw new Error('Elige 2 cartas');
  for (const id of cards) {
    const c = removeCard(s.hand, id);
    s.inPlay.push(c);
    cardFx(s, id, 'hand', 'inPlay', c.side);
    const el = cardDef(s, id).sides[c.side].element;
    if (el) fx(s, { t: 'element', key: `c:${id}:${c.side}`, el, op: 'infuse', source: 'card', by: id });
  }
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
  bonusFx(s, 'hero', a.effects, 'end');
  retire(s, a.card, 'active');
  log(s, `Retiras ${cardDef(s, cardId).sides[a.card.side].name}.`);
});

function retire(s: State, c: CardState, from: CardZone = 'inPlay') {
  if (c.side === 'A') s.hand.push({ id: c.id, side: 'B' });
  else s.discard.push({ id: c.id, side: 'B' });
  cardFx(s, c.id, from, c.side === 'A' ? 'hand' : 'discard', 'B');
}

export const canStep = (s: State) => s.phase === 'turns' && !s.damage.length && !s.current && !s.itemAsk && !s.elementAsk;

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
  for (const x of f.conditions) if (TIMED.includes(x.c) && x.t < start) fx(s, { t: 'cond', id: f.id, c: x.c, op: 'expire' });
  f.conditions = f.conditions.filter((x) => !(TIMED.includes(x.c) && x.t < start));
  if (f.afterTurn) {
    f.roundShield += f.afterTurn.shield;
    f.roundRetaliate.push(...f.afterTurn.retaliate);
    if (f.afterTurn.shield) fx(s, { t: 'shield', id: f.id, value: f.afterTurn.shield, op: 'gain' });
    for (const r of f.afterTurn.retaliate) fx(s, { t: 'retaliate', id: f.id, value: r.value, range: r.range, op: 'gain' });
    f.afterTurn = undefined;
  }
  s.current = null;
  s.heroTurn = f.kind === 'hero' ? null : s.heroTurn;
  s.orderIndex += 1;
  if (f.kind === 'hero') checkPlates(s);
  checkObjective(s);
}

/** Objetivo de casillas: al terminar un turno del héroe sobre una de ellas, queda cumplida. */
function checkPlates(s: State) {
  const r = s.rules;
  if (!r || (r.goal !== 'visitTiles' && r.goal !== 'killAllAt') || s.hero.hp <= 0) return;
  const k = key(s.hero.pos);
  const p = r.plates.find((x) => x.key === k);
  if (r.goal === 'killAllAt') {
    // Derrotar a todos y terminar un turno en la casilla marcada.
    if (!p || living(s).length || s.objectiveMet) return;
    r.visited.push(k);
    fx(s, { t: 'plate', hex: k, ch: p.ch, left: 0 });
    s.objectiveMet = true;
    fx(s, { t: 'end', result: 'objective' });
    log(s, '¡Objetivo cumplido! El escenario termina al final de la ronda.');
    return;
  }
  if (!p || r.visited.includes(k)) return;
  r.visited.push(k);
  const left = r.plates.length - r.visited.length;
  fx(s, { t: 'plate', hex: k, ch: p.ch, left });
  log(s, left ? `Casilla cumplida. Faltan ${left}.` : 'Casilla cumplida.');
  if (!left && !s.objectiveMet) {
    s.objectiveMet = true;
    fx(s, { t: 'end', result: 'objective' });
    log(s, '¡Objetivo cumplido! El escenario termina al final de la ronda.');
  }
}

function checkObjective(s: State) {
  if (s.rules?.goal === 'visitTiles' || s.rules?.goal === 'ringBell' || s.rules?.goal === 'killAllAt') return;
  if (!s.objectiveMet && living(s).length === 0) {
    s.objectiveMet = true;
    fx(s, { t: 'end', result: 'objective' });
    log(s, '¡Objetivo cumplido! El escenario termina al final de la ronda.');
  }
}

function endRound(s: State) {
  fx(s, { t: 'round', round: s.round, op: 'end' });
  s.hero.roundShield = 0;
  bonusFx(s, 'hero', s.roundItems ?? [], 'end');
  s.roundItems = [];
  for (const e of s.enemies) {
    if (e.roundShield) fx(s, { t: 'shield', id: e.id, value: e.roundShield, op: 'end' });
    for (const r of e.roundRetaliate) fx(s, { t: 'retaliate', id: e.id, value: r.value, range: r.range, op: 'end' });
    e.roundShield = 0;
    e.roundRetaliate = [];
  }
  for (const a of s.active.filter((x) => x.duration === 'round')) {
    bonusFx(s, 'hero', a.effects, 'end');
    retire(s, a.card, 'active');
  }
  s.active = s.active.filter((x) => x.duration !== 'round');
  const bell = s.rules?.bell;
  if (bell && bell.hits >= bell.need && !s.objectiveMet && bell.hitRound !== undefined && s.round > bell.hitRound) {
    const left = Math.max(0, bell.hitRound + bell.survive - s.round);
    fx(s, { t: 'bell', hex: bell.key, op: 'survive', hits: bell.hits, need: bell.need, left });
    log(s, left ? `Sobrevives la ronda. Faltan ${left}.` : 'Sobrevives la última ronda.');
    if (!left) {
      s.objectiveMet = true;
      fx(s, { t: 'end', result: 'objective' });
      log(s, '¡Objetivo cumplido! El escenario termina al final de la ronda.');
    }
  }
  if (s.objectiveMet) {
    s.phase = 'won';
    s.endReason = '¡Ganaste el escenario!';
    fx(s, { t: 'end', result: 'won', why: s.endReason });
    log(s, s.endReason);
    return;
  }
  if (s.discard.length > 0 && canRest(s)) s.phase = 'endRound';
  else startRound(s);
}

// ---------- Descansos ----------

export const shortRest = pure((s: State) => {
  if (s.phase !== 'endRound' || !canRest(s)) throw new Error('No puedes descansar');
  for (const c of s.discard) {
    s.hand.push({ id: c.id, side: 'A' });
    cardFx(s, c.id, 'discard', 'hand', 'A');
  }
  s.discard = [];
  for (const c of s.hand) c.side = 'A';
  s.restPick = { candidate: s.hand[randomInt(s, s.hand.length)].id, rerolled: false };
});

export const shortRestReroll = pure((s: State) => {
  const p = s.restPick;
  if (!p || p.rerolled) throw new Error('No puedes cambiarla');
  s.hero.hp = Math.max(0, s.hero.hp - 1);
  fx(s, { t: 'hit', id: 'hero', amount: 1, source: 'rest', hp: s.hero.hp });
  log(s, `${s.hero.name} sufre 1 de daño para cambiar la carta perdida.`);
  if (s.hero.hp <= 0) return lose(s, `${s.hero.name} cayó.`);
  const others = s.hand.filter((c) => c.id !== p.candidate);
  s.restPick = { candidate: others[randomInt(s, others.length)].id, rerolled: true };
});

export const confirmShortRest = pure((s: State) => {
  if (!s.restPick) throw new Error('Sin descanso corto');
  s.lost.push(removeCard(s.hand, s.restPick.candidate));
  cardFx(s, s.restPick.candidate, 'hand', 'lost', 'A');
  fx(s, { t: 'rest', kind: 'short', lost: s.restPick.candidate });
  log(s, `Descanso corto: pierdes ${cardDef(s, s.restPick.candidate).sides.A.name}.`);
  s.restPick = null;
  startRound(s);
});

export const skipRest = pure((s: State) => {
  if (s.phase !== 'endRound' || s.restPick) throw new Error('No es fin de ronda');
  fx(s, { t: 'rest', kind: 'skip' });
  startRound(s);
});

export const heroLongRest = pure((s: State, loseId: string) => {
  if (!s.selection?.longRest || s.current?.figureId !== 'hero' || s.damage.length) throw new Error('No puedes');
  for (const c of s.discard) {
    s.hand.push({ id: c.id, side: 'A' });
    cardFx(s, c.id, 'discard', 'hand', 'A');
  }
  s.discard = [];
  for (const c of s.hand) c.side = 'A';
  s.lost.push(removeCard(s.hand, loseId));
  cardFx(s, loseId, 'hand', 'lost', 'A');
  fx(s, { t: 'rest', kind: 'long', lost: loseId });
  log(s, `Descanso largo: pierdes ${cardDef(s, loseId).sides.A.name}.`);
  heal(s, s.hero, 2);
  for (const it of s.items ?? [])
    if (it.status === 'spent') {
      it.status = 'ready';
      fx(s, { t: 'item', itemId: it.id, op: 'recovered' });
      log(s, `Recuperas ${itemDef(s, it.id).name}.`);
    }
  endTurn(s, s.hero);
});

// ---------- Daño al héroe ----------

function hurtHero(s: State, amount: number, conditions: BdCondition[], source: string, attack = false, info: HitInfo = { source: 'item' }) {
  if (amount > 0) {
    const neg = findActive(s, 'negateNext');
    if (neg) {
      const e = neg.effects.find((x) => x.type === 'negateNext') as Extract<BdEffect, { type: 'negateNext' }>;
      log(s, `${s.hero.name} anula el daño (${source}).`);
      useActive(s, neg);
      if (!(e.effects && attack)) addConds(s, s.hero, conditions, source);
      return;
    }
  }
  if (amount <= 0) {
    addConds(s, s.hero, conditions, source);
    return;
  }
  s.damage.push({ amount, conditions, source, info });
}

export function damageOptions(s: State) {
  const d = s.damage[0];
  return {
    discardA: s.hand.filter((c) => c.side === 'A').map((c) => c.id),
    discardB: s.hand.filter((c) => c.side === 'B').map((c) => c.id),
    lose: [...s.hand, ...s.discard].map((c) => c.id),
    /** Daño pendiente y si recibirlo te deja en 0 (te derrota). */
    amount: d?.amount ?? 0,
    lethal: !!d && d.amount >= s.hero.hp,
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
    const real = Math.min(d.amount, h.hp);
    h.hp = Math.max(0, h.hp - d.amount);
    fx(s, { t: 'hit', id: 'hero', amount: real, source: d.info?.source ?? 'item', ...(d.info?.fromId ? { fromId: d.info.fromId } : {}), ...(d.info?.base !== undefined ? { base: d.info.base } : {}), ...(d.info?.mod !== undefined ? { mod: d.info.mod } : {}), ...(d.info?.shielded ? { shielded: d.info.shielded } : {}), hp: h.hp, animated: d.info?.source === 'attack' || d.info?.source === 'retaliate' });
    log(s, `${h.name} sufre ${d.amount} (${d.source}).`);
  } else if (ch.type === 'discardA') {
    const c = s.hand.find((x) => x.id === ch.cardId && x.side === 'A');
    if (!c) throw new Error('Debe ser una carta A de la mano');
    s.discard.push(removeCard(s.hand, c.id));
    cardFx(s, c.id, 'hand', 'discard', 'A');
    log(s, `Evitas el daño descartando ${cardDef(s, c.id).sides.A.name}.`);
  } else if (ch.type === 'discardB') {
    if (ch.cardIds.length !== 2 || ch.cardIds.some((id) => s.hand.find((x) => x.id === id)?.side !== 'B'))
      throw new Error('Deben ser 2 cartas B de la mano');
    for (const id of ch.cardIds) {
      s.discard.push(removeCard(s.hand, id));
      cardFx(s, id, 'hand', 'discard', 'B');
    }
    log(s, 'Evitas el daño descartando 2 cartas.');
  } else {
    const from = s.hand.find((x) => x.id === ch.cardId) ? s.hand : s.discard;
    const zone: CardZone = from === s.hand ? 'hand' : 'discard';
    const side = from.find((x) => x.id === ch.cardId)!.side;
    s.lost.push(removeCard(from, ch.cardId));
    cardFx(s, ch.cardId, zone, 'lost', side);
    log(s, `Evitas el daño perdiendo ${cardDef(s, ch.cardId).sides.A.name}.`);
  }
  if (h.hp > 0) addConds(s, h, d.conditions, d.source);
  s.damage.shift();
  // Agotado (vida 0): pierdes en ese momento y la represalia no ocurre.
  if (h.hp <= 0) return lose(s, `${h.name} cayó.`);
  if (d.retaliateVs) heroRetaliates(s, d.retaliateVs);
  if (s.damage.length) return;
  if (s.current && s.current.figureId !== 'hero') continueEnemy(s);
  else if (s.current?.figureId === 'hero' && s.heroTurn && s.heroTurn.used.length === 2) finishHeroTurn(s);
});

/** Represalia del héroe contra el enemigo que lo atacó (después de resolver el daño y solo si sigue en pie). */
function heroRetaliates(s: State, enemyId: string) {
  const f = s.enemies.find((e) => e.id === enemyId);
  const h = s.hero;
  const extra = s.attackRetaliate ?? [];
  s.attackRetaliate = [];
  if (!f) return;
  for (const r of [...heroRetaliate(s), ...extra])
    if (f.hp > 0 && h.hp > 0 && distance(f.pos, h.pos) <= r.range) {
      log(s, `${h.name} devuelve ${r.value} a ${f.name}.`);
      fx(s, { t: 'attack', from: h.id, to: f.id, dmg: r.value, ranged: false, retaliate: true });
      damageEnemy(s, f, r.value, r.conditions, { source: 'retaliate', fromId: h.id });
    }
  for (const r of extra) fx(s, { t: 'retaliate', id: 'hero', value: r.value, range: r.range, op: 'end' });
}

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
export function heroRoutes(s: State, value: number, jump: boolean): Map<string, string[]> {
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
  fx(s, { t: 'hazard', id: f.id, hex: k, damage: t.hazard.damage, conditions: t.hazard.conditions ?? [] });
  if (f.kind === 'hero') hurtHero(s, t.hazard.damage, t.hazard.conditions ?? [], 'trampa', false, { source: 'trap' });
  else damageEnemy(s, f, t.hazard.damage, t.hazard.conditions ?? [], { source: 'trap' });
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
  useActive(s, amb);
  damageEnemy(s, f, e.damage, [], { source: 'ambush', fromId: 'hero' });
}

function damageEnemy(s: State, f: Fig, amount: number, conds: BdCondition[], info: HitInfo) {
  const before = f.hp;
  f.hp = Math.max(0, f.hp - amount);
  if (amount > 0)
    fx(s, {
      t: 'hit',
      id: f.id,
      amount: Math.min(amount, before),
      source: info.source,
      ...(info.fromId ? { fromId: info.fromId } : {}),
      ...(info.base !== undefined ? { base: info.base } : {}),
      ...(info.mod !== undefined ? { mod: info.mod } : {}),
      ...(info.shielded ? { shielded: info.shielded } : {}),
      hp: f.hp,
      animated: info.source === 'attack' || info.source === 'retaliate',
    });
  if (f.hp <= 0) {
    f.conditions = [];
    fx(s, { t: 'die', id: f.id, defId: f.defId, pos: { ...f.pos }, source: info.source });
    log(s, `${f.name} fue derrotado.`);
    onEnemyDeath(s, f);
    checkObjective(s);
    return;
  }
  addConds(s, f, conds, info.fromId);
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
        .filter((e) => !has(e, 'invisible') && hexes.includes(key(e.pos)))
        .map((e) => e.id)
        .sort();
      const sig = targets.join(',');
      if (!targets.length || seen.has(sig)) continue;
      seen.add(sig);
      out.push({ hexes, targets });
    }
  return out;
}

/** Alcance extra que dan estos objetos en un ataque (solo si hay un elemento para gastar). */
export function itemRangeBonus(s: State, ids: string[]): number {
  let bonus = 0;
  for (const id of ids) {
    const c = attackEffOf(itemDef(s, id))?.consume?.find((x) => x.rangeBonus && canConsume(s, x.elements));
    bonus += c?.rangeBonus ?? 0;
  }
  return bonus;
}

/** La campana (goal ringBell) está a alcance del héroe y aún falta atacarla. */
export const bellInRange = (s: State, range: number) => {
  const b = s.rules?.bell;
  return !!b && b.hits < b.need && distance(parseKey(b.key), s.hero.pos) <= range;
};

/** Un ataque del héroe alcanza la campana (cuenta una vez por ataque, sin tirada). */
function hitBell(s: State) {
  const b = s.rules!.bell!;
  if (b.hits >= b.need) return;
  b.hits += 1;
  if (b.hits >= b.need) b.hitRound = s.round;
  fx(s, { t: 'bell', hex: b.key, op: 'hit', hits: b.hits, need: b.need });
  log(s, b.hits >= b.need ? `La campana suena (${b.hits}/${b.need}). Ahora sobrevive ${b.survive} rondas.` : `Atacas la campana (${b.hits}/${b.need}).`);
}

export function targetsInRange(s: State, range: number): Fig[] {
  return living(s).filter((e) => !has(e, 'invisible') && distance(e.pos, s.hero.pos) <= range);
}

const cellBonus = (c: ModCell, v: number) => (c.m === 'null' ? 0 : c.m === 'x2' ? v * 2 : Math.max(0, v + Number(c.m)));

function drawMod(s: State, who: 'hero' | 'enemy', value: number, adv: boolean, dis: boolean, minusAsZero = false) {
  const tb = s.mods[who];
  const rowIndex = tb.row;
  const row = tb.table[rowIndex];
  const two = adv !== dis;
  const picks = two ? [randomInt(s, 3), randomInt(s, 3)] : [randomInt(s, 3)];
  const isMinus = (c: ModCell) => minusAsZero && (c.m === '-1' || c.m === '-2');
  // Objeto de la suerte: un modificador negativo cuenta como +0 (sin sus efectos añadidos).
  const cells = picks.map((i) => (isMinus(row[i]) ? ({ m: '0' } as ModCell) : row[i]));
  const fixed = picks.some((i) => isMinus(row[i]));
  tb.row = (tb.row + 1) % tb.table.length;
  let usedAt = 0;
  if (two) {
    const [a, b] = cells.map((c) => cellBonus(c, value));
    usedAt = adv ? (a >= b ? 0 : 1) : a <= b ? 0 : 1;
  }
  const used = cells[usedAt];
  const damage = cellBonus(used, value);
  return { cells, used, damage, fx: { table: tb.table, row: rowIndex, rows: tb.table.length, cells: row, picks, used: usedAt, value, total: damage, ...(fixed ? { asZero: true } : {}), ...(two ? { two: adv ? ('adv' as const) : ('dis' as const) } : {}) } };
}

function forceMove(s: State, from: Fig, target: Fig, n: number, pull: boolean) {
  let moved = false;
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
    // Un suceso por casilla recorrida, antes de sus trampas.
    fx(s, { t: 'move', id: target.id, path: [key(target.pos), key(opts[0])], forced: true, ...(pull ? { pull: true } : {}), from: from.id });
    target.pos = opts[0];
    moved = true;
    if (target.kind === 'hero' && s.heroTurn) s.heroTurn.displaced = true;
    if (target.kind === 'hero') enterHazard(s, target, key(opts[0]));
    else enemyEnters(s, target, key(opts[0]));
    if (target.hp <= 0) return;
  }
  if (moved) log(s, `${target.name} es ${pull ? 'atraído' : 'empujado'}.`);
}

type AttackEff = Extract<BdEffect, { type: 'attack' }>;

type Extra = { bonus: number; pierce: number; push: number; pull?: number; conds: BdCondition[]; line?: number; minusAsZero?: boolean; splash?: boolean };

function heroAttack(s: State, eff: AttackEff, target: Fig, extra: Extra) {
  const h = s.hero;
  const value = eff.value + heroAttackBonus(s) + extra.bonus + (has(target, 'poison') ? 1 : 0);
  const ranged = (eff.range ?? 1) > 1 && !eff.area;
  const adv = has(h, 'strengthen') || heroAdvantage(s);
  const dis = has(h, 'muddle') || (ranged && distance(h.pos, target.pos) === 1);
  const d = drawMod(s, 'hero', value, adv, dis, !!extra.minusAsZero);
  s.lastMod = { who: h.name, cells: d.cells, used: d.used };
  fx(s, { t: 'mod', id: h.id, to: target.id, ...d.fx });
  const pierce = (eff.pierce ?? 0) + extra.pierce + (d.used.pierce ?? 0);
  const shield = Math.max(0, enemyShield(s, target) - pierce);
  const dmg = Math.max(0, d.damage - shield);
  log(s, `${h.name} ataca a ${target.name}: ${value} ${modLabel(d.used)}${shield ? `, escudo ${shield}` : ''} → ${dmg}.`);
  fx(s, { t: 'attack', from: h.id, to: target.id, dmg, ranged: distance(h.pos, target.pos) > 1 });
  if (dmg < d.damage) fx(s, { t: 'shield', id: target.id, value: shield, op: 'absorb', absorbed: d.damage - dmg });
  if (d.used.self) addConds(s, h, d.used.self, 'modificador');
  damageEnemy(s, target, dmg, [...(eff.conditions ?? []), ...extra.conds, ...heroAttackConds(s), ...(d.used.conditions ?? [])], {
    source: 'attack',
    fromId: h.id,
    base: value,
    mod: d.damage - value,
    shielded: d.damage - dmg,
  });
  if (target.hp > 0) {
    const push = (eff.push ?? 0) + extra.push + (d.used.push ?? 0);
    if (push) forceMove(s, h, target, push, false);
    const pull = (eff.pull ?? 0) + (extra.pull ?? 0);
    if (pull && target.hp > 0) forceMove(s, h, target, pull, true);
  }
  if (target.hp > 0)
    for (const r of enemyRetaliate(s, target))
      if (distance(target.pos, h.pos) <= r.range) {
        log(s, `${target.name} devuelve ${r.value}.`);
        fx(s, { t: 'attack', from: target.id, to: h.id, dmg: r.value, ranged: false, retaliate: true });
        hurtHero(s, r.value, r.conditions, `represalia de ${target.name}`, false, { source: 'retaliate', fromId: target.id });
        // Los efectos añadidos (empujar) se aplican al atacante después del daño de la represalia.
        if (r.push && s.phase === 'turns' && h.hp > 0) forceMove(s, target, h, r.push, false);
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
  fx(s, { t: 'turn', actor: 'hero', initiative: s.order[s.orderIndex]?.initiative ?? 0, kind: s.selection?.longRest ? 'rest' : 'hero' });
  if (has(s.hero, 'wound')) hurtHero(s, 1, [], 'herida', false, { source: 'wound' });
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
/** `elements`: claves de infusión (de `consumeCandidates`) que prefieres gastar, en orden; si faltan o no sirven se gasta la primera. */
export type EffectChoice = { moveTo?: Hex; targets?: string[]; area?: number; items?: string[]; elements?: string[]; cardId?: string };
/**
 * `haste`: id de un objeto «también la acción de abajo» (Elixir de prisa): al jugar la mitad de arriba de una carta de habilidad,
 * se hace además la de abajo de esa misma carta (con las elecciones `hasteChoices`) sin gastar el turno de abajo.
 */
export type HalfPlay = { cardId: string; half: HalfName; basic?: boolean; choices?: Record<number, EffectChoice>; haste?: string; hasteChoices?: Record<number, EffectChoice> };

export const heroPlayHalf = pure((s: State, play: HalfPlay) => {
  if (!playableHalves(s).some((p) => p.cardId === play.cardId && p.half === play.half)) throw new Error('No puedes jugar esa mitad');
  const h = s.hero;
  const hd = halfDef(s, play.cardId, play.half, !!play.basic);
  const halfDuration: Duration | undefined = play.basic ? undefined : hd.active;
  const kept: BdEffect[] = [];
  let alsoHalf: BdHalf | null = null;
  if (play.haste) {
    if (play.basic || play.half !== 'top' || !hasteItems(s).includes(play.haste)) throw new Error('No puedes usar ese objeto ahora');
    alsoHalf = halfDef(s, play.cardId, 'bottom', false);
    spendItem(s, play.haste);
  }
  const run = (effects: BdEffect[], choices: Record<number, EffectChoice> | undefined, kept: BdEffect[]) => {
  const picks = [...Object.values(choices ?? {}).flatMap((c) => c.elements ?? [])];
  effects.forEach((eff, i) => {
    if (s.phase !== 'turns') return;
    const ch = choices?.[i] ?? {};
    switch (eff.type) {
      case 'move': {
        if (!ch.moveTo || sameHex(ch.moveTo, h.pos)) return;
        if (has(h, 'immobilize')) throw new Error('Estás inmovilizado');
        const k = key(ch.moveTo);
        const okMove = moveItems(s);
        if ((ch.items ?? []).some((id) => !okMove.includes(id))) throw new Error('No puedes usar ese objeto en este movimiento');
        // Los objetos de movimiento solo se gastan si el destino no se alcanza con el movimiento base.
        const baseRoute = heroRoutes(s, eff.value, !!eff.jump).get(k);
        const useItems = baseRoute ? [] : (ch.items ?? []);
        const bonus = itemMoveBonus(s, useItems);
        const route = baseRoute ?? heroRoutes(s, eff.value + bonus, !!eff.jump).get(k);
        if (!route) {
          // Si un empuje o atracción te movió antes en este turno, lo elegido ya no vale: se omite en vez de dar error.
          if (s.heroTurn!.displaced) return;
          throw new Error('No llegas ahí');
        }
        for (const id of useItems) spendItem(s, id);
        if (eff.jump) {
          // Enemigos atravesados: el camino más corto que pase por más enemigos.
          s.heroTurn!.movedThrough = enemiesOnBestJump(s, h.pos, ch.moveTo, eff.value + bonus);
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
        let hitsBell = false;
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
          const reach = (eff.range ?? 1) + itemRangeBonus(s, ch.items ?? []);
          if (ids.includes('bell')) {
            if (!bellInRange(s, reach)) throw new Error('La campana está fuera de alcance');
            hitsBell = true;
          }
          targets = ids.filter((id) => id !== 'bell').map((id) => figure(s, id));
          if (targets.some((t) => t.kind !== 'enemy' || t.hp <= 0 || distance(t.pos, h.pos) > reach)) {
            if (s.heroTurn!.displaced) return;
            throw new Error('Objetivo fuera de alcance');
          }
        }
        if (!targets.length) {
          if (hitsBell) hitBell(s);
          return;
        }
        const okItems = attackItems(s, eff);
        if ((ch.items ?? []).some((id) => !okItems.includes(id))) throw new Error('No puedes usar ese objeto en este ataque');
        const extra: Extra = { bonus: 0, pierce: 0, push: 0, conds: [] };
        for (const c of eff.consume ?? [])
          if (consume(s, c.elements, 'hero', picks.shift())) {
            extra.bonus += c.bonus ?? 0;
            extra.pierce += c.pierce ?? 0;
            extra.conds.push(...(c.conditions ?? []));
          }
        if (eff.invisibleBonus && has(h, 'invisible')) extra.bonus += eff.invisibleBonus;
        if (isMelee(eff)) extra.pierce += s.heroTurn!.meleePierce ?? 0;
        for (const id of ch.items ?? []) applyAttackItem(s, id, extra, picks);
        if (extra.line && targets.length === 1 && distance(targets[0].pos, h.pos) === 1) {
          // Ataque en línea: además golpea a los enemigos que siguen en la misma dirección, hasta la longitud del objeto.
          const dq = targets[0].pos.q - h.pos.q, dr = targets[0].pos.r - h.pos.r;
          for (let k = 2; k <= extra.line; k++) {
            const b = living(s).find((e) => !has(e, 'invisible') && e.pos.q === h.pos.q + dq * k && e.pos.r === h.pos.r + dr * k);
            if (b) targets.push(b);
          }
        }
        if (extra.splash && targets.length === 1) {
          const opts = splashOptions(s, targets[0].id);
          const pick = ch.area !== undefined ? opts[ch.area] : [...opts].sort((a, b) => b.targets.length - a.targets.length)[0];
          if (!pick) throw new Error('Área inválida');
          targets.push(...pick.targets.map((id) => figure(s, id)));
        }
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
        if (hitsBell && s.phase === 'turns') hitBell(s);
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
  };
  run(hd.effects, play.choices, kept);
  const keptAlso: BdEffect[] = [];
  if (alsoHalf && s.phase === 'turns') run(alsoHalf.effects, play.hasteChoices, keptAlso);
  if (s.phase !== 'turns') return;
  const card = s.inPlay.find((x) => x.id === play.cardId)!;
  if (kept.length) {
    const effDur = kept.map((e) => ('duration' in e ? e.duration : undefined)).find(Boolean);
    const dur: Duration = halfDuration ?? effDur ?? 'round';
    s.active.push({ card: { ...card }, half: play.half, duration: dur, effects: kept });
    bonusFx(s, 'hero', kept, 'gain');
    log(s, `Activa (${dur === 'round' ? 'esta ronda' : 'persistente'}): ${cardDef(s, card.id).sides[card.side].name}.`);
  }
  if (keptAlso.length) {
    const effDur = keptAlso.map((e) => ('duration' in e ? e.duration : undefined)).find(Boolean);
    const dur: Duration = alsoHalf!.active ?? effDur ?? 'round';
    s.active.push({ card: { ...card }, half: 'bottom', duration: dur, effects: keptAlso });
    bonusFx(s, 'hero', keptAlso, 'gain');
    log(s, `Activa (${dur === 'round' ? 'esta ronda' : 'persistente'}): ${cardDef(s, card.id).sides[card.side].name}.`);
  }
  s.heroTurn!.used.push({ cardId: play.cardId, half: play.half, basic: !!play.basic, ...(alsoHalf ? { also: true } : {}) });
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
  fx(s, { t: 'item', itemId: id, op: 'use' });
  if (d.use !== 'passive') fx(s, { t: 'item', itemId: id, op: d.use });
  log(s, `${s.hero.name} usa ${d.name}.`);
}

/** Objetos listos que se pueden usar en este ataque (los que gastan un elemento, solo si hay uno a mano). */
export function attackItems(s: State, eff: AttackEff): string[] {
  return readyItems(s).filter((id) => {
    const d = itemDef(s, id);
    const single = isMelee(eff) && !eff.area && !eff.allAdjacent && !eff.targetMovedThrough && (eff.targets ?? 1) === 1;
    if (
      d.when !== 'yourAttack' &&
      !(d.when === 'yourMeleeAttack' && isMelee(eff)) &&
      !(d.when === 'yourSingleMeleeAttack' && single) &&
      !(d.when === 'yourRangedAttack' && !isMelee(eff) && !eff.area) &&
      !(d.when === 'yourSingleRangedAttack' && !isMelee(eff) && !eff.area && !eff.allAdjacent && !eff.targetMovedThrough && (eff.targets ?? 1) === 1)
    )
      return false;
    const a = attackEffOf(d);
    return !a?.consume?.length || a.consume.some((c) => canConsume(s, c.elements));
  });
}

function applyAttackItem(s: State, id: string, extra: Extra, picks: string[] = []) {
  const d = itemDef(s, id);
  if (d.special === 'minusAsZero') {
    extra.minusAsZero = true;
    spendItem(s, id);
    return;
  }
  if (d.special === 'splashTriangle') {
    extra.splash = true;
    spendItem(s, id);
    return;
  }
  const a = attackEffOf(d);
  if (!a) return;
  if (d.line) extra.line = Math.max(extra.line ?? 0, d.line);
  let ok = true;
  if (a.consume?.length) {
    ok = false;
    for (const c of a.consume)
      if (consume(s, c.elements, 'hero', picks.shift(), true)) {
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
  extra.pull = (extra.pull ?? 0) + (a.pull ?? 0);
  extra.conds.push(...(a.conditions ?? []));
  spendItem(s, id);
}

/** Objetos listos para sumar movimiento (`yourMove`) al mover. */
export const moveItems = (s: State): string[] => readyItems(s).filter((id) => itemDef(s, id).when === 'yourMove');
/** Movimiento extra de esos objetos (`EffectChoice.items` de un efecto de mover). */
export const itemMoveBonus = (s: State, ids: string[]): number =>
  ids.reduce((n, id) => n + (Array.isArray(itemDef(s, id).effects) ? (itemDef(s, id).effects as BdEffect[]).reduce((m, e) => m + (e.type === 'move' ? e.value : 0), 0) : 0), 0);
/** Cartas de tu mano o descarte en lado B (y del nivel pedido) que un objeto puede voltear al lado A. */
export const flipCandidates = (s: State, level?: 1 | 2): string[] =>
  [...s.hand, ...s.discard].filter((c) => c.side === 'B' && (!level || cardDef(s, c.id).level === level)).map((c) => c.id);
/** Las seis orientaciones del triángulo (objetivo + 2 casillas contiguas a él) y los enemigos que quedan dentro, sin el objetivo. */
export function splashOptions(s: State, targetId: string): { hexes: string[]; targets: string[] }[] {
  const t = figure(s, targetId);
  const ring = neighbors(t.pos);
  return ring.map((a, i) => {
    const b = ring[(i + 1) % 6];
    return { hexes: [key(a), key(b)], targets: living(s).filter((e) => e.id !== t.id && (sameHex(e.pos, a) || sameHex(e.pos, b))).map((e) => e.id) };
  });
}
/** Objetos «además haz la acción de abajo» que se pueden usar al jugar la mitad de arriba de una carta de habilidad. */
export const hasteItems = (s: State): string[] => (s.heroTurn && !s.damage.length ? readyItems(s).filter((id) => itemDef(s, id).special === 'alsoBottom') : []);

const heroTurnOpen = (s: State) => s.phase === 'turns' && s.current?.figureId === 'hero' && !!s.heroTurn && !s.damage.length;

/** Objetos de «en tu turno» que se pueden usar ahora. */
export function turnItems(s: State): string[] {
  if (!heroTurnOpen(s)) return [];
  return readyItems(s).filter((id) => {
    const d = itemDef(s, id);
    if (d.when !== 'yourTurn') return false;
    const e = d.effects;
    if (Array.isArray(e)) return e.every((x) => x.type !== 'flipCard' || flipCandidates(s, x.level).length > 0);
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
      else if (x.type === 'attackBonus') {
        (s.roundItems ??= []).push(x);
        bonusFx(s, 'hero', [x], 'gain');
      }
      else if (x.type === 'heal') heal(s, h, x.value);
      else if (x.type === 'condition' && x.target === 'self') addConds(s, h, x.conditions);
      else if (x.type === 'flipCard') {
        if (!ch.cardId || !flipCandidates(s, x.level).includes(ch.cardId)) throw new Error('Elige una carta de tu mano o descarte');
        const zone: CardZone = s.hand.some((c) => c.id === ch.cardId) ? 'hand' : 'discard';
        const card = (zone === 'hand' ? s.hand : s.discard).find((c) => c.id === ch.cardId)!;
        card.side = 'A';
        cardFx(s, card.id, zone, zone, 'A');
        log(s, `${cardDef(s, card.id).sides.A.name} vuelve a su lado A.`);
      }
      else if (x.type === 'createElements') {
        s.createdElements = (s.createdElements ?? 0) + x.count;
        for (let i = 0; i < x.count; i++) fx(s, { t: 'element', key: `x:${s.createdElements - x.count + i}`, el: 'fire', op: 'infuse', source: 'item' });
      }
      else if (x.type === 'shield') {
        (s.roundItems ??= []).push(x);
        bonusFx(s, 'hero', [x], 'gain');
      }
    }
  } else if ('control' in e) {
    if (!ch.targets?.length) throw new Error('Elige a un enemigo');
    const mv = e.control.effects.find((x) => x.type === 'move');
    controlEnemy(s, e.control.range, mv?.type === 'move' ? mv.value : 0, [], ch);
  } else {
    const c = ch.condition ?? h.conditions.find((x) => NEGATIVE.includes(x.c))?.c;
    if (!c || !NEGATIVE.includes(c) || !has(h, c)) throw new Error('No tienes ese estado');
    if (!consume(s, e.consume, 'hero', ch.elements?.[0], true)) throw new Error('No hay elemento para gastar');
    rm(s, h, c);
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
  if (ask.when === 'afterEnemyAttack') {
    for (const id of ids) {
      const d = itemDef(s, id);
      if (!consume(s, d.consume ?? [], 'hero', undefined, true)) continue;
      const f = figure(s, ask.attacker);
      if (Array.isArray(d.effects))
        for (const x of d.effects)
          if (x.type === 'condition' && f.hp > 0) {
            addConds(s, f, x.conditions, 'hero');
            log(s, `${f.name}: ${x.conditions.map((c) => COND_NAMES[c]).join(', ')}.`);
          }
      spendItem(s, id);
    }
    s.itemAsk = null;
    continueEnemy(s);
    return;
  }
  for (const id of ids) {
    const d = itemDef(s, id);
    if (Array.isArray(d.effects))
      for (const x of d.effects)
        if (x.type === 'shield') {
          s.attackShield = (s.attackShield ?? 0) + x.value;
          fx(s, { t: 'shield', id: 'hero', value: x.value, op: 'gain' });
        } else if (x.type === 'retaliate') {
          (s.attackRetaliate ??= []).push({ value: x.value, range: x.range ?? 1, conditions: x.conditions ?? [] });
          fx(s, { t: 'retaliate', id: 'hero', value: x.value, range: x.range ?? 1, op: 'gain' });
        }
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
    const alsoLost = u?.also ? cardDef(s, id).sides[card.side].bottom.lost : false;
    const act = s.active.find((a) => a.card.id === id);
    if (half?.lost || alsoLost) {
      s.lost.push(card);
      cardFx(s, id, 'inPlay', 'lost', card.side);
      for (const a of s.active.filter((a) => a.card.id === id)) bonusFx(s, 'hero', a.effects, 'end');
      s.active = s.active.filter((a) => a.card.id !== id);
    } else if (act) {
      cardFx(s, id, 'inPlay', 'active', card.side);
      continue; // queda en el área activa
    } else retire(s, card, 'inPlay');
  }
  endTurn(s, s.hero);
}

// ---------- Turno de los enemigos ----------

function startEnemyTurn(s: State, f: Fig) {
  s.turnCounter += 1;
  s.current = { figureId: f.id, effectIndex: 0, turnStart: s.turnCounter };
  fx(s, { t: 'turn', actor: f.id, initiative: s.order[s.orderIndex]?.initiative ?? 0, kind: 'enemy' });
  if (has(f, 'wound')) {
    log(s, `${f.name} sufre 1 por herida.`);
    damageEnemy(s, f, 1, [], { source: 'wound' });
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
    if (afterAttackAsk(s, f)) return;
    if (f.hp <= 0) break;
    const eff = effects[cur.effectIndex];
    cur.effectIndex += 1;
    switch (eff.type) {
      case 'move': {
        if (has(f, 'immobilize')) {
          fx(s, { t: 'skip', id: f.id, why: 'immobilize' });
          break;
        }
        const next = effects.slice(cur.effectIndex).find((e) => e.type === 'attack') as AttackEff | undefined;
        const range = next && !has(f, 'disarm') ? attackRange(s, next) : 1;
        let value = eff.value;
        for (const c of eff.consume ?? []) if (consume(s, c.elements, f.id)) value += c.bonus ?? 0;
        enemyMove(s, f, value, range, !!eff.jump);
        break;
      }
      case 'attack': {
        if (has(f, 'disarm') || has(s.hero, 'invisible')) {
          fx(s, { t: 'skip', id: f.id, why: has(f, 'disarm') ? 'disarm' : 'invisible' });
          break;
        }
        if (distance(f.pos, s.hero.pos) > attackRange(s, eff)) break;
        const asks = readyItems(s).filter((id) => itemDef(s, id).when === 'enemyAttack');
        if (asks.length && cur.askedAt !== cur.effectIndex) {
          // Se pregunta antes de la tirada si usar un objeto contra este ataque.
          cur.askedAt = cur.effectIndex;
          cur.effectIndex -= 1;
          s.itemAsk = { when: 'enemyAttack', ids: asks, attacker: f.id };
          return;
        }
        if (s.askElements) {
          const ask = planConsume(s, eff.consume ?? [], cur.elPicks).ask;
          if (ask) {
            cur.effectIndex -= 1;
            s.elementAsk = { attacker: f.id, index: ask.index, options: ask.options };
            return;
          }
        }
        enemyAttack(s, f, eff, cur.elPicks);
        cur.elPicks = undefined;
        cur.attacked = true;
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
          retaliate: [...(f.afterTurn?.retaliate ?? []), { value: eff.value, range: eff.range ?? 1, conditions: eff.conditions ?? [], ...(eff.push ? { push: eff.push } : {}) }],
        };
        break;
      case 'heal': {
        if (eff.consume?.length && !eff.consume.some((c) => consume(s, c.elements, f.id))) break;
        if (eff.self || !eff.range) heal(s, f, eff.value);
        else {
          const ally = living(s)
            .filter((a) => a !== f && a.hp < a.maxHp && distance(a.pos, f.pos) <= eff.range!)
            .sort((a, b) => b.maxHp - b.hp - (a.maxHp - a.hp))[0];
          if (ally) heal(s, ally, eff.value);
        }
        break;
      }
      case 'force': {
        if (has(s.hero, 'invisible') || distance(f.pos, s.hero.pos) > (eff.range ?? 1)) break;
        if (eff.push) forceMove(s, f, s.hero, eff.push, false);
        if (eff.pull && s.hero.hp > 0) forceMove(s, f, s.hero, eff.pull, true);
        if (eff.conditions?.length && s.hero.hp > 0) addConds(s, s.hero, eff.conditions, f.id);
        if (s.damage.length) return;
        break;
      }
      case 'condition':
        // Estados de la columna: a sí mismo, a aliados a alcance, o al héroe si está a alcance y no es invisible.
        if (eff.target === 'self') addConds(s, f, eff.conditions, f.id);
        else if (eff.target === 'allies') {
          const allies = living(s)
            .filter((a) => a !== f && distance(a.pos, f.pos) <= (eff.range ?? 1))
            .sort((a, b) => distance(a.pos, f.pos) - distance(b.pos, f.pos))
            .slice(0, eff.targets ?? 1);
          for (const a of allies) addConds(s, a, eff.conditions, f.id);
        } else if (!has(s.hero, 'invisible') && distance(f.pos, s.hero.pos) <= (eff.target === 'adjacentEnemies' ? 1 : (eff.range ?? 1)))
          addConds(s, s.hero, eff.conditions, f.id);
        break;
      default:
        break;
    }
  }
  if (afterAttackAsk(s, f)) return;
  endTurn(s, f);
}

/** Después del ataque de un enemigo: si tienes un objeto «tras un ataque» y un elemento para gastar, se pregunta. */
function afterAttackAsk(s: State, f: Fig): boolean {
  const cur = s.current!;
  if (!cur.attacked) return false;
  cur.attacked = false;
  if (f.hp <= 0 || s.hero.hp <= 0 || s.phase !== 'turns') return false;
  const ids = readyItems(s).filter((id) => {
    const d = itemDef(s, id);
    return d.when === 'afterEnemyAttack' && canConsume(s, d.consume ?? []);
  });
  if (!ids.length) return false;
  s.itemAsk = { when: 'afterEnemyAttack', ids, attacker: f.id };
  return true;
}

/**
 * Qué infusión se gasta en cada consumo del ataque de un enemigo. Si un consumo mixto tiene varias fuentes posibles
 * y el jugador aún no eligió (y `askElements` está activo), devuelve la pregunta.
 */
function planConsume(s: State, consumes: NonNullable<AttackEff['consume']>, picks: Record<number, string> = {}) {
  const used: string[] = [];
  const keys: (string | null)[] = [];
  for (let j = 0; j < consumes.length; j++) {
    const c = consumes[j];
    const cands = consumeCandidates(s, c.elements, used);
    if (!cands.length) {
      keys.push(null);
      continue;
    }
    const pick = cands.find((i) => i.key === picks[j]);
    if (!pick && cands.length > 1 && c.elements.length > 1) return { keys, ask: { index: j, options: cands } };
    const chosen = pick ?? cands[0];
    used.push(chosen.key);
    keys.push(chosen.key);
  }
  return { keys, ask: undefined as undefined | { index: number; options: Infusion[] } };
}

/** El jugador elige qué infusión gasta el enemigo (clave de `elementAsk.options`). */
export const answerElementAsk = pure((s: State, infusionKey: string) => {
  const ask = s.elementAsk;
  if (!ask || !s.current) throw new Error('No hay pregunta de elemento pendiente');
  if (!ask.options.some((o) => o.key === infusionKey)) throw new Error('Esa infusión no sirve ahora');
  s.current.elPicks = { ...s.current.elPicks, [ask.index]: infusionKey };
  s.elementAsk = null;
  continueEnemy(s);
});

/** Alcance de un ataque de enemigo: el de la carta, o el mayor que dé un elemento que se pueda gastar. */
const attackRange = (s: State, eff: AttackEff) =>
  (eff.consume ?? []).reduce((r, c) => (c.range && canConsume(s, c.elements) ? Math.max(r, c.range) : r), eff.range ?? 1);

function enemyAttack(s: State, f: Fig, eff: AttackEff, picks: Record<number, string> = {}) {
  const def = s.defs.enemies[f.defId];
  const h = s.hero;
  const extra = { bonus: 0, pierce: 0, push: 0, range: 0, conds: [] as BdCondition[] };
  const plan = planConsume(s, eff.consume ?? [], picks).keys;
  (eff.consume ?? []).forEach((c, j) => {
    if (consume(s, c.elements, f.id, plan[j] ?? undefined)) {
      extra.bonus += c.bonus ?? 0;
      extra.pierce += c.pierce ?? 0;
      extra.push += c.push ?? 0;
      extra.range = Math.max(extra.range, c.range ?? 0);
      extra.conds.push(...(c.conditions ?? []));
    }
  });
  const value = eff.value + extra.bonus + (has(h, 'poison') ? 1 : 0);
  const ranged = Math.max(eff.range ?? 1, extra.range) > 1;
  const d = drawMod(s, 'enemy', value, has(f, 'strengthen'), has(f, 'muddle') || (ranged && distance(f.pos, h.pos) === 1));
  s.lastMod = { who: f.name, cells: d.cells, used: d.used };
  fx(s, { t: 'mod', id: f.id, to: h.id, ...d.fx });
  const shield = Math.max(0, heroShield(s) + (s.attackShield ?? 0) - (eff.pierce ?? 0) - (def.attackPierce ?? 0) - extra.pierce - (d.used.pierce ?? 0));
  s.attackShield = 0;
  const dmg = Math.max(0, d.damage - shield);
  log(s, `${f.name} ataca: ${value} ${modLabel(d.used)}${shield ? `, escudo ${shield}` : ''} → ${dmg}.`);
  fx(s, { t: 'attack', from: f.id, to: h.id, dmg, ranged: distance(f.pos, h.pos) > 1 });
  if (dmg < d.damage) fx(s, { t: 'shield', id: h.id, value: shield, op: 'absorb', absorbed: d.damage - dmg });
  const conds = [...(eff.conditions ?? []), ...extra.conds, ...(def.attackConditions ?? []), ...(d.used.conditions ?? [])];
  const before = s.damage.length;
  hurtHero(s, dmg, conds, f.name, true, { source: 'attack', fromId: f.id, base: value, mod: d.damage - value, shielded: d.damage - dmg });
  // Represalia del héroe: ocurre cuando el daño ya se resolvió y solo si el héroe sigue en pie.
  if (s.damage.length > before) s.damage[s.damage.length - 1].retaliateVs = f.id;
  else heroRetaliates(s, f.id);
  // Empujar o atraer al héroe (después del daño).
  if (s.phase === 'turns' && h.hp > 0) {
    const push = (eff.push ?? 0) + extra.push;
    const pull = (eff.pull ?? 0) + (def.attackPull ?? 0);
    if (push) forceMove(s, f, h, push, false);
    if (pull && h.hp > 0) forceMove(s, f, h, pull, true);
  }
}

/** Movimiento automático hacia una casilla desde donde atacar, evitando trampas. */
export function enemyMove(s: State, f: Fig, move: number, range: number, jump = false) {
  if (has(s.hero, 'invisible')) {
    fx(s, { t: 'skip', id: f.id, why: 'invisible' });
    return;
  }
  const def = s.defs.enemies[f.defId];
  const mode = def.flying ? 'fly' : jump ? 'jump' : 'walk';
  const all = paths(s, f, mode);
  // El héroe bloquea su casilla aunque se vuele (no se puede terminar ahí).
  const goals = [...all.keys()].filter((k) => canEnd(s, f, k) && distance(parseKey(k), s.hero.pos) <= range && k !== key(s.hero.pos));
  if (!goals.length) {
    fx(s, { t: 'skip', id: f.id, why: 'noPath' });
    return;
  }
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
  fx(s, { t: 'move', id: f.id, path: [key(f.pos), ...walked], jump: mode !== 'walk' });
  f.pos = parseKey(stop);
  log(s, `${f.name} se mueve.`);
  // Al saltar solo cuenta la casilla donde cae.
  for (const k of mode === 'jump' ? [stop] : walked) {
    enemyEnters(s, f, k);
    if (f.hp <= 0) break;
  }
}

// ---------- Consultas para la pantalla ----------

export const currentActor = (s: State): Actor | null => s.order[s.orderIndex] ?? null;
