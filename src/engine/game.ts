import type {
  ActiveCondition,
  Actor,
  CardState,
  Condition,
  Content,
  Effect,
  Element,
  Figure,
  GameState,
  Half,
  HalfName,
  Hex,
  Tile,
} from './types';
import { ELEMENTS, TIMED_CONDITIONS } from './types';
import { distance, fromOffset, key, neighbors, parseKey, sameHex } from './hex';
import { randomInt, rollD6 } from './rng';
import { columnForDie, drawModifier, modifierLabel, newTable } from './modifiers';
import { livingEnemies, occupant, reachableHexes, tileAt } from './movement';

// Todas las funciones públicas reciben un estado y devuelven uno nuevo; el original no cambia.

const clone = <T>(x: T): T => structuredClone(x);

function pure<A extends unknown[]>(fn: (s: GameState, ...a: A) => void) {
  return (state: GameState, ...a: A): GameState => {
    const s = clone(state);
    fn(s, ...a);
    return s;
  };
}

function log(s: GameState, msg: string): void {
  s.log.push(msg);
  if (s.log.length > 80) s.log.splice(0, s.log.length - 80);
}

export const BASIC_HALVES: Record<HalfName, Half> = {
  top: { effects: [{ type: 'attack', value: 2 }] },
  bottom: { effects: [{ type: 'move', value: 2 }] },
};

export const ELEMENT_NAMES: Record<Element, string> = {
  fire: 'fuego',
  ice: 'hielo',
  air: 'aire',
  earth: 'tierra',
  light: 'luz',
  dark: 'oscuridad',
};

// ---------- Creación ----------

export function createGame(content: Content, scenarioId: string, heroId: string, seed: number): GameState {
  const sc = content.scenarios[scenarioId];
  const hd = content.heroes[heroId];
  if (!sc || !hd) throw new Error('Escenario o héroe desconocido');
  const tiles: Record<string, Tile> = {};
  let heroPos: Hex | null = null;
  const spawns: { defId: string; pos: Hex; elite: boolean }[] = [];
  sc.map.forEach((line, row) => {
    [...line].forEach((ch, col) => {
      if (ch === ' ') return;
      const h = fromOffset(col, row);
      tiles[key(h)] = ch === 'R' ? 'obstacle' : ch === 'd' ? 'difficult' : 'floor';
      if (ch === 'H') heroPos = h;
      else if (sc.enemies[ch]) spawns.push({ defId: sc.enemies[ch], pos: h, elite: !!sc.elites?.includes(ch) });
    });
  });
  if (!heroPos) throw new Error('El mapa no tiene casilla de inicio (H)');

  const enemyDefs: GameState['defs']['enemies'] = {};
  const counts: Record<string, number> = {};
  const enemies: Figure[] = spawns.map(({ defId, pos, elite }) => {
    const def = content.enemies[defId];
    if (!def) throw new Error(`Enemigo desconocido: ${defId}`);
    if (elite && !def.elite) throw new Error(`${def.name} no tiene versión élite`);
    const stats = elite ? def.elite! : def;
    enemyDefs[defId] = def;
    counts[defId] = (counts[defId] ?? 0) + 1;
    return {
      id: `${defId}-${counts[defId]}`,
      kind: 'enemy',
      defId,
      name: `${def.name}${elite ? ' élite' : ''} ${counts[defId]}`,
      pos,
      hp: stats.hp,
      maxHp: stats.hp,
      shield: stats.shield ?? 0,
      roundShield: 0,
      conditions: [],
      ...(elite ? { elite: true } : {}),
    };
  });

  const maxHp = hd.hp[Math.min(sc.level, hd.hp.length) - 1];
  const s: GameState = {
    version: 1,
    rng: seed | 0,
    scenario: { id: sc.id, number: sc.number, name: sc.name, goal: sc.goal },
    defs: { hero: hd, enemies: enemyDefs },
    tiles,
    hero: {
      id: 'hero',
      kind: 'hero',
      defId: hd.id,
      name: hd.name,
      pos: heroPos,
      hp: maxHp,
      maxHp,
      shield: 0,
      roundShield: 0,
      conditions: [],
    },
    enemies,
    hand: hd.cards.map((c) => ({ id: c.id, side: 'A' })),
    inPlay: [],
    discard: [],
    lost: [],
    round: 0,
    phase: 'select',
    elements: Object.fromEntries(ELEMENTS.map((e) => [e, 0])) as Record<Element, number>,
    mods: { hero: { cells: [], row: 0 }, enemy: { cells: [], row: 0 } },
    enemyActions: {},
    order: [],
    orderIndex: 0,
    selection: null,
    heroTurn: null,
    turnCounter: 0,
    current: null,
    pending: null,
    log: [],
  };
  s.mods.hero = newTable(s);
  s.mods.enemy = newTable(s);
  log(s, `${sc.name}: ${sc.goal}`);
  startRound(s);
  return s;
}

