// Historia propia (palabras propias): datos de content/bd/historia/ y selección de láminas. Sin DOM.
export type Line = { quien: string; texto: string; /** Solo si el escenario que sigue es uno de estos. */ sig?: number[]; /** Solo para estos héroes. */ solo?: string[] };
export type Retrato = { icono?: string; sprite?: string; px?: number; heroe?: boolean };
export type Persona = { nombre: string; retrato: Retrato; color: string };
type SceneFile = { id: string; titulo?: string; lineas: Line[] };
type Esc = { titulo: string; intro: Line[]; conclusion: Line[] };

const one = <T>(g: Record<string, T>): T => Object.values(g)[0];
export const PERSONAJES = one(import.meta.glob<{ personajes: Record<string, Persona> }>('../../../content/bd/historia/personajes.json', { eager: true, import: 'default' })).personajes;
export const ESCENARIOS = one(import.meta.glob<{ escenarios: Record<string, Esc> }>('../../../content/bd/historia/escenarios.json', { eager: true, import: 'default' })).escenarios;
const PROLOGO = one(import.meta.glob<SceneFile>('../../../content/bd/historia/prologo.json', { eager: true, import: 'default' }));
const FINAL = one(import.meta.glob<SceneFile>('../../../content/bd/historia/final.json', { eager: true, import: 'default' }));
export const DERROTA = one(import.meta.glob<SceneFile>('../../../content/bd/historia/derrota.json', { eager: true, import: 'default' })).lineas;

export const SCENE = { prologo: 'prologo', intro: (n: number) => `i${n}`, conclusion: (n: number) => `c${n}`, final: 'final' } as const;
export const MAX_WORDS = 25;

/** Láminas que se ven: las generales y las que piden héroe o escenario siguiente concretos. */
export function pick(lines: Line[], hero: string, next: number | null): Line[] {
  return lines.filter((l) => (!l.solo || l.solo.includes(hero)) && (!l.sig || (next !== null && l.sig.includes(next))));
}

export function sceneData(id: string): { titulo: string; lineas: Line[] } | null {
  if (id === SCENE.prologo) return { titulo: PROLOGO.titulo ?? '', lineas: PROLOGO.lineas };
  if (id === SCENE.final) return { titulo: FINAL.titulo ?? '', lineas: FINAL.lineas };
  const m = /^([ic])(\d+)$/.exec(id);
  const e = m && ESCENARIOS[m[2]];
  if (!e) return null;
  return { titulo: m![1] === 'i' ? `${m![2]}. ${e.titulo}` : e.titulo, lineas: m![1] === 'i' ? e.intro : e.conclusion };
}
export const sceneLines = (id: string, hero: string, next: number | null): Line[] => pick(sceneData(id)?.lineas ?? [], hero, next);
/** Nombre provisional de escenarios que aún no existen en el contenido. */
export const storyTitle = (n: number): string | undefined => ESCENARIOS[String(n)]?.titulo;
export const defeatQuip = (n: number): string => DERROTA[n % DERROTA.length].texto;
