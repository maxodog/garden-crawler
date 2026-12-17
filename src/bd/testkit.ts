// Ayudas para las pruebas: un jugador al azar determinista que resuelve todas las elecciones pendientes.
import { distance, parseKey } from '../engine/hex';
import { bdContent } from './content';
import type { BdEffect } from './types';
import {
  answerElementAsk,
  answerItemAsk,
  areaOptions,
  attackItems,
  canRest,
  chooseCards,
  chooseLongRest,
  controlMoveOptions,
  confirmShortRest,
  createGame,
  damageOptions,
  dismissActive,
  flipCandidates,
  heroLongRest,
  heroMoveOptions,
  heroPlayHalf,
  heroUseItem,
  itemMoveBonus,
  moveItems,
  living,
  playableHalves,
  resolveDamage,
  runUntilInput,
  shortRest,
  skipRest,
  targetsInRange,
  turnItems,
  type EffectChoice,
  type GameOptions,
  type HalfName,
  type State,
} from './engine';

export const UPGRADES: Record<string, Record<number, string[]>> = {
  tejon: { 0: [], 1: [], 2: [], 3: ['muralla-de-puas'], 4: ['empellon'], 5: ['estampida'], 6: ['empellon'], 7: ['estampida'], 8: ['muralla-de-puas', 'empellon'], 9: ['empellon', 'estampida'], 10: ['raiz-enganchadora', 'estampida'], 11: ['empellon', 'estampida'], 12: ['muralla-de-puas', 'raiz-enganchadora'], 13: ['empellon', 'estampida', 'muralla-de-puas'], 14: ['estampida', 'raiz-enganchadora', 'empellon'], 15: ['muralla-de-puas', 'empellon', 'raiz-enganchadora'], 16: ['empellon', 'estampida', 'raiz-enganchadora'], 17: ['muralla-de-puas', 'empellon', 'estampida', 'raiz-enganchadora'], 18: ['estampida', 'raiz-enganchadora', 'empellon', 'muralla-de-puas'], 19: ['empellon', 'muralla-de-puas', 'estampida', 'raiz-enganchadora'], 20: ['raiz-enganchadora', 'estampida', 'muralla-de-puas', 'empellon'] },
  comadreja: { 0: [], 1: [], 2: [], 3: ['treta-larga'], 4: ['savia-ardiente'], 5: ['cepo-de-ramitas'], 6: ['treta-larga'], 7: ['savia-ardiente'], 8: ['treta-larga', 'finta-de-duelo'], 9: ['savia-ardiente', 'cepo-de-ramitas'], 10: ['finta-de-duelo', 'treta-larga'], 11: ['savia-ardiente', 'cepo-de-ramitas'], 12: ['treta-larga', 'finta-de-duelo'], 13: ['treta-larga', 'savia-ardiente', 'cepo-de-ramitas'], 14: ['finta-de-duelo', 'cepo-de-ramitas', 'savia-ardiente'], 15: ['treta-larga', 'finta-de-duelo', 'savia-ardiente'], 16: ['cepo-de-ramitas', 'treta-larga', 'finta-de-duelo'], 17: ['treta-larga', 'savia-ardiente', 'cepo-de-ramitas', 'finta-de-duelo'], 18: ['cepo-de-ramitas', 'finta-de-duelo', 'savia-ardiente', 'treta-larga'], 19: ['savia-ardiente', 'treta-larga', 'cepo-de-ramitas', 'finta-de-duelo'], 20: ['treta-larga', 'cepo-de-ramitas', 'finta-de-duelo', 'savia-ardiente'] },
};