// ---------- Utilidades ----------

export const cardDef = (s: GameState, id: string) => {
  const c = s.defs.hero.cards.find((c) => c.id === id);
  if (!c) throw new Error(`Carta desconocida: ${id}`);
  return c;
};

const findCard = (list: CardState[], id: string) => list.find((c) => c.id === id);
const removeCard = (list: CardState[], id: string): CardState => {
  const i = list.findIndex((c) => c.id === id);
  if (i < 0) throw new Error(`La carta ${id} no está ahí`);
  return list.splice(i, 1)[0];
};

export const hasCondition = (f: Figure, c: Condition) => f.conditions.some((x) => x.c === c);

function addConditions(s: GameState, f: Figure, conds: Condition[]): void {
  for (const c of conds) {
    const existing = f.conditions.find((x) => x.c === c);
    if (existing) existing.t = s.turnCounter;
    else f.conditions.push({ c, t: s.turnCounter } as ActiveCondition);
  }
}

function removeCondition(f: Figure, c: Condition): void {
  f.conditions = f.conditions.filter((x) => x.c !== c);
}

function figureById(s: GameState, id: string): Figure {
  if (id === 'hero') return s.hero;
  const f = s.enemies.find((e) => e.id === id);
  if (!f) throw new Error(`Figura desconocida: ${id}`);
  return f;
}

function lose(s: GameState, reason: string): void {
  s.phase = 'lost';
  s.endReason = reason;
  s.current = null;
  s.pending = null;
  log(s, reason);
}

function checkWin(s: GameState): void {
  if (s.phase !== 'lost' && livingEnemies(s).length === 0) {
    s.phase = 'won';
    s.current = null;
    s.endReason = '¡Ganaste! Derrotaste a todos los enemigos.';
    log(s, s.endReason);
  }
}

function heal(s: GameState, f: Figure, value: number): void {
  if (hasCondition(f, 'poison')) {
    removeCondition(f, 'poison');
    removeCondition(f, 'wound');
    log(s, `${f.name} se cura del veneno.`);
    return;
  }
  removeCondition(f, 'wound');
  const before = f.hp;
  f.hp = Math.min(f.maxHp, f.hp + value);
  log(s, `${f.name} se cura ${f.hp - before}.`);
}

function generate(s: GameState, el: Element): void {
  s.elements[el] = 2;
  log(s, `Se genera ${ELEMENT_NAMES[el]}.`);
}

// ---------- Rondas ----------

export const canRest = (s: GameState) => s.discard.length >= 2;

function startRound(s: GameState): void {
  s.round += 1;
  s.selection = null;
  s.heroTurn = null;
  s.order = [];
  s.orderIndex = 0;
  s.enemyActions = {};
  if (s.hand.length < 2 && !canRest(s)) {
    lose(s, 'Te quedaste sin cartas para jugar o descansar (agotamiento).');
    return;
  }
  s.phase = 'select';
  log(s, `— Ronda ${s.round} —`);
}

