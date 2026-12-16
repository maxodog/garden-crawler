// QA · Casos concretos del manual (y de CLAUDE.md) sobre la API pública del motor.
import { describe, expect, it } from 'vitest';
import { key, neighbors } from '../src/engine/hex';
import { bdContent } from '../src/bd/content';
import {
  available, canRest, chooseCards, chooseLongRest, confirmShortRest, createGame, heroLongRest, heroPlayHalf,
  infusions, living, resolveDamage, runUntilInput, shortRest, shortRestReroll, skipRest, type State,
} from '../src/bd/engine';
import { toAxial } from '../src/bd/maps';
import type { ModTable } from '../src/bd/types';
import { DIFFS, ESCENARIOS, HEROES, jugar } from './helpers/azar';

const ZERO: ModTable = Array.from({ length: 6 }, () => [{ m: '0' }, { m: '0' }, { m: '0' }]);
const game = (n = 1, seed = 7, items?: string[]) => {
  const s = createGame(bdContent, n, 'tejon', n === 3 ? ['muralla-de-puas'] : [], seed, items ? { items } : {});
  s.mods.hero.table = ZERO;
  s.mods.enemy.table = ZERO;
  return s;
};
const at = (s: State, c: number, r: number) => toAxial(s.scenario.layout, c, r);
const libreAdyacente = (s: State) =>
  neighbors(s.hero.pos).find((x) => s.tiles[key(x)]?.kind === 'floor' && !s.enemies.some((e) => key(e.pos) === key(x)))!;

describe('manual · iniciativa', () => {
  it('el orden sube por iniciativa; en empate gana el héroe y entre iguales el número de cubo (200 rondas)', () => {
    let empates = 0;
    for (let seed = 1; seed <= 200; seed++) {
      let s = game(2, seed);
      s = chooseCards(s, [s.hand[0].id, s.hand[1].id], s.hand[seed % 2].id);
      const ini = s.order.map((a) => a.initiative);
      expect([...ini].sort((a, b) => a - b)).toEqual(ini);
      s.order.forEach((a, i) => {
        const b = s.order[i + 1];
        if (!b || a.initiative !== b.initiative) return;
        empates++;
        if (a.kind === 'enemy' && b.kind === 'hero') throw new Error(`empate mal resuelto (semilla ${seed})`);
        if (a.kind === 'enemy' && b.kind === 'enemy') {
          const fa = s.enemies.find((e) => e.id === a.figureId)!, fb = s.enemies.find((e) => e.id === b.figureId)!;
          if (fa.defId === fb.defId) expect(fa.n).toBeLessThan(fb.n);
        }
      });
    }
    expect(empates).toBeGreaterThan(0);
  });
  it('la carta de arriba da la iniciativa: elegir la otra cambia la del héroe', () => {
    const s = game();
    const [a, b] = [s.hand[0], s.hand[1]];
    const ia = chooseCards(s, [a.id, b.id], a.id).order.find((x) => x.kind === 'hero')!.initiative;
    const ib = chooseCards(s, [a.id, b.id], b.id).order.find((x) => x.kind === 'hero')!.initiative;
    expect(ia).toBe(bdContent.heroes.tejon.cards.find((c) => c.id === a.id)!.sides.A.initiative);
    expect(ib).toBe(bdContent.heroes.tejon.cards.find((c) => c.id === b.id)!.sides.A.initiative);
  });
  it('el descanso largo tiene iniciativa 99 (el héroe actúa al final)', () => {
    let s = game();
    s.discard = [{ id: 'lomo-firme', side: 'B' }];
    s = chooseLongRest(s);
    expect(s.order.find((a) => a.kind === 'hero')!.initiative).toBe(99);
    expect(s.order[s.order.length - 1].kind).toBe('hero');
  });
});

