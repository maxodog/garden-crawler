// API de consulta para la pantalla y el teclado. Funciones puras (sin DOM) y deterministas: mismo estado, mismo resultado.
import { distance, key, parseKey } from '../engine/hex';
import {
  areaOptions,
  bellInRange,
  attackItems,
  canRest,
  canStep,
  controlMoveOptions,
  damageOptions,
  figureRoutes,
  heroMoveOptions,
  infusions,
  itemRangeBonus,
  itemDef,
  living,
  occupant,
  playableHalves,
  turnItems,
  type HalfName,
  type State,
} from './engine';
import type { BdCondition, BdEffect, BdElement } from './types';

/** Orden por (q, r) numérico: el de las filas y columnas del mapa. */
export const cmpKey = (a: string, b: string) => {
  const [aq, ar] = a.split(',').map(Number);
  const [bq, br] = b.split(',').map(Number);
  return aq - bq || ar - br;
};
const byKey = (xs: Iterable<string>) => [...xs].sort(cmpKey);

// ---------- Acciones legales ----------

/** Zona de la pantalla donde vive la acción (para recorrerlas con teclado: mano, tablero, botones, objetos, daño). */
export type Zone = 'hand' | 'board' | 'buttons' | 'items' | 'damage';
export type LegalKind =
  | 'choose'
  | 'dismiss'
  | 'longRest'
  | 'half'
  | 'basic'
  | 'item'
  | 'step'
  | 'shortRest'
  | 'reroll'
  | 'confirmRest'
  | 'skipRest'
  | 'loseForRest'
  | 'itemAsk'
  | 'elementAsk'
  | 'take'
  | 'discardA'
  | 'discardB'
  | 'lose';
export type LegalAction = {
  /** Estable entre llamadas y entre partidas con el mismo estado, p. ej. `half:lomo-firme:top`. */
  id: string;
  zone: Zone;
  kind: LegalKind;
  cardId?: string;
  half?: HalfName;
  itemId?: string;
  /** Qué hay que elegir después: nada, una casilla, un enemigo, un área, o cartas. */
  needs: 'none' | 'hex' | 'target' | 'area' | 'cards';
};

const act = (a: Omit<LegalAction, 'needs'> & { needs?: LegalAction['needs'] }): LegalAction => ({ needs: 'none', ...a });

/** Qué elección pide una mitad según sus efectos (el primero que necesita algo). */
function needsOf(effects: BdEffect[]): LegalAction['needs'] {
  for (const e of effects) {
    if (e.type === 'move') return 'hex';
    if (e.type === 'attack' && !e.allAdjacent && !e.targetMovedThrough) return e.area ? 'area' : 'target';
    if (e.type === 'control' || (e.type === 'condition' && e.target === 'enemyInRange')) return 'target';
  }
  return 'none';
}

/**
 * Todo lo que el jugador puede hacer ahora, en orden fijo: por zona del flujo, luego carta (orden de la mano o
 * de la elección), mitad y objeto. No incluye casillas ni blancos concretos (para eso, `reachFor`).
 */
