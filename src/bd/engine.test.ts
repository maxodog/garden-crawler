import { describe, expect, it } from 'vitest';
import { key, neighbors } from '../engine/hex';
import { bdContent } from './content';
import {
  areaOptions,
  available,
  chooseCards,
  chooseLongRest,
  controlMoveOptions,
  confirmShortRest,
  createGame,
  damageOptions,
  dismissActive,
  heroLongRest,
  heroMoveOptions,
  heroPlayHalf,
  heroShield,
  living,
  playableHalves,
  resolveDamage,
  runUntilInput,
  shortRest,
  skipRest,
  targetsInRange,
  type State,
} from './engine';
import type { ModTable } from './types';
import { toAxial } from './maps';

const ZERO: ModTable = Array.from({ length: 6 }, () => [{ m: '0' }, { m: '0' }, { m: '0' }]);
const game = (n = 1, upgrades: string[] = [], seed = 7) => {
  const s = createGame(bdContent, n, 'tejon', upgrades, seed);
  s.mods.hero.table = ZERO;
  s.mods.enemy.table = ZERO;
  return s;
};
const at = (s: State, col: number, row: number) => toAxial(s.scenario.layout, col, row);

describe('preparación', () => {
  it('escenario 1: tejón con 12 de vida, 4 cartas A y 2 enemigos numerados', () => {
    const s = game();
    expect(s.hero.hp).toBe(12);
    expect(s.hand.map((c) => c.side)).toEqual(['A', 'A', 'A', 'A']);
    expect(s.enemies.map((e) => e.n)).toEqual([1, 2]);
    expect(s.phase).toBe('select');
  });
  it('nivel 2 exige mejorar una carta y usa la vida y tabla de nivel 2', () => {
    expect(() => createGame(bdContent, 3, 'tejon', [], 1)).toThrow();
    const s = createGame(bdContent, 3, 'tejon', ['raiz-enganchadora'], 1);
    expect(s.hero.hp).toBe(13);
    expect(s.hand.map((c) => c.id)).toContain('raiz-enganchadora');
    expect(s.hand.map((c) => c.id)).not.toContain('aguijon-de-repuesto');
    expect(s.mods.hero.table).toEqual(bdContent.heroes.tejon.modifiers['2']);
  });
  it('escenario 5 (lado plano) se arma con el rey volador', () => {
    const s = createGame(bdContent, 5, 'tejon', ['estampida'], 3);
    expect(s.enemies.map((e) => e.defId)).toEqual(['rey-dedal', 'polilla-hechicera', 'escarabajo-tenaza']);
  });
});

