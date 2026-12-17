// Íconos pixel propios (public/bd/iconos/*.svg, generados por gen/iconos.py). Reemplazan a todos los emojis.
import type { BdCondition, BdElement } from '../types';
import { ASSET } from './assets';

export const iconUrl = (name: string) => ASSET(`iconos/${name}.svg`);
export const ico = (name: string, cls = '') => `<img class="ic ${cls}" src="${iconUrl(name)}" alt="" draggable="false">`;
/** Ícono dentro de un SVG (mapa). */
export const svgIco = (name: string, x: number, y: number, size = 12) =>
  `<image href="${iconUrl(name)}" x="${x}" y="${y}" width="${size}" height="${size}" class="noev" style="image-rendering:pixelated"/>`;

export const COND_ICO: Record<BdCondition, string> = {
  wound: 'herida', poison: 'veneno', immobilize: 'inmovilizar', disarm: 'desarmar', muddle: 'aturdir', strengthen: 'fortalecido', invisible: 'invisible',
};
export const EL_ICO: Record<BdElement, string> = { fire: 'fuego', ice: 'hielo', air: 'aire', earth: 'tierra', light: 'luz', dark: 'oscuridad' };
export const condIco = (c: BdCondition) => ico(COND_ICO[c]);
export const elIco = (e: BdElement) => ico(EL_ICO[e]);

/** Emoji o símbolo → nombre de ícono. */
const MAP: [string, string][] = [
  ['🔥', 'fuego'], ['❄', 'hielo'], ['🌬', 'aire'], ['🌿', 'tierra'], ['☀', 'luz'], ['🌑', 'oscuridad'],
  ['🩸', 'herida'], ['☠', 'veneno'], ['⛓', 'inmovilizar'], ['🚫', 'desarmar'], ['❓', 'aturdir'], ['💪', 'fortalecido'], ['👻', 'invisible'],
  ['👣', 'mover'], ['⚔', 'ataque'], ['🎯', 'alcance'], ['🛡', 'escudo'], ['✊', 'represalia'], ['💧', 'curar'], ['♾', 'persistente'],
  ['⏳', 'ronda'], ['❌', 'cruz'], ['✖', 'cruz'], ['✕', 'cruz'], ['❤', 'vida'], ['⭐', 'iniciativa'], ['🪽', 'vuelo'], ['🎲', 'dado'],
  ['☰', 'menu'], ['✔', 'ok'], ['✋', 'mano'], ['🙌', 'dos-manos'], ['👝', 'bolsillo'], ['⤵', 'descarte'], ['➜', 'flecha'], ['⇄', 'intercambio'],
  ['⚡', 'rayo'], ['🔄', 'girar'], ['🎒', 'mochila'],
];
const BY = new Map(MAP.map(([e, n]) => [e, n]));
const RE = new RegExp(`(${MAP.map(([e]) => e).join('|')})[\\uFE0F\\uFE0E]?`, 'gu');

/** Cambia los emojis del texto (no de las etiquetas ni de <text> de SVG) por íconos pixel. */
export function iconize(html: string): string {
  return html
    .split(/(<[^>]*>)/)
    .map((seg) => (seg.startsWith('<') ? seg : seg.replace(RE, (_m, e: string) => ico(BY.get(e)!))))
    .join('');
}
export const hasEmoji = (t: string) => { RE.lastIndex = 0; return RE.test(t); };
