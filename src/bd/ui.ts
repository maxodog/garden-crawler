import { key, parseKey, sameHex } from '../engine/hex';
import type { Hex } from '../engine/types';
import { bdContent } from './content';
import { COND_ICON, COND_TEXT, ELEMENT_ICON, describeEffect, describeHalf } from './describe';
import {
  areaOptions,
  available,
  canStep,
  cardDef,
  chooseCards,
  chooseLongRest,
  controlMoveOptions,
  confirmShortRest,
  createGame,
  damageOptions,
  dismissActive,
  enemyShield,
  halfDef,
  heroAttackBonus,
  heroLongRest,
  heroMoveOptions,
  heroPlayHalf,
  heroShield,
  living,
  modLabel,
  playableHalves,
  resolveDamage,
  shortRest,
  shortRestReroll,
  skipRest,
  step,
  targetsInRange,
  type EffectChoice,
  type HalfName,
  type State,
} from './engine';
import type { BdEffect } from './types';

const ASSET = (f: string) => new URL(`../bd/${f}`, location.href).href;
const SAVE = 'bd.partida.v1';
const PROG = 'bd.progreso.v1';
const HERO_SPRITE: Record<string, { file: string; frames: number }> = {
  tejon: { file: 'heroe-tejon.png', frames: 8 },
  comadreja: { file: 'heroe-comadreja.png', frames: 8 },
};
const ROUTE: Record<string, string> = { tejon: '1 → 2 → 4 → 5', comadreja: '1 → 2 → 3 → 5' };

const SPRITE: Record<string, { file: string; frames: number }> = {
  'hormiga-guardiana': { file: 'bicho-langosta.png', frames: 12 },
  'avispa-tiradora': { file: 'bicho-avispa.png', frames: 12 },
  'raton-de-pared': { file: 'bicho-cucaracha.png', frames: 8 },
  'escarabajo-tenaza': { file: 'bicho-escarabajo.png', frames: 8 },
  'polilla-hechicera': { file: 'bicho-polilla.png', frames: 2 },
  'rey-dedal': { file: 'bicho-rey.png', frames: 2 },
};
const OBSTACLES: Record<number, string[]> = {
  1: ['barril.png', 'canasto.png', 'urna.png'],
  2: ['roca.png', 'manzanas.png', 'roca2.png'],
  3: ['costillas.png', 'calavera.png', 'roca2.png'],
  4: ['roca.png', 'maceta.png'],
  5: ['fruta.png', 'manzanas.png', 'canasto.png'],
};

/** done: lo superado con el tejón (formato antiguo); doneBy: por héroe. */
type Progress = { done: number[]; hero?: string; doneBy?: Record<string, number[]> };
const loadProgress = (): Progress => {
  try {
    const p = JSON.parse(localStorage.getItem(PROG) ?? '') as Progress;
    return { done: p.done ?? [], hero: p.hero, doneBy: p.doneBy ?? {} };
  } catch {
    return { done: [], doneBy: {} };
  }
};
const doneFor = (p: Progress, hero: string) => p.doneBy?.[hero] ?? (hero === 'tejon' ? p.done : []);
const currentHero = () => {
  const h = loadProgress().hero;
  return h && bdContent.heroes[h] ? h : 'tejon';
};
const saveProgress = (p: Progress) => {
  try {
    localStorage.setItem(PROG, JSON.stringify(p));
  } catch {
    /* sin almacenamiento */
  }
};

// ---------- Estado de la pantalla ----------

type Flow =
  | { kind: 'menu' }
  | { kind: 'prep'; number: number; upgrades: string[] }
  | { kind: 'game' };

type Pick = {
  cardId: string;
  half: HalfName;
  basic: boolean;
  effects: BdEffect[];
  index: number;
  choices: Record<number, EffectChoice>;
  preview: Hex;
};

const ui = {
  flow: { kind: 'menu' } as Flow,
  s: null as State | null,
  selected: [] as string[],
  initiative: null as string | null,
  pick: null as Pick | null,
  discardB: [] as string[],
  showLog: false,
  info: null as string | null,
  busy: false,
};

let root: HTMLElement;

export function startBd(el: HTMLElement) {
  root = el;
  try {
    const saved = localStorage.getItem(SAVE);
    if (saved) {
      ui.s = JSON.parse(saved) as State;
      ui.flow = { kind: 'game' };
    }
  } catch {
    /* nada guardado */
  }
  render();
  autoStep();
}

function save() {
  try {
    if (ui.s && ui.flow.kind === 'game') localStorage.setItem(SAVE, JSON.stringify(ui.s));
    else localStorage.removeItem(SAVE);
  } catch {
    /* sin almacenamiento */
  }
}

function act(fn: () => State) {
  try {
    ui.s = fn();
  } catch (e) {
    toast((e as Error).message);
    return;
  }
  if (ui.s.phase === 'won') {
    const p = loadProgress();
    const hid = ui.s.defs.hero.id;
    const d = [...doneFor(p, hid)];
    if (!d.includes(ui.s.scenario.number)) d.push(ui.s.scenario.number);
    p.doneBy = { ...p.doneBy, [hid]: d };
    saveProgress(p);
  }
  save();
  render();
  autoStep();
}