/** Una acción del jugador al azar sobre el estado (siempre avanza). */
export function randomAct(s: State, rnd: (k: number) => number): State {
  const hero = s.defs.hero.id;
  if (s.elementAsk) return answerElementAsk(s, s.elementAsk.options[rnd(s.elementAsk.options.length)].key);
  if (s.itemAsk) return answerItemAsk(s, rnd(2) ? s.itemAsk.ids : []);
  if (s.damage.length) {
    const o = damageOptions(s);
    return resolveDamage(s, o.discardA.length && rnd(3) === 0 ? { type: 'discardA', cardId: o.discardA[0] } : { type: 'take' });
  }
  if (s.phase === 'select') {
    if (s.hand.length >= 2 && rnd(6) > 0) return chooseCards(s, [s.hand[0].id, s.hand[1].id], s.hand[rnd(2)].id);
    return chooseLongRest(s);
  }
  if (s.phase === 'endRound') return rnd(2) ? skipRest(s) : confirmShortRest(shortRest(s));
  if (s.phase === 'turns' && s.current?.figureId === 'hero') {
    if (s.selection?.longRest) return heroLongRest(s, s.hand.length ? s.hand[0].id : s.discard[0].id);
    const ti = turnItems(s);
    if (ti.length && rnd(3) === 0) {
      const id = ti[0];
      const d = s.defs.items![id];
      if (!Array.isArray(d.effects) && 'control' in d.effects) {
        const t = targetsInRange(s, d.effects.control.range)[0];
        const m = [...controlMoveOptions(s, t.id, 2)];
        const to = m.length ? m[0].split(',').map(Number) : null;
        return heroUseItem(s, id, { targets: [t.id], ...(to ? { moveTo: { q: to[0], r: to[1] } } : {}) });
      }
      const flip = Array.isArray(d.effects) ? d.effects.find((x) => x.type === 'flipCard') : undefined;
      if (flip && flip.type === 'flipCard') return heroUseItem(s, id, { cardId: flipCandidates(s, flip.level)[rnd(flipCandidates(s, flip.level).length)] });
      return heroUseItem(s, id);
    }
    const p = playableHalves(s)[0];
    const card = s.inPlay.find((c) => c.id === p.cardId)!;
    const half = bdContent.heroes[hero].cards.find((c) => c.id === card.id)!.sides[card.side][p.half];
    const choices: Record<number, EffectChoice> = {};
    half.effects.forEach((e, i) => {
      if (e.type === 'move') {
        const mi = rnd(2) ? moveItems(s) : [];
        const m = [...heroMoveOptions(s, e.value + itemMoveBonus(s, mi), !!e.jump)];
        if (m.length) {
          const [q, rr] = m[rnd(m.length)].split(',').map(Number);
          choices[i] = { moveTo: { q, r: rr }, ...(mi.length ? { items: mi } : {}) };
        }
      }
      if (Object.values(choices).some((c) => c.moveTo)) return;
      if (e.type === 'control' || (e.type === 'condition' && e.target === 'enemyInRange')) {
        const t = targetsInRange(s, e.range ?? 1);
        if (t.length) {
          const m = e.type === 'control' ? [...controlMoveOptions(s, t[0].id, e.move)] : [];
          const to = m.length ? m[rnd(m.length)].split(',').map(Number) : null;
          choices[i] = { targets: [t[0].id], ...(to ? { moveTo: { q: to[0], r: to[1] } } : {}) };
        }
      }
      if (e.type === 'attack' && !e.targetMovedThrough && !e.allAdjacent) {
        if (e.area) {
          if (areaOptions(s, e.area).length) choices[i] = { area: 0 };
        } else {
          const t = targetsInRange(s, e.range ?? 1);
          if (t.length) choices[i] = { targets: t.slice(0, e.targets ?? 1).map((f) => f.id), items: rnd(2) ? attackItems(s, e) : [] };
        }
      }
    });
    return heroPlayHalf(s, { cardId: p.cardId, half: p.half, choices });
  }
  return runUntilInput(s);
}

/** Juega una partida completa al azar; `each` se llama tras cada acción. Devuelve el estado final y los pasos usados. */
export function playRandom(
  hero: string,
  n: number,
  seed: number,
  opts: GameOptions = {},
  each?: (s: State, prev: State) => void,
): { s: State; steps: number } {
  let s = createGame(bdContent, n, hero, UPGRADES[hero][n], seed * 97, opts);
  let r = seed;
  const rnd = (k: number) => {
    r = (r * 1103515245 + 12345) % 2147483648;
    return r % k;
  };
  let steps = 0;
  while (s.phase !== 'won' && s.phase !== 'lost' && steps++ < 2000) {
    const prev = s;
    s = randomAct(s, rnd);
    each?.(s, prev);
  }
  return { s, steps };
}

// ---------- Robot sensato ----------
// Elige cartas útiles, se acerca y ataca, evita trampas y descansa cuando conviene. Sin azar propio: el dado y el resto
// salen del rng del estado, así que misma semilla = misma partida.