describe('manual · descansos y agotamiento', () => {
  it('descanso corto: todo vuelve por el lado A, se pierde 1 de la mano y cambiarla cuesta 1 de vida, una sola vez', () => {
    let s = game();
    s.hand = [{ id: 'zarpazo-con-escudo', side: 'B' }];
    s.discard = [{ id: 'lomo-firme', side: 'B' }, { id: 'tajo-saltarin', side: 'B' }];
    s.phase = 'endRound';
    s = shortRest(s);
    expect(s.hand).toHaveLength(3);
    expect(s.hand.every((c) => c.side === 'A')).toBe(true);
    expect(s.discard).toHaveLength(0);
    const hp = s.hero.hp;
    s = shortRestReroll(s);
    expect(s.hero.hp).toBe(hp - 1);
    expect(s.restPick!.rerolled).toBe(true);
    expect(() => shortRestReroll(s)).toThrow();
    s = confirmShortRest(s);
    expect(s.lost).toHaveLength(1);
    expect(s.hand).toHaveLength(2);
    expect(s.phase).toBe('select');
  });
  it('requisito de ambos descansos: 2 cartas entre mano y descarte', () => {
    const s = game();
    s.hand = [{ id: 'lomo-firme', side: 'A' }];
    s.discard = [];
    expect(canRest(s)).toBe(false);
    s.discard = [{ id: 'tajo-saltarin', side: 'B' }];
    expect(canRest(s)).toBe(true);
    s.hand = [];
    s.discard = [];
    expect(() => chooseLongRest(s)).toThrow();
  });
  it('descanso largo: todo a A, eliges qué perder, curas 2 (sin pasar del máximo) y recuperas objetos gastados', () => {
    let s = game(2, 7, ['colmillo-ponzonoso']);
    s.hero.hp = 5;
    s.items![0].status = 'spent';
    s.hand = [{ id: 'zarpazo-con-escudo', side: 'B' }];
    s.discard = [{ id: 'lomo-firme', side: 'B' }, { id: 'tajo-saltarin', side: 'B' }];
    s.enemies.forEach((e, i) => (e.pos = at(s, 0 + i * 4, 0)));
    s = chooseLongRest(s);
    s.order = [{ kind: 'hero', initiative: 99 }];
    s = runUntilInput(s);
    s = heroLongRest(s, 'tajo-saltarin');
    expect(s.hero.hp).toBe(7);
    expect(s.lost.map((c) => c.id)).toEqual(['tajo-saltarin']);
    expect(s.hand.every((c) => c.side === 'A')).toBe(true);
    expect(s.items![0].status).toBe('ready');
  });
  it('agotamiento: al empezar la ronda sin 2 cartas en mano ni forma de descansar pierdes', () => {
    let s = game();
    s.hand = [{ id: 'lomo-firme', side: 'B' }];
    s.discard = [];
    s.phase = 'endRound';
    s = skipRest(s);
    expect(s.phase).toBe('lost');
  });
});

describe('manual · elementos', () => {
  it('un elemento visible en la mano está disponible y se consume una sola vez por ronda; la ronda nueva lo renueva', () => {
    let s = game();
    const aire = available(s).find((i) => i.elements.includes('air'));
    expect(aire).toBeDefined();
    s.consumed.push(aire!.key);
    expect(available(s).some((i) => i.key === aire!.key)).toBe(false);
    expect(infusions(s).some((i) => i.key === aire!.key)).toBe(true);
    s.hand = [...s.hand, ...s.hand].slice(0, 2);
    s.discard = [{ id: 'lomo-firme', side: 'B' }, { id: 'tajo-saltarin', side: 'B' }];
    s.phase = 'endRound';
    s = skipRest(s);
    expect(s.consumed).toEqual([]);
  });
});

describe('manual · tabla de modificadores', () => {
  it('el cubo del héroe y el de los enemigos bajan una fila por tirada, vuelven arriba tras la 6ª y la fila coincide con la tabla (todas las partidas)', () => {
    const vistos = { hero: 0, enemy: 0 };
    for (const hero of HEROES)
      for (const n of ESCENARIOS)
       for (const seed of [3, 4, 5, 6]) {
        const ult: Record<string, number> = {};
        let n0 = 0;
        jugar(n, hero, 'estandar', seed, (s) => {
          for (const e of s.fx ?? []) {
            if (e.n <= n0 || e.t !== 'mod') continue;
            const quien = e.id === 'hero' ? 'hero' : 'enemy';
            expect(e.cells).toEqual(e.table[e.row]);
            expect(e.rows).toBe(6);
            if (quien in ult) expect(e.row).toBe((ult[quien] + 1) % 6);
            ult[quien] = e.row;
            vistos[quien]++;
          }
          n0 = s.fxSeq ?? n0;
        });
      }
    expect(vistos.hero).toBeGreaterThan(20);
    expect(vistos.enemy).toBeGreaterThan(20);
  });
  it('cada tabla es de 6 filas x 3 columnas, también las de dificultad', () => {
    for (const h of Object.values(bdContent.heroes))
      for (const t of Object.values(h.modifiers)) {
        expect(t).toHaveLength(6);
        t.forEach((f) => expect(f).toHaveLength(3));
      }
    for (const d of DIFFS) {
      const t = bdContent.enemyTables![d];
      expect(t, d).toBeDefined();
      expect(t).toHaveLength(6);
      t.forEach((f) => expect(f).toHaveLength(3));
    }
  });
});

