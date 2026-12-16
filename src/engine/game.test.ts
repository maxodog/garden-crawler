import { describe, expect, it } from 'vitest';
import { content } from '../content';
import {
  chooseCards,
  chooseLongRest,
  confirmShortRest,
  createGame,
  damageOptions,
  heroLongRest,
  heroPlayHalf,
  resolveDamage,
  runUntilInput,
  shortRest,
  shortRestReroll,
  skipRest,
  type HalfPlay,
} from './game';
import { distance, fromOffset } from './hex';
import { fixTables, makeGame, testEnemy } from './helpers.test-utils';
import type { GameState } from './types';

const idle = testEnemy([], 99);

function turn(s: GameState, cards: [string, string], ini: string, plays: HalfPlay[]): GameState {
  s = runUntilInput(chooseCards(s, cards, ini));
  for (const p of plays) s = heroPlayHalf(s, p);
  return runUntilInput(s);
}

const enemy = (s: GameState, n = 0) => s.enemies[n];

describe('inicio del escenario', () => {
  it('Raíces del roble: oso con 8 de vida, 4 cartas en lado A y 3 arañas', () => {
    const s = createGame(content, 'raices-del-roble', 'oso-guerrero', 42);
    expect(s.hero.hp).toBe(8);
    expect(s.hand.map((c) => c.side)).toEqual(['A', 'A', 'A', 'A']);
    expect(s.enemies).toHaveLength(3);
    expect(s.enemies.every((e) => e.hp === 3)).toBe(true);
    expect(s.phase).toBe('select');
    expect(s.round).toBe(1);
  });

  it('las funciones no cambian el estado original', () => {
    const s = makeGame(['..aH...'], idle);
    const before = JSON.stringify(s);
    chooseCards(s, ['zarpazo', 'furia'], 'furia');
    expect(JSON.stringify(s)).toBe(before);
  });
});

describe('orden de la ronda', () => {
  it('actúa primero la iniciativa más baja', () => {
    let s = makeGame(['a.....H'], testEnemy([], 50));
    s = chooseCards(s, ['antorcha', 'zarpazo'], 'antorcha'); // 15
    expect(s.order.map((a) => a.kind)).toEqual(['hero', 'enemy']);
    s = makeGame(['a.....H'], testEnemy([], 50));
    s = chooseCards(s, ['piel-gruesa', 'zarpazo'], 'piel-gruesa'); // 70
    expect(s.order.map((a) => a.kind)).toEqual(['enemy', 'hero']);
  });

  it('en empate actúa el héroe', () => {
    const s = chooseCards(makeGame(['a.....H'], testEnemy([], 25)), ['zarpazo', 'furia'], 'zarpazo');
    expect(s.order[0].kind).toBe('hero');
  });
});

describe('cartas del héroe', () => {
  it('lado A vuelve a la mano como lado B; lado B va al descarte', () => {
    let s = makeGame(['a.....H'], idle);
    s = turn(s, ['zarpazo', 'furia'], 'furia', [
      { cardId: 'zarpazo', half: 'top', basic: true },
      { cardId: 'furia', half: 'bottom', basic: true },
    ]);
    expect(s.hand.find((c) => c.id === 'zarpazo')?.side).toBe('B');
    expect(s.hand.find((c) => c.id === 'furia')?.side).toBe('B');
    s = turn(s, ['zarpazo', 'furia'], 'furia', [
      { cardId: 'zarpazo', half: 'top', basic: true },
      { cardId: 'furia', half: 'bottom', basic: true },
    ]);
    expect(s.discard.map((c) => c.id).sort()).toEqual(['furia', 'zarpazo']);
    expect(s.phase).toBe('endRound');
  });

  it('una acción perdida manda la carta a las perdidas', () => {
    let s = makeGame(['..aH...'], testEnemy([], 99, 10));
    s = turn(s, ['furia', 'zarpazo'], 'furia', [
      { cardId: 'furia', half: 'top', targets: [enemy(s).id] },
      { cardId: 'zarpazo', half: 'bottom', basic: true },
    ]);
    expect(s.lost.map((c) => c.id)).toEqual(['furia']);
    expect(enemy(s).hp).toBe(6);
  });

  it('no deja usar dos mitades de arriba', () => {
    let s = runUntilInput(chooseCards(makeGame(['a.....H'], idle), ['zarpazo', 'furia'], 'furia'));
    s = heroPlayHalf(s, { cardId: 'zarpazo', half: 'top', basic: true });
    expect(() => heroPlayHalf(s, { cardId: 'furia', half: 'top', basic: true })).toThrow();
  });

  it('la acción básica de abajo es Moverse 2', () => {
    let s = runUntilInput(chooseCards(makeGame(['a.....H'], idle), ['piel-gruesa', 'furia'], 'furia'));
    const far = fromOffset(3, 0);
    expect(() => heroPlayHalf(s, { cardId: 'piel-gruesa', half: 'bottom', basic: true, moveTo: far })).toThrow();
    s = heroPlayHalf(s, { cardId: 'piel-gruesa', half: 'bottom', basic: true, moveTo: fromOffset(4, 0) });
    expect(s.hero.pos).toEqual(fromOffset(4, 0));
  });
});

