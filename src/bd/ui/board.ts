import { parseKey, sameHex } from '../../engine/hex';
import { COND_ICO, svgIco } from './icons';
import { targetsFor } from '../api';
import { areaOptions, controlMoveOptions, enemyShield, heroMoveOptions, heroShield, itemMoveBonus, living, splashOptions, targetsInRange } from '../engine';
import { objective } from '../api';
import { parseMap } from '../maps';
import { bdContent } from '../content';
import { key as hexKey } from '../../engine/hex';
import type { State } from '../engine';
import type { Hex } from '../../engine/types';
import { ASSET, FALLBACK_LOOK, FLOOR, HERO_SPRITE, SPRITE, obstaclesOf } from './assets';
import type { Look } from './assets';
import { ui } from './state';
import type { Pick } from './state';

// ---------- Mapa ----------

export const S = 30;
export function center(s: State, h: Hex) {
  if (s.scenario.layout === 'flat') return { x: S * 1.5 * h.q, y: S * Math.sqrt(3) * (h.r + h.q / 2) };
  return { x: S * Math.sqrt(3) * (h.q + h.r / 2), y: S * 1.5 * h.r };
}
export function corners(s: State, h: Hex, size = S - 1) {
  const { x, y } = center(s, h);
  const off = s.scenario.layout === 'flat' ? 0 : -30;
  return Array.from({ length: 6 }, (_, i) => {
    const a = ((60 * i + off) * Math.PI) / 180;
    return `${(x + size * Math.cos(a)).toFixed(1)},${(y + size * Math.sin(a)).toFixed(1)}`;
  }).join(' ');
}
export const hash = (k: string) => [...k].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);

/** Placa de presión (escenario 8): botón rojo sin pisar; al pisarla se hunde y se pone verde con un destello. */
export function plateHtml(x: number, y: number, k: string, visited: boolean) {
  const px = (c: string, rx: number, ry: number, w: number, h: number) => `<rect x="${x + rx}" y="${y + ry}" width="${w}" height="${h}" fill="${c}"/>`;
  const base = px('#1d1424', -13, -9, 26, 20) + px('#8a8f99', -11, -7, 22, 16) + px('#5e636e', -11, 5, 22, 4) + px('#b8bcc6', -11, -7, 22, 3);
  const off = px('#7a1f1c', -7, -5, 14, 9) + px('#e24b3b', -6, -6, 12, 8) + px('#ff9a8a', -5, -5, 6, 2);
  const on = px('#1f5a2a', -7, -2, 14, 6) + px('#67d16b', -6, -3, 12, 5) + px('#c9ffcb', -4, -3, 5, 2) + px('#67d16b', -2, -12, 4, 3) + px('#67d16b', -2, 12, 4, 3);
  return `<g class="plate noev ${visited ? 'visited' : ''}" data-plate="${k}" style="shape-rendering:crispEdges">${base}<g class="off">${off}</g><g class="on">${on}</g></g>`;
}

type BellState = NonNullable<NonNullable<State['rules']>['bell']>;
/** Campana del escenario 15: obstáculo atacable (dorada, con contador de golpes y luego de rondas por sobrevivir). */
export function bellHtml(x: number, y: number, k: string, b: BellState, round: number, target: boolean) {
  const px = (c: string, rx: number, ry: number, w: number, h: number) => `<rect x="${x + rx}" y="${y + ry}" width="${w}" height="${h}" fill="${c}"/>`;
  const art =
    px('#1d1424', -14, 12, 28, 6) + px('#6b4a2b', -12, 13, 24, 4) +
    px('#1d1424', -2, -19, 4, 5) + px('#1d1424', -11, -15, 22, 28) +
    px('#e8b83a', -9, -13, 18, 24) + px('#ffe48a', -7, -11, 5, 18) + px('#b9851c', 4, -9, 4, 20) +
    px('#1d1424', -14, 8, 28, 6) + px('#e8b83a', -12, 9, 24, 4) + px('#b9851c', -12, 12, 24, 1) +
    px('#1d1424', -3, 13, 6, 5) + px('#b9851c', -2, 14, 4, 3);
  const ringing = b.hits >= b.need;
  const left = ringing && b.hitRound !== undefined ? Math.max(0, b.hitRound + b.survive - round + 1) : 0;
  const badge = ringing ? `${left}` : `${b.hits}/${b.need}`;
  return `<g class="fig bell ${target ? 'target' : ''} ${ringing ? 'ringing' : ''}" data-fig="bell" data-bell="${k}" style="shape-rendering:crispEdges">
    <circle cx="${x}" cy="${y}" r="${S - 4}" class="ring"/><g class="bell-art noev">${art}</g>
    <g class="noev"><rect x="${x + 6}" y="${y - 24}" width="${ringing ? 20 : 26}" height="12" rx="2" class="bell-badge"/><text x="${x + (ringing ? 16 : 19)}" y="${y - 15}" class="bell-n">${ringing ? '⏳' : ''}${badge}</text></g></g>`;
}