describe('tabla de modificadores', () => {
  it('es fija: el cubo baja una fila por tirada y vuelve arriba', () => {
    let s = createGame(bdContent, 1, 'tejon', [], 1);
    s.mods.hero.row = 5;
    s.enemies[0].pos = at(s, 2, 5); // pegado al héroe (inicio en col 1, fila 5)
    s = chooseCards(s, ['zarpazo-con-escudo', 'aguijon-de-repuesto'], 'zarpazo-con-escudo');
    s = runUntilInput(s);
    s = heroPlayHalf(s, { cardId: 'zarpazo-con-escudo', half: 'top', choices: { 0: { targets: ['e1'] } } });
    expect(s.mods.hero.row).toBe(0);
    expect(s.lastMod).toBeDefined();
  });

  it('deja la tirada del dado para animarla antes del ataque', () => {
    let s = createGame(bdContent, 1, 'tejon', [], 1);
    s.mods.hero.row = 2;
    s.enemies[0].pos = at(s, 2, 5);
    s = chooseCards(s, ['zarpazo-con-escudo', 'aguijon-de-repuesto'], 'zarpazo-con-escudo');
    s = runUntilInput(s);
    s = heroPlayHalf(s, { cardId: 'zarpazo-con-escudo', half: 'top', choices: { 0: { targets: ['e1'] } } });
    const i = s.fx!.findIndex((e) => e.t === 'mod' && e.id === 'hero');
    const mod = s.fx![i];
    expect(s.fx![i + 1]).toMatchObject({ t: 'attack', from: 'hero' });
    if (mod.t !== 'mod') throw new Error('sin tirada');
    expect(mod.row).toBe(2);
    expect(mod.cells).toEqual(s.mods.hero.table[2]);
    expect(mod.cells[mod.picks[mod.used]]).toEqual(s.lastMod!.used);
    expect(mod.picks.every((p) => p >= 0 && p < 3)).toBe(true);
    // La pantalla muestra la tabla completa con la fila en juego y a quién se ataca.
    expect(mod.table).toEqual(s.mods.hero.table);
    expect(mod.table[mod.row]).toEqual(mod.cells);
    expect(mod.to).toBe('e1');
  });

  it('la tirada de un enemigo trae la tabla de enemigos y apunta al héroe', () => {
    let s = createGame(bdContent, 1, 'tejon', [], 3);
    s.enemies[0].pos = at(s, 2, 5);
    s = chooseCards(s, ['tajo-saltarin', 'lomo-firme'], 'tajo-saltarin');
    for (let g = 0; g < 20 && !s.fx?.some((e) => e.t === 'mod' && e.id !== 'hero'); g++) {
      if (s.damage.length) s = resolveDamage(s, { type: 'take' });
      else if (s.current?.figureId === 'hero') s = heroPlayHalf(s, { ...playableHalves(s)[0], choices: {} });
      else s = runUntilInput(s);
    }
    const mod = s.fx!.find((e) => e.t === 'mod' && e.id !== 'hero');
    if (mod?.t !== 'mod') throw new Error('el enemigo no atacó');
    expect(mod.to).toBe('hero');
    expect(mod.table).toEqual(s.mods.enemy.table);
  });
});

describe('cartas', () => {
  it('A vuelve por B, B al descarte, perdida a perdidas, activa persistente se queda', () => {
    let s = game();
    s.enemies.forEach((e) => (e.pos = at(s, 0, 0)));
    s.enemies[1].pos = at(s, 4, 0);
    s = chooseCards(s, ['lomo-firme', 'aguijon-de-repuesto'], 'lomo-firme');
    s = runUntilInput(s);
    s = heroPlayHalf(s, { cardId: 'aguijon-de-repuesto', half: 'top' });
    s = heroPlayHalf(s, { cardId: 'lomo-firme', half: 'bottom' });
    expect(s.active.map((a) => a.card.id)).toEqual(['lomo-firme']);
    expect(heroShield(s)).toBe(2);
    expect(s.hand.find((c) => c.id === 'aguijon-de-repuesto')?.side).toBe('B');
    s = runUntilInput(s);
    if (s.phase === 'endRound') s = skipRest(s);
    // Persistente sigue activa en la ronda siguiente y se puede retirar.
    expect(s.active.map((a) => a.card.id)).toEqual(['lomo-firme']);
    s = dismissActive(s, 'lomo-firme');
    expect(s.hand.find((c) => c.id === 'lomo-firme')?.side).toBe('B');
  });

  it('la mitad perdida manda la carta a perdidas', () => {
    let s = game();
    s.hand = [{ id: 'aguijon-de-repuesto', side: 'B' }, { id: 'tajo-saltarin', side: 'A' }];
    s.enemies[0].pos = at(s, 2, 5);
    s = chooseCards(s, ['aguijon-de-repuesto', 'tajo-saltarin'], 'tajo-saltarin');
    s.order = [{ kind: 'hero', initiative: 1 }];
    s = runUntilInput(s);
    s = heroPlayHalf(s, { cardId: 'aguijon-de-repuesto', half: 'top', choices: { 0: { targets: ['e1'] } } });
    s = heroPlayHalf(s, { cardId: 'tajo-saltarin', half: 'bottom' });
    expect(s.lost.map((c) => c.id)).toEqual(['aguijon-de-repuesto']);
  });

  it('activa de ronda vuelve a la mano al terminar la ronda', () => {
    let s = game();
    s.enemies.forEach((e) => (e.pos = at(s, 0, 0)));
    s.enemies[1].pos = at(s, 4, 0);
    s = chooseCards(s, ['zarpazo-con-escudo', 'aguijon-de-repuesto'], 'zarpazo-con-escudo');
    s = runUntilInput(s);
    s = heroPlayHalf(s, { cardId: 'zarpazo-con-escudo', half: 'top' });
    expect(s.active).toHaveLength(1);
    s = heroPlayHalf(s, { cardId: 'aguijon-de-repuesto', half: 'bottom' });
    s = runUntilInput(s);
    expect(s.active).toHaveLength(0);
    expect(s.hand.find((c) => c.id === 'zarpazo-con-escudo')?.side).toBe('B');
  });
});