export function legalActions(s: State): LegalAction[] {
  const out: LegalAction[] = [];
  if (s.phase === 'won' || s.phase === 'lost') return out;
  if (s.elementAsk) {
    for (const o of s.elementAsk.options) out.push(act({ id: `element:${o.key}`, zone: 'buttons', kind: 'elementAsk' }));
    return out;
  }
  if (s.itemAsk) {
    for (const id of s.itemAsk.ids) out.push(act({ id: `askitem:${id}`, zone: 'items', kind: 'itemAsk', itemId: id }));
    out.push(act({ id: 'askitem:none', zone: 'buttons', kind: 'itemAsk' }));
    return out;
  }
  if (s.damage.length) {
    const o = damageOptions(s);
    out.push(act({ id: 'damage:take', zone: 'damage', kind: 'take' }));
    for (const id of o.discardA) out.push(act({ id: `damage:discardA:${id}`, zone: 'hand', kind: 'discardA', cardId: id }));
    for (const id of o.discardB) out.push(act({ id: `damage:discardB:${id}`, zone: 'hand', kind: 'discardB', cardId: id, needs: 'cards' }));
    for (const id of o.lose) out.push(act({ id: `damage:lose:${id}`, zone: 'hand', kind: 'lose', cardId: id }));
    return out;
  }
  if (s.phase === 'select') {
    for (const c of s.hand) out.push(act({ id: `choose:${c.id}`, zone: 'hand', kind: 'choose', cardId: c.id, needs: 'cards' }));
    for (const a of s.active) out.push(act({ id: `dismiss:${a.card.id}`, zone: 'buttons', kind: 'dismiss', cardId: a.card.id }));
    if (canRest(s)) out.push(act({ id: 'rest:long', zone: 'buttons', kind: 'longRest' }));
    return out;
  }
  if (s.phase === 'endRound') {
    if (s.restPick) {
      if (!s.restPick.rerolled) out.push(act({ id: 'rest:reroll', zone: 'buttons', kind: 'reroll' }));
      out.push(act({ id: 'rest:confirm', zone: 'buttons', kind: 'confirmRest' }));
    } else {
      if (canRest(s)) out.push(act({ id: 'rest:short', zone: 'buttons', kind: 'shortRest' }));
      out.push(act({ id: 'rest:skip', zone: 'buttons', kind: 'skipRest' }));
    }
    return out;
  }
  if (canStep(s)) {
    out.push(act({ id: 'step', zone: 'buttons', kind: 'step' }));
    return out;
  }
  if (s.phase === 'turns' && s.current?.figureId === 'hero') {
    if (s.selection?.longRest) {
      for (const c of [...s.hand, ...s.discard]) out.push(act({ id: `longrest:${c.id}`, zone: 'hand', kind: 'loseForRest', cardId: c.id }));
      return out;
    }
    for (const p of playableHalves(s)) {
      const card = s.inPlay.find((c) => c.id === p.cardId)!;
      const def = s.defs.hero.cards.find((c) => c.id === p.cardId)!.sides[card.side][p.half];
      out.push(act({ id: `half:${p.cardId}:${p.half}`, zone: 'hand', kind: 'half', cardId: p.cardId, half: p.half, needs: needsOf(def.effects) }));
    }
    for (const p of playableHalves(s))
      out.push(act({ id: `basic:${p.cardId}:${p.half}`, zone: 'hand', kind: 'basic', cardId: p.cardId, half: p.half, needs: p.half === 'top' ? 'target' : 'hex' }));
    for (const id of turnItems(s)) out.push(act({ id: `item:${id}`, zone: 'items', kind: 'item', itemId: id }));
  }
  return out;
}

// ---------- Alcance ----------

export type Play = { cardId: string; half: HalfName; basic?: boolean };
export type EffectReach = {
  index: number;
  type: BdEffect['type'];
  /** Casillas posibles (destinos de un movimiento, o casillas a alcance de un ataque). */
  hexes: string[];
  /** Ids de enemigos que se pueden elegir. */
  targets: string[];
  /** Orientaciones posibles de un área, con los enemigos que toca cada una. */
  areas?: { hexes: string[]; targets: string[] }[];
  /** Costo de movimiento hasta cada casilla destino. */
  cost?: Record<string, number>;
  /** Cuántos objetivos se pueden elegir como máximo. */
  maxTargets?: number;
};
export type Reach = {
  hexes: string[];
  targets: string[];
  areas?: { hexes: string[]; targets: string[] }[];
  cost?: Record<string, number>;
  /** Casillas con trampa entre las alcanzables. */
  hazards: string[];
  /** El detalle por efecto de la mitad (índice = el de `choices` de `heroPlayHalf`). */
  effects: EffectReach[];
};

