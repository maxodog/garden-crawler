import { describe, expect, it } from 'vitest';
import { key, neighbors, distance } from '../engine/hex';
import { parseMap } from './maps';
import type { BdEnemy, BdHero, BdItem, BdScenario, ModTable } from './types';

// Valida el contenido equivalente de content/bd (todavía no lo carga el motor).
const load = <T>(files: Record<string, T>) => Object.values(files);
const scenarios = load(import.meta.glob<BdScenario>('../../content/bd/escenarios/*.json', { eager: true, import: 'default' })).sort(
  (a, b) => a.number - b.number,
);
const enemies = Object.fromEntries(
  load(import.meta.glob<BdEnemy>('../../content/bd/enemigos/*.json', { eager: true, import: 'default' })).map((e) => [e.id, e]),
);
const items = Object.fromEntries(
  load(import.meta.glob<BdItem>('../../content/bd/objetos/*.json', { eager: true, import: 'default' })).map((i) => [i.id, i]),
);
const heroes = load(import.meta.glob<BdHero>('../../content/bd/heroes/*.json', { eager: true, import: 'default' }));
const mods = load(import.meta.glob<{ base: ModTable; enemigos: Record<string, ModTable> }>('../../content/bd/modificadores.json', { eager: true, import: 'default' }))[0];

const isTable = (t: ModTable) => t.length === 6 && t.every((row) => row.length === 3);

describe('escenarios equivalentes', () => {
  it('está la práctica (0) y luego el 1 al 20 en orden, con nivel que no baja', () => {
    expect(scenarios.map((s) => s.number)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20]);
    expect(scenarios.filter((s) => s.tutorial).map((s) => s.number)).toEqual([0]);
    for (let i = 1; i < scenarios.length; i++) expect(scenarios[i].level).toBeGreaterThanOrEqual(scenarios[i - 1].level);
  });

  for (const sc of scenarios) {
    describe(`${sc.number}. ${sc.name}`, () => {
      const p = parseMap(sc);
      const chars = sc.map.join('');

      it('un solo inicio; cada número y peligro está definido y se usa', () => {
        expect(p.start).toHaveLength(1);
        for (const c of chars) expect(/[ .RdH1-9a-z]/.test(c) || /[A-Z]/.test(c), `carácter "${c}"`).toBe(true);
        for (const [n, id] of Object.entries(sc.enemies)) {
          expect(enemies[id], id).toBeDefined();
          expect([...chars].filter((c) => c === n), `enemigo ${n}`).toHaveLength(1);
        }
        for (const c of chars) if (/[1-9]/.test(c)) expect(sc.enemies[c], `número ${c}`).toBeDefined();
        const hz = Object.keys(sc.hazards ?? {});
        expect(hz).not.toContain('d');
        for (const h of hz) expect(chars).toContain(h);
        for (const c of chars) if (/[a-ce-z]/.test(c)) expect(hz, `peligro ${c}`).toContain(c);
      });

      it('se puede llegar a cada casilla no obstáculo', () => {
        const seen = new Set([key(p.start[0])]);
        const queue = [p.start[0]];
        while (queue.length) {
          for (const n of neighbors(queue.shift()!)) {
            const k = key(n);
            const t = p.tiles.get(k);
            if (seen.has(k) || !t || t.kind === 'obstacle') continue;
            seen.add(k);
            queue.push(n);
          }
        }
        const open = [...p.tiles].filter(([, t]) => t.kind !== 'obstacle').map(([k]) => k);
        expect(open.filter((k) => !seen.has(k))).toEqual([]);
      });

      it('objetos y siguientes escenarios válidos', () => {
        if (sc.tutorial) expect(sc.items).toHaveLength(0);
        else {
          // El 18 no tiene carta fotografiada (sin objetos por ahora) y el 20 es el final.
          expect(sc.items.length).toBeGreaterThanOrEqual(sc.number === 18 || sc.number === 20 ? 0 : 1);
          expect(sc.items.length).toBeLessThanOrEqual(2);
        }
        for (const id of sc.items) expect(items[id]?.scenario, id).toBe(sc.number);
        if (sc.number === 20) expect(sc.next).toEqual([]); // el final
        else {
          expect(sc.next.length).toBeGreaterThan(0);
          expect(sc.next.at(-1)!.hero).toBeUndefined();
        }
      });
    });
  }

  // Comprobaciones puntuales contra las fotos (si se edita un mapa, deben seguir valiendo).
  it('1: dos hormigas guardianas y dos trampas de daño 1', () => {
    const p = parseMap(scenarios.find((s) => s.number === 1)!);
    expect(p.enemies.map((e) => e.id)).toEqual(['hormiga-guardiana', 'hormiga-guardiana']);
    expect([...p.tiles.values()].filter((t) => t.kind === 'hazard')).toHaveLength(2);
    expect(p.tiles.size).toBe(32);
  });

  it('5: mapa de lado plano; el Rey queda entre dos obstáculos', () => {
    const p = parseMap(scenarios.find((s) => s.number === 5)!);
    const rey = p.enemies.find((e) => e.n === 1)!;
    const obst = neighbors(rey.pos).filter((n) => p.tiles.get(key(n))?.kind === 'obstacle');
    expect(obst).toHaveLength(2);
    const ini = p.start[0];
    const escarabajo = p.enemies.find((e) => e.n === 3)!;
    expect(distance(ini, escarabajo.pos)).toBe(2);
  });
});