function beginTurns(s: GameState, heroInitiative: number): void {
  const types = [...new Set(livingEnemies(s).map((e) => e.defId))];
  for (const t of types) {
    const die = rollD6(s);
    s.enemyActions[t] = columnForDie(die);
  }
  const actors: Actor[] = [{ kind: 'hero', initiative: heroInitiative }];
  for (const e of livingEnemies(s)) {
    const def = s.defs.enemies[e.defId];
    actors.push({ kind: 'enemy', figureId: e.id, initiative: def.actions[s.enemyActions[e.defId]].initiative });
  }
  // Orden estable: iniciativa más baja primero y en empate actúa el héroe.
  s.order = actors
    .map((a, i) => ({ a, i }))
    .sort((x, y) => x.a.initiative - y.a.initiative || (x.a.kind === 'hero' ? -1 : y.a.kind === 'hero' ? 1 : x.i - y.i))
    .map((x) => x.a);
  s.orderIndex = 0;
  s.phase = 'turns';
}

export const chooseCards = pure((s: GameState, cards: string[], initiativeCard: string) => {
  if (s.phase !== 'select') throw new Error('No es momento de elegir cartas');
  if (cards.length !== 2 || cards[0] === cards[1]) throw new Error('Elige 2 cartas distintas');
  if (!cards.includes(initiativeCard)) throw new Error('La carta de iniciativa debe ser una de las elegidas');
  for (const id of cards) s.inPlay.push(removeCard(s.hand, id));
  const ini = findCard(s.inPlay, initiativeCard)!;
  s.selection = { cards: [...cards], initiativeCard, longRest: false };
  beginTurns(s, cardDef(s, ini.id).sides[ini.side].initiative);
});

export const chooseLongRest = pure((s: GameState) => {
  if (s.phase !== 'select') throw new Error('No es momento de elegir cartas');
  if (!canRest(s)) throw new Error('Necesitas al menos 2 cartas en el descarte para descansar');
  s.selection = { cards: [], initiativeCard: null, longRest: true };
  beginTurns(s, 99);
});

export const canStep = (s: GameState) => s.phase === 'turns' && !s.pending && !s.current;

/** Avanza al siguiente en el orden: hace el turno completo de un enemigo o empieza el del héroe. */
export const step = pure((s: GameState) => {
  if (!canStep(s)) throw new Error('No se puede avanzar ahora');
  while (s.orderIndex < s.order.length) {
    const actor = s.order[s.orderIndex];
    if (actor.kind === 'hero') {
      startHeroTurn(s);
      return;
    }
    const fig = s.enemies.find((e) => e.id === actor.figureId);
    if (!fig || fig.hp <= 0) {
      s.orderIndex += 1;
      continue;
    }
    startEnemyTurn(s, fig);
    return;
  }
  endRound(s);
});

/** Para tests y para la pantalla: avanza mientras no haga falta una decisión del jugador. */
export function runUntilInput(state: GameState): GameState {
  let s = state;
  while (canStep(s)) s = step(s);
  return s;
}

function endTurn(s: GameState, f: Figure): void {
  const start = s.current?.turnStart ?? s.turnCounter;
  f.conditions = f.conditions.filter((x) => !(TIMED_CONDITIONS.includes(x.c) && x.t < start));
  s.current = null;
  s.orderIndex += 1;
  checkWin(s);
}

function endRound(s: GameState): void {
  for (const el of ELEMENTS) s.elements[el] = Math.max(0, s.elements[el] - 1);
  s.hero.roundShield = 0;
  for (const e of s.enemies) e.roundShield = 0;
  if (canRest(s)) s.phase = 'endRound';
  else startRound(s);
}

// ---------- Descansos ----------

export const shortRest = pure((s: GameState) => {
  if (s.phase !== 'endRound' || !canRest(s)) throw new Error('No puedes hacer un descanso corto ahora');
  const candidate = s.discard[randomInt(s, s.discard.length)].id;
  s.pending = { type: 'shortRest', candidate, rerolled: false };
});

export const shortRestReroll = pure((s: GameState) => {
  const p = s.pending;
  if (!p || p.type !== 'shortRest' || p.rerolled) throw new Error('No puedes cambiar la carta ahora');
  s.hero.hp -= 1;
  log(s, `${s.hero.name} recibe 1 de daño para cambiar la carta perdida.`);
  if (s.hero.hp <= 0) return lose(s, `${s.hero.name} cayó.`);
  const others = s.discard.filter((c) => c.id !== p.candidate);
  s.pending = { type: 'shortRest', candidate: others[randomInt(s, others.length)].id, rerolled: true };
});