describe('manual · fin del escenario', () => {
  it('matar al último enemigo no termina de inmediato: termina al cerrar la ronda', () => {
    let s = game();
    s.enemies[1].hp = 0;
    s.enemies[0].hp = 1;
    s.enemies[0].pos = at(s, 2, 5);
    s = chooseCards(s, ['zarpazo-con-escudo', 'aguijon-de-repuesto'], 'zarpazo-con-escudo');
    s.order = [{ kind: 'hero', initiative: 15 }];
    s = runUntilInput(s);
    s = heroPlayHalf(s, { cardId: 'zarpazo-con-escudo', half: 'top', choices: { 0: { targets: ['e1'] } } });
    expect(living(s)).toHaveLength(0);
    expect(s.phase).toBe('turns');
    s = heroPlayHalf(s, { cardId: 'aguijon-de-repuesto', half: 'bottom' });
    s = runUntilInput(s);
    expect(s.phase).toBe('won');
  });
  it('si el héroe cae en la misma ronda en que se cumple el objetivo, se pierde', () => {
    let s = game();
    s.objectiveMet = true;
    s.enemies.forEach((e) => (e.hp = 0));
    s.hero.hp = 1;
    s.damage = [{ amount: 3, conditions: [], source: 'prueba' }];
    s.current = { figureId: 'e1', effectIndex: 0, turnStart: 0 };
    s.phase = 'turns';
    s = resolveDamage(s, { type: 'take' });
    expect(s.phase).toBe('lost');
  });
});

describe('CLAUDE.md · represalia y agotamiento (decisión de Max, 16-dic)', () => {
  const cercado = () => {
    const s = game();
    const foe = s.enemies[0];
    foe.pos = libreAdyacente(s);
    s.hero.hp = 1;
    s.roundItems = [{ type: 'retaliate', value: 2, range: 1 }];
    return { s, foe };
  };
  it('un ataque enemigo que deja al héroe en 0 lo derrota en ese momento', () => {
    let { s } = cercado();
    s = chooseCards(s, ['zarpazo-con-escudo', 'aguijon-de-repuesto'], 'zarpazo-con-escudo');
    s.order = [{ kind: 'enemy', figureId: 'e1', initiative: 1 }, { kind: 'hero', initiative: 40 }];
    s.enemyCols['hormiga-guardiana'] = 0;
    s = runUntilInput(s);
    while (s.damage.length) s = resolveDamage(s, { type: 'take' });
    expect(s.phase).toBe('lost');
  });
  // pendiente fase 2 – backend-dev: la represalia se aplica en enemyAttack antes de saber si el héroe cae (engine.ts ~1331).
  it.fails('si el ataque agota al héroe, la represalia NO ocurre (el enemigo conserva su vida)', () => {
    let { s, foe } = cercado();
    const vida = foe.hp;
    s = chooseCards(s, ['zarpazo-con-escudo', 'aguijon-de-repuesto'], 'zarpazo-con-escudo');
    s.order = [{ kind: 'enemy', figureId: 'e1', initiative: 1 }, { kind: 'hero', initiative: 40 }];
    s.enemyCols['hormiga-guardiana'] = 0;
    s = runUntilInput(s);
    while (s.damage.length) s = resolveDamage(s, { type: 'take' });
    expect(s.phase).toBe('lost');
    expect(s.enemies[0].hp).toBe(vida);
  });
  it('si el héroe sobrevive, la represalia sí daña al atacante', () => {
    let { s, foe } = cercado();
    s.hero.hp = 12;
    const vida = foe.hp;
    s = chooseCards(s, ['zarpazo-con-escudo', 'aguijon-de-repuesto'], 'zarpazo-con-escudo');
    s.order = [{ kind: 'enemy', figureId: 'e1', initiative: 1 }, { kind: 'hero', initiative: 40 }];
    s.enemyCols['hormiga-guardiana'] = 0;
    s = runUntilInput(s);
    while (s.damage.length) s = resolveDamage(s, { type: 'take' });
    expect(s.enemies[0].hp).toBeLessThan(vida);
  });
  // pendiente fase 2 – backend-dev: hp = max(0, hp) en resolveDamage y shortRestReroll (B0).
  it.fails('la vida del héroe nunca queda negativa tras un golpe de sobra', () => {
    let s = game();
    s.hero.hp = 1;
    s.damage = [{ amount: 3, conditions: [], source: 'prueba' }];
    s.current = { figureId: 'e1', effectIndex: 0, turnStart: 0 };
    s = resolveDamage(s, { type: 'take' });
    expect(s.hero.hp).toBe(0);
    expect(s.phase).toBe('lost');
  });
  it('cambiar la carta del descanso corto con 1 de vida te agota y pierdes', () => {
    let s = game();
    s.hero.hp = 1;
    s.hand = [{ id: 'zarpazo-con-escudo', side: 'A' }, { id: 'lomo-firme', side: 'A' }];
    s.phase = 'endRound';
    s = shortRest(s);
    s = shortRestReroll(s);
    expect(s.phase).toBe('lost');
  });
});