describe('movimiento', () => {
  it('los obstáculos no se cruzan, pero saltando sí', () => {
    const map = ['a......', '.RRR...', '..RH...', '.RRR...'];
    let s = runUntilInput(chooseCards(makeGame(map, idle), ['zarpazo', 'antorcha'], 'antorcha'));
    const behind = fromOffset(1, 2);
    expect(() => heroPlayHalf(s, { cardId: 'zarpazo', half: 'bottom', moveTo: behind })).toThrow();
    s = heroPlayHalf(s, { cardId: 'antorcha', half: 'bottom', moveTo: behind });
    expect(s.hero.pos).toEqual(behind);
  });

  it('el terreno difícil cuesta 2', () => {
    let s = runUntilInput(chooseCards(makeGame(['a..ddH.'], idle), ['zarpazo', 'piel-gruesa'], 'zarpazo'));
    expect(() => heroPlayHalf(s, { cardId: 'zarpazo', half: 'bottom', moveTo: fromOffset(3, 0) })).toThrow();
    s = heroPlayHalf(s, { cardId: 'zarpazo', half: 'bottom', moveTo: fromOffset(4, 0) });
    expect(s.hero.pos).toEqual(fromOffset(4, 0));
  });
});

describe('ataques', () => {
  it('daño = valor + modificador − escudo', () => {
    let s = makeGame(['..aH...'], { ...testEnemy([], 99, 10), shield: 1 });
    fixTables(s, '+1', ['hero']);
    s = turn(s, ['zarpazo', 'furia'], 'zarpazo', [
      { cardId: 'zarpazo', half: 'top', targets: [enemy(s).id] },
      { cardId: 'furia', half: 'bottom', basic: true },
    ]);
    expect(enemy(s).hp).toBe(10 - (3 + 1 - 1));
  });

  it('Nulo no hace daño ni aplica estados', () => {
    let s = makeGame(['..aH...'], testEnemy([], 99, 10));
    fixTables(s, 'null', ['hero']);
    s = turn(s, ['furia', 'zarpazo'], 'zarpazo', [
      { cardId: 'zarpazo', half: 'top', basic: true, targets: [enemy(s).id] },
      { cardId: 'furia', half: 'bottom', basic: true },
    ]);
    expect(enemy(s).hp).toBe(10);
  });

  it('veneno suma 1 al ataque', () => {
    let s = makeGame(['..aH...'], testEnemy([], 99, 10));
    s.enemies[0].conditions.push({ c: 'poison', t: 0 });
    s = turn(s, ['zarpazo', 'furia'], 'zarpazo', [
      { cardId: 'zarpazo', half: 'top', targets: [enemy(s).id] },
      { cardId: 'furia', half: 'bottom', basic: true },
    ]);
    expect(enemy(s).hp).toBe(6);
  });

  it('empujar aleja al objetivo', () => {
    let s = makeGame(['...aH..'], testEnemy([], 99, 10));
    s.hand = s.hand.map((c) => (c.id === 'zarpazo' ? { ...c, side: 'B' } : c));
    s = turn(s, ['zarpazo', 'furia'], 'furia', [
      { cardId: 'zarpazo', half: 'top', targets: [enemy(s).id] },
      { cardId: 'furia', half: 'bottom', basic: true },
    ]);
    expect(distance(enemy(s).pos, s.hero.pos)).toBe(2);
  });

  it('atacar a distancia a un enemigo pegado da desventaja', () => {
    let s = makeGame(['..aH...'], testEnemy([], 99, 10));
    s = turn(s, ['antorcha', 'furia'], 'furia', [
      { cardId: 'antorcha', half: 'top', targets: [enemy(s).id] },
      { cardId: 'furia', half: 'bottom', basic: true },
    ]);
    expect(s.log.some((l) => l.includes('0 / 0'))).toBe(true);
  });

  it('atacar a 2 objetivos', () => {
    let s = makeGame(['..aHa..'], testEnemy([], 99, 10));
    s.hand = s.hand.map((c) => (c.id === 'piel-gruesa' ? { ...c, side: 'B' } : c));
    s = turn(s, ['piel-gruesa', 'furia'], 'furia', [
      { cardId: 'piel-gruesa', half: 'top', targets: [s.enemies[0].id, s.enemies[1].id] },
      { cardId: 'furia', half: 'bottom', basic: true },
    ]);
    expect(s.enemies.map((e) => e.hp)).toEqual([9, 9]);
  });

  it('no se puede atacar fuera de alcance', () => {
    const s = runUntilInput(chooseCards(makeGame(['a.....H'], idle), ['zarpazo', 'furia'], 'furia'));
    expect(() => heroPlayHalf(s, { cardId: 'zarpazo', half: 'top', targets: [enemy(s).id] })).toThrow();
  });
});

