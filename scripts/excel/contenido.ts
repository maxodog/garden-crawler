// Lee y escribe los JSON de /content desde los scripts de Node.
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { EnemyDef, ScenarioDef } from '../../src/engine/types';

const CONTENT = join(import.meta.dirname, '..', '..', 'content');

const leerCarpeta = <T>(carpeta: string): { archivo: string; datos: T }[] =>
  readdirSync(join(CONTENT, carpeta))
    .filter((f) => f.endsWith('.json'))
    .sort()
    .map((f) => ({ archivo: join(CONTENT, carpeta, f), datos: JSON.parse(readFileSync(join(CONTENT, carpeta, f), 'utf8')) as T }));

export function leerContenido(): { enemigos: Record<string, EnemyDef>; escenarios: ScenarioDef[]; archivosEscenario: Record<string, string> } {
  const enemigos = Object.fromEntries(leerCarpeta<EnemyDef>('enemies').map(({ datos }) => [datos.id, datos]));
  const sc = leerCarpeta<ScenarioDef>('scenarios');
  return {
    enemigos,
    escenarios: sc.map((x) => x.datos).sort((a, b) => a.number - b.number),
    archivosEscenario: Object.fromEntries(sc.map((x) => [x.datos.id, x.archivo])),
  };
}

/** JSON en una línea con espacios: { "a": 1, "b": [{ "c": 2 }] }. */
function enLinea(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(enLinea).join(', ')}]`;
  if (v && typeof v === 'object') return `{ ${Object.entries(v).map(([k, x]) => `${JSON.stringify(k)}: ${enLinea(x)}`).join(', ')} }`;
  return JSON.stringify(v);
}

/** Escribe con el mismo estilo que los archivos hechos a mano: cada acción y cada fila del mapa en una línea. */
export function aJson(datos: EnemyDef | ScenarioDef): string {
  const campos = Object.entries(datos).map(([k, v]) => {
    const valor =
      (k === 'actions' || k === 'map') && Array.isArray(v) ? `[\n${v.map((x) => `    ${enLinea(x)}`).join(',\n')}\n  ]`
      : k === 'enemies' ? JSON.stringify(v, null, 2).replace(/\n/g, '\n  ')
      : enLinea(v);
    return `  ${JSON.stringify(k)}: ${valor}`;
  });
  return `{\n${campos.join(',\n')}\n}\n`;
}

export function escribirEnemigo(e: EnemyDef): void {
  writeFileSync(join(CONTENT, 'enemies', `${e.id}.json`), aJson(e));
}

export function escribirEscenario(archivo: string, sc: ScenarioDef): void {
  writeFileSync(archivo, aJson(sc));
}
