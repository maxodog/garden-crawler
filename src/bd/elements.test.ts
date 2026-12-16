import { describe, expect, it } from 'vitest';
import { key, neighbors } from '../engine/hex';
import { bdContent } from './content';
import {
  answerElementAsk,
  chooseCards,
  consumeCandidates,
  createGame,
  resolveDamage,
  runUntilInput,
  type State,
} from './engine';
import { playRandom } from './testkit';
import type { ModTable } from './types';

const ZERO: ModTable = Array.from({ length: 6 }, () => [{ m: '0' }, { m: '0' }, { m: '0' }]);

/** Escenario 5: el rey ataca (columna 1: gasta tierra u oscuridad); hay tierra en la mano y oscuridad de la polilla. */
function setup(askElements: boolean) {
  let s = createGame(bdContent, 5, 'tejon', ['estampida'], 4, { askElements });
  s.mods.hero.table = ZERO;
  s.mods.enemy.table = ZERO;
  s.hand.find((c) => c.id === 'estampida')!.side = 'B';
  s = chooseCards(s, ['lomo-firme', 'zarpazo-con-escudo'], 'lomo-firme');
  const rey = s.enemies.find((e) => e.defId === 'rey-dedal')!;
  rey.pos = neighbors(s.hero.pos).find((x) => s.tiles[key(x)]?.kind === 'floor' && !s.enemies.some((e) => key(e.pos) === key(x)))!;
  s.enemyCols = { 'rey-dedal': 1, 'polilla-hechicera': 0, 'escarabajo-tenaza': 0 };
  s.order = [{ kind: 'enemy', figureId: rey.id, initiative: 1 }];
  s.orderIndex = 0;
  return runUntilInput(s) as State;
}

describe('el jugador elige la infusión que gasta un enemigo', () => {
  it('con la opción activa, el motor pregunta y espera la respuesta', () => {
    let s = setup(true);
    expect(s.elementAsk?.options.map((o) => o.key).sort()).toEqual(['c:estampida:B', 'e:polilla-hechicera']);
    expect(s.damage).toHaveLength(0);
    expect(() => answerElementAsk(s, 'c:no-existe')).toThrow();
    s = answerElementAsk(s, 'e:polilla-hechicera');
    expect(s.elementAsk).toBeNull();
    expect(s.consumed).toEqual(['e:polilla-hechicera']);
    expect(s.damage[0].conditions).toContain('poison');
    expect(s.fx!.find((e) => e.t === 'element' && e.op === 'consume')).toMatchObject({ key: 'e:polilla-hechicera', el: 'dark', source: 'enemy' });
    s = resolveDamage(s, { type: 'take' });
    expect(s.hero.conditions.map((c) => c.c)).toContain('poison');
  });
  it('la otra elección gasta la tierra de la carta', () => {
    const s = answerElementAsk(setup(true), 'c:estampida:B');
    expect(s.consumed).toEqual(['c:estampida:B']);
    expect(s.fx!.find((e) => e.t === 'element' && e.op === 'consume')).toMatchObject({ el: 'earth', source: 'card' });
  });
  it('sin la opción activa, el motor decide solo (como antes)', () => {
    const s = setup(false);
    expect(s.elementAsk).toBeNull();
    expect(s.consumed).toHaveLength(1);
  });
  it('consumeCandidates lista las fuentes posibles del jugador', () => {
    const s = setup(true);
    expect(consumeCandidates(s, ['earth', 'dark']).map((i) => i.key).sort()).toEqual(['c:estampida:B', 'e:polilla-hechicera']);
    expect(consumeCandidates(s, ['earth'], ['c:estampida:B'])).toEqual([]);
  });
  it('20 partidas al azar en el escenario 5 con la pregunta activa terminan sin trabarse', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const { s, steps } = playRandom('tejon', 5, seed, { askElements: true });
      expect(steps).toBeLessThan(2000);
      expect(['won', 'lost']).toContain(s.phase);
    }
  });
});
