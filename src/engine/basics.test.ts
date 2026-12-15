import { describe, expect, it } from 'vitest';
import { distance, fromOffset, key, neighbors, toOffset } from './hex';
import { BASE_TABLE, applyModifier, columnForDie, drawModifier } from './modifiers';
import type { ModTable, Modifier } from './types';
import { describeHalf } from './describe';
import { content } from '../content';

describe('hexágonos', () => {
  it('cada casilla tiene 6 vecinas a distancia 1', () => {
    const h = { q: 2, r: 3 };
    expect(neighbors(h)).toHaveLength(6);
    for (const n of neighbors(h)) expect(distance(h, n)).toBe(1);
  });

  it('convierte filas desplazadas a axial y de vuelta', () => {
    for (let row = 0; row < 6; row++)
      for (let col = 0; col < 6; col++) expect(toOffset(fromOffset(col, row))).toEqual({ col, row });
  });

  it('en una fila impar la casilla de abajo a la derecha es vecina', () => {
    expect(distance(fromOffset(2, 1), fromOffset(3, 2))).toBe(1);
    expect(distance(fromOffset(2, 1), fromOffset(2, 2))).toBe(1);
    expect(distance(fromOffset(2, 0), fromOffset(2, 4))).toBe(4);
    expect(key({ q: 1, r: 2 })).toBe('1,2');
  });
});

describe('tabla de modificadores', () => {
  it('tiene las 18 casillas del diseño', () => {
    const count = (m: Modifier) => BASE_TABLE.filter((x) => x === m).length;
    expect(BASE_TABLE).toHaveLength(18);
    expect([count('0'), count('+1'), count('-1'), count('+2'), count('-2'), count('x2'), count('null')]).toEqual([
      6, 4, 4, 1, 1, 1, 1,
    ]);
  });

  it('aplica sumas, ×2 y Nulo sin bajar de 0', () => {
    expect(applyModifier(3, '+1')).toBe(4);
    expect(applyModifier(3, 'x2')).toBe(6);
    expect(applyModifier(3, 'null')).toBe(0);
    expect(applyModifier(1, '-2')).toBe(0);
  });

  it('el dado elige columna: 1–2, 3–4, 5–6', () => {
    expect([1, 2, 3, 4, 5, 6].map(columnForDie)).toEqual([0, 0, 1, 1, 2, 2]);
  });

  it('baja una fila por ataque y al terminar vuelve arriba', () => {
    const rng = { rng: 7 };
    const t: ModTable = { cells: [...BASE_TABLE], row: 0 };
    for (let i = 0; i < 5; i++) drawModifier(rng, t, 2, false, false);
    expect(t.row).toBe(5);
    drawModifier(rng, t, 2, false, false);
    expect(t.row).toBe(0);
    expect([...t.cells].sort()).toEqual([...BASE_TABLE].sort());
  });

  it('con ventaja usa el mejor de dos y con desventaja el peor', () => {
    const row: Modifier[] = ['null', '0', 'x2'];
    for (let seed = 1; seed < 40; seed++) {
      const adv = drawModifier({ rng: seed }, { cells: [...row, ...row], row: 0 }, 2, true, false);
      expect(adv.mods).toHaveLength(2);
      expect(adv.damage).toBe(Math.max(...adv.mods.map((m) => applyModifier(2, m))));
      const dis = drawModifier({ rng: seed }, { cells: [...row, ...row], row: 0 }, 2, false, true);
      expect(dis.damage).toBe(Math.min(...dis.mods.map((m) => applyModifier(2, m))));
      const both = drawModifier({ rng: seed }, { cells: [...row, ...row], row: 0 }, 2, true, true);
      expect(both.mods).toHaveLength(1);
    }
  });
});

describe('contenido', () => {
  it('el oso tiene 4 cartas y 8 de vida en nivel 1', () => {
    const oso = content.heroes['oso-guerrero'];
    expect(oso.cards).toHaveLength(4);
    expect(oso.hp[0]).toBe(8);
  });

  it('los textos de las cartas salen de los datos', () => {
    const antorcha = content.heroes['oso-guerrero'].cards.find((c) => c.id === 'antorcha')!;
    expect(describeHalf(antorcha.sides.A.top)).toBe('Atacar 2, alcance 3, genera fuego');
    expect(describeHalf(antorcha.sides.B.top)).toBe('Atacar 2, alcance 2; consume fuego: +1 y herida');
    const furia = content.heroes['oso-guerrero'].cards.find((c) => c.id === 'furia')!;
    expect(describeHalf(furia.sides.A.top)).toBe('Atacar 4 (perdida)');
  });

  it('Raíces del roble pone al oso contra 3 arañas', () => {
    const sc = content.scenarios['raices-del-roble'];
    expect(sc.map.join('').split('a')).toHaveLength(4);
    expect(sc.map.join('').split('H')).toHaveLength(2);
  });
});