const rangeHexes = (s: State, range: number) =>
  byKey(Object.keys(s.tiles).filter((k) => s.tiles[k].kind !== 'obstacle' && distance(parseKey(k), s.hero.pos) <= range && k !== key(s.hero.pos)));

/** Blancos (ids de enemigos, ordenados) que un efecto puede elegir ahora. */
export function targetsFor(s: State, eff: BdEffect, items: string[] = []): string[] {
  const alive = living(s);
  let t: typeof alive = [];
  let bell = false;
  if (eff.type === 'attack') {
    if (eff.targetMovedThrough) t = (s.heroTurn?.movedThrough ?? []).map((id) => alive.find((e) => e.id === id)).filter((e): e is (typeof alive)[number] => !!e);
    else if (eff.allAdjacent) t = alive.filter((e) => distance(e.pos, s.hero.pos) === 1);
    else if (eff.area) t = [...new Set(areaOptions(s, eff.area).flatMap((o) => o.targets))].map((id) => alive.find((e) => e.id === id)!);
    else {
      const reach = (eff.range ?? 1) + itemRangeBonus(s, items);
      t = alive.filter((e) => distance(e.pos, s.hero.pos) <= reach);
      // La campana (escenario 15) se elige como un blanco más: id «bell».
      if (bellInRange(s, reach)) bell = true;
    }
  } else if (eff.type === 'control') t = alive.filter((e) => distance(e.pos, s.hero.pos) <= eff.range);
  else if (eff.type === 'condition' && eff.target === 'enemyInRange') t = alive.filter((e) => distance(e.pos, s.hero.pos) <= (eff.range ?? 1));
  else if (eff.type === 'condition' && eff.target === 'adjacentEnemies') t = alive.filter((e) => distance(e.pos, s.hero.pos) === 1);
  const ids = t.map((e) => e.id).sort((a, b) => s.enemies.findIndex((e) => e.id === a) - s.enemies.findIndex((e) => e.id === b));
  return bell ? [...ids, 'bell'] : ids;
}

/** Qué alcanza una mitad (con las reglas del motor: terreno, trampas, inmovilizado, saltos). */
export function reachFor(s: State, play: Play): Reach {
  const BASIC: BdEffect[] = play.half === 'top' ? [{ type: 'attack', value: 2 }] : [{ type: 'move', value: 2 }];
  let effects = BASIC;
  if (!play.basic) {
    const c = s.inPlay.find((x) => x.id === play.cardId);
    if (!c) throw new Error('Esa carta no está en juego');
    effects = s.defs.hero.cards.find((x) => x.id === play.cardId)!.sides[c.side][play.half].effects;
  }
  const out: EffectReach[] = [];
  effects.forEach((e, index) => {
    if (e.type === 'move') {
      const routes = figureRoutes(s, s.hero, e.value, !!e.jump, 'min');
      const hexes = byKey(heroMoveOptions(s, e.value, !!e.jump));
      const cost: Record<string, number> = {};
      for (const k of hexes)
        cost[k] = e.jump ? distance(s.hero.pos, parseKey(k)) : (routes.get(k) ?? []).reduce((n, x) => n + (s.tiles[x].kind === 'difficult' ? 2 : 1), 0);
      out.push({ index, type: 'move', hexes, targets: [], cost });
    } else if (e.type === 'attack') {
      out.push({
        index,
        type: 'attack',
        hexes: e.area || e.allAdjacent || e.targetMovedThrough ? [] : rangeHexes(s, e.range ?? 1),
        targets: targetsFor(s, e),
        ...(e.area ? { areas: areaOptions(s, e.area) } : {}),
        maxTargets: e.area ? undefined : e.allAdjacent || e.targetMovedThrough ? targetsFor(s, e).length : (e.targets ?? 1),
      });
    } else if (e.type === 'control' || (e.type === 'condition' && e.target !== 'self')) {
      out.push({ index, type: e.type, hexes: [], targets: targetsFor(s, e), maxTargets: e.type === 'condition' && e.target === 'adjacentEnemies' ? undefined : 1 });
    }
  });
  const hexes = byKey(new Set(out.flatMap((o) => o.hexes)));
  return {
    hexes,
    targets: [...new Set(out.flatMap((o) => o.targets))],
    ...(out.find((o) => o.areas) ? { areas: out.find((o) => o.areas)!.areas } : {}),
    ...(out.find((o) => o.cost) ? { cost: out.find((o) => o.cost)!.cost } : {}),
    hazards: out.filter((o) => o.type === 'move').flatMap((o) => o.hexes).filter((k) => s.tiles[k].kind === 'hazard'),
    effects: out,
  };
}