export function sprite(file: string, frames: number, x: number, y: number, size: number, dur = 1, px = 64) {
  const vals = Array.from({ length: frames }, (_, i) => -i * px).join(';');
  // La tira ancha hace que la caja de la figura sea más ancha que la casilla; un punto invisible a la izquierda
  // la vuelve simétrica, para que su centro sea el de la casilla (lo usan el cursor y las pruebas).
  const pad = `<rect x="${x + size / 2 - size * frames}" y="${y}" width="1" height="1" fill="none" class="noev"/>`;
  return `${pad}<svg class="idle" x="${x - size / 2}" y="${y - size / 2}" width="${size}" height="${size}" viewBox="0 0 ${px} ${px}">
    <image href="${ASSET(file)}" width="${px * frames}" height="${px}" style="image-rendering:pixelated">
    <animate attributeName="x" values="${vals}" dur="${dur}s" calcMode="discrete" repeatCount="indefinite"/></image></svg>`;
}

export const lookOf = (s: State, defId: string): Look => (defId === 'hero' ? HERO_SPRITE[s.defs.hero.id] ?? HERO_SPRITE.tejon : SPRITE[defId] ?? FALLBACK_LOOK);
export const figSize = (s: State, defId: string) => (defId === 'hero' ? lookOf(s, 'hero').size ?? 52 : s.defs.enemies[defId]?.boss ? 54 : 44);

