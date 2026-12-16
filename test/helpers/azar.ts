// Jugador al azar reproducible para las pruebas de QA (solo usa la API pública del motor).
import { bdContent } from '../../src/bd/content';
import {
  areaOptions, chooseCards, chooseLongRest, confirmShortRest, controlMoveOptions, createGame, damageOptions,
  heroLongRest, heroMoveOptions, heroPlayHalf, living, playableHalves, resolveDamage, runUntilInput, shortRest,
  skipRest, targetsInRange, DIFFICULTIES, type State,
} from '../../src/bd/engine';

export const UPG: Record<string, Record<number, string[]>> = {
  tejon: { 1: [], 2: [], 3: ['muralla-de-puas'], 4: ['empellon'], 5: ['estampida'] },
  comadreja: { 1: [], 2: [], 3: ['treta-larga'], 4: ['savia-ardiente'], 5: ['cepo-de-ramitas'] },
};
export const HEROES = ['tejon', 'comadreja'];
export const ESCENARIOS = [1, 2, 3, 4, 5];
export const DIFFS = DIFFICULTIES.map((d) => d.id);

export function lcg(seed: number) {
  let r = seed;
  return (k: number) => {
    r = (r * 1103515245 + 12345) % 2147483648;
    return r % k;
  };
}

/** Una acción del jugador al azar sobre el estado (siempre legal). */
export function actRandom(s: State, hero: string, rnd: (k: number) => number): State {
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
    const p = playableHalves(s)[0];
    const card = s.inPlay.find((c) => c.id === p.cardId)!;
    const half = bdContent.heroes[hero].cards.find((c) => c.id === card.id)!.sides[card.side][p.half];
    const choices: Record<number, { moveTo?: { q: number; r: number }; targets?: string[]; area?: number }> = {};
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
          if (t.length) choices[i] = { targets: t.slice(0, e.targets ?? 1).map((f) => f.id) };
        }
      }
    });
    return heroPlayHalf(s, { cardId: p.cardId, half: p.half, choices });
  }
  return runUntilInput(s);
}

export type Partida = { final: State; estados: State[]; acciones: number };

/** Juega una partida entera; llama a `alCambiar` con cada estado nuevo. */
export function jugar(
  escenario: number, hero: string, dificultad: string, seed: number,
  alCambiar?: (s: State) => void, tope = 1500,
): Partida {
  let s = createGame(bdContent, escenario, hero, UPG[hero][escenario], seed * 97 + escenario, { difficulty: dificultad });
  const rnd = lcg(seed + 11);
  alCambiar?.(s);
  let n = 0;
  while (s.phase !== 'won' && s.phase !== 'lost' && n++ < tope) {
    s = actRandom(s, hero, rnd);
    alCambiar?.(s);
  }
  return { final: s, estados: [], acciones: n };
}
export { living };