describe('sucesos (s.fx): lo que no deja suceso no se puede animar', () => {
  const recoger = (f: (e: NonNullable<State['fx']>[number], s: State) => void) => {
    for (const hero of HEROES)
      for (const n of ESCENARIOS) {
        let n0 = 0;
        jugar(n, hero, 'estandar', 2, (s) => {
          for (const e of s.fx ?? []) if (e.n > n0) f(e, s);
          n0 = s.fxSeq ?? n0;
        });
      }
  };
  it('n es estrictamente creciente y cada ataque llega precedido de su tirada de dado', () => {
    let ult = 0;
    const antes: string[] = [];
    const ataques: { from: string; to: string }[] = [];
    recoger((e) => {
      if (e.n === 1) { ult = 0; ataques.length = 0; } // partida nueva
      expect(e.n).toBeGreaterThan(ult);
      ult = e.n;
      if (e.t === 'attack') {
        // Sin dado solo la represalia (devuelve un ataque recién recibido, ver cruce-backend d).
        const esRepresalia = ataques.some((a) => a.from === e.to && a.to === e.from);
        if (!esRepresalia) expect(antes[antes.length - 1], `ataque ${e.n}`).toBe('mod');
        ataques.push({ from: e.from, to: e.to });
        if (ataques.length > 6) ataques.shift();
      }
      antes.push(e.t);
    });
    expect(antes.filter((t) => t === 'attack').length).toBeGreaterThan(20);
  });
  // pendiente fase 2 – backend-dev (A3): solo las trampas dejan `hit` al héroe; el daño de un ataque no deja suceso.
  it.fails('toda vida que pierde el héroe (sin curas en el mismo paso) deja sucesos hit con id «hero» por esa cantidad', () => {
    const malos: string[] = [];
    for (const hero of HEROES)
      for (const n of ESCENARIOS) {
        let n0 = 0;
        let hpAntes = -1;
        jugar(n, hero, 'estandar', 2, (s) => {
          const nuevos = (s.fx ?? []).filter((e) => e.n > n0);
          n0 = s.fxSeq ?? n0;
          const perdida = hpAntes >= 0 ? hpAntes - s.hero.hp : 0;
          hpAntes = s.hero.hp;
          if (perdida <= 0 || nuevos.some((e) => e.t === 'heal')) return;
          const suma = nuevos.reduce((a, e) => a + (e.t === 'hit' && e.id === 'hero' ? e.amount : 0), 0);
          if (suma !== perdida && malos.length < 5) malos.push(`${hero} e${n}: perdió ${perdida}, sucesos ${suma}`);
        });
      }
    expect(malos).toEqual([]);
  });
  // pendiente fase 2 – backend-dev (A3): sucesos round / turn / rest / column / cond / shield / element / item / card.
  it.fails('existen los sucesos nuevos de la ronda: round, turn, column, rest, cond, shield', () => {
    const vistos = new Set<string>();
    recoger((e) => vistos.add(e.t));
    for (const t of ['round', 'turn', 'column', 'rest', 'cond', 'shield']) expect([...vistos], t).toContain(t);
  });
});