export function mapHtml(s: State, hl: { moves: Set<string>; targets: Set<string>; area?: string[] }) {
  const keys = Object.keys(s.tiles);
  const pts = keys.map((k) => center(s, parseKey(k)));
  const minX = Math.min(...pts.map((p) => p.x)) - S, maxX = Math.max(...pts.map((p) => p.x)) + S;
  const minY = Math.min(...pts.map((p) => p.y)) - S, maxY = Math.max(...pts.map((p) => p.y)) + S;
  const floor = `piso${FLOOR[s.scenario.number] ?? (s.scenario.number >= 1 && s.scenario.number <= 5 ? s.scenario.number : 1)}.png`;
  const obs = obstaclesOf(s.scenario.number);
  const bell = s.rules?.bell;
  const plates = new Set((s.rules?.goal === 'killAllAt' ? [] : s.rules?.plates ?? []).map((p) => p.key));
  const visited = new Set(s.rules?.visited ?? []);
  let out = `<defs><pattern id="fl" patternUnits="userSpaceOnUse" width="32" height="32"><image href="${ASSET(floor)}" width="32" height="32" style="image-rendering:pixelated"/></pattern></defs>`;
  for (const k of keys) {
    const t = s.tiles[k];
    const h = parseKey(k);
    const c = center(s, h);
    const cls = ['tile', t.kind, hl.moves.has(k) ? 'move' : '', hl.area?.includes(k) ? 'area' : ''].join(' ');
    out += `<polygon points="${corners(s, h)}" class="${cls}" data-hex="${k}" fill="url(#fl)"/>`;
    if (bell && bell.key === k) out += bellHtml(c.x, c.y, k, bell, s.round, hl.targets.has('bell'));
    else if (t.kind === 'obstacle') out += `<image href="${ASSET(obs[hash(k) % obs.length])}" x="${c.x - 22}" y="${c.y - 22}" width="44" height="44" class="noev" style="image-rendering:pixelated"/>`;
    if (plates.has(k)) out += plateHtml(c.x, c.y, k, visited.has(k));
    if (t.kind === 'hazard') {
      const cond = t.hazard?.conditions?.[0];
      const img = 't/' + (cond === 'poison' ? 'veneno.png' : cond === 'wound' ? 'herida.png' : cond === 'muddle' ? 'aturdir.png' : 'trampa.png');
      out += `<image href="${ASSET(img)}" x="${c.x - 18}" y="${c.y - 18}" width="36" height="36" class="noev" style="image-rendering:pixelated"/>`;
      out += `<text x="${c.x + 6}" y="${c.y + 20}" class="hz noev">${t.hazard?.damage ?? 1}</text>${cond ? svgIco(COND_ICO[cond], c.x + 9, c.y + 9, 12) : ''}`;
    }
  }
  const goal = objective(s);
  if (goal.kind === 'killAllAt' && s.tiles[goal.tile]) {
    const c = center(s, parseKey(goal.tile));
    out += `<g class="goal-pt noev ${goal.onTile ? 'on' : ''} ${goal.enemiesLeft === 0 && !goal.met ? 'ready' : ''}" data-goal="${goal.tile}"><polygon points="${corners(s, parseKey(goal.tile), S - 4)}" class="goal-mark"/><text x="${c.x}" y="${c.y + 3}" class="goal-lbl">${goal.ch}</text></g>`;
  }
  (s.rules?.spawn?.points ?? []).forEach((k, i) => {
    const c = center(s, parseKey(k));
    out += `<g class="spawn-pt noev" data-spawn="${k}"><polygon points="${corners(s, parseKey(k), S - 5)}" class="spawn-mark"/><text x="${c.x}" y="${c.y + 3}" class="spawn-lbl">${'ABCDEF'[i] ?? i + 1}</text></g>`;
  });
  // Casillas con letra que el mapa nombra en el objetivo o en los avisos (A, B…): se rotulan todas, aunque ninguna regla las dibuje aún.
  const drawn = new Set<string>([goal.kind === 'killAllAt' ? goal.tile : '', ...(s.rules?.spawn?.points ?? []), ...(s.rules?.plates ?? []).map((p) => p.key), bell?.key ?? '']);
  const dead = new Set((s.rules?.spawnAt?.spawns ?? []).map((x) => x.point));
  for (const [ch, h] of Object.entries(parseMap(bdContent.scenarios[s.scenario.number]).marks)) {
    const k = hexKey(h);
    if (drawn.has(k) || !s.tiles[k]) continue;
    const c = center(s, h);
    out += `<g class="spawn-pt mark-pt noev ${dead.has(k) ? 'dead' : 'plain'}" data-mark="${k}"><polygon points="${corners(s, h, S - 5)}" class="spawn-mark"/><text x="${c.x}" y="${c.y + 3}" class="spawn-lbl">${ch}</text></g>`;
  }
  if (hl.moves.size || hl.area) for (const k of hl.moves) {
    const c = center(s, parseKey(k));
    out += `<circle cx="${c.x}" cy="${c.y}" r="5" class="dot noev"/>`;
  }
  const figs = [...living(s), ...(s.hero.hp > 0 ? [s.hero] : [])];
  for (const f of figs) {
    const c = center(s, f.pos);
    const isHero = f.kind === 'hero';
    const sp = lookOf(s, f.id === 'hero' ? 'hero' : f.defId);
    const active = s.current?.figureId === f.id;
    const tgt = hl.targets.has(f.id);
    const chosen = ui.pick?.choices[ui.pick.index]?.targets?.includes(f.id);
    out += `<g class="fig ${isHero ? 'hero' : 'enemy'} ${active ? 'active' : ''} ${tgt ? 'target' : ''} ${chosen ? 'sel' : ''}" data-fig="${f.id}">
      <circle cx="${c.x}" cy="${c.y}" r="${S - 4}" class="ring"/>
      ${sprite(sp.file, sp.frames, c.x, c.y - 2, figSize(s, f.id === 'hero' ? 'hero' : f.defId), isHero ? sp.dur ?? 1 : 0.7, sp.px)}`;
    if (!isHero) out += `<text x="${c.x - 19}" y="${c.y - 13}" class="num">${f.n}</text>`;
    const sh = isHero ? heroShield(s) : enemyShield(s, f);
    if (sh) out += svgIco('escudo', c.x + 6, c.y - 22, 12) + `<text x="${c.x + 19}" y="${c.y - 12}" class="sh">${sh}</text>`;
    f.conditions.forEach((x, i) => (out += svgIco(COND_ICO[x.c], c.x - 18 + i * 12, c.y + 22, 12)));
    out += '</g>';
  }
  return `<svg class="map" viewBox="${minX} ${minY} ${maxX - minX} ${maxY - minY}">${out}</svg>`;
}