export const confirmShortRest = pure((s: GameState) => {
  const p = s.pending;
  if (!p || p.type !== 'shortRest') throw new Error('No hay descanso corto en curso');
  s.lost.push(removeCard(s.discard, p.candidate));
  for (const c of s.discard) s.hand.push({ id: c.id, side: 'A' });
  s.discard = [];
  s.pending = null;
  log(s, `Descanso corto: pierdes ${cardDef(s, p.candidate).name}.`);
  startRound(s);
});

export const skipRest = pure((s: GameState) => {
  if (s.phase !== 'endRound' || s.pending) throw new Error('No es fin de ronda');
  startRound(s);
});

export const heroLongRest = pure((s: GameState, loseId: string) => {
  if (!s.selection?.longRest || s.current?.figureId !== 'hero' || s.pending) throw new Error('No puedes descansar ahora');
  s.lost.push(removeCard(s.discard, loseId));
  for (const c of s.discard) s.hand.push({ id: c.id, side: 'A' });
  s.discard = [];
  log(s, `Descanso largo: pierdes ${cardDef(s, loseId).name}.`);
  heal(s, s.hero, 2);
  endTurn(s, s.hero);
});

// ---------- Daño al héroe ----------

function damageHero(s: GameState, amount: number, conditions: Condition[], source: string): void {
  if (amount <= 0) {
    addConditions(s, s.hero, conditions);
    return;
  }
  s.pending = { type: 'damage', amount, conditions, source };
}

export type DamageChoice =
  | { type: 'take' }
  | { type: 'discardA'; cardId: string }
  | { type: 'discardB'; cardIds: string[] }
  | { type: 'lose'; cardId: string };

/** Qué formas de evitar el daño tiene el héroe ahora. */
export function damageOptions(s: GameState) {
  return {
    discardA: s.hand.filter((c) => c.side === 'A').map((c) => c.id),
    discardB: s.hand.filter((c) => c.side === 'B').map((c) => c.id),
    lose: [...s.hand, ...s.discard].map((c) => c.id),
  };
}

export const resolveDamage = pure((s: GameState, choice: DamageChoice) => {
  const p = s.pending;
  if (!p || p.type !== 'damage') throw new Error('No hay daño pendiente');
  const hero = s.hero;
  switch (choice.type) {
    case 'take':
      hero.hp -= p.amount;
      log(s, `${hero.name} recibe ${p.amount} de daño.`);
      addConditions(s, hero, p.conditions);
      break;
    case 'discardA': {
      const c = findCard(s.hand, choice.cardId);
      if (!c || c.side !== 'A') throw new Error('Debe ser una carta de tu mano en lado A');
      s.discard.push(removeCard(s.hand, c.id));
      log(s, `${hero.name} descarta ${cardDef(s, c.id).name} para evitar el daño.`);
      break;
    }
    case 'discardB': {
      const ids = choice.cardIds;
      if (ids.length !== 2 || ids[0] === ids[1] || ids.some((id) => findCard(s.hand, id)?.side !== 'B'))
        throw new Error('Deben ser 2 cartas de tu mano en lado B');
      for (const id of ids) s.discard.push(removeCard(s.hand, id));
      log(s, `${hero.name} descarta 2 cartas para evitar el daño.`);
      break;
    }
    case 'lose': {
      const from = findCard(s.hand, choice.cardId) ? s.hand : s.discard;
      s.lost.push(removeCard(from, choice.cardId));
      log(s, `${hero.name} pierde ${cardDef(s, choice.cardId).name} para evitar el daño.`);
      break;
    }
  }
  s.pending = null;
  if (hero.hp <= 0) return lose(s, `${hero.name} cayó.`);
  if (s.phase === 'turns' && s.current && s.current.figureId !== 'hero') continueEnemy(s);
});

// ---------- Ataques ----------

