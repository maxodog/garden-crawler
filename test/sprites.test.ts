// QA · Cada enemigo del contenido necesita sprite en la pantalla (si no, `gameHtml` lanza TypeError y la partida no empieza).
import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { bdContent } from '../src/bd/content';
import { SPRITE } from '../src/bd/ui/assets';

describe('arte de la pantalla', () => {
  // pendiente fase 3 – frontend-dev (B-1): 14 enemigos de los escenarios 6–10 no tienen sprite. Pasar a `it` al arreglarlo.
  it.fails('todos los enemigos del contenido tienen sprite', () => {
    const sin = Object.keys(bdContent.enemies).filter((id) => !SPRITE[id]);
    expect(sin).toEqual([]);
  });

  // pendiente fase 3 – frontend-dev (B-1): faltan public/bd/piso6..10.png; la pantalla pide `piso${n}.png` y, al no cargar, recarga y muestra error.
  it.fails('cada escenario tiene su imagen de piso', () => {
    const sin = Object.values(bdContent.scenarios).map((s) => s.number).filter((n) => !existsSync(`public/bd/piso${n}.png`));
    expect(sin).toEqual([]);
  });
});