const nearest = (s: State) => Math.min(99, ...living(s).map((e) => distance(e.pos, s.hero.pos)));
const hexOf = (k: string) => {
  const h = parseKey(k);
  return { q: h.q, r: h.r };
};

/** Valor aproximado de una mitad de carta según la situación (distancia al enemigo más cercano y vida que falta). */
function halfScore(s: State, effects: BdEffect[], lost?: boolean, active?: string): number {
  const d = nearest(s);
  const missing = s.hero.maxHp - s.hero.hp;
  let v = (lost ? -10 : 0) + (active === 'persistent' ? -4 : 0);
  for (const e of effects) {
    if (e.type === 'attack') v += 3 * e.value + (e.targets ?? 1) - 1 + (e.area ? 2 : 0) + (e.allAdjacent ? 2 : 0) + (e.pierce ?? 0) + (e.conditions?.length ?? 0);
    else if (e.type === 'move') v += d > 1 ? 1.5 * e.value : 0.3;
    else if (e.type === 'shield' || e.type === 'retaliate') v += 1.5 * e.value;
    else if (e.type === 'heal') v += missing > 0 ? Math.min(missing, e.value) * 2 : 0;
    else if (e.type === 'condition' && e.target === 'self') v += e.conditions.includes('invisible') ? 9 : 1.5;
    else if (e.type === 'nextAttackBonus') v += 2 * e.value;
    else if (e.type === 'ambush') v += 1.5;
    else v += 1;
  }
  return v;
}

function robotChoose(s: State): State {
  const hero = s.defs.hero;
  const cardSide = (id: string) => {
    const c = s.hand.find((x) => x.id === id)!;
    return hero.cards.find((x) => x.id === id)!.sides[c.side];
  };
  let best: { a: string; b: string; v: number } | null = null;
  const sc = (id: string, half: HalfName) => {
    const d = cardSide(id)[half];
    return halfScore(s, d.effects, d.lost, d.active);
  };
  for (const a of s.hand)
    for (const b of s.hand) {
      if (a.id === b.id) continue;
      // `a` marca la iniciativa y da su mitad de arriba; `b` da la de abajo.
      const v = sc(a.id, 'top') + sc(b.id, 'bottom') - cardSide(a.id).initiative * 0.01 - (a.side === 'B' ? 1 : 0) - (b.side === 'B' ? 1 : 0);
      if (!best || v > best.v) best = { a: a.id, b: b.id, v };
    }
  return chooseCards(s, [best!.a, best!.b], best!.a);
}

/** Casilla de destino: la que deja más cerca (o pegada) del enemigo, sin trampas si se puede. */
function bestMove(s: State, value: number, jump: boolean): { q: number; r: number } | undefined {
  const opts = [...heroMoveOptions(s, value, jump)];
  if (!opts.length) return undefined;
  const score = (k: string) => {
    const h = parseKey(k);
    const d = Math.min(...living(s).map((e) => distance(e.pos, h)));
    return (s.tiles[k].kind === 'hazard' ? 100 : 0) + (d <= 1 ? 0 : d);
  };
  opts.sort((x, y) => score(x) - score(y) || (x < y ? -1 : 1));
  return hexOf(opts[0]);
}