function attackFigure(
  s: GameState,
  attacker: Figure,
  target: Figure,
  eff: Extract<Effect, { type: 'attack' }>,
  extra: { bonus: number; conditions: Condition[] } = { bonus: 0, conditions: [] },
): void {
  const value = eff.value + extra.bonus + (hasCondition(target, 'poison') ? 1 : 0);
  const ranged = (eff.range ?? 1) > 1;
  const advantage = hasCondition(attacker, 'strengthen');
  const disadvantage = hasCondition(attacker, 'stun') || (ranged && distance(attacker.pos, target.pos) === 1);
  const table = attacker.kind === 'hero' ? s.mods.hero : s.mods.enemy;
  const draw = drawModifier(s, table, value, advantage, disadvantage);
  const shield = Math.max(0, target.shield + target.roundShield - (eff.pierce ?? 0));
  const dmg = Math.max(0, draw.damage - shield);
  const conds = draw.used === 'null' ? [] : [...(eff.conditions ?? []), ...extra.conditions];
  const mods = draw.mods.map(modifierLabel).join(' / ');
  log(
    s,
    `${attacker.name} ataca a ${target.name}: ${value} con ${mods}${shield ? `, escudo ${shield}` : ''} → ${dmg} de daño.`,
  );
  if (target.kind === 'hero') {
    damageHero(s, dmg, conds, attacker.name);
    return;
  }
  target.hp -= dmg;
  if (target.hp <= 0) {
    target.hp = 0;
    target.conditions = [];
    log(s, `${target.name} fue derrotada.`);
    return;
  }
  addConditions(s, target, conds);
  if (eff.push && draw.used !== 'null') push(s, attacker, target, eff.push);
}

function push(s: GameState, from: Figure, target: Figure, n: number): void {
  for (let i = 0; i < n; i++) {
    const d = distance(from.pos, target.pos);
    const next = neighbors(target.pos).find((h) => {
      const t = tileAt(s, h);
      return t && t !== 'obstacle' && !occupant(s, h) && distance(from.pos, h) > d;
    });
    if (!next) return;
    target.pos = next;
  }
  log(s, `${target.name} es empujada.`);
}

// ---------- Turno del héroe ----------

function startHeroTurn(s: GameState): void {
  s.turnCounter += 1;
  s.current = { figureId: 'hero', effectIndex: 0, turnStart: s.turnCounter };
  s.heroTurn = { used: [] };
  if (hasCondition(s.hero, 'wound')) damageHero(s, 1, [], 'Herida');
}

/** La mitad que se jugaría: la de la carta o la acción básica (Atacar 2 arriba, Moverse 2 abajo). */
export function halfFor(s: GameState, cardId: string, half: HalfName, basic: boolean): Half {
  if (basic) return BASIC_HALVES[half];
  const c = findCard(s.inPlay, cardId) ?? findCard(s.hand, cardId) ?? findCard(s.discard, cardId);
  if (!c) throw new Error(`Carta no disponible: ${cardId}`);
  return cardDef(s, cardId).sides[c.side][half];
}

/** Qué mitades puede jugar el héroe ahora. */
export function playableHalves(s: GameState): { cardId: string; half: HalfName }[] {
  if (!s.heroTurn || !s.selection || s.selection.longRest || s.pending || s.current?.figureId !== 'hero') return [];
  const used = s.heroTurn.used;
  const out: { cardId: string; half: HalfName }[] = [];
  for (const cardId of s.selection.cards) {
    if (used.some((u) => u.cardId === cardId)) continue;
    for (const half of ['top', 'bottom'] as HalfName[]) {
      if (used.some((u) => u.half === half)) continue;
      out.push({ cardId, half });
    }
  }
  return out;
}

export type HalfPlay = {
  cardId: string;
  half: HalfName;
  basic?: boolean;
  moveTo?: Hex;
  targets?: string[];
  recoverId?: string;
};