// ---------- Juego ----------

export function heroTurnInput(s: State) {
  return s.phase === 'turns' && s.current?.figureId === 'hero' && !s.damage.length;
}

export function itemHighlights(s: State) {
  const empty = { moves: new Set<string>(), targets: new Set<string>() };
  const u = ui.itemUse;
  const d = u && s.defs.items?.[u.id];
  if (!u || !d || Array.isArray(d.effects) || !('control' in d.effects)) return empty;
  const ctl = d.effects.control;
  const mv = ctl.effects.find((e) => e.type === 'move');
  if (!u.target) return { moves: new Set<string>(), targets: new Set(targetsInRange(s, ctl.range).map((f) => f.id)) };
  return { moves: controlMoveOptions(s, u.target, mv?.type === 'move' ? mv.value : 0), targets: new Set([u.target]) };
}

/** Objetos elegidos para el efecto en curso (antes de elegir: respuestas de la pregunta previa). */
export const itemsNow = (p: Pick, i = p.index): string[] => p.pre?.[i] ?? p.choices[i]?.items ?? [];
/** Movimiento de un efecto de mover con los objetos que sumen (aceite de engranes). */
export const moveValue = (s: State, p: Pick, e: { value: number }, i = p.index) => e.value + itemMoveBonus(s, p.pre?.[i] ?? []);
/** ¿La pantalla espera una respuesta de objetos (o de polvo) antes de elegir casillas o blancos? */
export const pickBusy = (p: Pick) => p.hasteAsk !== undefined || p.itemAt !== undefined || p.splashAt !== undefined;

export function highlights(s: State) {
  const empty = { moves: new Set<string>(), targets: new Set<string>() };
  if (ui.itemUse) return itemHighlights(s);
  const p = ui.pick;
  if (!p) return empty;
  const eff = p.effects[p.index];
  const pv = previewState(s, p);
  if (p.splashAt !== undefined) {
    const c = p.choices[p.splashAt];
    const id = c?.targets?.[0];
    if (!id) return empty;
    const o = splashOptions(pv, id);
    const sel = c.area;
    return {
      moves: new Set(o.flatMap((x) => x.hexes)),
      targets: new Set([id, ...(sel !== undefined ? o[sel]?.targets ?? [] : [])]),
      area: sel !== undefined ? o[sel]?.hexes : undefined,
    };
  }
  if (p.hasteAsk) return empty;
  if (eff?.type === 'move') return { moves: heroMoveOptions(pv, moveValue(s, p, eff), !!eff.jump), targets: new Set<string>() };
  if (eff?.type === 'attack' && !eff.area && !eff.targetMovedThrough && !eff.allAdjacent)
    return { moves: new Set<string>(), targets: new Set(targetsFor(pv, eff, itemsNow(p))) };
  if (eff?.type === 'condition' && eff.target === 'enemyInRange')
    return { moves: new Set<string>(), targets: new Set(targetsInRange(pv, eff.range ?? 1).map((f) => f.id)) };
  if (eff?.type === 'control') {
    const id = p.choices[p.index]?.targets?.[0];
    if (!id) return { moves: new Set<string>(), targets: new Set(targetsInRange(pv, eff.range).map((f) => f.id)) };
    return { moves: controlMoveOptions(pv, id, eff.move), targets: new Set([id]) };
  }
  if (eff?.type === 'attack' && eff.area) {
    const sel = p.choices[p.index]?.area;
    const o = areaOptions(pv, eff.area);
    return { moves: new Set<string>(), targets: new Set(sel !== undefined ? o[sel]?.targets ?? [] : []), area: sel !== undefined ? o[sel]?.hexes : undefined };
  }
  return empty;
}

export function previewState(s: State, p: Pick): State {
  if (sameHex(p.preview, s.hero.pos)) return s;
  return { ...s, hero: { ...s.hero, pos: p.preview } };
}