describe('elementos', () => {
  it('Antorcha genera fuego y el lado B lo consume para +1 y herida', () => {
    let s = makeGame(['.a.H...'], testEnemy([], 99, 10));
    s = turn(s, ['antorcha', 'furia'], 'antorcha', [
      { cardId: 'antorcha', half: 'top', targets: [enemy(s).id] },
      { cardId: 'furia', half: 'bottom', basic: true },
    ]);
    expect(enemy(s).hp).toBe(8);
    expect(s.elements.fire).toBe(1); // menguante tras el fin de ronda
    s = turn(s, ['antorcha', 'zarpazo'], 'zarpazo', [
      { cardId: 'antorcha', half: 'top', targets: [enemy(s).id] },
      { cardId: 'zarpazo', half: 'bottom', basic: true },
    ]);
    expect(enemy(s).hp).toBe(8 - 3 - 1); // 3 del ataque y 1 de la herida en su turno
    expect(enemy(s).conditions.map((c) => c.c)).toContain('wound');
    expect(s.elements.fire).toBe(0);
  });

  it('un elemento desaparece después de dos fines de ronda', () => {
    let s = makeGame(['a.....H'], idle);
    s = turn(s, ['furia', 'zarpazo'], 'furia', [
      { cardId: 'furia', half: 'top', basic: true },
      { cardId: 'zarpazo', half: 'bottom', basic: true },
    ]);
    s = turn(s, ['furia', 'zarpazo'], 'furia', [
      { cardId: 'zarpazo', half: 'top', basic: true },
      { cardId: 'furia', half: 'bottom' },
    ]);
    expect(s.elements.earth).toBe(1);
    s = skipRest(s);
    s = turn(s, ['antorcha', 'piel-gruesa'], 'antorcha', [
      { cardId: 'antorcha', half: 'top', basic: true },
      { cardId: 'piel-gruesa', half: 'bottom', basic: true },
    ]);
    expect(s.elements.earth).toBe(0);
  });
});

