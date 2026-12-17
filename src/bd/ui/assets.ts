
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
  file: `t/bicho-${name}.png`,
  frames: idle,
  px: 40,
  atk: { file: `t/bicho-${name}-ataque.png`, frames: atk, px: 40 },
  die: { file: `t/bicho-${name}-muere.png`, frames: die, px: 40 },
});
export const SPRITE: Record<string, Look> = {
  // Arte de Max (17-dic): hojas propias recortadas por gen/rata.py.
  'mariposa-acida': { ...bug('mariposa-acida', 6, 6, 12), px: 40, atk: { file: 't/bicho-mariposa-acida-ataque.png', frames: 6, px: 40 }, die: { file: 't/bicho-mariposa-acida-muere.png', frames: 12, px: 40 } },
  'ciempies-ponzonoso': { ...bug('ciempies', 6, 6, 12), px: 60, atk: { file: 't/bicho-ciempies-ataque.png', frames: 6, px: 60 }, die: { file: 't/bicho-ciempies-muere.png', frames: 12, px: 60 } },
  'sapo-lugubre': { ...bug('sapo', 6, 6, 12), px: 60, atk: { file: 't/bicho-sapo-ataque.png', frames: 6, px: 60 }, die: { file: 't/bicho-sapo-muere.png', frames: 12, px: 60 } },
  'escarabajo-cornudo': { ...bug('cornudo', 6, 6, 12), px: 60, atk: { file: 't/bicho-cornudo-ataque.png', frames: 6, px: 60 }, die: { file: 't/bicho-cornudo-muere.png', frames: 12, px: 60 } },
  'peluche-andrajoso': { ...bug('peluche', 6, 6, 12), px: 60, atk: { file: 't/bicho-peluche-ataque.png', frames: 6, px: 60 }, die: { file: 't/bicho-peluche-muere.png', frames: 12, px: 60 } },
  'trasgo-de-barro': { ...bug('trasgo-barro', 6, 6, 12), px: 60, atk: { file: 't/bicho-trasgo-barro-ataque.png', frames: 6, px: 60 }, die: { file: 't/bicho-trasgo-barro-muere.png', frames: 12, px: 60 } },
  'trasgo-de-brasa': { ...bug('trasgo-brasa', 6, 6, 12), px: 60, atk: { file: 't/bicho-trasgo-brasa-ataque.png', frames: 6, px: 60 }, die: { file: 't/bicho-trasgo-brasa-muere.png', frames: 12, px: 60 } },
  'rata-de-desague': { ...bug('rata-desague', 6, 6, 12), px: 40, atk: { file: 't/bicho-rata-desague-ataque.png', frames: 6, px: 40 }, die: { file: 't/bicho-rata-desague-muere.png', frames: 12, px: 40 } },
  'rata-mosquera': { ...bug('rata-mosquera', 6, 6, 12), px: 60, atk: { file: 't/bicho-rata-mosquera-ataque.png', frames: 6, px: 60 }, die: { file: 't/bicho-rata-mosquera-muere.png', frames: 12, px: 60 } },
  'hormiga-guardiana': bug('langosta', 12, 8, 14),
  'avispa-tiradora': bug('avispa', 12, 8, 12),
  'raton-de-pared': bug('cucaracha', 8, 8, 13),
  'escarabajo-tenaza': bug('escarabajo', 8, 8, 13),
  'polilla-hechicera': bug('polilla', 2, 4, 12),
  'rey-dedal': bug('rey', 2, 4, 12),
  // Escenarios 6-10: variantes de color de los mismos recortes (gen/recolor.py).
  'peluche-panzon': bug('peluche-panzon', 12, 8, 14),
  'principe-jinete': bug('jinete', 12, 8, 14),
  'principe-trasgo': bug('principe', 2, 4, 12),
  'trasgo-de-escarcha': bug('trasgo-escarcha', 12, 8, 14),
  'trasgo-de-rafaga': bug('trasgo-rafaga', 12, 8, 14),
};
export const OBSTACLES: Record<number, string[]> = {
  1: ['t/barril.png', 't/canasto.png', 't/urna.png'],
  2: ['roca.png', 't/manzanas.png', 'roca2.png'],
  3: ['costillas.png', 't/calavera.png', 'roca2.png'],
  4: ['roca.png', 't/maceta.png'],
  5: ['t/fruta.png', 't/manzanas.png', 't/canasto.png'],
  6: ['t/canasto.png', 't/barril.png', 't/manzanas.png'],
  7: ['t/urna.png', 't/maceta.png', 'roca2.png'],
  8: ['roca.png', 'roca2.png', 'costillas.png'],
  9: ['roca2.png', 't/calavera.png', 'costillas.png'],
  10: ['t/calavera.png', 'roca.png', 't/urna.png'],
  11: ['t/canasto.png', 't/urna.png', 't/maceta.png'],
  12: ['t/barril.png', 'roca2.png', 'costillas.png'],
  13: ['t/manzanas.png', 't/maceta.png', 'roca.png'],
  14: ['t/urna.png', 't/calavera.png', 'roca2.png'],
  15: ['t/barril.png', 't/urna.png', 't/canasto.png'],
};
/** Escenarios 16-20 (aún sin contenido): respaldo con los obstáculos del 15. */
export const obstaclesOf = (n: number) => OBSTACLES[n] ?? (n > 10 ? OBSTACLES[11 + ((n - 11) % 5)] : undefined) ?? ['roca.png'];


/** Pisos de los escenarios 6-10 (aún sin arte propio): se reparten los cinco existentes. */
export const FLOOR: Record<number, number> = { 6: 1, 7: 3, 8: 4, 9: 2, 10: 3, 11: 11, 12: 12, 13: 13, 14: 14, 15: 15, 16: 11, 17: 12, 18: 13, 19: 14, 20: 15 };

/** Respaldo si un enemigo aún no tiene sprite propio (no debe romper la pantalla). */
export const FALLBACK_LOOK: Look = bug('cucaracha', 8, 8, 13);

/** Archivo en alta definición de un sprite del tablero (para historia y portada, que se ven grandes). */
export const HD = (file: string) => file.replace(/^t\//, '');