export const heroPlayHalf = pure((s: GameState, play: HalfPlay) => {
  if (!playableHalves(s).some((p) => p.cardId === play.cardId && p.half === play.half))
    throw new Error('No puedes jugar esa mitad ahora');
  const hero = s.hero;
  const halfDef = halfFor(s, play.cardId, play.half, !!play.basic);
  for (const eff of halfDef.effects) {
    if (s.phase !== 'turns') break;
    switch (eff.type) {
      case 'move': {
        if (!play.moveTo || sameHex(play.moveTo, hero.pos)) break;
        if (hasCondition(hero, 'immobilize')) throw new Error('Estás inmovilizado');
        if (!reachableHexes(s, hero, eff.value, eff.jump).has(key(play.moveTo))) throw new Error('No llegas a esa casilla');
        hero.pos = { ...play.moveTo };
        break;
      }
      case 'attack': {
        const ids = play.targets ?? [];
        if (!ids.length) break;
        if (hasCondition(hero, 'disarm')) throw new Error('Estás desarmado');
        if (new Set(ids).size !== ids.length || ids.length > (eff.targets ?? 1)) throw new Error('Objetivos inválidos');
        const targets = ids.map((id) => figureById(s, id));
        if (targets.some((t) => t.kind !== 'enemy' || t.hp <= 0 || distance(t.pos, hero.pos) > (eff.range ?? 1)))
          throw new Error('Objetivo fuera de alcance');
        const extra = { bonus: 0, conditions: [] as Condition[] };
        if (eff.consume && s.elements[eff.consume.element] > 0) {
          s.elements[eff.consume.element] = 0;
          extra.bonus = eff.consume.bonus ?? 0;
          extra.conditions = eff.consume.conditions ?? [];
          log(s, `Se consume ${ELEMENT_NAMES[eff.consume.element]}.`);
        }
        for (const t of targets) attackFigure(s, hero, t, eff, extra);
        checkWin(s);
        break;
      }
      default:
        applySelfEffect(s, hero, eff, play.recoverId);
    }
  }
  if (s.phase !== 'turns') return;
  const used = s.heroTurn!.used;
  used.push({ cardId: play.cardId, half: play.half, lost: !play.basic && !!halfDef.lost });
  if (used.length === 2) finishHeroTurn(s);
});

function applySelfEffect(s: GameState, f: Figure, eff: Effect, recoverId?: string): void {
  switch (eff.type) {
    case 'shield':
      f.roundShield += eff.value;
      log(s, `${f.name} gana escudo ${eff.value} esta ronda.`);
      break;
    case 'heal':
      heal(s, f, eff.value);
      break;
    case 'condition':
      addConditions(s, f, [eff.condition]);
      break;
    case 'element':
      generate(s, eff.element);
      break;
    case 'recover': {
      for (let i = 0; i < eff.value && s.lost.length; i++) {
        const id = recoverId && findCard(s.lost, recoverId) ? recoverId : s.lost[s.lost.length - 1].id;
        removeCard(s.lost, id);
        s.hand.push({ id, side: 'A' });
        log(s, `${f.name} recupera ${cardDef(s, id).name}.`);
        recoverId = undefined;
      }
      break;
    }
  }
}

function finishHeroTurn(s: GameState): void {
  for (const id of s.selection!.cards) {
    const card = removeCard(s.inPlay, id);
    const u = s.heroTurn!.used.find((x) => x.cardId === id);
    if (u?.lost) s.lost.push(card);
    else if (card.side === 'A') s.hand.push({ id, side: 'B' });
    else s.discard.push(card);
  }
  endTurn(s, s.hero);
}

// ---------- Turno de los enemigos ----------

function startEnemyTurn(s: GameState, f: Figure): void {
  s.turnCounter += 1;
  s.current = { figureId: f.id, effectIndex: 0, turnStart: s.turnCounter };
  if (hasCondition(f, 'wound')) {
    f.hp -= 1;
    log(s, `${f.name} sufre 1 por herida.`);
    if (f.hp <= 0) {
      f.hp = 0;
      log(s, `${f.name} fue derrotada.`);
      return endTurn(s, f);
    }
  }
  continueEnemy(s);
}

