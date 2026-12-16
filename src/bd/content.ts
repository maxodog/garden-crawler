import type { BdContent } from './engine';
import type { BdEnemy, BdHero, BdItem, BdScenario, ModTable } from './types';

const vals = <T>(r: Record<string, T>) => Object.values(r);
const scenarios = vals(import.meta.glob<BdScenario>('../../content/bd/escenarios/*.json', { eager: true, import: 'default' }));
const enemies = vals(import.meta.glob<BdEnemy>('../../content/bd/enemigos/*.json', { eager: true, import: 'default' }));
const heroes = vals(import.meta.glob<BdHero>('../../content/bd/heroes/*.json', { eager: true, import: 'default' }));
const items = vals(import.meta.glob<BdItem>('../../content/bd/objetos/*.json', { eager: true, import: 'default' }));
const mods = vals(
  import.meta.glob<{ base: ModTable; enemigos: Record<string, ModTable> }>('../../content/bd/modificadores.json', { eager: true, import: 'default' }),
)[0];

export const bdContent: BdContent = {
  scenarios: Object.fromEntries(scenarios.map((s) => [s.number, s])),
  enemies: Object.fromEntries(enemies.map((e) => [e.id, e])),
  heroes: Object.fromEntries(heroes.map((h) => [h.id, h])),
  baseTable: mods.base,
  enemyTable: mods.enemigos.estandar,
  enemyTables: mods.enemigos,
  items: Object.fromEntries(items.map((i) => [i.id, i])),
};
export const bdItems: Record<string, BdItem> = bdContent.items!;
