// Ayudas para las pruebas: un jugador al azar determinista que resuelve todas las elecciones pendientes.
import { bdContent } from './content';
import {
  answerElementAsk,
  answerItemAsk,
  areaOptions,
  attackItems,
  chooseCards,
  chooseLongRest,
  confirmShortRest,
  controlMoveOptions,
  createGame,
  damageOptions,
  heroLongRest,
  heroMoveOptions,
  heroPlayHalf,
  heroUseItem,
  playableHalves,
  resolveDamage,
  runUntilInput,
  shortRest,
  skipRest,
  targetsInRange,
  turnItems,
  type EffectChoice,
  type GameOptions,
  type State,
} from './engine';

export const UPGRADES: Record<string, Record<number, string[]>> = {
  tejon: { 1: [], 2: [], 3: ['muralla-de-puas'], 4: ['empellon'], 5: ['estampida'], 6: ['empellon'], 7: ['estampida'], 8: ['muralla-de-puas', 'empellon'], 9: ['empellon', 'estampida'], 10: ['raiz-enganchadora', 'estampida'] },
  comadreja: { 1: [], 2: [], 3: ['treta-larga'], 4: ['savia-ardiente'], 5: ['cepo-de-ramitas'], 6: ['treta-larga'], 7: ['savia-ardiente'], 8: ['treta-larga', 'finta-de-duelo'], 9: ['savia-ardiente', 'cepo-de-ramitas'], 10: ['finta-de-duelo', 'treta-larga'] },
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
      return heroUseItem(s, id);
    }
    const p = playableHalves(s)[0];
    const card = s.inPlay.find((c) => c.id === p.cardId)!;
    const half = bdContent.heroes[hero].cards.find((c) => c.id === card.id)!.sides[card.side][p.half];
    const choices: Record<number, EffectChoice> = {};
    half.effects.forEach((e, i) => {
      if (e.type === 'move') {
        const m = [...heroMoveOptions(s, e.value, !!e.jump)];
        if (m.length) {
          const [q, rr] = m[rnd(m.length)].split(',').map(Number);
          choices[i] = { moveTo: { q, r: rr } };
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