describe('estados', () => {
  it('inmovilizado no se mueve en su siguiente turno y luego se le pasa', () => {
    let s = makeGame(['.....a.', '.......', '.....H.'], testEnemy([{ type: 'move', value: 3 }], 99, 10));
    s.hero.pos = fromOffset(4, 0);
    s.hand = s.hand.map((c) => (c.id === 'furia' ? { ...c, side: 'B' } : c));
    s = turn(s, ['furia', 'zarpazo'], 'zarpazo', [
      { cardId: 'furia', half: 'top', targets: [enemy(s).id] },
      { cardId: 'zarpazo', half: 'bottom', basic: true, moveTo: fromOffset(3, 2) },
    ]);
    expect(enemy(s).pos).toEqual(fromOffset(5, 0));
    expect(enemy(s).conditions).toHaveLength(0);
  });

  it('fortalecido da ventaja y dura hasta el fin del próximo turno', () => {
    let s = makeGame(['..a....', '.......', '...H...'], testEnemy([], 99, 20));
    s = turn(s, ['furia', 'zarpazo'], 'zarpazo', [
      { cardId: 'zarpazo', half: 'top', basic: true },
      { cardId: 'furia', half: 'bottom', moveTo: fromOffset(2, 1) },
    ]);
    expect(s.hero.conditions.map((c) => c.c)).toEqual(['strengthen']);
    s = turn(s, ['antorcha', 'piel-gruesa'], 'antorcha', [
      { cardId: 'piel-gruesa', half: 'top', basic: true, targets: [enemy(s).id] },
      { cardId: 'antorcha', half: 'bottom', basic: true },
    ]);
    expect(s.log.some((l) => l.startsWith('Oso guerrero ataca') && l.includes(' / '))).toBe(true);
    expect(s.hero.conditions).toHaveLength(0);
  });

  it('la herida quita 1 al inicio de cada turno hasta curarse', () => {
    let s = makeGame(['a.....H'], idle);
    s.hero.conditions.push({ c: 'wound', t: 0 });
    s = runUntilInput(chooseCards(s, ['piel-gruesa', 'zarpazo'], 'zarpazo'));
    expect(s.pending).toMatchObject({ type: 'damage', amount: 1 });
    s = resolveDamage(s, { type: 'take' });
    expect(s.hero.hp).toBe(7);
    s = heroPlayHalf(s, { cardId: 'piel-gruesa', half: 'bottom' });
    expect(s.hero.hp).toBe(8);
    expect(s.hero.conditions).toHaveLength(0);
  });

  it('curarse con veneno solo quita el veneno', () => {
    let s = makeGame(['a.....H'], idle);
    s.hero.hp = 5;
    s.hero.conditions.push({ c: 'poison', t: 0 });
    s = turn(s, ['piel-gruesa', 'zarpazo'], 'zarpazo', [
      { cardId: 'piel-gruesa', half: 'bottom' },
      { cardId: 'zarpazo', half: 'top', basic: true },
    ]);
    expect(s.hero.hp).toBe(5);
    expect(s.hero.conditions).toHaveLength(0);
  });

  it('escudo de esta ronda reduce el daño y termina con la ronda', () => {
    let s = makeGame(['..aH...'], testEnemy([{ type: 'attack', value: 3 }], 99));
    s = turn(s, ['piel-gruesa', 'zarpazo'], 'piel-gruesa', [
      { cardId: 'piel-gruesa', half: 'top' },
      { cardId: 'zarpazo', half: 'bottom', basic: true },
    ]);
    expect(s.pending).toMatchObject({ type: 'damage', amount: 1 });
    s = runUntilInput(resolveDamage(s, { type: 'take' }));
    expect(s.hero.roundShield).toBe(0);
  });
});

describe('enemigos élite', () => {
  const conElite = (effects: Parameters<typeof testEnemy>[0]) => ({
    ...testEnemy(effects, 5),
    elite: { hp: 7, shield: 1, attack: 1, move: 2 },
  });

  it('el élite usa su propia vida y escudo, y el normal los de siempre', () => {
    const s = makeGame(['a.b...H'], conElite([]));
    expect(s.enemies.map((e) => [e.name, e.hp, e.shield])).toEqual([
      ['Bicho 1', 4, 0],
      ['Bicho élite 2', 7, 1],
    ]);
  });

  it('el élite suma sus extras a Mover y Atacar', () => {
    let s = makeGame(['b......', '.......', '...H...'], conElite([{ type: 'move', value: 1 }, { type: 'attack', value: 2 }]));
    s = runUntilInput(chooseCards(s, ['piel-gruesa', 'zarpazo'], 'piel-gruesa'));
    expect(distance(enemy(s).pos, s.hero.pos)).toBe(1);
    expect(s.pending).toMatchObject({ type: 'damage', amount: 3 });
  });

  it('no deja poner como élite a un enemigo sin versión élite', () => {
    expect(() => makeGame(['b.....H'], testEnemy([]))).toThrow('no tiene versión élite');
  });
});