describe('ataques, áreas y elementos', () => {
  it('Lanza de espina (área en línea) toca a dos enemigos alineados', () => {
    let s = game();
    s.hand = [{ id: 'zarpazo-con-escudo', side: 'B' }, { id: 'aguijon-de-repuesto', side: 'A' }];
    const h = s.hero.pos;
    s.enemies[0].pos = { q: h.q + 1, r: h.r - 1 };
    s.enemies[1].pos = { q: h.q + 2, r: h.r - 2 };
    s.tiles[key(s.enemies[0].pos)] = { kind: 'floor' };
    s.tiles[key(s.enemies[1].pos)] = { kind: 'floor' };
    const opts = areaOptions(s, [[1, -1], [2, -2]]);
    expect(opts.some((o) => o.targets.length === 2)).toBe(true);
  });

  it('el aire de Tajo saltarín en la mano se puede gastar una vez por ronda', () => {
    const s = game();
    expect(available(s).map((i) => i.elements[0])).toContain('air');
  });

  it('veneno suma 1 y el escudo del enemigo resta', () => {
    let s = game();
    s.enemies[0].pos = at(s, 2, 5);
    s.enemies[0].conditions.push({ c: 'poison', t: 0 });
    s = chooseCards(s, ['zarpazo-con-escudo', 'aguijon-de-repuesto'], 'zarpazo-con-escudo');
    s = runUntilInput(s);
    s = heroPlayHalf(s, { cardId: 'zarpazo-con-escudo', half: 'top', choices: { 0: { targets: ['e1'] } } });
    // Ataque 3 + veneno 1 − escudo 1 de la hormiga = 3
    expect(s.enemies[0].hp).toBe(8 - 3);
  });

  it('la represalia del ratón daña al héroe y le deja herida', () => {
    let s = createGame(bdContent, 3, 'tejon', ['muralla-de-puas'], 5);
    s.mods.hero.table = ZERO;
    s.mods.enemy.table = ZERO;
    const rat = s.enemies[0];
    rat.roundRetaliate = [{ value: 1, range: 1, conditions: ['wound'] }];
    rat.pos = neighbors(s.hero.pos).find((x) => s.tiles[key(x)]?.kind === 'floor' && !s.enemies.some((e) => key(e.pos) === key(x)))!;
    s = chooseCards(s, ['aguijon-de-repuesto', 'tajo-saltarin'], 'tajo-saltarin');
    s.order = [{ kind: 'hero', initiative: 1 }];
    s = runUntilInput(s);
    s = heroPlayHalf(s, { cardId: 'aguijon-de-repuesto', half: 'bottom', choices: { 0: { targets: [rat.id] } } });
    // Dos fuentes de represalia: la permanente (1) y la de ronda (1 + herida).
    expect(s.damage.map((d) => d.amount)).toEqual([1, 1]);
    s = resolveDamage(s, { type: 'take' });
    s = resolveDamage(s, { type: 'take' });
    expect(s.hero.conditions.map((c) => c.c)).toContain('wound');
  });
});

