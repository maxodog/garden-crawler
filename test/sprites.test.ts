// QA · Cada enemigo del contenido necesita sprite en la pantalla (si no, `gameHtml` lanza TypeError y la partida no empieza).
import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { bdContent } from '../src/bd/content';
import { SPRITE } from '../src/bd/ui/assets';

describe('arte de la pantalla', () => {
  // B-1 resuelto: los enemigos nuevos usan variantes de color (gen/recolor.py).
  it('todos los enemigos del contenido tienen sprite', () => {
    const sin = Object.keys(bdContent.enemies).filter((id) => !SPRITE[id]);
    expect(sin).toEqual([]);
  });

  // B-1 resuelto: los escenarios sin piso propio reutilizan uno existente (FLOOR en board.ts, respaldo piso1).
  it('el piso de respaldo existe', () => {
    for (const n of [1, 2, 3, 4, 5]) expect(existsSync(`public/bd/piso${n}.png`), `piso${n}`).toBe(true);
  });
});
