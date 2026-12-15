// Generador pseudoaleatorio (mulberry32) con el estado guardado en la partida,
// así una partida guardada sigue igual al cargarla y los tests son reproducibles.

export type RngHolder = { rng: number };

export function nextRandom(s: RngHolder): number {
  s.rng = (s.rng + 0x6d2b79f5) | 0;
  let t = s.rng;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export const rollD6 = (s: RngHolder): number => 1 + Math.floor(nextRandom(s) * 6);

export const randomInt = (s: RngHolder, n: number): number => Math.floor(nextRandom(s) * n);

export function shuffle<T>(s: RngHolder, list: T[]): T[] {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = randomInt(s, i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
