
export const ASSET = (f: string) => new URL(`../bd/${f}`, location.href).href;

// Héroes con sprites propios de Max: cuadros de 128 px; reposo 4, corre 6, ataque 6.
// Si el ataque trae flechas o rayos, va en un cuadro del doble (atk2) para que no se corten.
export const ownLook = (name: string, atk2 = false): Look => ({
  file: `heroe-${name}.png`,
  frames: 4,
  px: 128,
  run: { file: `heroe-${name}-corre.png`, frames: 6, px: 128 },
  atk: { file: `heroe-${name}-ataque.png`, frames: 6, px: 128 },
  atkScale: atk2 ? 2 : 1,
  size: 60,
  dur: 0.8,
});
export const tejonLook = ownLook('tejon');
export const HERO_SPRITE: Record<string, Look> = { tejon: tejonLook, comadreja: ownLook('ardilla', true) };
export const ROUTE: Record<string, string> = { tejon: '1 → 2 → 4 → 5', comadreja: '1 → 2 → 3 → 5' };

export type Strip = { file: string; frames: number; px?: number };
export type Look = Strip & { atk: Strip; die?: Strip; run?: Strip; atkScale?: number; size?: number; dur?: number };
export const bug = (name: string, idle: number, atk: number, die: number): Look => ({
  file: `bicho-${name}.png`,
  frames: idle,
  atk: { file: `bicho-${name}-ataque.png`, frames: atk },
  die: { file: `bicho-${name}-muere.png`, frames: die },
});
export const SPRITE: Record<string, Look> = {
  'hormiga-guardiana': bug('langosta', 12, 8, 14),
  'avispa-tiradora': bug('avispa', 12, 8, 12),
  'raton-de-pared': bug('cucaracha', 8, 8, 13),
  'escarabajo-tenaza': bug('escarabajo', 8, 8, 13),
  'polilla-hechicera': bug('polilla', 2, 4, 12),
  'rey-dedal': bug('rey', 2, 4, 12),
};
export const OBSTACLES: Record<number, string[]> = {
  1: ['barril.png', 'canasto.png', 'urna.png'],
  2: ['roca.png', 'manzanas.png', 'roca2.png'],
  3: ['costillas.png', 'calavera.png', 'roca2.png'],
  4: ['roca.png', 'maceta.png'],
  5: ['fruta.png', 'manzanas.png', 'canasto.png'],
};