describe('daño, trampas y descansos', () => {
  it('el héroe puede evitar el daño descartando una carta A', () => {
    let s = game();
    s.damage = [{ amount: 3, conditions: [], source: 'prueba' }];
    expect(damageOptions(s).discardA.length).toBe(4);
    s.current = { figureId: 'hero', effectIndex: 0, turnStart: 0 };
    s = resolveDamage(s, { type: 'discardA', cardId: 'lomo-firme' });
    expect(s.hero.hp).toBe(12);
    expect(s.discard.map((c) => c.id)).toEqual(['lomo-firme']);
  });

  it('el héroe rodea una trampa si le alcanza el movimiento', () => {
    const s = game();
    // Desde el inicio, mover 4 a la casilla de la fila 3 col 2 sin pisar la trampa de (1,3).
    expect(heroMoveOptions(s, 4).size).toBeGreaterThan(5);
  });

  it('descanso corto: descarte a la mano, todo por A, pierdes 1', () => {
    let s = game();
    s.hand = [{ id: 'zarpazo-con-escudo', side: 'B' }];
    s.discard = [{ id: 'lomo-firme', side: 'B' }, { id: 'tajo-saltarin', side: 'B' }];
    s.phase = 'endRound';
    s = shortRest(s);
    s = confirmShortRest(s);
    expect(s.hand).toHaveLength(2);
    expect(s.hand.every((c) => c.side === 'A')).toBe(true);
    expect(s.lost).toHaveLength(1);
  });

  it('descanso largo a iniciativa 99: eliges la perdida y te curas 2', () => {
    let s = game();
    s.hero.hp = 5;
    s.hand = [{ id: 'zarpazo-con-escudo', side: 'B' }];
    s.discard = [{ id: 'lomo-firme', side: 'B' }, { id: 'tajo-saltarin', side: 'B' }];
    s.enemies.forEach((e) => (e.pos = at(s, 0, 0)));
    s.enemies[1].pos = at(s, 4, 0);
    s = chooseLongRest(s);
    s = runUntilInput(s);
    while (s.damage.length) s = resolveDamage(s, { type: 'take' });
    s = runUntilInput(s);
    if (s.current?.figureId === 'hero') s = heroLongRest(s, 'tajo-saltarin');
    expect(s.lost.map((c) => c.id)).toEqual(['tajo-saltarin']);
    expect(s.hero.hp).toBeGreaterThanOrEqual(5);
  });

  it('agotamiento: sin 2 cartas para jugar ni para descansar se pierde', () => {
    let s = game();
    s.hand = [{ id: 'zarpazo-con-escudo', side: 'B' }];
    s.discard = [];
    s.phase = 'endRound';
    s = skipRest(s);
    expect(s.phase).toBe('lost');
  });
});

describe('enemigos', () => {
  it('se acercan y atacan; la columna de escudo se activa después de su turno', () => {
    let s = game();
    s.enemyCols = {};
    s = chooseCards(s, ['zarpazo-con-escudo', 'aguijon-de-repuesto'], 'zarpazo-con-escudo');
    s.enemyCols['hormiga-guardiana'] = 0; // columna 30: mover 2, atacar 1, escudo 1 de ronda
    s.order = [
      { kind: 'enemy', figureId: 'e1', initiative: 30 },
      { kind: 'hero', initiative: 40 },
    ];
    s = runUntilInput(s);
    expect(s.enemies[0].roundShield).toBe(0); // aún no termina su turno: falta resolver el daño al héroe
    while (s.damage.length) s = resolveDamage(s, { type: 'take' });
    expect(s.enemies[0].roundShield).toBe(1);
  });

  it('ganar: matar a todos termina el escenario al final de la ronda', () => {
    let s = game();
    s.enemies[1].hp = 0;
    s.enemies[0].hp = 1;
    s.enemies[0].pos = at(s, 2, 5);
    s = chooseCards(s, ['zarpazo-con-escudo', 'aguijon-de-repuesto'], 'zarpazo-con-escudo');
    s.order = [{ kind: 'hero', initiative: 15 }];
    s = runUntilInput(s);
    s = heroPlayHalf(s, { cardId: 'zarpazo-con-escudo', half: 'top', choices: { 0: { targets: ['e1'] } } });
    expect(s.objectiveMet).toBe(true);
    expect(s.phase).toBe('turns');
    s = heroPlayHalf(s, { cardId: 'aguijon-de-repuesto', half: 'bottom' });
    s = runUntilInput(s);
    expect(s.phase).toBe('won');
  });
});