describe('enemigos equivalentes', () => {
  for (const e of Object.values(enemies)) {
    it(`${e.name}: 3 columnas con iniciativa creciente`, () => {
      expect(e.actions).toHaveLength(3);
      const ini = e.actions.map((a) => a.initiative);
      expect([...ini].sort((a, b) => a - b)).toEqual(ini);
      expect(e.hp).toBeGreaterThan(0);
    });
  }
});

const HP: Record<string, number[]> = { tejon: [12, 13, 15, 16, 18], comadreja: [11, 12, 14, 15, 17] };
for (const h of heroes)
  describe(`héroe ${h.id}`, () => {
    it('vida por nivel 1–5 y 4 cartas de nivel 1 con su reemplazo de nivel 2', () => {
      expect(h.hp).toEqual(HP[h.id]);
      const l1 = h.cards.filter((c) => c.level === 1).map((c) => c.id);
      const l2 = h.cards.filter((c) => c.level === 2);
      expect(l1).toHaveLength(4);
      expect(l2.map((c) => c.replaces).sort()).toEqual([...l1].sort());
    });
    it('tablas de modificadores 6×3 de los niveles 2 a 5', () => {
      expect(Object.keys(h.modifiers).sort()).toEqual(['2', '3', '4', '5']);
      for (const t of Object.values(h.modifiers)) expect(isTable(t)).toBe(true);
      expect(isTable(mods.base)).toBe(true);
      expect(isTable(mods.enemigos.estandar)).toBe(true);
    });
    it('cinco tablas de dificultad de enemigos (muy fácil a muy difícil)', () => {
      expect(Object.keys(mods.enemigos).sort()).toEqual(['dificil', 'estandar', 'facil', 'muy-dificil', 'muy-facil']);
      for (const t of Object.values(mods.enemigos)) expect(isTable(t)).toBe(true);
    });
    it('iniciativas entre 1 y 99, nombres propios y sin ids repetidos', () => {
      const names = new Set<string>();
      for (const c of h.cards)
        for (const s of [c.sides.A, c.sides.B]) {
          expect(s.initiative).toBeGreaterThan(0);
          expect(s.initiative).toBeLessThan(100);
          expect(s.name.length).toBeGreaterThan(2);
          expect(names.has(s.name)).toBe(false);
          names.add(s.name);
        }
      expect(new Set(h.cards.map((c) => c.id)).size).toBe(8);
    });
  });