function autoStep() {
  const s = ui.s;
  if (!s || ui.busy || !canStep(s)) return;
  ui.busy = true;
  setTimeout(() => {
    ui.busy = false;
    if (ui.s && canStep(ui.s)) act(() => step(ui.s!));
  }, 550);
}

function toast(msg: string) {
  const t = document.createElement('div');
  t.className = 'toast';
  t.textContent = msg;
  document.body.appendChild(t);
  setTimeout(() => t.remove(), 2200);
}

const esc = (x: string) => x.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

// ---------- Render ----------

function render() {
  const f = ui.flow;
  if (f.kind === 'menu') root.innerHTML = menuHtml();
  else if (f.kind === 'prep') root.innerHTML = prepHtml(f);
  else root.innerHTML = gameHtml(ui.s!);
  bind();
}

function menuHtml(): string {
  const p = loadProgress();
  const HERO = currentHero();
  const doneList = doneFor(p, HERO);
  const heroes = Object.values(bdContent.heroes)
    .map((h) => `<button class="chip ${h.id === HERO ? 'on' : ''}" data-hero="${h.id}">${esc(h.name)}</button>`)
    .join(' ');
  const scs = Object.values(bdContent.scenarios).sort((a, b) => a.number - b.number);
  const rows = scs
    .map((sc) => {
      const done = doneList.includes(sc.number);
      const lock = sc.requiresHero && sc.requiresHero !== HERO;
      return `<button class="sc ${done ? 'done' : ''}" data-sc="${sc.number}" ${lock ? 'disabled' : ''}>
        <b>${sc.number}. ${esc(sc.name)}</b><span>Nivel ${sc.level}${done ? ' · ✔ superado' : ''}</span>
        <small>${esc(sc.intro)}</small></button>`;
    })
    .join('');
  return `<div class="menu">
    <div class="ribbon">Bugs Dungeon</div>
    <div class="panel"><p class="hint">Héroe:</p><div>${heroes}</div>
      <p class="hint">Elige un escenario. Con ${esc(bdContent.heroes[HERO].name.toLowerCase())} la historia va ${ROUTE[HERO] ?? '1 → 2 → 3 → 5'}.</p>${rows}</div>
    <p class="credits">Inspirado en las reglas de Buttons &amp; Bugs. Arte: Spire Enemy Pack (Foozle, CC0),
    Tiny Swords (Pixel Frog), Interior Small Fantasy (Nimbekit).</p></div>`;
}

function prepHtml(f: Extract<Flow, { kind: 'prep' }>): string {
  const sc = bdContent.scenarios[f.number];
  const need = Math.min(4, sc.level - 1);
  const hero = bdContent.heroes[currentHero()];
  const pairs = hero.cards
    .filter((c) => c.level === 2)
    .map((c) => {
      const base = hero.cards.find((x) => x.id === c.replaces)!;
      const on = f.upgrades.includes(c.id);
      return `<button class="up ${on ? 'on' : ''}" data-up="${c.id}"><span>${esc(base.sides.A.name)}</span> → <b>${esc(c.sides.A.name)}</b>
        <small>A: ${esc(describeHalf(c.sides.A.top))} / ${esc(describeHalf(c.sides.A.bottom))}</small></button>`;
    })
    .join('');
  return `<div class="menu"><div class="ribbon">${sc.number}. ${esc(sc.name)}</div>
    <div class="panel"><p class="hint">Nivel ${sc.level}: cambia ${need} carta(s) de nivel 1 por su versión de nivel 2
    (${f.upgrades.length}/${need}).</p>${pairs}
    <div class="row"><button class="btn red" data-go="menu">Volver</button>
    <button class="btn" data-start ${f.upgrades.length === need ? '' : 'disabled'}>Empezar</button></div></div></div>`;
}

// ---------- Mapa ----------

const S = 30;
function center(s: State, h: Hex) {
  if (s.scenario.layout === 'flat') return { x: S * 1.5 * h.q, y: S * Math.sqrt(3) * (h.r + h.q / 2) };
  return { x: S * Math.sqrt(3) * (h.q + h.r / 2), y: S * 1.5 * h.r };
}
function corners(s: State, h: Hex, size = S - 1) {
  const { x, y } = center(s, h);
  const off = s.scenario.layout === 'flat' ? 0 : -30;
  return Array.from({ length: 6 }, (_, i) => {
    const a = ((60 * i + off) * Math.PI) / 180;
    return `${(x + size * Math.cos(a)).toFixed(1)},${(y + size * Math.sin(a)).toFixed(1)}`;
  }).join(' ');
}
const hash = (k: string) => [...k].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);