/** Los caminos animados sin salto van casilla por casilla y nunca cruzan obstáculos. */
const checkPaths = (s: State) => {
  for (const e of s.fx ?? []) {
    if (e.t !== 'move' || e.jump) continue;
    for (let i = 1; i < e.path.length; i++) {
      const [q, r] = e.path[i - 1].split(',').map(Number);
      expect(neighbors({ q, r }).map(key)).toContain(e.path[i]);
      expect(s.tiles[e.path[i]].kind).not.toBe('obstacle');
    }
  }
};

describe('animaciones de movimiento', () => {
  it('un empujón deja un movimiento forzado (rápido en pantalla) y el caminar no', () => {
    let s = game();
    s.enemies[0].pos = at(s, 2, 5);
    s = chooseCards(s, ['lomo-firme', 'zarpazo-con-escudo'], 'zarpazo-con-escudo');
    s = runUntilInput(s);
    s = heroPlayHalf(s, { cardId: 'lomo-firme', half: 'top', choices: { 0: { targets: ['e1'] } } });
    const pushed = s.fx!.find((e) => e.t === 'move' && e.id === 'e1');
    expect(pushed).toMatchObject({ forced: true });
    const to = [...heroMoveOptions(s, 4)][0].split(',').map(Number);
    s = heroPlayHalf(s, { cardId: 'zarpazo-con-escudo', half: 'bottom', choices: { 0: { moveTo: { q: to[0], r: to[1] } } } });
    const walk = s.fx!.find((e) => e.t === 'move' && e.id === 'hero');
    expect(walk && walk.t === 'move' && walk.forced).toBeFalsy();
  });
});

describe('partidas completas al azar (no se rompe)', () => {
  const UPG: Record<string, Record<number, string[]>> = {
    tejon: { 1: [], 2: [], 3: ['muralla-de-puas'], 4: ['empellon'], 5: ['estampida'] },
    comadreja: { 1: [], 2: [], 3: ['treta-larga'], 4: ['savia-ardiente'], 5: ['cepo-de-ramitas'] },
  };
  for (const hero of ['tejon', 'comadreja'])
  for (const n of [1, 2, 3, 4, 5])
    it(`${hero}, escenario ${n}: 40 partidas con un jugador simple terminan sin errores`, () => {
      const upg = UPG[hero];
      let ends = 0;
      let losses = 0;
      for (let seed = 1; seed <= 40; seed++) {
        let s = createGame(bdContent, n, hero, upg[n], seed * 97);
        let guard = 0;
        let r = seed;
        const rnd = (k: number) => {
          r = (r * 1103515245 + 12345) % 2147483648;
          return r % k;
        };
        while (s.phase !== 'won' && s.phase !== 'lost' && guard++ < 2000) {
          if (s.damage.length) {
            const o = damageOptions(s);
            s = resolveDamage(s, o.discardA.length && rnd(3) === 0 ? { type: 'discardA', cardId: o.discardA[0] } : { type: 'take' });
          } else if (s.phase === 'select') {
            if (s.hand.length >= 2 && rnd(6) > 0) s = chooseCards(s, [s.hand[0].id, s.hand[1].id], s.hand[rnd(2)].id);
            else s = chooseLongRest(s);
          } else if (s.phase === 'endRound') {
            s = rnd(2) ? skipRest(s) : confirmShortRest(shortRest(s));
          } else if (s.phase === 'turns' && s.current?.figureId === 'hero') {
            if (s.selection?.longRest) {
              s = heroLongRest(s, s.hand.length ? s.hand[0].id : s.discard[0].id);
              continue;
            }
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
              const moved = Object.values(choices).some((c) => c.moveTo);
              if (moved) return;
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
                  const o = areaOptions(s, e.area);
                  if (o.length) choices[i] = { area: 0 };
                } else {
                  const t = targetsInRange(s, e.range ?? 1);
                  if (t.length) choices[i] = { targets: t.slice(0, e.targets ?? 1).map((f) => f.id) };
                }
              }
            });
            s = heroPlayHalf(s, { cardId: p.cardId, half: p.half, choices });
          } else s = runUntilInput(s);
          checkPaths(s);
        }
        expect(guard).toBeLessThan(2000);
        if (s.phase === 'won') ends++;
        if (s.phase === 'lost') losses++;
        expect(s.hero.hp).toBeGreaterThanOrEqual(0);
        expect(living(s).length === 0 || s.phase === 'lost').toBe(true);
      }
      // Las 40 partidas terminan: cada una gana o pierde.
      expect(ends + losses).toBe(40);
    });
});

