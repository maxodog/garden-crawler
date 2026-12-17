import { describe, expect, it } from 'vitest';
import {
  PROGRESS_KEY_V1,
  PROGRESS_KEY_V2,
  doneFor,
  loadProgress,
  markScene,
  markWon,
  migrateProgress,
  nextAfter,
  nextScenario,
  routeFor,
  setChoice,
  unlocked,
  type Store,
} from './campaign';
import { bdContent } from './content';

const memory = (init: Record<string, string> = {}): Store & { data: Record<string, string> } => {
  const data = { ...init };
  return { data, getItem: (k) => data[k] ?? null, setItem: (k, v) => void (data[k] = v) };
};

// Guardados reales de la pantalla actual: el antiguo (solo `done`) y el de dos héroes.
const V1_VIEJO = JSON.stringify({ done: [1, 2], hero: 'tejon' });
const V1_ACTUAL = JSON.stringify({
  done: [1, 2, 3],
  hero: 'comadreja',
  doneBy: { comadreja: [1, 2] },
  equipBy: { tejon: ['colmillo-ponzonoso'], comadreja: [] },
  difficulty: 'dificil',
});

describe('migración v1 → v2', () => {
  it('el guardado antiguo (done) pasa a ser del tejón', () => {
    const p = migrateProgress(JSON.parse(V1_VIEJO));
    expect(p).toMatchObject({ v: 2, hero: 'tejon', doneBy: { tejon: [1, 2] }, equipBy: {}, choices: {}, scenes: [], tutorialDone: false });
  });
  it('el guardado actual conserva héroes, objetos y dificultad', () => {
    const p = migrateProgress(JSON.parse(V1_ACTUAL));
    expect(p.doneBy).toEqual({ comadreja: [1, 2], tejon: [1, 2, 3] });
    expect(p.equipBy.tejon).toEqual(['colmillo-ponzonoso']);
    expect(p.difficulty).toBe('dificil');
    expect(p.hero).toBe('comadreja');
  });
  it('loadProgress migra una sola vez, escribe v2 y deja el v1 como respaldo', () => {
    const st = memory({ [PROGRESS_KEY_V1]: V1_ACTUAL });
    const p = loadProgress(st);
    expect(JSON.parse(st.data[PROGRESS_KEY_V2]).v).toBe(2);
    expect(st.data[PROGRESS_KEY_V1]).toBe(V1_ACTUAL);
    // Un cambio posterior en v1 ya no se mira: manda el v2.
    st.data[PROGRESS_KEY_V1] = '{}';
    expect(loadProgress(st)).toEqual(p);
  });
  it('un guardado vacío, dañado o con basura da un progreso vacío válido', () => {
    for (const raw of [null, 'no es json', '[]', '{"done":"x","doneBy":{"a":[0,-1,"z",2.5,3]}}']) {
      const st = memory(raw === null ? {} : { [PROGRESS_KEY_V1]: raw });
      const p = loadProgress(st);
      expect(p.v).toBe(2);
      expect(p.doneBy.a ?? []).toEqual(raw?.includes('"a"') ? [3] : []);
    }
  });
  it('migrar un v2 no cambia nada', () => {
    const p = markScene(setChoice(markWon(migrateProgress(JSON.parse(V1_ACTUAL)), 'tejon', 4), 'rescate', 'si'), 'intro');
    expect(migrateProgress(JSON.parse(JSON.stringify(p)))).toEqual(p);
  });
});