function sprite(file: string, frames: number, x: number, y: number, size: number, dur = 1) {
  const vals = Array.from({ length: frames }, (_, i) => -i * 64).join(';');
  return `<svg x="${x - size / 2}" y="${y - size / 2}" width="${size}" height="${size}" viewBox="0 0 64 64">
    <image href="${ASSET(file)}" width="${64 * frames}" height="64" style="image-rendering:pixelated">
    <animate attributeName="x" values="${vals}" dur="${dur}s" calcMode="discrete" repeatCount="indefinite"/></image></svg>`;
}

function mapHtml(s: State, hl: { moves: Set<string>; targets: Set<string>; area?: string[] }) {
  const keys = Object.keys(s.tiles);
  const pts = keys.map((k) => center(s, parseKey(k)));
  const minX = Math.min(...pts.map((p) => p.x)) - S, maxX = Math.max(...pts.map((p) => p.x)) + S;
  const minY = Math.min(...pts.map((p) => p.y)) - S, maxY = Math.max(...pts.map((p) => p.y)) + S;
  const floor = `piso${s.scenario.number}.png`;
  const obs = OBSTACLES[s.scenario.number] ?? ['roca.png'];
  let out = `<defs><pattern id="fl" patternUnits="userSpaceOnUse" width="32" height="32"><image href="${ASSET(floor)}" width="32" height="32" style="image-rendering:pixelated"/></pattern></defs>`;
  for (const k of keys) {
    const t = s.tiles[k];
    const h = parseKey(k);
    const c = center(s, h);
    const cls = ['tile', t.kind, hl.moves.has(k) ? 'move' : '', hl.area?.includes(k) ? 'area' : ''].join(' ');
    out += `<polygon points="${corners(s, h)}" class="${cls}" data-hex="${k}" fill="url(#fl)"/>`;
    if (t.kind === 'obstacle') out += `<image href="${ASSET(obs[hash(k) % obs.length])}" x="${c.x - 22}" y="${c.y - 22}" width="44" height="44" class="noev" style="image-rendering:pixelated"/>`;
    if (t.kind === 'hazard') {
      const cond = t.hazard?.conditions?.[0];
      const img = cond === 'poison' ? 'veneno.png' : cond === 'wound' ? 'herida.png' : cond === 'muddle' ? 'aturdir.png' : 'trampa.png';
      out += `<image href="${ASSET(img)}" x="${c.x - 18}" y="${c.y - 18}" width="36" height="36" class="noev" style="image-rendering:pixelated"/>`;
      out += `<text x="${c.x + 12}" y="${c.y + 20}" class="hz noev">${t.hazard?.damage ?? 1}${cond ? COND_ICON[cond] : ''}</text>`;
    }
  }
  if (hl.moves.size || hl.area) for (const k of hl.moves) {
    const c = center(s, parseKey(k));
    out += `<circle cx="${c.x}" cy="${c.y}" r="5" class="dot noev"/>`;
  }
  const figs = [...living(s), ...(s.hero.hp > 0 ? [s.hero] : [])];
  for (const f of figs) {
    const c = center(s, f.pos);
    const isHero = f.kind === 'hero';
    const sp = isHero ? HERO_SPRITE[s.defs.hero.id] ?? HERO_SPRITE.tejon : SPRITE[f.defId];
    const active = s.current?.figureId === f.id;
    const tgt = hl.targets.has(f.id);
    const chosen = ui.pick?.choices[ui.pick.index]?.targets?.includes(f.id);
    out += `<g class="fig ${isHero ? 'hero' : 'enemy'} ${active ? 'active' : ''} ${tgt ? 'target' : ''} ${chosen ? 'sel' : ''}" data-fig="${f.id}">
      <circle cx="${c.x}" cy="${c.y}" r="${S - 4}" class="ring"/>
      ${sprite(sp.file, sp.frames, c.x, c.y - 2, isHero ? 52 : s.defs.enemies[f.defId]?.boss ? 54 : 44, isHero ? 1 : 0.7)}`;
    const w = 36, frac = Math.max(0, f.hp / f.maxHp);
    out += `<rect x="${c.x - w / 2}" y="${c.y + 17}" width="${w}" height="5" rx="2" class="hpbg"/><rect x="${c.x - w / 2}" y="${c.y + 17}" width="${w * frac}" height="5" rx="2" class="hp ${isHero ? 'h' : ''}"/>`;
    if (!isHero) out += `<text x="${c.x - 19}" y="${c.y - 13}" class="num">${f.n}</text>`;
    const sh = isHero ? heroShield(s) : enemyShield(s, f);
    if (sh) out += `<text x="${c.x + 12}" y="${c.y - 12}" class="sh">🛡${sh}</text>`;
    const cs = f.conditions.map((x) => COND_ICON[x.c]).join('');
    if (cs) out += `<text x="${c.x - 18}" y="${c.y + 33}" class="cs">${cs}</text>`;
    out += '</g>';
  }
  return `<svg class="map" viewBox="${minX} ${minY} ${maxX - minX} ${maxY - minY}">${out}</svg>`;
}

// ---------- Juego ----------

