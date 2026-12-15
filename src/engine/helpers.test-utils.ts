import type { Content, EnemyDef, GameState, Modifier, ScenarioDef } from './types';
import { content as realContent } from '../content';
import { createGame } from './game';

/** Araña de prueba con las 3 columnas iguales para que el dado no importe. */
export const testEnemy = (effects: EnemyDef['actions'][number]['effects'], initiative = 50, hp = 4): EnemyDef => ({
  id: 'bicho',
  name: 'Bicho',
  hp,
  actions: [0, 1, 2].map(() => ({ initiative, effects })),
});

/** En el mapa, 'a' pone al enemigo normal y 'b' al mismo enemigo en versión élite. */
export function makeGame(map: string[], enemy: EnemyDef = testEnemy([{ type: 'attack', value: 2 }]), seed = 1): GameState {
  const scenario: ScenarioDef = {
    id: 'prueba',
    number: 0,
    name: 'Prueba',
    level: 1,
    goal: 'Probar',
    map,
    enemies: { a: enemy.id, b: enemy.id },
    elites: ['b'],
  };
  const c: Content = {
    heroes: realContent.heroes,
    enemies: { [enemy.id]: enemy },
    scenarios: { prueba: scenario },
  };
  const s = createGame(c, 'prueba', 'oso-guerrero', seed);
  fixTables(s, '0');
  return s;
}

/** Deja las tablas de modificadores con un solo valor para que el daño sea predecible. */
export function fixTables(s: GameState, m: Modifier, who: ('hero' | 'enemy')[] = ['hero', 'enemy']): void {
  for (const w of who) s.mods[w] = { cells: Array<Modifier>(18).fill(m), row: 0 };
}