/** Casillas a las que se puede mover a un enemigo controlado (ordenadas). */
export const controlHexes = (s: State, enemyId: string, value: number) => byKey(controlMoveOptions(s, enemyId, value));

/** Objetos que se pueden usar en un ataque concreto (para ofrecerlos antes de resolverlo). */
export const itemsForAttack = (s: State, eff: Extract<BdEffect, { type: 'attack' }>) => attackItems(s, eff).map((id) => ({ id, name: itemDef(s, id).name }));

// ---------- Objetivo, elementos y casillas ----------

/** Progreso común de todo objetivo: `done` de `total` (enemigos derrotados, placas pisadas, ataques a la campana…). */
type ObjectiveBase = { text: string; met: boolean; done: number; total: number; remaining: number };
export type Objective =
  | (ObjectiveBase & { kind: 'killAll' })
  /** Placas pendientes en `tiles` (claves de casilla), con su letra del mapa. */
  | (ObjectiveBase & { kind: 'visitTiles'; tiles: { hex: string; ch: string; done: boolean }[] })
  /** `phase`: hit = faltan ataques a la campana; survive = faltan rondas (`roundsLeft`, contando la actual); done = cumplido. */
  | (ObjectiveBase & { kind: 'ringBell'; hex: string; phase: 'hit' | 'survive' | 'done'; hits: number; need: number; roundsLeft: number })
  /** Derrotar a todos y terminar un turno en `tile`: `onTile` = el héroe está ahora sobre ella. */
  | (ObjectiveBase & { kind: 'killAllAt'; tile: string; ch: string; onTile: boolean; enemiesLeft: number });

const DONE_TEXT = 'Objetivo cumplido: termina la ronda';
/** Qué hay que lograr en el escenario y cuánto falta (texto corto + progreso), según el tipo de objetivo. */
export function objective(s: State): Objective {
  const r = s.rules;
  const remaining = living(s).length;
  const total = s.enemies.length;
  const plural = (n: number, one: string, many: string) => (n === 1 ? one : many.replace('{n}', String(n)));
  if (r?.goal === 'visitTiles') {
    const tiles = r.plates.map((p) => ({ hex: p.key, ch: p.ch, done: r.visited.includes(p.key) }));
    const done = tiles.filter((x) => x.done).length;
    const met = s.objectiveMet || done === tiles.length;
    return { kind: 'visitTiles', text: met ? DONE_TEXT : `Pisa las placas: ${done}/${tiles.length}`, met, done, total: tiles.length, remaining: tiles.length - done, tiles };
  }
  if (r?.goal === 'ringBell' && r.bell) {
    const b = r.bell;
    const met = s.objectiveMet;
    const hit = b.hits >= b.need;
    const roundsLeft = !hit ? b.survive : Math.max(0, b.hitRound === undefined ? b.survive : s.round === b.hitRound ? b.survive : b.hitRound + b.survive - s.round + 1);
    const phase = met ? 'done' : hit ? 'survive' : 'hit';
    const text = met ? DONE_TEXT : hit ? `Sobrevive ${plural(roundsLeft, '1 ronda más', '{n} rondas más')}` : `Ataca la campana: ${b.hits}/${b.need}`;
    // El progreso cuenta los ataques; al sonar, las rondas sobrevividas.
    return {
      kind: 'ringBell',
      text,
      met,
      done: hit ? b.need : b.hits,
      total: b.need,
      remaining: hit ? 0 : b.need - b.hits,
      hex: b.key,
      phase,
      hits: b.hits,
      need: b.need,
      roundsLeft: met ? 0 : roundsLeft,
    };
  }
  if (r?.goal === 'killAllAt' && r.plates[0]) {
    const p = r.plates[0];
    const met = s.objectiveMet;
    const onTile = key(s.hero.pos) === p.key;
    const text = met
      ? DONE_TEXT
      : remaining === 0
        ? `Termina tu turno en la casilla ${p.ch}`
        : `${remaining === 1 ? 'Derrota al último enemigo' : `Derrota a los ${remaining} enemigos`} y termina en ${p.ch}`;
    return { kind: 'killAllAt', text, met, done: total - remaining, total, remaining, tile: p.key, ch: p.ch, onTile, enemiesLeft: remaining };
  }
  const met = s.objectiveMet || remaining === 0;
  const text = met ? DONE_TEXT : remaining === 1 ? 'Derrota al último enemigo' : `Derrota a los ${remaining} enemigos`;
  return { kind: 'killAll', text, remaining, total, done: total - remaining, met };
}

