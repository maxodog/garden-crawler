// QA · Cada enemigo del contenido necesita sprite en la pantalla (si no, `gameHtml` lanza TypeError y la partida no empieza).
import { describe, expect, it } from 'vitest';
import { bdContent } from '../src/bd/content';
import { SPRITE } from '../src/bd/ui/assets';

describe('arte de la pantalla', () => {
  // pendiente fase 3 – frontend-dev (B-1): 14 enemigos de los escenarios 6–10 no tienen sprite. Pasar a `it` al arreglarlo.
  it.fails('todos los enemigos del contenido tienen sprite', () => {
    const sin = Object.keys(bdContent.enemies).filter((id) => !SPRITE[id]);
    expect(sin).toEqual([]);
  });
});
