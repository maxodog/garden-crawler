// Progreso de la campaña: funciones puras sobre un objeto serializable (sin DOM). El guardado se lee y escribe
// con un objeto parecido a `localStorage`, así se prueba sin navegador.
import type { BdContent } from './engine';

export const PROGRESS_KEY_V1 = 'bd.progreso.v1';
export const PROGRESS_KEY_V2 = 'bd.progreso.v2';

/** Guardado v1 (el que escribe hoy la pantalla): `done` es lo superado con el tejón (formato antiguo). */
export type ProgressV1 = { done?: number[]; hero?: string; doneBy?: Record<string, number[]>; equipBy?: Record<string, string[]>; difficulty?: string };

export type ProgressV2 = {
  v: 2;
  /** Héroe elegido por última vez. */
  hero?: string;
  /** Escenarios superados por héroe. */
  doneBy: Record<string, number[]>;
  /** Objetos que llevó la última vez cada héroe. */
  equipBy: Record<string, string[]>;
  difficulty?: string;
  /** Decisiones de historia: id de la elección → opción elegida. */
  choices: Record<string, string>;
  /** Escenas de historia ya vistas. */
  scenes: string[];
  /** Si ya completó el tutorial. */
  tutorialDone: boolean;
};

export const emptyProgress = (): ProgressV2 => ({ v: 2, doneBy: {}, equipBy: {}, choices: {}, scenes: [], tutorialDone: false });

const isObj = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);
const nums = (x: unknown): number[] => (Array.isArray(x) ? [...new Set(x.filter((n): n is number => Number.isInteger(n) && n > 0))].sort((a, b) => a - b) : []);
const strs = (x: unknown): string[] => (Array.isArray(x) ? x.filter((n): n is string => typeof n === 'string') : []);

/** Convierte cualquier guardado (v1, v2, vacío o dañado) a v2 sin perder nada. */
export function migrateProgress(raw: unknown): ProgressV2 {
  const p = emptyProgress();
  if (!isObj(raw)) return p;
  if (typeof raw.hero === 'string') p.hero = raw.hero;
  if (typeof raw.difficulty === 'string') p.difficulty = raw.difficulty;
  if (isObj(raw.doneBy)) for (const [h, l] of Object.entries(raw.doneBy)) p.doneBy[h] = nums(l);
  // v1: `done` suelto = lo superado con el tejón (se une a lo que ya tuviera).
  if (raw.v !== 2 && Array.isArray(raw.done)) p.doneBy.tejon = nums([...(p.doneBy.tejon ?? []), ...nums(raw.done)]);
  if (isObj(raw.equipBy)) for (const [h, l] of Object.entries(raw.equipBy)) p.equipBy[h] = strs(l);
  if (isObj(raw.choices)) for (const [k, v] of Object.entries(raw.choices)) if (typeof v === 'string') p.choices[k] = v;
  p.scenes = strs(raw.scenes);
  p.tutorialDone = raw.tutorialDone === true;
  return p;
}

export type Store = { getItem(k: string): string | null; setItem(k: string, v: string): void };
const parse = (txt: string | null): unknown => {
  try {
    return txt ? JSON.parse(txt) : null;
  } catch {
    return null;
  }
};

/** Lee el progreso: usa el v2 si existe; si no, migra el v1 (y deja escrito el v2; el v1 queda como respaldo). */
export function loadProgress(store: Store): ProgressV2 {
  const v2 = parse(store.getItem(PROGRESS_KEY_V2));
  if (isObj(v2) && v2.v === 2) return migrateProgress(v2);
  const p = migrateProgress(parse(store.getItem(PROGRESS_KEY_V1)));
  saveProgress(store, p);
  return p;
}
export function saveProgress(store: Store, p: ProgressV2): void {
  try {
    store.setItem(PROGRESS_KEY_V2, JSON.stringify(p));
  } catch {
    /* sin almacenamiento */
  }
}

// ---------- Consultas y cambios (puros) ----------

export const doneFor = (p: ProgressV2, hero: string): number[] => p.doneBy[hero] ?? [];

/** Registra un escenario superado. */
export const markWon = (p: ProgressV2, hero: string, scenario: number): ProgressV2 => ({
  ...p,
  doneBy: { ...p.doneBy, [hero]: nums([...doneFor(p, hero), scenario]) },
});
export const markScene = (p: ProgressV2, sceneId: string): ProgressV2 => (p.scenes.includes(sceneId) ? p : { ...p, scenes: [...p.scenes, sceneId] });
export const setChoice = (p: ProgressV2, choiceId: string, option: string): ProgressV2 => ({ ...p, choices: { ...p.choices, [choiceId]: option } });

/** El escenario que sigue a `from` para ese héroe (una regla con `hero` gana a la general), o null si no existe aún. */
export function nextAfter(ct: BdContent, from: number, hero: string): number | null {
  const sc = ct.scenarios[from];
  if (!sc) return null;
  const rule = sc.next.find((n) => n.hero === hero) ?? sc.next.find((n) => !n.hero);
  return rule && ct.scenarios[rule.scenario] ? rule.scenario : null;
}

/** Ruta de la historia de un héroe desde el escenario 1 (sigue las bifurcaciones). */
export function routeFor(ct: BdContent, hero: string): number[] {
  const out: number[] = [];
  for (let n: number | null = 1; n && ct.scenarios[n] && !out.includes(n); n = nextAfter(ct, n, hero)) out.push(n);
  return out;
}

/** Escenarios que ese héroe puede jugar: los de su ruta hasta el primero sin superar (los superados se pueden repetir). */
export function unlocked(ct: BdContent, p: ProgressV2, hero: string): number[] {
  const done = doneFor(p, hero);
  const out: number[] = [];
  for (const n of routeFor(ct, hero)) {
    const req = ct.scenarios[n].requiresHero;
    if (req && req !== hero) continue;
    out.push(n);
    if (!done.includes(n)) break;
  }
  return out;
}

/** El próximo escenario sin superar en la ruta del héroe, o null si ya terminó todo lo que existe. */
export const nextScenario = (ct: BdContent, p: ProgressV2, hero: string): number | null =>
  unlocked(ct, p, hero).find((n) => !doneFor(p, hero).includes(n)) ?? null;

/** Escenarios de la lista de etapas: todos menos el de práctica (escenario 0), que solo abre el tutorial. */
export const stageScenarios = (ct: BdContent) =>
  Object.values(ct.scenarios)
    .filter((s) => !s.tutorial)
    .sort((a, b) => a.number - b.number);
