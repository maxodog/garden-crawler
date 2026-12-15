import { describe, expect, it } from 'vitest';
import { content } from '../content';
import {
  canRest,
  chooseCards,
  chooseLongRest,
  confirmShortRest,
  createGame,
  damageOptions,
  halfFor,
  heroLongRest,
  heroMoveOptions,
  heroPlayHalf,
  playableHalves,
  resolveDamage,
  runUntilInput,
  shortRest,
  skipRest,
  targetsInRange,
} from './game';
import { distance, parseKey } from './hex';
import { livingEnemies } from './movement';
import type { GameState } from './types';

/** Jugador automático simple: ataca si tiene a quién y si no se acerca al enemigo más cercano. */
function botTurn(s: GameState): GameState {
  const disarmed = s.hero.conditions.some((c) => c.c === 'disarm');
  const options = playableHalves(s).flatMap((p) => [
    { ...p, basic: false, half_: halfFor(s, p.cardId, p.half, false) },
    { ...p, basic: true, half_: halfFor(s, p.cardId, p.half, true) },
  ]);
  for (const o of options) {
    const atk = o.half_.effects.find((e) => e.type === 'attack');
    if (atk?.type !== 'attack' || disarmed) continue;
    const t = targetsInRange(s, atk.range ?? 1).slice(0, atk.targets ?? 1);
    if (t.length) return heroPlayHalf(s, { cardId: o.cardId, half: o.half, basic: o.basic, targets: t.map((x) => x.id) });
  }
  for (const o of options) {
    const mov = o.half_.effects.find((e) => e.type === 'move');
    if (mov?.type !== 'move') continue;
    const enemies = livingEnemies(s);
    const near = (k: string) => Math.min(...enemies.map((e) => distance(parseKey(k), e.pos)));
    const best = [...heroMoveOptions(s, mov.value, mov.jump)].sort((a, b) => near(a[0]) - near(b[0]))[0];
    return heroPlayHalf(s, { cardId: o.cardId, half: o.half, basic: o.basic, moveTo: best ? parseKey(best[0]) : undefined });
  }
  const o = options.find((x) => !x.basic)!;
  return heroPlayHalf(s, { cardId: o.cardId, half: o.half });
}

function play(seed: number, scenarioId = 'raices-del-roble'): GameState {
  let s = createGame(content, scenarioId, 'oso-guerrero', seed);
  for (let guard = 0; guard < 500; guard++) {
    s = runUntilInput(s);
    if (s.phase === 'won' || s.phase === 'lost') return s;
    if (s.pending?.type === 'damage') {
      const o = damageOptions(s);
      s = resolveDamage(s, s.hero.hp > s.pending.amount || !o.discardA.length ? { type: 'take' } : { type: 'discardA', cardId: o.discardA[0] });
    } else if (s.pending?.type === 'shortRest') s = confirmShortRest(s);
    else if (s.phase === 'endRound') s = s.hand.length < 2 ? shortRest(s) : skipRest(s);
    else if (s.phase === 'select') {
      s = s.hand.length >= 2 ? chooseCards(s, [s.hand[0].id, s.hand[1].id], s.hand[0].id) : canRest(s) ? chooseLongRest(s) : s;
    } else if (s.selection?.longRest) s = heroLongRest(s, s.discard[0].id);
    else s = botTurn(s);
  }
  throw new Error('La partida no terminó');
}

describe('simulación', () => {
  it('100 partidas automáticas en Raíces del roble terminan sin errores', () => {
    const results = Array.from({ length: 100 }, (_, i) => play(i + 1).phase);
    expect(results.every((r) => r === 'won' || r === 'lost')).toBe(true);
    expect(results).toContain('won');
  });
});

describe('simulación de los 20 escenarios', () => {
  for (const sc of Object.values(content.scenarios).sort((a, b) => a.number - b.number)) {
    it(`${sc.number}. ${sc.name}: 20 partidas automáticas terminan sin errores`, () => {
      const results = Array.from({ length: 20 }, (_, i) => play(i + 1, sc.id).phase);
      expect(results.every((r) => r === 'won' || r === 'lost')).toBe(true);
    });
  }
});
