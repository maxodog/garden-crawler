import type { Figure, GameState, Hex } from '../engine';
import { parseKey } from '../engine';

const SIZE = 30;
const SQRT3 = Math.sqrt(3);

export const hexCenter = (h: Hex) => ({ x: SIZE * SQRT3 * (h.q + h.r / 2), y: SIZE * 1.5 * h.r });

function corners(h: Hex, size = SIZE - 1): string {
  const { x, y } = hexCenter(h);
  return Array.from({ length: 6 }, (_, i) => {
    const a = (Math.PI / 180) * (60 * i - 30);
    return `${(x + size * Math.cos(a)).toFixed(1)},${(y + size * Math.sin(a)).toFixed(1)}`;
  }).join(' ');
}

const COND_ICONS: Record<string, string> = {
  wound: '🩸',
  poison: '☠️',
  immobilize: '⛓️',
  disarm: '🚫',
  stun: '💫',
  strengthen: '💪',
};

export type MapHighlights = {
  moves?: Set<string>;
  targets?: Set<string>;
  selectedTargets?: Set<string>;
  activeId?: string | null;
};

function figureSvg(f: Figure, hl: MapHighlights): string {
  const { x, y } = hexCenter(f.pos);
  const hero = f.kind === 'hero';
  const isTarget = hl.targets?.has(f.id);
  const selected = hl.selectedTargets?.has(f.id);
  const active = hl.activeId === f.id;
  const num = hero ? '' : f.id.split('-').pop();
  const hpW = 34;
  const hpFrac = Math.max(0, f.hp / f.maxHp);
  const conds = f.conditions.map((c) => COND_ICONS[c.c] ?? '').join('');
  const shield = f.shield + f.roundShield;
  return `<g class="fig ${hero ? 'hero' : 'enemy'}${isTarget ? ' target' : ''}${selected ? ' selected' : ''}${active ? ' active' : ''}" data-fig="${f.id}">
    <circle cx="${x}" cy="${y}" r="20" class="token"/>
    <text x="${x}" y="${y + 7}" class="emoji">${hero ? '🐻' : '🕷️'}</text>
    ${num ? `<text x="${x + 15}" y="${y - 11}" class="num">${num}</text>` : ''}
    <rect x="${x - hpW / 2}" y="${y + 18}" width="${hpW}" height="5" rx="2" class="hpbg"/>
    <rect x="${x - hpW / 2}" y="${y + 18}" width="${hpW * hpFrac}" height="5" rx="2" class="hp"/>
    ${conds ? `<text x="${x - 20}" y="${y - 12}" class="conds">${conds}</text>` : ''}
    ${shield ? `<text x="${x + 13}" y="${y + 12}" class="shield">🛡${shield}</text>` : ''}
  </g>`;
}

export function renderMap(s: GameState, hl: MapHighlights): string {
  const keys = Object.keys(s.tiles);
  const pts = keys.map((k) => hexCenter(parseKey(k)));
  const minX = Math.min(...pts.map((p) => p.x)) - SIZE;
  const maxX = Math.max(...pts.map((p) => p.x)) + SIZE;
  const minY = Math.min(...pts.map((p) => p.y)) - SIZE;
  const maxY = Math.max(...pts.map((p) => p.y)) + SIZE;
  const tiles = keys
    .map((k) => {
      const h = parseKey(k);
      const t = s.tiles[k];
      const mv = hl.moves?.has(k) ? ' move' : '';
      const { x, y } = hexCenter(h);
      const deco = t === 'obstacle' ? `<text x="${x}" y="${y + 8}" class="deco">🪵</text>` : t === 'difficult' ? `<text x="${x}" y="${y + 7}" class="deco">🍂</text>` : '';
      return `<polygon points="${corners(h)}" class="tile ${t}${mv}" data-hex="${k}"/>${deco}`;
    })
    .join('');
  const figs = [...s.enemies.filter((e) => e.hp > 0), ...(s.hero.hp > 0 ? [s.hero] : [])].map((f) => figureSvg(f, hl)).join('');
  return `<svg viewBox="${minX} ${minY} ${maxX - minX} ${maxY - minY}" class="map" xmlns="http://www.w3.org/2000/svg">${tiles}${figs}</svg>`;
}