describe('comadreja sigilosa', () => {
  const cgame = (seed = 7) => {
    const s = createGame(bdContent, 1, 'comadreja', [], seed);
    s.mods.hero.table = ZERO;
    s.mods.enemy.table = ZERO;
    s.enemies[1].pos = at(s, 0, 0);
    return s;
  };
  const free = (s: State, near: { q: number; r: number }, avoid: string[] = []) =>
    neighbors(near).find((h) => s.tiles[key(h)]?.kind === 'floor' && !avoid.includes(key(h)) && !s.enemies.some((e) => key(e.pos) === key(h)))!;

  it('Nube de polvo: Invisible evita los ataques y da +1 al próximo ataque, luego se retira', () => {
    let s = cgame();
    s.enemies[0].pos = at(s, 2, 5);
    s = chooseCards(s, ['nube-de-polvo', 'lazo-escondido'], 'nube-de-polvo');
    s.order = [{ kind: 'hero', initiative: 1 }, { kind: 'enemy', figureId: 'e1', initiative: 2 }];
    s = runUntilInput(s);
    s = heroPlayHalf(s, { cardId: 'nube-de-polvo', half: 'top' });
    expect(s.hero.conditions.map((c) => c.c)).toContain('invisible');
    s = heroPlayHalf(s, { cardId: 'lazo-escondido', half: 'bottom', choices: { 0: { targets: ['e1'] } } });
    expect(s.enemies[0].hp).toBe(8 - (3 + 1 - 1));
    expect(s.active).toHaveLength(0);
    expect(s.hand.find((c) => c.id === 'nube-de-polvo')?.side).toBe('B');
    s = runUntilInput(s);
    expect(s.damage).toHaveLength(0);
    expect(s.hero.hp).toBe(11);
  });

  it('Espinas arrojadizas: anula la próxima fuente de daño y va al descarte', () => {
    let s = cgame();
    s.enemies[0].pos = at(s, 2, 5);
    s.hand[0].side = 'B';
    s = chooseCards(s, ['nube-de-polvo', 'pua-venenosa'], 'pua-venenosa');
    s.enemyCols['hormiga-guardiana'] = 0;
    s.order = [{ kind: 'hero', initiative: 1 }, { kind: 'enemy', figureId: 'e1', initiative: 2 }];
    s = runUntilInput(s);
    s = heroPlayHalf(s, { cardId: 'nube-de-polvo', half: 'bottom' });
    s = heroPlayHalf(s, { cardId: 'pua-venenosa', half: 'top' });
    s = runUntilInput(s);
    expect(s.damage).toHaveLength(0);
    expect(s.hero.hp).toBe(11);
    expect(s.active).toHaveLength(0);
    expect(s.discard.map((c) => c.id)).toContain('nube-de-polvo');
  });

  it('Lazo escondido: el enemigo que entra a distancia 2 sufre 3', () => {
    let s = cgame();
    const far = Object.keys(s.tiles).find((k) => {
      const [q, r] = k.split(',').map(Number);
      const d = (Math.abs(q - s.hero.pos.q) + Math.abs(r - s.hero.pos.r) + Math.abs(q + r - s.hero.pos.q - s.hero.pos.r)) / 2;
      return d === 3 && s.tiles[k].kind === 'floor';
    })!;
    const [q, r] = far.split(',').map(Number);
    s.enemies[0].pos = { q, r };
    s = chooseCards(s, ['lazo-escondido', 'pua-venenosa'], 'lazo-escondido');
    s.enemyCols['hormiga-guardiana'] = 0;
    s.order = [{ kind: 'hero', initiative: 1 }, { kind: 'enemy', figureId: 'e1', initiative: 2 }];
    s = runUntilInput(s);
    s = heroPlayHalf(s, { cardId: 'lazo-escondido', half: 'top' });
    s = heroPlayHalf(s, { cardId: 'pua-venenosa', half: 'bottom' });
    expect(s.active).toHaveLength(1);
    s = runUntilInput(s);
    while (s.damage.length) s = runUntilInput(resolveDamage(s, { type: 'take' }));
    expect(s.enemies[0].hp).toBeLessThanOrEqual(5);
    expect(s.active).toHaveLength(0);
    expect(s.hand.find((c) => c.id === 'lazo-escondido')?.side).toBe('B');
  });

  it('Nube de polvo abajo: controla a un enemigo adyacente y lo mete en una trampa', () => {
    let s = cgame();
    const trap = at(s, 1, 3);
    const e = free(s, trap);
    s.enemies[0].pos = e;
    s.hero.pos = free(s, e, [key(trap)]);
    s = chooseCards(s, ['nube-de-polvo', 'pua-venenosa'], 'nube-de-polvo');
    s.order = [{ kind: 'hero', initiative: 1 }];
    s = runUntilInput(s);
    expect(controlMoveOptions(s, 'e1', 1).has(key(trap))).toBe(true);
    s = heroPlayHalf(s, { cardId: 'nube-de-polvo', half: 'bottom', choices: { 1: { targets: ['e1'], moveTo: trap } } });
    expect(key(s.enemies[0].pos)).toBe(key(trap));
    expect(s.enemies[0].hp).toBe(7);
  });

  it('Savia ardiente: veneno y herida en todos los ataques, ataque a todos los adyacentes', () => {
    let s = cgame();
    s.hand = [{ id: 'savia-ardiente', side: 'A' }, { id: 'lazo-escondido', side: 'A' }];
    s.enemies[0].pos = free(s, s.hero.pos);
    s.enemies[1].pos = free(s, s.hero.pos, [key(s.enemies[0].pos)]);
    s = chooseCards(s, ['savia-ardiente', 'lazo-escondido'], 'lazo-escondido');
    s.order = [{ kind: 'hero', initiative: 1 }];
    s = runUntilInput(s);
    s = heroPlayHalf(s, { cardId: 'savia-ardiente', half: 'top' });
    expect(s.enemies.map((e) => e.hp)).toEqual([8 - 2, 8 - 2]);
    for (const e of s.enemies) expect(e.conditions.map((c) => c.c).sort()).toEqual(['poison', 'wound']);
    expect(s.active.map((a) => a.duration)).toEqual(['persistent']);
  });

  it('Finta de duelo: ventaja en los ataques de la ronda; Brebaje: veneno a uno a distancia 1', () => {
    let s = cgame();
    s.hand = [{ id: 'finta-de-duelo', side: 'A' }, { id: 'paso-ligero', side: 'B' }];
    s.enemies[0].pos = at(s, 2, 5);
    s = chooseCards(s, ['finta-de-duelo', 'paso-ligero'], 'finta-de-duelo');
    s.order = [{ kind: 'hero', initiative: 1 }];
    s = runUntilInput(s);
    s = heroPlayHalf(s, { cardId: 'paso-ligero', half: 'bottom', choices: { 1: { targets: ['e1'] } } });
    expect(s.enemies[0].conditions.map((c) => c.c)).toEqual(['poison']);
    let t = cgame();
    t.hand = [{ id: 'finta-de-duelo', side: 'A' }, { id: 'pua-venenosa', side: 'A' }];
    t.enemies[0].pos = at(t, 2, 5);
    t = chooseCards(t, ['finta-de-duelo', 'pua-venenosa'], 'finta-de-duelo');
    t.order = [{ kind: 'hero', initiative: 1 }];
    t = runUntilInput(t);
    t = heroPlayHalf(t, { cardId: 'finta-de-duelo', half: 'bottom' });
    t = heroPlayHalf(t, { cardId: 'pua-venenosa', half: 'top', choices: { 0: { targets: ['e1'] } } });
    expect(t.lastMod?.cells).toHaveLength(2);
  });
});