function heroTurnInput(s: State) {
  return s.phase === 'turns' && s.current?.figureId === 'hero' && !s.damage.length;
}

function highlights(s: State) {
  const empty = { moves: new Set<string>(), targets: new Set<string>() };
  const p = ui.pick;
  if (!p) return empty;
  const eff = p.effects[p.index];
  const pv = previewState(s, p);
  if (eff?.type === 'move') return { moves: heroMoveOptions(pv, eff.value, !!eff.jump), targets: new Set<string>() };
  if (eff?.type === 'attack' && !eff.area && !eff.targetMovedThrough && !eff.allAdjacent)
    return { moves: new Set<string>(), targets: new Set(targetsInRange(pv, eff.range ?? 1).map((f) => f.id)) };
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

function previewState(s: State, p: Pick): State {
  if (sameHex(p.preview, s.hero.pos)) return s;
  return { ...s, hero: { ...s.hero, pos: p.preview } };
}

function gameHtml(s: State): string {
  const hl = highlights(s);
  const els = available(s)
    .map((i) => i.elements.map((e) => ELEMENT_ICON[e]).join('/'))
    .join(' ');
  const bonus = heroAttackBonus(s);
  const top = `<div class="top">
    <button class="mini" data-go="menu">☰</button>
    <div class="title"><b>${s.scenario.number}. ${esc(s.scenario.name)}</b><span>Ronda ${s.round}</span></div>
    <div class="hpbox">❤️ ${s.hero.hp}/${s.hero.maxHp}${heroShield(s) ? ` 🛡${heroShield(s)}` : ''}${bonus ? ` ⚔️+${bonus}` : ''}</div></div>
    <div class="sub"><span>Elementos: ${els || '—'}</span><span>${s.hero.conditions.map((c) => COND_ICON[c.c] + COND_TEXT[c.c]).join(' ')}</span></div>`;
  const order = s.order.length
    ? `<div class="order">${s.order
        .map((a, i) => {
          const name = a.kind === 'hero' ? '🛡️' : `${figName(s, a.figureId)}`;
          return `<span class="${i === s.orderIndex ? 'now' : i < s.orderIndex ? 'past' : ''}">${a.initiative} ${name}</span>`;
        })
        .join('')}</div>`
    : '';
  const lastLog = s.log.slice(-3).map((l) => `<div>${esc(l)}</div>`).join('');
  const mod = s.lastMod ? `<div class="mod">${esc(s.lastMod.who)}: ${s.lastMod.cells.map((c) => esc(modLabel(c))).join(' / ')}</div>` : '';
  return `<div class="game">${top}${order}<div class="mapwrap">${mapHtml(s, hl)}</div>
    <div class="log" data-log>${mod}${lastLog}</div>
    <div class="panel bottom">${bottomHtml(s)}</div>
    ${ui.showLog ? `<div class="sheet" data-close><div class="panel scroll">${s.log.map((l) => `<div>${esc(l)}</div>`).join('')}</div></div>` : ''}
    ${ui.info ? infoHtml(s, ui.info) : ''}
    ${s.damage.length ? damageHtml(s) : ''}
    ${s.phase === 'won' || s.phase === 'lost' ? endHtml(s) : ''}</div>`;
}

const figName = (s: State, id: string) => {
  const f = s.enemies.find((e) => e.id === id)!;
  return `${f.n}`;
};

function infoHtml(s: State, id: string) {
  const f = s.enemies.find((e) => e.id === id);
  if (!f) return '';
  const d = s.defs.enemies[f.defId];
  const col = s.enemyCols[f.defId];
  const cols = d.actions
    .map((a, i) => `<div class="col ${i === col ? 'cur' : ''}"><b>${a.initiative}</b>${a.effects.map((e) => `<div>${esc(describeEffect(e))}</div>`).join('')}</div>`)
    .join('');
  const perm = [
    d.shield ? `🛡️ Escudo ${d.shield}` : '',
    d.retaliate ? `✊ Represalia ${d.retaliate.value}${d.retaliate.range ? ` 🎯${d.retaliate.range}` : ''}` : '',
    d.flying ? '🪽 Vuela' : '',
    d.attackConditions?.length ? `Sus ataques: ${d.attackConditions.map((c) => COND_ICON[c] + COND_TEXT[c]).join(' ')}` : '',
  ]
    .filter(Boolean)
    .join(' · ');
  return `<div class="sheet" data-close><div class="panel"><b>${esc(f.name)}</b> ❤️ ${f.hp}/${f.maxHp}
    ${f.conditions.length ? ' · ' + f.conditions.map((c) => COND_ICON[c.c] + COND_TEXT[c.c]).join(' ') : ''}
    <div class="hint">${perm}</div><div class="cols">${cols}</div><p class="hint">Toca para cerrar.</p></div></div>`;
}

function cardHtml(s: State, id: string, side: 'A' | 'B', extra = '', attrs = '') {
  const c = cardDef(s, id).sides[side];
  return `<div class="card ${extra}" ${attrs}><div class="ch"><span class="ini">${c.initiative}</span><b>${esc(c.name)}</b>
    <span class="side">${side}${c.element ? ' ' + ELEMENT_ICON[c.element] : ''}</span></div>
    <div class="half">▲ ${esc(describeHalf(c.top))}</div><div class="half">▼ ${esc(describeHalf(c.bottom))}</div></div>`;
}

function bottomHtml(s: State): string {
  if (s.phase === 'won' || s.phase === 'lost') return '';
  if (s.phase === 'select') {
    const hand = s.hand
      .map((c) => {
        const sel = ui.selected.includes(c.id);
        const ini = ui.initiative === c.id;
        return cardHtml(s, c.id, c.side, `${sel ? 'sel' : ''} ${ini ? 'ini' : ''}`, `data-card="${c.id}"`);
      })
      .join('');
    const active = s.active.length
      ? `<div class="hint">Activas: ${s.active
          .map((a) => `<button class="chip" data-dismiss="${a.card.id}">${esc(cardDef(s, a.card.id).sides[a.card.side].name)} ${a.duration === 'persistent' ? '♾️ ✕' : '⏳'}</button>`)
          .join(' ')}</div>`
      : '';
    const ready = ui.selected.length === 2;
    return `<div class="hint">Elige 2 cartas. La marcada con ⭐ da la iniciativa (toca de nuevo una elegida para cambiarla).
      Mano ${s.hand.length} · Descarte ${s.discard.length} · Perdidas ${s.lost.length}</div>${active}
      <div class="hand">${hand}</div>
      <div class="row"><button class="btn red" data-longrest ${s.hand.length + s.discard.length >= 2 ? '' : 'disabled'}>Descanso largo</button>
      <button class="btn" data-play ${ready ? '' : 'disabled'}>Jugar</button></div>`;
  }
  if (s.phase === 'endRound') {
    if (s.restPick)
      return `<div class="hint">Descanso corto: pierdes <b>${esc(cardDef(s, s.restPick.candidate).sides.A.name)}</b>.</div>
        <div class="row"><button class="btn red" data-reroll ${s.restPick.rerolled ? 'disabled' : ''}>Cambiar (1 daño)</button><button class="btn" data-confirmrest>Aceptar</button></div>`;
    return `<div class="hint">Fin de ronda. ¿Descanso corto? Recuperas el descarte (${s.discard.length}) y pierdes 1 carta al azar.</div>
      <div class="row"><button class="btn red" data-shortrest>Descanso corto</button><button class="btn" data-skiprest>Seguir</button></div>`;
  }
  if (heroTurnInput(s) && s.selection?.longRest) {
    const cards = s.hand.map((c) => `<button class="chip" data-longlose="${c.id}">${esc(cardDef(s, c.id).sides.A.name)}</button>`).join(' ');
    const disc = s.discard.map((c) => `<button class="chip" data-longlose="${c.id}">${esc(cardDef(s, c.id).sides.A.name)}</button>`).join(' ');
    return `<div class="hint">Descanso largo: elige la carta que pierdes (te curas 2).</div><div>${cards} ${disc}</div>`;
  }
  if (heroTurnInput(s)) {
    if (ui.pick) return pickHtml(s, ui.pick);
    const opts = playableHalves(s);
    const btns = opts
      .map((o) => {
        const h = halfDef(s, o.cardId, o.half, false);
        const c = s.inPlay.find((x) => x.id === o.cardId)!;
        const name = cardDef(s, o.cardId).sides[c.side].name;
        return `<button class="opt" data-half="${o.cardId}|${o.half}|0"><b>${o.half === 'top' ? '▲' : '▼'} ${esc(name)}</b><span>${esc(describeHalf(h))}</span></button>
          <button class="opt basic" data-half="${o.cardId}|${o.half}|1">${o.half === 'top' ? '▲ ⚔️ Ataque 2' : '▼ 👣 Mover 2'} <small>(básica con ${esc(name)})</small></button>`;
      })
      .join('');
    return `<div class="hint">Tu turno: usa la parte de arriba de una carta y la de abajo de la otra.</div><div class="opts">${btns}</div>`;
  }
  return `<div class="hint">${s.current ? `Turno de ${esc(s.current.figureId === 'hero' ? s.hero.name : figure(s, s.current.figureId).name)}…` : 'Los enemigos actúan…'}</div>`;
}

const figure = (s: State, id: string) => s.enemies.find((e) => e.id === id)!;

function pickHtml(s: State, p: Pick): string {
  const eff = p.effects[p.index];
  let ask = '';
  if (eff.type === 'move') ask = `Toca una casilla verde para ${eff.jump ? 'saltar' : 'moverte'} (hasta ${eff.value}).`;
  else if (eff.type === 'attack' && eff.targetMovedThrough) ask = 'Ataca a los enemigos que saltaste.';
  else if (eff.type === 'attack' && eff.area) {
    const o = areaOptions(previewState(s, p), eff.area);
    ask = o.length
      ? `Elige la orientación del área: ${o.map((x, i) => `<button class="chip ${p.choices[p.index]?.area === i ? 'on' : ''}" data-area="${i}">${i + 1}: ${x.targets.map((t) => figure(s, t).n).join('+')}</button>`).join(' ')}`
      : 'No hay enemigos al alcance del área.';
  } else if (eff.type === 'attack' && eff.allAdjacent) ask = 'Ataca a todos los enemigos adyacentes.';
  else if (eff.type === 'attack')
    ask = (eff.targets ?? 1) > 1
      ? `Toca hasta ${eff.targets} enemigos marcados (${p.choices[p.index]?.targets?.length ?? 0} elegidos) y pulsa Aceptar.`
      : `Toca un enemigo marcado para atacar (${describeEffect(eff)}).`;
  else if (eff.type === 'condition' && eff.target === 'enemyInRange') ask = 'Toca el enemigo que recibe el estado.';
  else if (eff.type === 'control')
    ask = p.choices[p.index]?.targets?.length ? 'Toca la casilla verde adonde lo mueves (o Aceptar para no moverlo).' : 'Toca el enemigo que controlas.';
  else ask = esc(describeEffect(eff));
  const needs = eff.type === 'move' || eff.type === 'control' || eff.type === 'condition' || (eff.type === 'attack' && !eff.targetMovedThrough && !eff.allAdjacent);
  return `<div class="hint"><b>${esc(describeEffect(eff))}</b></div><div class="hint">${ask}</div>
    <div class="row"><button class="btn red" data-cancel>Cancelar</button>
    ${needs ? '<button class="btn red" data-skip>Saltar</button>' : ''}
    <button class="btn" data-next ${eff.type === 'attack' && eff.area && p.choices[p.index]?.area === undefined ? 'disabled' : ''}>${needs && !p.choices[p.index] ? 'Continuar' : 'Aceptar'}</button></div>`;
}

function damageHtml(s: State) {
  const d = s.damage[0];
  const o = damageOptions(s);
  const nm = (id: string) => esc(cardDef(s, id).sides.A.name);
  return `<div class="sheet"><div class="panel">
    <b>Recibes ${d.amount} de daño</b> <span class="hint">(${esc(d.source)})${d.conditions.length ? ' + ' + d.conditions.map((c) => COND_ICON[c] + COND_TEXT[c]).join(' ') : ''}</span>
    <div class="row"><button class="btn red" data-take>Recibir el daño (❤️ ${s.hero.hp} → ${s.hero.hp - d.amount})</button></div>
    ${o.discardA.length ? `<div class="hint">O evítalo descartando 1 carta por su lado A:</div><div>${o.discardA.map((id) => `<button class="chip" data-negA="${id}">${nm(id)}</button>`).join(' ')}</div>` : ''}
    ${o.discardB.length >= 2 ? `<div class="hint">…o 2 cartas por su lado B:</div><div>${o.discardB.map((id) => `<button class="chip ${ui.discardB.includes(id) ? 'on' : ''}" data-negB="${id}">${nm(id)}</button>`).join(' ')}</div>` : ''}
    ${o.lose.length ? `<div class="hint">…o perdiendo 1 carta (mano o descarte):</div><div>${o.lose.map((id) => `<button class="chip" data-negL="${id}">${nm(id)}</button>`).join(' ')}</div>` : ''}
    </div></div>`;
}

function endHtml(s: State) {
  const sc = bdContent.scenarios[s.scenario.number];
  const won = s.phase === 'won';
  const next = sc.next.find((n) => !n.hero || n.hero === s.defs.hero.id);
  const nextSc = next && bdContent.scenarios[next.scenario];
  return `<div class="sheet"><div class="panel">
    <div class="ribbon small">${won ? '¡Victoria!' : 'Derrota'}</div>
    <p>${esc(won ? sc.outro : (s.endReason ?? ''))}</p>
    <div class="row"><button class="btn red" data-go="menu">Menú</button>
    ${won && nextSc ? `<button class="btn" data-sc="${nextSc.number}">Seguir: ${nextSc.number}. ${esc(nextSc.name)}</button>` : ''}
    ${!won ? `<button class="btn" data-sc="${s.scenario.number}">Reintentar</button>` : ''}
    ${won && !nextSc ? '<span class="hint">Por ahora hay 5 escenarios.</span>' : ''}</div></div></div>`;
}

// ---------- Interacción ----------

function beginPick(cardId: string, half: HalfName, basic: boolean) {
  const s = ui.s!;
  const h = halfDef(s, cardId, half, basic);
  ui.pick = { cardId, half, basic, effects: h.effects, index: 0, choices: {}, preview: s.hero.pos };
  advancePick();
}

/** Avanza a la próxima habilidad que pide una elección; si no queda ninguna, juega la mitad. */
function advancePick() {
  const p = ui.pick!;
  while (p.index < p.effects.length) {
    const e = p.effects[p.index];
    const asks = (e.type === 'move' && heroMoveOptions(previewState(ui.s!, p), e.value, !!e.jump).size > 0) ||
      ((e.type === 'control' || (e.type === 'condition' && e.target === 'enemyInRange')) && targetsInRange(previewState(ui.s!, p), e.range ?? 1).length > 0) ||
      (e.type === 'attack' && !e.targetMovedThrough && !e.allAdjacent && (e.area ? areaOptions(previewState(ui.s!, p), e.area).length > 0 : targetsInRange(previewState(ui.s!, p), e.range ?? 1).length > 0));
    if (asks && !p.choices[p.index]) return render();
    p.index += 1;
  }
  const play = { cardId: p.cardId, half: p.half, basic: p.basic, choices: p.choices };
  ui.pick = null;
  act(() => heroPlayHalf(ui.s!, play));
}

function bind() {
  const q = <T extends HTMLElement>(sel: string) => [...root.querySelectorAll<T>(sel)];
  for (const b of q('[data-go]'))
    b.onclick = () => {
      if (b.dataset.go === 'menu') {
        if (ui.flow.kind === 'game' && ui.s && ui.s.phase !== 'won' && ui.s.phase !== 'lost' && !confirm('¿Salir? La partida se guarda.')) return;
        ui.flow = { kind: 'menu' };
        render();
      }
    };
  for (const b of q('[data-sc]'))
    b.onclick = () => {
      const n = Number(b.dataset.sc);
      const sc = bdContent.scenarios[n];
      ui.selected = [];
      ui.initiative = null;
      ui.pick = null;
      if (ui.flow.kind === 'menu' && ui.s && ui.s.scenario.number === n && ui.s.defs.hero.id === currentHero() && ui.s.phase !== 'won' && ui.s.phase !== 'lost' && confirm('Hay una partida guardada de este escenario. ¿Continuarla?')) {
        ui.flow = { kind: 'game' };
        render();
        autoStep();
        return;
      }
      if (sc.level <= 1) startGame(n, []);
      else {
        ui.flow = { kind: 'prep', number: n, upgrades: [] };
        render();
      }
    };
  for (const b of q('[data-hero]'))
    b.onclick = () => {
      saveProgress({ ...loadProgress(), hero: b.dataset.hero! });
      render();
    };
  for (const b of q('[data-up]'))
    b.onclick = () => {
      const f = ui.flow as Extract<Flow, { kind: 'prep' }>;
      const id = b.dataset.up!;
      const need = Math.min(4, bdContent.scenarios[f.number].level - 1);
      if (f.upgrades.includes(id)) f.upgrades = f.upgrades.filter((x) => x !== id);
      else if (f.upgrades.length < need) f.upgrades.push(id);
      render();
    };
  for (const b of q('[data-start]'))
    b.onclick = () => {
      const f = ui.flow as Extract<Flow, { kind: 'prep' }>;
      startGame(f.number, f.upgrades);
    };
  const s = ui.s;
  if (!s || ui.flow.kind !== 'game') return;
  for (const c of q('[data-card]'))
    c.onclick = () => {
      const id = c.dataset.card!;
      if (ui.selected.includes(id)) {
        if (ui.initiative === id) {
          ui.selected = ui.selected.filter((x) => x !== id);
          ui.initiative = ui.selected[0] ?? null;
        } else ui.initiative = id;
      } else if (ui.selected.length < 2) {
        ui.selected.push(id);
        if (!ui.initiative) ui.initiative = id;
      } else {
        ui.selected = [ui.selected[1], id];
        if (!ui.selected.includes(ui.initiative!)) ui.initiative = ui.selected[0];
      }
      render();
    };
  for (const b of q('[data-play]'))
    b.onclick = () => {
      const cards = [...ui.selected];
      const ini = ui.initiative!;
      ui.selected = [];
      ui.initiative = null;
      act(() => chooseCards(s, cards, ini));
    };
  for (const b of q('[data-longrest]')) b.onclick = () => act(() => chooseLongRest(s));
  for (const b of q('[data-dismiss]'))
    b.onclick = () => {
      const a = s.active.find((x) => x.card.id === b.dataset.dismiss);
      if (a?.duration === 'persistent' && confirm('¿Retirar esta carta activa? Pierdes su efecto y vuelve a tu mano o descarte.')) act(() => dismissActive(s, b.dataset.dismiss!));
    };
  for (const b of q('[data-shortrest]')) b.onclick = () => act(() => shortRest(s));
  for (const b of q('[data-skiprest]')) b.onclick = () => act(() => skipRest(s));
  for (const b of q('[data-reroll]')) b.onclick = () => act(() => shortRestReroll(s));
  for (const b of q('[data-confirmrest]')) b.onclick = () => act(() => confirmShortRest(s));
  for (const b of q('[data-longlose]')) b.onclick = () => act(() => heroLongRest(s, b.dataset.longlose!));
  for (const b of q('[data-half]'))
    b.onclick = () => {
      const [cardId, half, basic] = b.dataset.half!.split('|');
      beginPick(cardId, half as HalfName, basic === '1');
    };
  for (const b of q('[data-cancel]'))
    b.onclick = () => {
      ui.pick = null;
      render();
    };
  for (const b of q('[data-skip]'))
    b.onclick = () => {
      const p = ui.pick!;
      p.choices[p.index] = {};
      p.index += 1;
      advancePick();
    };
  for (const b of q('[data-next]'))
    b.onclick = () => {
      const p = ui.pick!;
      if (!p.choices[p.index]) p.choices[p.index] = {};
      p.index += 1;
      advancePick();
    };
  for (const b of q('[data-area]'))
    b.onclick = () => {
      const p = ui.pick!;
      p.choices[p.index] = { area: Number(b.dataset.area) };
      render();
    };
  for (const t of q<SVGElement & HTMLElement>('[data-hex]'))
    t.onclick = () => {
      const p = ui.pick;
      const k = t.dataset.hex!;
      if (!p) return;
      const e = p.effects[p.index];
      const ctl = p.choices[p.index]?.targets?.[0];
      if (e?.type === 'control' && ctl && controlMoveOptions(previewState(s, p), ctl, e.move).has(k)) {
        p.choices[p.index] = { targets: [ctl], moveTo: parseKey(k) };
        p.index += 1;
        advancePick();
        return;
      }
      if (e?.type === 'move' && heroMoveOptions(previewState(s, p), e.value, !!e.jump).has(k)) {
        p.choices[p.index] = { moveTo: parseKey(k) };
        p.preview = parseKey(k);
        p.index += 1;
        advancePick();
      }
    };
  for (const g of q<SVGElement & HTMLElement>('[data-fig]'))
    g.onclick = (ev) => {
      const id = g.dataset.fig!;
      const p = ui.pick;
      const e = p?.effects[p.index];
      if (p && e?.type === 'attack' && !e.area && !e.targetMovedThrough && !e.allAdjacent && targetsInRange(previewState(s, p), e.range ?? 1).some((f) => f.id === id)) {
        const max = e.targets ?? 1;
        const inRange = targetsInRange(previewState(s, p), e.range ?? 1).length;
        const cur = p.choices[p.index]?.targets ?? [];
        const sel = cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id];
        p.choices[p.index] = { targets: sel };
        if (sel.length >= Math.min(max, inRange)) {
          p.index += 1;
          advancePick();
        } else render();
        return;
      }
      if (p && (e?.type === 'control' || (e?.type === 'condition' && e.target === 'enemyInRange')) && targetsInRange(previewState(s, p), e.range ?? 1).some((f) => f.id === id)) {
        p.choices[p.index] = { targets: [id] };
        if (e.type === 'condition' || controlMoveOptions(previewState(s, p), id, e.move).size === 0) {
          p.index += 1;
          advancePick();
        } else render();
        return;
      }
      if (p && e?.type === 'move') {
        // tocar al héroe o a un enemigo no mueve; deja pasar el toque a la casilla de abajo
        const f = id === 'hero' ? s.hero : s.enemies.find((x) => x.id === id)!;
        const k = key(f.pos);
        if (heroMoveOptions(previewState(s, p), e.value, !!e.jump).has(k)) {
          p.choices[p.index] = { moveTo: parseKey(k) };
          p.preview = parseKey(k);
          p.index += 1;
          advancePick();
          return;
        }
      }
      if (id !== 'hero') {
        ui.info = id;
        render();
      }
      ev.stopPropagation();
    };
  for (const b of q('[data-close]'))
    b.onclick = () => {
      ui.info = null;
      ui.showLog = false;
      render();
    };
  for (const b of q('[data-log]'))
    b.onclick = () => {
      ui.showLog = true;
      render();
    };
  for (const b of q('[data-take]')) b.onclick = () => act(() => resolveDamage(s, { type: 'take' }));
  for (const b of q('[data-negA]')) b.onclick = () => act(() => resolveDamage(s, { type: 'discardA', cardId: b.dataset.nega! }));
  for (const b of q('[data-negL]'))
    b.onclick = () => {
      if (confirm('¿Perder esta carta para el resto del escenario?')) act(() => resolveDamage(s, { type: 'lose', cardId: b.dataset.negl! }));
    };
  for (const b of q('[data-negB]'))
    b.onclick = () => {
      const id = b.dataset.negb!;
      ui.discardB = ui.discardB.includes(id) ? ui.discardB.filter((x) => x !== id) : [...ui.discardB, id];
      if (ui.discardB.length === 2) {
        const ids = ui.discardB;
        ui.discardB = [];
        act(() => resolveDamage(s, { type: 'discardB', cardIds: ids }));
      } else render();
    };
}

function startGame(n: number, upgrades: string[]) {
  ui.s = createGame(bdContent, n, currentHero(), upgrades, Date.now() % 2147483647);
  ui.flow = { kind: 'game' };
  ui.pick = null;
  save();
  render();
  autoStep();
}