function continueEnemy(s: GameState): void {
  const cur = s.current!;
  const f = figureById(s, cur.figureId);
  const def = s.defs.enemies[f.defId];
  const extra = f.elite ? def.elite : undefined;
  const effects = def.actions[s.enemyActions[f.defId]].effects.map((e) =>
    extra && e.type === 'move' ? { ...e, value: e.value + (extra.move ?? 0) }
    : extra && e.type === 'attack' ? { ...e, value: e.value + (extra.attack ?? 0) }
    : e,
  );
  while (cur.effectIndex < effects.length) {
    const eff = effects[cur.effectIndex];
    cur.effectIndex += 1;
    if (eff.type === 'move') {
      if (hasCondition(f, 'immobilize')) continue;
      const nextAttack = effects.slice(cur.effectIndex).find((e) => e.type === 'attack');
      const range = nextAttack && nextAttack.type === 'attack' ? (nextAttack.range ?? 1) : 1;
      enemyMove(s, f, eff.value, range, !!eff.jump);
    } else if (eff.type === 'attack') {
      if (hasCondition(f, 'disarm') || distance(f.pos, s.hero.pos) > (eff.range ?? 1)) continue;
      attackFigure(s, f, s.hero, eff);
      if (s.pending || s.phase !== 'turns') return;
    } else {
      applySelfEffect(s, f, eff);
    }
  }
  endTurn(s, f);
}

/**
 * Movimiento automático: busca la casilla desde donde atacar al héroe gastando lo mínimo.
 * Los de distancia prefieren no quedar pegados. Si no alcanza, se acerca lo más posible.
 */
export function enemyMove(s: GameState, f: Figure, move: number, range: number, jump: boolean): void {
  const hero = s.hero;
  const ranged = range > 1;
  const reach = reachableHexes(s, f, move, jump);
  const inRange = [...reach].filter(([k]) => distance(parseKey(k), hero.pos) <= range);
  let best: string;
  if (inRange.length) {
    const score = ([k, c]: [string, number]) => (ranged && distance(parseKey(k), hero.pos) === 1 ? 100 : 0) + c;
    best = inRange.sort((a, b) => score(a) - score(b))[0][0];
  } else {
    const toAttack = distanceToAttackHexes(s, f, range);
    const score = ([k, c]: [string, number]) => {
      const d = toAttack.get(k);
      return d === undefined ? 10000 + distance(parseKey(k), hero.pos) * 10 + c : d * 10 + c;
    };
    best = [...reach].sort((a, b) => score(a) - score(b))[0][0];
  }
  if (best !== key(f.pos)) {
    f.pos = parseKey(best);
    log(s, `${f.name} se mueve.`);
  }
}

/** Costo de camino desde cada casilla hasta alguna casilla desde donde se puede atacar al héroe. */
function distanceToAttackHexes(s: GameState, f: Figure, range: number): Map<string, number> {
  const passable = (k: string) => {
    const h = parseKey(k);
    const t = s.tiles[k];
    return !!t && t !== 'obstacle' && !sameHex(h, s.hero.pos);
  };
  const enter = (k: string) => (s.tiles[k] === 'difficult' ? 2 : 1);
  const dist = new Map<string, number>();
  const open: string[] = [];
  for (const k of Object.keys(s.tiles)) {
    if (!passable(k) || distance(parseKey(k), s.hero.pos) > range) continue;
    const occ = occupant(s, parseKey(k));
    if (occ && occ !== f) continue;
    dist.set(k, 0);
    open.push(k);
  }
  while (open.length) {
    open.sort((a, b) => dist.get(a)! - dist.get(b)!);
    const x = open.shift()!;
    const c = dist.get(x)! + enter(x);
    for (const n of neighbors(parseKey(x))) {
      const nk = key(n);
      if (!passable(nk)) continue;
      if (!dist.has(nk) || dist.get(nk)! > c) {
        dist.set(nk, c);
        open.push(nk);
      }
    }
  }
  return dist;
}

// ---------- Consultas para la pantalla ----------

export function heroMoveOptions(s: GameState, move: number, jump = false): Map<string, number> {
  if (hasCondition(s.hero, 'immobilize')) return new Map();
  return reachableHexes(s, s.hero, move, jump);
}

export function targetsInRange(s: GameState, range = 1): Figure[] {
  return livingEnemies(s).filter((e) => distance(e.pos, s.hero.pos) <= range);
}

export function currentActor(s: GameState): Actor | null {
  return s.order[s.orderIndex] ?? null;
}