const ELEMENT_ORDER: BdElement[] = ['fire', 'ice', 'air', 'earth', 'light', 'dark'];
export type ElementState = {
  el: BdElement;
  /** Hay al menos una fuente sin gastar esta ronda. */
  available: boolean;
  /** Alguna fuente ya se gastó esta ronda. */
  consumed: boolean;
  /** Claves de infusión (cartas `c:id:lado`, enemigos `e:tipo`). */
  sources: string[];
  /** Nombres legibles, en el mismo orden que `sources`. */
  labels: string[];
};
/** Estado de cada elemento visible ahora (ordenado: fuego, hielo, aire, tierra, luz, oscuridad). Los mixtos cuentan en ambos. */
export function elementStatus(s: State): ElementState[] {
  const inf = infusions(s);
  return ELEMENT_ORDER.flatMap((el) => {
    const mine = inf.filter((i) => i.elements.includes(el));
    if (!mine.length) return [];
    return [
      {
        el,
        available: mine.some((i) => !s.consumed.includes(i.key)),
        consumed: mine.some((i) => s.consumed.includes(i.key)),
        sources: mine.map((i) => i.key),
        labels: mine.map((i) => i.label),
      },
    ];
  });
}

export type HexInfo = {
  terrain: 'none' | 'floor' | 'obstacle' | 'difficult' | 'hazard';
  hazard?: { damage: number; conditions: BdCondition[] };
  occupant?: { id: string; kind: 'hero' | 'enemy'; name: string; hp: number; maxHp: number };
};
/** Qué hay en una casilla (para mantener el dedo o el foco del teclado). */
export function describeHex(s: State, hex: string): HexInfo {
  const t = s.tiles[hex];
  if (!t) return { terrain: 'none' };
  const o = occupant(s, parseKey(hex));
  return {
    terrain: t.kind,
    ...(t.hazard ? { hazard: { damage: t.hazard.damage, conditions: t.hazard.conditions ?? [] } } : {}),
    ...(o ? { occupant: { id: o.id, kind: o.kind, name: o.name, hp: o.hp, maxHp: o.maxHp } } : {}),
  };
}

/** Lo que hará un enemigo en esta ronda (columna sacada con el dado), para mostrarlo antes de su turno. */
export function enemyPlan(s: State, enemyId: string) {
  const f = s.enemies.find((e) => e.id === enemyId);
  const col = f ? s.enemyCols[f.defId] : undefined;
  if (!f || col === undefined) return null;
  const a = s.defs.enemies[f.defId].actions[col];
  return { column: col, initiative: a.initiative, effects: a.effects };
}