describe('daño al héroe', () => {
  const attacked = () => {
    const s = makeGame(['..aH...'], testEnemy([{ type: 'attack', value: 2, conditions: ['wound'] }], 5));
    return runUntilInput(chooseCards(s, ['piel-gruesa', 'zarpazo'], 'piel-gruesa'));
  };

  it('recibir el daño baja la vida y aplica los estados', () => {
    const s = resolveDamage(attacked(), { type: 'take' });
    expect(s.hero.hp).toBe(6);
    expect(s.hero.conditions.map((c) => c.c)).toEqual(['wound']);
  });

  it('se puede evitar descartando una carta en lado A', () => {
    const before = attacked();
    expect(damageOptions(before).discardA).toEqual(['antorcha', 'furia']);
    const s = resolveDamage(before, { type: 'discardA', cardId: 'furia' });
    expect(s.hero.hp).toBe(8);
    expect(s.hero.conditions).toHaveLength(0);
    expect(s.discard.map((c) => c.id)).toEqual(['furia']);
  });

  it('se puede evitar descartando 2 en lado B o perdiendo una', () => {
    let s = attacked();
    expect(() => resolveDamage(s, { type: 'discardB', cardIds: ['antorcha', 'furia'] })).toThrow();
    s.hand = s.hand.map((c) => ({ ...c, side: 'B' }));
    expect(resolveDamage(s, { type: 'discardB', cardIds: ['antorcha', 'furia'] }).discard).toHaveLength(2);
    expect(resolveDamage(s, { type: 'lose', cardId: 'antorcha' }).lost.map((c) => c.id)).toEqual(['antorcha']);
  });

  it('el héroe a 0 de vida pierde el escenario', () => {
    let s = attacked();
    s.hero.hp = 2;
    s = resolveDamage(s, { type: 'take' });
    expect(s.phase).toBe('lost');
  });
});

describe('enemigos automáticos', () => {
  it('se mueven lo mínimo para quedar pegados y atacan', () => {
    let s = makeGame(['a......', '.......', '...H...'], testEnemy([{ type: 'move', value: 3 }, { type: 'attack', value: 2 }], 5));
    s = runUntilInput(chooseCards(s, ['piel-gruesa', 'zarpazo'], 'piel-gruesa'));
    expect(distance(enemy(s).pos, s.hero.pos)).toBe(1);
    expect(s.pending).toMatchObject({ type: 'damage', amount: 2 });
  });

  it('si no alcanzan, se acercan rodeando obstáculos', () => {
    const map = ['.......', 'a.RRR..', '.......', '.......', '...H...'];
    let s = makeGame(map, testEnemy([{ type: 'move', value: 2 }, { type: 'attack', value: 2 }], 5));
    const d0 = distance(enemy(s).pos, s.hero.pos);
    s = runUntilInput(chooseCards(s, ['piel-gruesa', 'zarpazo'], 'piel-gruesa'));
    expect(distance(enemy(s).pos, s.hero.pos)).toBe(d0 - 2);
    expect(s.pending).toBeNull();
  });

  it('los de distancia se alejan si están pegados', () => {
    const s0 = makeGame(['.......', '..aH...', '.......'], testEnemy([{ type: 'move', value: 1 }, { type: 'attack', value: 2, range: 3 }], 5));
    const s = runUntilInput(chooseCards(s0, ['piel-gruesa', 'zarpazo'], 'piel-gruesa'));
    expect(distance(enemy(s).pos, s.hero.pos)).toBe(2);
    expect(s.pending).toMatchObject({ type: 'damage', amount: 2 });
    expect(s.log.some((l) => l.includes(' / '))).toBe(false); // sin desventaja
  });

  it('después de resolver el daño sigue el resto de la ronda', () => {
    let s = makeGame(['..aH...'], testEnemy([{ type: 'attack', value: 2 }], 5));
    s = runUntilInput(chooseCards(s, ['piel-gruesa', 'zarpazo'], 'piel-gruesa'));
    s = runUntilInput(resolveDamage(s, { type: 'take' }));
    expect(s.current?.figureId).toBe('hero');
  });
});

