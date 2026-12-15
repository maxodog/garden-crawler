import { describe, expect, it } from 'vitest';
import type { EnemyDef, ScenarioDef } from '../../src/engine/types';
import { casillasNumeradas, idDe, importar, type FilaAccion, type FilaEnemigo } from './formato';

const arana: EnemyDef = {
  id: 'arana-saltadora',
  name: 'Araña',
  hp: 3,
  actions: [10, 20, 30].map((initiative) => ({ initiative, effects: [{ type: 'attack', value: 1 }] })),
};
const escenario: ScenarioDef = {
  id: 'prueba',
  number: 1,
  name: 'Prueba',
  level: 1,
  goal: 'Probar',
  map: [' a.R ', '.d..H'],
  enemies: { a: 'arana-saltadora' },
};
const actuales = { enemigos: { [arana.id]: arana }, escenarios: [escenario] };

const filaEnemigo = (f: Partial<FilaEnemigo>): FilaEnemigo => ({
  nombre: null, vida: null, escudo: null, vidaElite: null, escudoElite: null, ataqueElite: null, moverElite: null, ...f,
});
const filaAccion = (f: Partial<FilaAccion>): FilaAccion => ({
  enemigo: null, columna: null, iniciativa: null, mover: null, salta: null, atacar: null, alcance: null,
  objetivos: null, empuja: null, perfora: null, estados: null, escudo: null, cura: null, elemento: null, ...f,
});
const tresAcciones = (nombre: string) => [1, 2, 3].map((c) => filaAccion({ enemigo: nombre, columna: c, iniciativa: c * 10, atacar: c }));

describe('planilla Excel', () => {
  it('numera solo las casillas donde puede ir un enemigo', () => {
    expect(casillasNumeradas(escenario).map((c) => [c.numero, c.col, c.fila])).toEqual([
      [1, 1, 0], [2, 2, 0], [3, 0, 1], [4, 2, 1], [5, 3, 1],
    ]);
  });

  it('nombres a id como los archivos', () => expect(idDe('Araña  Saltadora!')).toBe('arana-saltadora'));

  it('una planilla vacía no cambia nada', () => {
    const r = importar({ enemigos: [filaEnemigo({ nombre: 'Araña' })], acciones: tresAcciones('Araña').map((f) => ({ ...f, iniciativa: null })), colocaciones: [] }, actuales);
    expect(r).toEqual({ enemigos: [], escenarios: [], errores: [] });
  });

  it('arma vida, élite y acciones en español', () => {
    const r = importar(
      {
        enemigos: [filaEnemigo({ nombre: 'Araña', vida: 4, escudo: 1, vidaElite: 6, ataqueElite: 1 })],
        acciones: [
          filaAccion({ enemigo: 'araña', columna: 1, iniciativa: 20, mover: 2, salta: 'sí', atacar: 1, alcance: 3, estados: 'Veneno, herida' }),
          filaAccion({ enemigo: 'Araña', columna: 2, iniciativa: 40, escudo: 1, cura: 2, elemento: 'luz' }),
          filaAccion({ enemigo: 'Araña', columna: 3, iniciativa: 70, atacar: 3, objetivos: 2, empuja: 1, perfora: 1 }),
        ],
        colocaciones: [],
      },
      actuales,
    );
    expect(r.errores).toEqual([]);
    expect(r.enemigos[0]).toEqual({
      id: 'arana-saltadora',
      name: 'Araña',
      hp: 4,
      shield: 1,
      elite: { hp: 6, attack: 1 },
      actions: [
        { initiative: 20, effects: [{ type: 'move', value: 2, jump: true }, { type: 'attack', value: 1, range: 3, conditions: ['poison', 'wound'] }] },
        { initiative: 40, effects: [{ type: 'shield', value: 1 }, { type: 'heal', value: 2 }, { type: 'element', element: 'light' }] },
        { initiative: 70, effects: [{ type: 'attack', value: 3, targets: 2, push: 1, pierce: 1 }] },
      ],
    });
  });

  it('coloca enemigos por número de casilla y marca los élite', () => {
    const r = importar(
      {
        enemigos: [filaEnemigo({ nombre: 'Araña', vida: 3, vidaElite: 5 }), filaEnemigo({ nombre: 'Mosca', vida: 2 })],
        acciones: tresAcciones('Mosca'),
        colocaciones: [
          { escenario: 1, casilla: 3, enemigo: 'Araña', elite: 'sí' },
          { escenario: 1, casilla: 5, enemigo: 'Araña', elite: null },
          { escenario: 1, casilla: 2, enemigo: 'Mosca', elite: 'no' },
        ],
      },
      actuales,
    );
    expect(r.errores).toEqual([]);
    expect(r.enemigos.map((e) => e.id)).toEqual(['arana-saltadora', 'mosca']);
    expect(r.escenarios[0]).toMatchObject({
      map: [' .mR ', 'bd.aH'],
      enemies: { b: 'arana-saltadora', a: 'arana-saltadora', m: 'mosca' },
      elites: ['b'],
    });
  });

  it('junta todos los errores y no devuelve cambios a medias', () => {
    const r = importar(
      {
        enemigos: [filaEnemigo({ nombre: 'Mosca', vida: 'dos' })],
        acciones: [filaAccion({ enemigo: 'Mosca', columna: 1, iniciativa: 10, estados: 'dormir' })],
        colocaciones: [
          { escenario: 1, casilla: 9, enemigo: 'Araña', elite: null },
          { escenario: 1, casilla: 1, enemigo: 'Araña', elite: 'sí' },
          { escenario: 7, casilla: 1, enemigo: 'Araña', elite: null },
        ],
      },
      actuales,
    );
    expect(r.errores).toEqual([
      'Enemigos, fila 2, Vida: "dos" no es un número entero válido.',
      'Acciones, fila 2: los estados van con un ataque; llena también Atacar.',
      'Acciones de Mosca: faltan columnas (hay que llenar las 3 o ninguna).',
      'Mosca: es nuevo y le faltan sus 3 acciones en la hoja Acciones.',
      'Escenarios, fila 2: el escenario 1 no tiene la casilla 9 (van de 1 a 5).',
      'Escenarios, fila 3: Araña no tiene vida élite en la hoja Enemigos.',
      'Escenarios: no existe el escenario 7.',
    ]);
  });
});
