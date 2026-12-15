import type { Content, EnemyDef, HeroDef, ScenarioDef } from './engine/types';

// Carga todo el contenido de /content. Agregar un archivo JSON basta para sumarlo al juego.
const heroes = import.meta.glob<HeroDef>('../content/heroes/*.json', { eager: true, import: 'default' });
const enemies = import.meta.glob<EnemyDef>('../content/enemies/*.json', { eager: true, import: 'default' });
const scenarios = import.meta.glob<ScenarioDef>('../content/scenarios/*.json', { eager: true, import: 'default' });

const byId = <T extends { id: string }>(files: Record<string, T>): Record<string, T> =>
  Object.fromEntries(Object.values(files).map((x) => [x.id, x]));

export const content: Content = {
  heroes: byId(heroes),
  enemies: byId(enemies),
  scenarios: byId(scenarios),
};