describe('descansos y agotamiento', () => {
  const withDiscard = () => {
    const s = makeGame(['a.....H'], idle);
    s.hand = [
      { id: 'zarpazo', side: 'B' },
      { id: 'antorcha', side: 'A' },
    ];
    s.discard = [
      { id: 'furia', side: 'B' },
      { id: 'piel-gruesa', side: 'B' },
    ];
    return s;
  };

  it('descanso corto: pierdes una al azar y el resto vuelve en lado A', () => {
    let s = turn(withDiscard(), ['zarpazo', 'antorcha'], 'antorcha', [
      { cardId: 'zarpazo', half: 'top', basic: true },
      { cardId: 'antorcha', half: 'bottom', basic: true },
    ]);
    expect(s.phase).toBe('endRound');
    s = shortRest(s);
    const p = s.pending;
    expect(p?.type).toBe('shortRest');
    s = confirmShortRest(s);
    expect(s.lost).toHaveLength(1);
    expect(s.discard).toHaveLength(0);
    expect(s.hand).toHaveLength(3);
    expect(s.hand.find((c) => c.id === 'antorcha')?.side).toBe('B');
    expect(s.hand.filter((c) => c.id !== 'antorcha').every((c) => c.side === 'A')).toBe(true);
    expect(s.phase).toBe('select');
  });

  it('descanso corto: 1 de daño para cambiar la carta, una sola vez', () => {
    let s = turn(withDiscard(), ['zarpazo', 'antorcha'], 'antorcha', [
      { cardId: 'zarpazo', half: 'top', basic: true },
      { cardId: 'antorcha', half: 'bottom', basic: true },
    ]);
    s = shortRest(s);
    const first = s.pending!.type === 'shortRest' ? s.pending!.candidate : '';
    s = shortRestReroll(s);
    expect(s.hero.hp).toBe(7);
    expect(s.pending).toMatchObject({ type: 'shortRest', rerolled: true });
    expect((s.pending as { candidate: string }).candidate).not.toBe(first);
    expect(() => shortRestReroll(s)).toThrow();
  });

  it('descanso largo: iniciativa 99, eliges la carta perdida y te curas 2', () => {
    let s = withDiscard();
    s.hero.hp = 5;
    s = runUntilInput(chooseLongRest(s));
    expect(s.order.find((a) => a.kind === 'hero')?.initiative).toBe(99);
    s = runUntilInput(heroLongRest(s, 'furia'));
    expect(s.lost.map((c) => c.id)).toEqual(['furia']);
    expect(s.hero.hp).toBe(7);
    expect(s.hand.map((c) => c.id).sort()).toEqual(['antorcha', 'piel-gruesa', 'zarpazo']);
    expect(s.round).toBe(2);
  });

  it('sin cartas para jugar ni descansar pierdes por agotamiento', () => {
    let s = makeGame(['a.....H'], idle);
    s.hand = [{ id: 'zarpazo', side: 'B' }, { id: 'antorcha', side: 'B' }];
    s.discard = [{ id: 'furia', side: 'B' }];
    s.lost = [{ id: 'piel-gruesa', side: 'A' }];
    s = turn(s, ['zarpazo', 'antorcha'], 'antorcha', [
      { cardId: 'zarpazo', half: 'top', basic: true },
      { cardId: 'antorcha', half: 'bottom', basic: true },
    ]);
    // Ahora hay 3 cartas en el descarte: se puede descansar.
    expect(s.phase).toBe('endRound');
    s.hand = [];
    s.discard = [{ id: 'furia', side: 'B' }];
    s = skipRest(s);
    expect(s.phase).toBe('lost');
  });

  it('recuperar una carta perdida la devuelve a la mano', () => {
    let s = makeGame(['a.....H'], idle);
    s.hand = [{ id: 'piel-gruesa', side: 'B' }, { id: 'zarpazo', side: 'A' }];
    s.lost = [{ id: 'furia', side: 'A' }];
    s = turn(s, ['piel-gruesa', 'zarpazo'], 'zarpazo', [
      { cardId: 'piel-gruesa', half: 'bottom', recoverId: 'furia' },
      { cardId: 'zarpazo', half: 'top', basic: true },
    ]);
    expect(s.lost.map((c) => c.id)).toEqual(['piel-gruesa']);
    expect(s.hand.map((c) => c.id).sort()).toEqual(['furia', 'zarpazo']);
  });
});

describe('fin del escenario', () => {
  it('derrotar a todos los enemigos gana el escenario', () => {
    let s = makeGame(['..aH...'], testEnemy([], 99, 3));
    s = runUntilInput(chooseCards(s, ['zarpazo', 'furia'], 'zarpazo'));
    s = heroPlayHalf(s, { cardId: 'zarpazo', half: 'top', targets: [enemy(s).id] });
    expect(s.phase).toBe('won');
  });
});