function robotTurn(s: State): State {
  const hero = s.defs.hero.id;
  type Opt = { cardId: string; half: HalfName; basic: boolean; effects: BdEffect[]; v: number };
  const opts: Opt[] = [];
  for (const p of playableHalves(s)) {
    const card = s.inPlay.find((c) => c.id === p.cardId)!;
    const def = bdContent.heroes[hero].cards.find((c) => c.id === card.id)!.sides[card.side][p.half];
    const basic: BdEffect[] = p.half === 'top' ? [{ type: 'attack', value: 2 }] : [{ type: 'move', value: 2 }];
    for (const [effects, isBasic] of [[def.effects, false], [basic, true]] as const) {
      let v = halfScore(s, effects, !isBasic && def.lost, isBasic ? undefined : def.active);
      // Un ataque sin enemigos a alcance no sirve; un movimiento solo si acerca o evita quedarse sin hacer nada.
      for (const e of effects) {
        if (e.type === 'attack' && !e.allAdjacent && !e.targetMovedThrough && !e.area && !targetsInRange(s, e.range ?? 1).length) v -= 3 * e.value + 5;
        if (e.type === 'attack' && e.area && !areaOptions(s, e.area).some((o) => o.targets.length)) v -= 3 * e.value + 5;
      }
      if (isBasic) v -= 0.5;
      if (card.side === 'B') v -= 1;
      opts.push({ cardId: p.cardId, half: p.half, basic: isBasic, effects, v });
    }
  }
  // No conviene mover y atacar con la misma mitad: se juega la mitad de mayor valor y la otra queda para lo que quede.
  opts.sort((a, b) => b.v - a.v);
  const pick = opts[0];
  const choices: Record<number, EffectChoice> = {};
  // Posición esperada del héroe tras un movimiento anterior de la misma mitad (los blancos se eligen desde ahí).
  let pos = s.hero.pos;
  const inRange = (range: number) => living(s).filter((e) => distance(e.pos, pos) <= range);
  pick.effects.forEach((e, i) => {
    if (e.type === 'move') {
      const to = bestMove(s, e.value, !!e.jump);
      if (to) {
        choices[i] = { moveTo: to };
        pos = to;
      }
    } else if (e.type === 'control' || (e.type === 'condition' && e.target === 'enemyInRange')) {
      const t = inRange(e.range ?? 1);
      if (t.length) choices[i] = { targets: [t[0].id] };
    } else if (e.type === 'attack' && !e.targetMovedThrough && !e.allAdjacent) {
      if (e.area) {
        if (pos !== s.hero.pos) return;
        const as = areaOptions(s, e.area);
        let bi = -1;
        as.forEach((o, j) => {
          if (o.targets.length && (bi < 0 || o.targets.length > as[bi].targets.length)) bi = j;
        });
        if (bi >= 0) choices[i] = { area: bi };
      } else {
        const t = inRange(e.range ?? 1).sort((x, y) => x.hp - y.hp);
        if (t.length) choices[i] = { targets: t.slice(0, e.targets ?? 1).map((f) => f.id), items: attackItems(s, e) };
      }
    }
  });
  return heroPlayHalf(s, { cardId: pick.cardId, half: pick.half, basic: pick.basic, choices });
}

/** Una acción del robot sensato (siempre avanza). */
export function robotAct(s: State): State {
  if (s.elementAsk) return answerElementAsk(s, s.elementAsk.options[0].key);
  if (s.itemAsk) return answerItemAsk(s, s.itemAsk.ids);
  if (s.damage.length) {
    const o = damageOptions(s);
    // Evita el daño solo si no hay otra salida o si te dejaría en 0; descartar un lado A cuesta una carta, así que se guarda.
    const fatal = s.hero.hp - s.damage[0].amount <= 3;
    return resolveDamage(s, fatal && o.discardA.length ? { type: 'discardA', cardId: o.discardA[0] } : { type: 'take' });
  }
  if (s.phase === 'select') {
    // Las cartas activas ocupan lugar: con pocas cartas disponibles se retiran para no agotarse.
    if (s.active.length && s.hand.length + s.discard.length < 5) return dismissActive(s, s.active[0].card.id);
    if (s.hand.length >= 2) return robotChoose(s);
    return chooseLongRest(s);
  }
  if (s.phase === 'endRound') {
    // Con ≥ 2 cartas entre mano y descarte se descansa (pierde 1 carta, pero recupera todas las demás).
    if (s.hand.length <= 1 && canRest(s)) return confirmShortRest(shortRest(s));
    return skipRest(s);
  }
  if (s.phase === 'turns' && s.current?.figureId === 'hero') {
    if (s.selection?.longRest) return heroLongRest(s, s.discard.length ? s.discard[0].id : s.hand[0].id);
    return robotTurn(s);
  }
  return runUntilInput(s);
}

/** Partida completa del robot sensato. */
export function playRobot(hero: string, n: number, seed: number, opts: GameOptions = {}): { s: State; steps: number } {
  let s = createGame(bdContent, n, hero, UPGRADES[hero][n], seed * 97, opts);
  let steps = 0;
  while (s.phase !== 'won' && s.phase !== 'lost' && steps++ < 2000) s = robotAct(s);
  return { s, steps };
}
