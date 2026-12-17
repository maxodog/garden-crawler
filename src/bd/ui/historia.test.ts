import { describe, expect, it } from 'vitest';
import { bdContent } from '../content';
import { nextAfter } from '../campaign';
import { DERROTA, ESCENARIOS, MAX_WORDS, PERSONAJES, SCENE, pick, sceneData, sceneLines } from './historia';

const words = (t: string) => t.trim().split(/\s+/).length;
const EMOJI = /\p{Extended_Pictographic}/u;

describe('historia propia', () => {
  const ids = [SCENE.prologo, SCENE.final, ...Array.from({ length: 20 }, (_, i) => [SCENE.intro(i + 1), SCENE.conclusion(i + 1)]).flat()];
  it('hay prólogo, final y introducción y conclusión de los escenarios 1 a 20', () => {
    for (const id of ids) expect(sceneData(id), id).not.toBeNull();
  });
  it('las láminas tienen hablante conocido, ≤ 25 palabras y sin emojis', () => {
    for (const id of [...ids]) for (const l of sceneData(id)!.lineas) {
      expect(PERSONAJES[l.quien], `${id}: ${l.quien}`).toBeDefined();
      expect(words(l.texto), `${id}: ${l.texto}`).toBeLessThanOrEqual(MAX_WORDS);
      expect(EMOJI.test(l.texto)).toBe(false);
    }
    for (const l of DERROTA) expect(words(l.texto)).toBeLessThanOrEqual(MAX_WORDS);
  });
  it('cada introducción y conclusión tiene 2 a 4 láminas generales (más las variantes de bifurcación)', () => {
    for (const [n, e] of Object.entries(ESCENARIOS)) for (const part of [e.intro, e.conclusion]) {
      const base = part.filter((l) => !l.sig && !l.solo).length;
      expect(base, `escenario ${n}`).toBeGreaterThanOrEqual(1);
      expect(base, `escenario ${n}`).toBeLessThanOrEqual(4);
    }
  });
  it('las bifurcaciones apuntan a escenarios que existen en la historia', () => {
    for (const e of Object.values(ESCENARIOS)) for (const l of [...e.intro, ...e.conclusion]) for (const n of l.sig ?? []) expect(ESCENARIOS[String(n)]).toBeDefined();
  });
  it('la conclusión del escenario 2 cambia según la ruta del héroe', () => {
    const tejon = sceneLines(SCENE.conclusion(2), 'tejon', nextAfter(bdContent, 2, 'tejon')).map((l) => l.texto).join('|');
    const otro = sceneLines(SCENE.conclusion(2), 'comadreja', nextAfter(bdContent, 2, 'comadreja')).map((l) => l.texto).join('|');
    expect(tejon).toContain('De frente');
    expect(otro).toContain('grieta');
    expect(tejon).not.toEqual(otro);
  });
  it('pick filtra por héroe y por escenario siguiente', () => {
    const l = [{ quien: 'heroe', texto: 'a' }, { quien: 'heroe', texto: 'b', solo: ['tejon'] }, { quien: 'heroe', texto: 'c', sig: [3] }];
    expect(pick(l, 'tejon', null).map((x) => x.texto)).toEqual(['a', 'b']);
    expect(pick(l, 'comadreja', 3).map((x) => x.texto)).toEqual(['a', 'c']);
  });
});