describe('ruta de la campaña', () => {
  it('el tejón va 1 → 2 → 4 → 5 → 6 → 8 → 10 → 11 → 13 → 14 → 15 → 17 → 19 → 20 y la comadreja 1 → 2 → 3 → 5 → 6 → 9 → 10 → 11 → 13 → 14 → 15 → 17', () => {
    expect(routeFor(bdContent, 'tejon')).toEqual([1, 2, 4, 5, 6, 8, 10, 11, 13, 14, 15, 17, 19, 20]);
    expect(routeFor(bdContent, 'comadreja')).toEqual([1, 2, 3, 5, 6, 9, 10, 11, 13, 14, 15, 17, 19, 20]);
  });
  it('bifurcaciones por héroe: el 5 lleva al 7 solo al héroe mente y el 10 al 12 solo al inventor', () => {
    expect(routeFor(bdContent, 'heroe-mente').slice(0, 5)).toEqual([1, 2, 3, 5, 7]);
    expect(nextAfter(bdContent, 7, 'heroe-mente')).toBe(8);
    expect(nextAfter(bdContent, 6, 'comadreja')).toBe(9);
    expect(nextAfter(bdContent, 6, 'tejon')).toBe(8);
    expect(nextAfter(bdContent, 10, 'heroe-inventor')).toBe(12);
    expect(routeFor(bdContent, 'heroe-inventor').slice(-8)).toEqual([10, 12, 13, 14, 15, 17, 19, 20]);
    expect(nextAfter(bdContent, 14, 'heroe-hechicero')).toBe(16);
    expect(nextAfter(bdContent, 10, 'tejon')).toBe(11);
  });
  it('el 16 es solo del hechicero y sigue al 17', () => {
    expect(bdContent.scenarios[16].requiresHero).toBe('heroe-hechicero');
    expect(bdContent.scenarios[16].next).toEqual([{ scenario: 17 }]);
    expect(nextAfter(bdContent, 14, 'heroe-hechicero')).toBe(16);
    expect(nextAfter(bdContent, 16, 'heroe-hechicero')).toBe(17);
    expect(nextAfter(bdContent, 15, 'tejon')).toBe(17);
    expect(nextAfter(bdContent, 15, 'heroe-roca')).toBe(18);
    expect(nextAfter(bdContent, 18, 'heroe-roca')).toBe(19);
    expect(nextAfter(bdContent, 17, 'tejon')).toBe(19);
    expect(nextAfter(bdContent, 19, 'tejon')).toBe(20);
    expect(routeFor(bdContent, 'heroe-hechicero').slice(-6)).toEqual([13, 14, 16, 17, 19, 20]);

    expect(routeFor(bdContent, 'heroe-hechicero').slice(-6)).toEqual([13, 14, 16, 17, 19, 20]);
  });
  it('no hay escenarios inexistentes', () => {
    expect(nextAfter(bdContent, 99, 'tejon')).toBeNull();
    expect(nextAfter(bdContent, 20, 'tejon')).toBeNull(); // el 20 es el final
  });
  it('se desbloquea de uno en uno según lo superado', () => {
    let p = migrateProgress({});
    expect(unlocked(bdContent, p, 'tejon')).toEqual([1]);
    expect(nextScenario(bdContent, p, 'tejon')).toBe(1);
    p = markWon(p, 'tejon', 1);
    expect(unlocked(bdContent, p, 'tejon')).toEqual([1, 2]);
    p = markWon(markWon(p, 'tejon', 2), 'tejon', 4);
    expect(unlocked(bdContent, p, 'tejon')).toEqual([1, 2, 4, 5]);
    expect(nextScenario(bdContent, p, 'tejon')).toBe(5);
    expect(doneFor(p, 'comadreja')).toEqual([]);
    p = markWon(p, 'tejon', 5);
    expect(nextScenario(bdContent, p, 'tejon')).toBe(6);
  });
  it('con la migración, el guardado actual deja jugar lo que tocaba', () => {
    const p = migrateProgress(JSON.parse(V1_ACTUAL));
    expect(nextScenario(bdContent, p, 'comadreja')).toBe(3);
    expect(nextScenario(bdContent, p, 'tejon')).toBe(4);
  });
  it('markWon no repite ni modifica el original', () => {
    const p = migrateProgress({});
    const q = markWon(markWon(p, 'tejon', 1), 'tejon', 1);
    expect(q.doneBy.tejon).toEqual([1]);
    expect(p.doneBy).toEqual({});
  });
});
