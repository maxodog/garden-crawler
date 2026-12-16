import { key, parseKey, sameHex } from '../engine/hex';
import type { Hex } from '../engine/types';
import { bdContent } from './content';
import { COND_ICON, COND_TEXT, ELEMENT_ICON, describeEffect } from './describe';
import {
  answerItemAsk,
  areaOptions,
  attackItems,
  available,
  canStep,
  cardDef,
  chooseCards,
  chooseLongRest,
  controlMoveOptions,
  confirmShortRest,
  createGame,
  damageOptions,
  DIFFICULTIES,
  dismissActive,
  enemyShield,
  equipError,
  equipSlots,
  halfDef,
  heroAttackBonus,
  heroLongRest,
  heroMoveOptions,
  heroPlayHalf,
  heroShield,
  heroUseItem,
  itemsOwned,
  living,
  modLabel,
  playableHalves,
  resolveDamage,
  shortRest,
  shortRestReroll,
  skipRest,
  step,
  targetsInRange,
  turnItems,
  NEGATIVE,
  type EffectChoice,
  type HalfName,
  type State,
} from './engine';
import type { BdCondition, BdEffect, BdHalf, BdHero, BdItem } from './types';
import type { Fx } from './engine';

const ASSET = (f: string) => new URL(`../bd/${f}`, location.href).href;
const SAVE = 'bd.partida.v1';
const PROG = 'bd.progreso.v1';
// Héroes con sprites propios de Max: cuadros de 128 px; reposo 4, corre 6, ataque 6.
// Si el ataque trae flechas o rayos, va en un cuadro del doble (atk2) para que no se corten.
const ownLook = (name: string, atk2 = false): Look => ({
  file: `heroe-${name}.png`,
  frames: 4,
  px: 128,
  run: { file: `heroe-${name}-corre.png`, frames: 6, px: 128 },
  atk: { file: `heroe-${name}-ataque.png`, frames: 6, px: 128 },
  atkScale: atk2 ? 2 : 1,
  size: 60,
  dur: 0.8,
});
const tejonLook = ownLook('tejon');
const HERO_SPRITE: Record<string, Look> = { tejon: tejonLook, comadreja: ownLook('ardilla', true) };
const ROUTE: Record<string, string> = { tejon: '1 → 2 → 4 → 5', comadreja: '1 → 2 → 3 → 5' };

type Strip = { file: string; frames: number; px?: number };
type Look = Strip & { atk: Strip; die?: Strip; run?: Strip; atkScale?: number; size?: number; dur?: number };
const bug = (name: string, idle: number, atk: number, die: number): Look => ({
  file: `bicho-${name}.png`,
  frames: idle,
  atk: { file: `bicho-${name}-ataque.png`, frames: atk },
  die: { file: `bicho-${name}-muere.png`, frames: die },
});
const SPRITE: Record<string, Look> = {
  'hormiga-guardiana': bug('langosta', 12, 8, 14),
  'avispa-tiradora': bug('avispa', 12, 8, 12),
  'raton-de-pared': bug('cucaracha', 8, 8, 13),
  'escarabajo-tenaza': bug('escarabajo', 8, 8, 13),
  'polilla-hechicera': bug('polilla', 2, 4, 12),
  'rey-dedal': bug('rey', 2, 4, 12),
};
const OBSTACLES: Record<number, string[]> = {
  1: ['barril.png', 'canasto.png', 'urna.png'],
  2: ['roca.png', 'manzanas.png', 'roca2.png'],
  3: ['costillas.png', 'calavera.png', 'roca2.png'],
  4: ['roca.png', 'maceta.png'],
  5: ['fruta.png', 'manzanas.png', 'canasto.png'],
};

/** done: lo superado con el tejón (formato antiguo); doneBy: por héroe. */
type Progress = { done: number[]; hero?: string; doneBy?: Record<string, number[]>; equipBy?: Record<string, string[]>; difficulty?: string };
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
  | { kind: 'home' }
  | { kind: 'heroes' }
  | { kind: 'menu' }
  | { kind: 'prep'; number: number; upgrades: string[]; items: string[]; difficulty: string }
  | { kind: 'game' };

type Pick = {
  cardId: string;
  half: HalfName;
  basic: boolean;
  effects: BdEffect[];
  index: number;
  choices: Record<number, EffectChoice>;
  preview: Hex;
  /** Índice del ataque para el que se pregunta si usar objetos. */
  itemAt?: number;
};

const ui = {
  flow: { kind: 'home' } as Flow,
  /** Objeto de turno que pide elegir enemigo/casilla o estado. */
  itemUse: null as null | { id: string; target?: string; moveTo?: Hex },
  s: null as State | null,
  selected: [] as string[],
  initiative: null as string | null,
  pick: null as Pick | null,
  discardB: [] as string[],
  /** Cartas volteadas en los selectores (clave del selector + id). */
  flipped: new Set<string>(),
  /** Carta marcada con ✖ en el descanso largo. */
  loseSel: null as string | null,
  /** Opción marcada para evitar daño. */
  negSel: null as null | { type: 'discardA' | 'lose'; id: string },
  showLog: false,
  info: null as string | null,
  busy: false,
  fxSeen: 0,
  animating: false,
};

let root: HTMLElement;

export function startBd(el: HTMLElement) {
  root = el;
  try {
    const saved = localStorage.getItem(SAVE);
    if (saved) {
      ui.s = JSON.parse(saved) as State;
      ui.fxSeen = ui.s.fxSeq ?? 0;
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
  const prev = ui.fxSeen;
  ui.fxSeen = ui.s.fxSeq ?? 0;
  const news = (ui.s.fx ?? []).filter((e) => e.n > prev);
  if (ui.s.phase === 'won') {
    const p = loadProgress();
    const hid = ui.s.defs.hero.id;
    const d = [...doneFor(p, hid)];
    if (!d.includes(ui.s.scenario.number)) d.push(ui.s.scenario.number);
    p.doneBy = { ...p.doneBy, [hid]: d };
    saveProgress(p);
  }
  save();
  if (!news.length || ui.flow.kind !== 'game') {
    render();
    autoStep();
    return;
  }
  ui.animating = true;
  render();
  playFx(ui.s, news).finally(() => {
    ui.animating = false;
    render();
    autoStep();
  });
}

function autoStep() {
  const s = ui.s;
  if (!s || ui.flow.kind !== 'game' || ui.busy || ui.animating || !canStep(s)) return;
  ui.busy = true;
  setTimeout(() => {
    ui.busy = false;
    if (ui.s && ui.flow.kind === 'game' && canStep(ui.s)) act(() => step(ui.s!));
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
  if (f.kind === 'home') root.innerHTML = homeHtml();
  else if (f.kind === 'heroes') root.innerHTML = heroesHtml();
  else if (f.kind === 'menu') root.innerHTML = menuHtml();
  else if (f.kind === 'prep') root.innerHTML = prepHtml(f);
  else root.innerHTML = gameHtml(ui.s!);
  bind();
}

// Retratos de la imagen de héroes de Max (bd/retrato-*.jpg).
const PORTRAIT: Record<string, string> = { tejon: 'tejon', comadreja: 'ardilla' };
const SOON: [string, string][] = [
  ['gato', 'Gato mago'],
  ['zorro', 'Zorro arquero'],
  ['erizo', 'Erizo guardián'],
  ['buho', 'Búho mentalista'],
];

const CREDITS = `<p class="credits">Inspirado en las reglas de Buttons &amp; Bugs. Arte: Spire Enemy Pack (Foozle, CC0),
    Tiny Swords (Pixel Frog), Interior Small Fantasy (Nimbekit). Retratos y sprites de héroes: Max.</p>`;
const portraitOf = (id: string) => ASSET(`retrato-${PORTRAIT[id] ?? id}.jpg`);
const savedGame = () => (ui.s && ui.s.phase !== 'won' && ui.s.phase !== 'lost' ? ui.s : null);

function homeHtml(): string {
  const g = savedGame();
  const items: [string, string][] = [
    ...(g ? ([['data-continue', 'Continuar']] as [string, string][]) : []),
    ['data-go="heroes"', g ? 'Nueva partida' : 'Jugar'],
    ['data-login', 'Iniciar sesión'],
  ];
  const lk = HERO_SPRITE.tejon;
  const cursor = `<i class="h-cur" style="background-image:url('${ASSET(lk.file)}');background-size:${lk.frames * 100}% 100%;--f:${lk.frames}"></i>`;
  return `<div class="home">
    <img class="h-cover" src="${ASSET('portada.jpg')}" alt="Portada">
    <nav class="h-menu">${items.map(([a, t], i) => `<button class="h-opt ${i === 0 ? 'on' : ''}" ${a}>${i === 0 ? cursor : ''}<span>${esc(t)}</span></button>`).join('')}</nav></div>`;
}

function heroesHtml(): string {
  const HERO = currentHero();
  const playable = Object.values(bdContent.heroes)
    .map((h) => `<button class="hero-pick ${h.id === HERO ? 'on' : ''}" data-hero="${h.id}">
      <img src="${portraitOf(h.id)}" alt=""><span>${esc(h.name)}</span></button>`)
    .join('');
  const soon = SOON.map(([img, name]) => `<div class="hero-pick soon"><img src="${ASSET(`retrato-${img}.jpg`)}" alt=""><span>${name}</span><em>Próximamente</em></div>`).join('');
  return `<div class="menu">
    <div class="ribbon">Elige tu héroe</div>
    <div class="panel"><div class="hero-grid">${playable}${soon}</div>
      <div class="row"><button class="btn red" data-go="home">Volver</button><button class="btn" data-go="menu">Elegir etapa ›</button></div></div></div>`;
}

function menuHtml(): string {
  const p = loadProgress();
  const HERO = currentHero();
  const doneList = doneFor(p, HERO);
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
  const h = bdContent.heroes[HERO];
  return `<div class="menu">
    <div class="ribbon">Elige la etapa</div>
    <div class="panel">
      <button class="who" data-go="heroes"><img src="${portraitOf(HERO)}" alt=""><span><b>${esc(h.name)}</b><small>Cambiar héroe</small></span></button>
      <p class="hint">Con ${esc(h.name.toLowerCase())} la historia va ${ROUTE[HERO] ?? '1 → 2 → 3 → 5'}.</p>${rows}
      <div class="row"><button class="btn red" data-go="home">Inicio</button></div></div>
    ${CREDITS}</div>`;
}

const SLOT_ICON: Record<BdItem['slot'], string> = { hand: '✋', twoHands: '🙌', pocket: '👝' };
const USE_TXT: Record<BdItem['use'], string> = { spent: 'se gasta', lost: 'se pierde', passive: 'sin límite' };
const itemHtml = (d: BdItem, extra = '', attrs = '', status = '') =>
  `<button class="item ${extra}" ${attrs}><b>${SLOT_ICON[d.slot]} ${esc(d.name)}</b><small>${esc(d.text)}</small><i>${status || USE_TXT[d.use]}</i></button>`;

/** Objetos del héroe para este escenario. */
const ownedItems = (n: number) => itemsOwned(bdContent, doneFor(loadProgress(), currentHero()), n);

function itemsPrepHtml(f: Extract<Flow, { kind: 'prep' }>) {
  const owned = ownedItems(f.number);
  if (!owned.length) return '';
  const sc = bdContent.scenarios[f.number];
  const sl = equipSlots(sc.level);
  const defs = f.items.map((id) => bdContent.items![id]);
  const hands = defs.reduce((n, d) => n + (d.slot === 'twoHands' ? 2 : d.slot === 'hand' ? 1 : 0), 0);
  const pockets = defs.filter((d) => d.slot === 'pocket').length;
  const list = owned
    .map((id) => {
      const d = bdContent.items![id];
      const on = f.items.includes(id);
      const ok = on || !equipError([...defs, d], sc.level);
      return itemHtml(d, `${on ? 'on' : ''} ${ok ? '' : 'off'}`, `data-equip="${id}"`, on ? '✔ equipado' : ok ? '' : 'no entra');
    })
    .join('');
  return `<div class="ribbon small">Objetos</div>
    <p class="hint">Lleva hasta 2 manos (✋ ocupa 1, 🙌 ocupa 2: ${hands}/${sl.hands}) y ${sl.pockets} de bolsillo (👝 ${pockets}/${sl.pockets}).
    Solo uno de cada carta de escenario a la vez. El juego te preguntará en el momento justo si quieres usarlos.</p>
    <div class="items">${list}</div>`;
}

function prepHtml(f: Extract<Flow, { kind: 'prep' }>): string {
  const sc = bdContent.scenarios[f.number];
  const need = Math.min(4, sc.level - 1);
  const hero = bdContent.heroes[currentHero()];
  const ups = need
    ? `<p class="hint">Nivel ${sc.level}: cambia ${need} carta(s) de nivel 1 por su versión de nivel 2
    (${f.upgrades.length}/${need}). Toca una carta para ver su lado B; marca con ✔ la de nivel 2 que quieres.</p>`
    : '';
  const pairs = hero.cards
    .filter((c) => c.level === 2 && need > 0)
    .map((c) => {
      const base = hero.cards.find((x) => x.id === c.replaces)!;
      const on = f.upgrades.includes(c.id);
      return `<div class="upc ${on ? 'on' : ''}">
        <div class="up-pair">
          <div class="pick-it"><small>Nivel 1${on ? ' · sale' : ''}</small>${flipHtml(hero, base.id, 'A', `up:${base.id}`, undefined, on ? 'out' : '')}</div>
          <span class="up-arrow">${on ? '➜' : '⇄'}</span>
          <div class="pick-it"><small>Nivel 2${on ? ' · entra' : ''}</small>${flipHtml(hero, c.id, 'A', `up:${c.id}`, { attr: `data-up="${c.id}"`, on, icon: '✔' })}</div>
        </div></div>`;
    })
    .join('');
  return `<div class="menu"><div class="ribbon">${sc.number}. ${esc(sc.name)}</div>
    <div class="panel"><div class="ribbon small">Dificultad de los enemigos</div>
    <div class="diffs">${DIFFICULTIES.map((d) => `<button class="chip ${f.difficulty === d.id ? 'on' : ''}" data-diff="${d.id}">${esc(d.name)}</button>`).join('')}</div>
    <p class="hint">Cambia la tabla de modificadores de los enemigos.</p>
    ${need ? '<div class="ribbon small">Cartas de nivel 2</div>' : ''}${ups}${pairs}${itemsPrepHtml(f)}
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

function sprite(file: string, frames: number, x: number, y: number, size: number, dur = 1, px = 64) {
  const vals = Array.from({ length: frames }, (_, i) => -i * px).join(';');
  return `<svg class="idle" x="${x - size / 2}" y="${y - size / 2}" width="${size}" height="${size}" viewBox="0 0 ${px} ${px}">
    <image href="${ASSET(file)}" width="${px * frames}" height="${px}" style="image-rendering:pixelated">
    <animate attributeName="x" values="${vals}" dur="${dur}s" calcMode="discrete" repeatCount="indefinite"/></image></svg>`;
}

const lookOf = (s: State, defId: string): Look => (defId === 'hero' ? HERO_SPRITE[s.defs.hero.id] ?? HERO_SPRITE.tejon : SPRITE[defId]);
const figSize = (s: State, defId: string) => (defId === 'hero' ? lookOf(s, 'hero').size ?? 52 : s.defs.enemies[defId]?.boss ? 54 : 44);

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
    const sp = lookOf(s, f.id === 'hero' ? 'hero' : f.defId);
    const active = s.current?.figureId === f.id;
    const tgt = hl.targets.has(f.id);
    const chosen = ui.pick?.choices[ui.pick.index]?.targets?.includes(f.id);
    out += `<g class="fig ${isHero ? 'hero' : 'enemy'} ${active ? 'active' : ''} ${tgt ? 'target' : ''} ${chosen ? 'sel' : ''}" data-fig="${f.id}">
      <circle cx="${c.x}" cy="${c.y}" r="${S - 4}" class="ring"/>
      ${sprite(sp.file, sp.frames, c.x, c.y - 2, figSize(s, f.id === 'hero' ? 'hero' : f.defId), isHero ? sp.dur ?? 1 : 0.7, sp.px)}`;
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

function itemHighlights(s: State) {
  const empty = { moves: new Set<string>(), targets: new Set<string>() };
  const u = ui.itemUse;
  const d = u && s.defs.items?.[u.id];
  if (!u || !d || Array.isArray(d.effects) || !('control' in d.effects)) return empty;
  const ctl = d.effects.control;
  const mv = ctl.effects.find((e) => e.type === 'move');
  if (!u.target) return { moves: new Set<string>(), targets: new Set(targetsInRange(s, ctl.range).map((f) => f.id)) };
  return { moves: controlMoveOptions(s, u.target, mv?.type === 'move' ? mv.value : 0), targets: new Set([u.target]) };
}

function highlights(s: State) {
  const empty = { moves: new Set<string>(), targets: new Set<string>() };
  if (ui.itemUse) return itemHighlights(s);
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
    <div class="title"><b>${s.scenario.number}. ${esc(s.scenario.name)}</b><span>Ronda ${s.round}${s.difficulty && s.difficulty !== 'estandar' ? ` · ${esc(DIFFICULTIES.find((d) => d.id === s.difficulty)?.name ?? '')}` : ''}</span></div>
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
  const foes = living(s);
  const bugs = foes.length
    ? `<div class="foes">${foes
        .map((f) => {
          const lk = lookOf(s, f.defId);
          const sh = enemyShield(s, f);
          const cs = f.conditions.map((x) => COND_ICON[x.c]).join('');
          const low = f.hp <= Math.ceil(f.maxHp / 3) ? ' low' : '';
          return `<button class="foe${low}${s.current?.figureId === f.id ? ' now' : ''}" data-fig="${f.id}">
            <i style="background-image:url('${ASSET(lk.file)}');background-size:${lk.frames * 100}% 100%"></i>
            <b>${f.n}</b><span class="fhp">❤${f.hp}<small>/${f.maxHp}</small></span>${sh ? `<span>🛡${sh}</span>` : ''}${cs ? `<span>${cs}</span>` : ''}</button>`;
        })
        .join('')}</div>`
    : '';
  const its = (s.items ?? [])
    .map((it) => {
      const d = s.defs.items![it.id];
      return `<span class="itm ${it.status}" title="${esc(d.text)}">${SLOT_ICON[d.slot]}${esc(d.name)}${it.status === 'spent' ? ' ⤵' : it.status === 'lost' ? ' ✖' : ''}</span>`;
    })
    .join('');
  const lastLog = s.log.slice(-3).map((l) => `<div>${esc(l)}</div>`).join('');
  const mod = s.lastMod ? `<div class="mod">${esc(s.lastMod.who)}: ${s.lastMod.cells.map((c) => esc(modLabel(c))).join(' / ')}</div>` : '';
  return `<div class="game ${ui.animating ? 'anim' : ''}">${top}${its ? `<div class="itms">${its}</div>` : ''}${order}${bugs}<div class="mapwrap">${mapHtml(s, hl)}</div>
    <div class="log" data-log>${mod}${lastLog}</div>
    <div class="panel bottom">${bottomHtml(s)}</div>
    ${ui.showLog ? `<div class="sheet" data-close><div class="panel scroll">${s.log.map((l) => `<div>${esc(l)}</div>`).join('')}</div></div>` : ''}
    ${ui.info ? infoHtml(s, ui.info) : ''}
    ${s.itemAsk && !ui.animating ? itemAskHtml(s) : ''}
    ${s.damage.length && !ui.animating ? damageHtml(s) : ''}
    ${(s.phase === 'won' || s.phase === 'lost') && !ui.animating ? endHtml(s) : ''}</div>`;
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

/** Una línea por habilidad: lo principal grande y el resto chico. */
function effLines(h: BdHalf) {
  return h.effects
    .map((e) => {
      const txt = describeEffect(e).replace(/ ?(♾️|⏳ronda)/g, '');
      const [main, ...rest] = txt.split(' · ');
      return `<div class="c-eff"><span>${esc(main)}</span>${rest.length ? `<small>${esc(rest.join(' · '))}</small>` : ''}</div>`;
    })
    .join('');
}

function halfHtml(h: BdHalf, pos: 'top' | 'bottom', attrs: string, extra: string) {
  const mark = h.lost ? '<i class="mk lost" title="Se pierde">✖</i>' : h.active === 'persistent' ? '<i class="mk per" title="Persistente">♾️</i>' : h.active === 'round' ? '<i class="mk rnd" title="Esta ronda">⏳</i>' : '';
  return `<div class="c-half ${pos === 'top' ? 'c-top' : 'c-bot'} ${extra}" ${attrs}>${mark}${effLines(h)}</div>`;
}

type CardPlay = { top?: string; bottom?: string; basicTop?: string; basicBottom?: string };

function cardHtml(hero: BdHero, id: string, side: 'A' | 'B', extra = '', attrs = '', play?: CardPlay) {
  const def = hero.cards.find((x) => x.id === id)!;
  const c = def.sides[side];
  const hid = hero.id;
  const look = HERO_SPRITE[hid] ?? HERO_SPRITE.tejon;
  const off = play ? 'off' : '';
  const tag = (k: 'top' | 'bottom') => {
    const a = k === 'top' ? play?.basicTop : play?.basicBottom;
    const txt = k === 'top' ? '⚔️2' : '👣2';
    return a ? `<button class="c-basic ${k === "top" ? "bt" : "bb"}" ${a}>${txt}</button>` : `<span class="c-basic ${k === "top" ? "bt" : "bb"} ${off}">${txt}</span>`;
  };
  return `<div class="card hero-${hid} side-${side} ${extra}" ${attrs}>
    <div class="c-head"><span class="c-side">${side}</span><b>${esc(c.name)}</b><span class="c-lvl">${def.level}</span></div>
    ${c.element ? `<span class="c-el" title="Elemento">${ELEMENT_ICON[c.element]}</span>` : ''}
    ${halfHtml(c.top, 'top', play?.top ?? '', play && !play.top ? 'off' : '')}
    <div class="c-mid">${tag('top')}<span class="c-ini">${c.initiative}</span>${tag('bottom')}</div>
    ${halfHtml(c.bottom, 'bottom', play?.bottom ?? '', play && !play.bottom ? 'off' : '')}
    <div class="c-foot"><span class="c-emb" style="background-image:url('${ASSET(look.file)}');background-size:${look.frames * 100}% 100%"></span></div></div>`;
}

/** Carta que se da vuelta al tocarla (A ↔ B), con una marca opcional en la esquina para elegirla. */
function flipHtml(hero: BdHero, id: string, side: 'A' | 'B', key: string, mark?: { attr: string; on: boolean; icon: string }, extra = '') {
  const other = side === 'A' ? 'B' : 'A';
  return `<div class="flip ${ui.flipped.has(key) ? 'flipped' : ''} ${mark?.on ? 'marked' : ''} ${extra}" data-flip="${key}">
    <div class="flip-in"><div class="fside front">${cardHtml(hero, id, side)}</div><div class="fside back">${cardHtml(hero, id, other)}</div></div>
    ${mark ? `<button class="mark ${mark.on ? 'on' : ''}" ${mark.attr} aria-label="Elegir">${mark.icon}</button>` : ''}
    <span class="flip-hint">↻</span></div>`;
}
const sideOf = (s: State, id: string): 'A' | 'B' => [...s.hand, ...s.discard, ...s.inPlay].find((c) => c.id === id)?.side ?? 'A';

function bottomHtml(s: State): string {
  if (s.phase === 'won' || s.phase === 'lost') return '';
  if (s.phase === 'select') {
    const hand = s.hand
      .map((c) => {
        const sel = ui.selected.includes(c.id);
        const ini = ui.initiative === c.id;
        return cardHtml(s.defs.hero, c.id, c.side, `${sel ? 'sel' : ''} ${ini ? 'ini' : ''}`, `data-card="${c.id}"`);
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
      return `<div class="hint">Descanso corto: pierdes <b>${esc(cardDef(s, s.restPick.candidate).sides.A.name)}</b>. Tócala para ver su otro lado.</div>
        <div class="hand pick">${flipHtml(s.defs.hero, s.restPick.candidate, 'A', `rest:${s.restPick.candidate}`)}</div>
        <div class="row"><button class="btn red" data-reroll ${s.restPick.rerolled ? 'disabled' : ''}>Cambiar (1 daño)</button><button class="btn" data-confirmrest>Aceptar</button></div>`;
    return `<div class="hint">Fin de ronda. ¿Descanso corto? Recuperas el descarte (${s.discard.length}) y pierdes 1 carta al azar.</div>
      <div class="row"><button class="btn red" data-shortrest>Descanso corto</button><button class="btn" data-skiprest>Seguir</button></div>`;
  }
  if (heroTurnInput(s) && s.selection?.longRest) {
    const all = [...s.hand.map((c) => ({ c, where: 'Mano' })), ...s.discard.map((c) => ({ c, where: 'Descarte' }))];
    const cards = all
      .map(({ c, where }) => `<div class="pick-it"><small>${where}</small>${flipHtml(s.defs.hero, c.id, c.side, `long:${c.id}`, { attr: `data-longmark="${c.id}"`, on: ui.loseSel === c.id, icon: '✖' })}</div>`)
      .join('');
    const sel = ui.loseSel && all.some((x) => x.c.id === ui.loseSel) ? ui.loseSel : null;
    return `<div class="hint">Descanso largo: te curas 2 y pierdes 1 carta. Toca una carta para darla vuelta; marca con ✖ la que pierdes.</div>
      <div class="hand pick">${cards}</div>
      <div class="row"><button class="btn red" data-longlose="${sel ?? ''}" ${sel ? '' : 'disabled'}>${sel ? `Perder «${esc(cardDef(s, sel).sides.A.name)}»` : 'Marca una carta con ✖'}</button></div>`;
  }
  if (heroTurnInput(s) && ui.itemUse) return itemUseHtml(s);
  if (heroTurnInput(s)) {
    if (ui.pick) return pickHtml(s, ui.pick);
    const opts = playableHalves(s);
    const can = (id: string, h: HalfName) => opts.some((o) => o.cardId === id && o.half === h);
    const cards = s.inPlay
      .map((c) => {
        const play: CardPlay = {};
        if (can(c.id, 'top')) {
          play.top = `data-half="${c.id}|top|0"`;
          play.basicTop = `data-half="${c.id}|top|1"`;
        }
        if (can(c.id, 'bottom')) {
          play.bottom = `data-half="${c.id}|bottom|0"`;
          play.basicBottom = `data-half="${c.id}|bottom|1"`;
        }
        const used = s.heroTurn?.used.some((u) => u.cardId === c.id);
        return cardHtml(s.defs.hero, c.id, c.side, used ? 'used' : '', '', play);
      })
      .join('');
    return `<div class="hint">Tu turno: toca la mitad de arriba de una carta y la de abajo de la otra (⚔️2 / 👣2 = acción básica).</div>${turnItemsHtml(s)}<div class="hand play">${cards}</div>`;
  }
  return `<div class="hint">${s.current ? `Turno de ${esc(s.current.figureId === 'hero' ? s.hero.name : figure(s, s.current.figureId).name)}…` : 'Los enemigos actúan…'}</div>`;
}

const figure = (s: State, id: string) => s.enemies.find((e) => e.id === id)!;

/** Objetos de «en tu turno» que se pueden usar ahora: el juego los ofrece en el turno. */
function turnItemsHtml(s: State) {
  const ids = turnItems(s);
  if (!ids.length) return '';
  return `<div class="hint">Puedes usar ahora: ${ids.map((id) => `<button class="chip itemchip" data-useitem="${id}">${SLOT_ICON[s.defs.items![id].slot]} ${esc(s.defs.items![id].name)}</button>`).join(' ')}</div>`;
}

/** Objeto que pide elegir (enemigo y casilla, o estado a quitar). */
function itemUseHtml(s: State) {
  const u = ui.itemUse!;
  const d = s.defs.items![u.id];
  let ask = '';
  if (!Array.isArray(d.effects) && 'control' in d.effects)
    ask = u.target ? 'Toca la casilla verde adonde lo mueves (o Aceptar para no moverlo).' : `Toca un enemigo a ${d.effects.control.range} casillas o menos.`;
  else
    ask = `Elige el estado que te quitas: ${s.hero.conditions
      .filter((c) => NEGATIVE.includes(c.c))
      .map((c) => `<button class="chip" data-itemcond="${c.c}">${COND_ICON[c.c]} ${COND_TEXT[c.c]}</button>`)
      .join(' ')}`;
  return `<div class="hint"><b>${SLOT_ICON[d.slot]} ${esc(d.name)}</b>: ${esc(d.text)}</div><div class="hint">${ask}</div>
    <div class="row"><button class="btn red" data-itemcancel>Cancelar</button>${u.target ? '<button class="btn" data-itemok>Aceptar</button>' : ''}</div>`;
}

function pickHtml(s: State, p: Pick): string {
  if (p.itemAt !== undefined) {
    const e = p.effects[p.itemAt] as Extract<BdEffect, { type: 'attack' }>;
    const chosen = p.choices[p.itemAt]?.items ?? [];
    const ids = attackItems(s, e);
    return `<div class="hint"><b>${esc(describeEffect(e))}</b></div><div class="hint">¿Usas un objeto en este ataque? Toca para marcarlo.</div>
      <div class="items">${ids.map((id) => itemHtml(s.defs.items![id], chosen.includes(id) ? 'on' : '', `data-atkitem="${id}"`, chosen.includes(id) ? '✔ se usa' : '')).join('')}</div>
      <div class="row"><button class="btn red" data-cancel>Cancelar</button><button class="btn" data-atkgo>${chosen.length ? 'Atacar con objeto' : 'Atacar sin objeto'}</button></div>`;
  }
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

function itemAskHtml(s: State) {
  const a = s.itemAsk!;
  const who = s.enemies.find((e) => e.id === a.attacker)?.name ?? 'Un enemigo';
  return `<div class="sheet"><div class="panel">
    <b>${esc(who)} te va a atacar</b>
    <div class="hint">¿Usas un objeto contra este ataque?</div>
    <div class="items">${a.ids.map((id) => itemHtml(s.defs.items![id], '', `data-askuse="${id}"`, 'Usar')).join('')}</div>
    <div class="row"><button class="btn red" data-askno>No usar</button></div></div></div>`;
}

function damageHtml(s: State) {
  const d = s.damage[0];
  const o = damageOptions(s);
  const hero = s.defs.hero;
  const n = ui.negSel;
  const row = (ids: string[], side: (id: string) => 'A' | 'B', tag: string, on: (id: string) => boolean) =>
    `<div class="hand pick">${ids.map((id) => flipHtml(hero, id, side(id), `dmg:${tag}:${id}`, { attr: `data-negsel="${tag}|${id}"`, on: on(id), icon: '✖' })).join('')}</div>`;
  let confirmTxt = '';
  if (n?.type === 'discardA') confirmTxt = `Descartar «${esc(cardDef(s, n.id).sides.A.name)}»`;
  if (n?.type === 'lose') confirmTxt = `Perder «${esc(cardDef(s, n.id).sides.A.name)}»`;
  if (ui.discardB.length === 2) confirmTxt = 'Descartar las 2 cartas por su lado B';
  return `<div class="sheet"><div class="panel">
    <b>Recibes ${d.amount} de daño</b> <span class="hint">(${esc(d.source)})${d.conditions.length ? ' + ' + d.conditions.map((c) => COND_ICON[c] + COND_TEXT[c]).join(' ') : ''}</span>
    <div class="hint">Toca una carta para darla vuelta. Marca con ✖ la que usas para evitar el daño.</div>
    ${o.discardA.length ? `<div class="hint"><b>Descartar 1 carta</b> que está por su lado A:</div>${row(o.discardA, () => 'A', 'A', (id) => n?.type === 'discardA' && n.id === id)}` : ''}
    ${o.discardB.length >= 2 ? `<div class="hint"><b>Descartar 2 cartas</b> que están por su lado B (${ui.discardB.length}/2):</div>${row(o.discardB, () => 'B', 'B', (id) => ui.discardB.includes(id))}` : ''}
    ${o.lose.length ? `<div class="hint"><b>Perder 1 carta</b> de la mano o del descarte:</div>${row(o.lose, (id) => sideOf(s, id), 'L', (id) => n?.type === 'lose' && n.id === id)}` : ''}
    <div class="row sticky"><button class="btn red" data-take>Recibir el daño (❤️ ${s.hero.hp} → ${s.hero.hp - d.amount})</button>
    ${confirmTxt ? `<button class="btn" data-negok>${confirmTxt}</button>` : ''}</div>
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
    ${won && sc.items.length ? `<div class="hint">Objetos de esta carta para ${esc(s.defs.hero.name)}:</div><div class="items">${sc.items.map((id) => bdContent.items?.[id]).filter((d): d is BdItem => !!d).map((d) => itemHtml(d)).join('')}</div>` : ''}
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
  // Antes de resolver: ¿usar objetos en algún ataque de esta mitad?
  for (let i = 0; i < p.effects.length; i++) {
    const e = p.effects[i];
    if (e.type !== 'attack' || p.choices[i]?.items) continue;
    const c = p.choices[i] ?? {};
    const hits = e.targetMovedThrough || e.allAdjacent || (c.targets?.length ?? 0) > 0 || c.area !== undefined;
    if (!hits || !attackItems(ui.s!, e).length) continue;
    p.choices[i] = { ...c, items: [] };
    p.itemAt = i;
    return render();
  }
  const play = { cardId: p.cardId, half: p.half, basic: p.basic, choices: p.choices };
  ui.pick = null;
  act(() => heroPlayHalf(ui.s!, play));
}

function bind() {
  const q = <T extends HTMLElement>(sel: string) => [...root.querySelectorAll<T>(sel)];
  for (const b of q('[data-go]'))
    b.onclick = () => {
      const go = b.dataset.go as 'menu' | 'home' | 'heroes';
      if (ui.flow.kind === 'game' && ui.s && ui.s.phase !== 'won' && ui.s.phase !== 'lost' && !confirm('¿Salir? La partida se guarda.')) return;
      ui.flow = { kind: go };
      render();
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
      // Preparación: dificultad, cartas de nivel 2 y objetos. Se propone el último equipo del héroe que siga valiendo.
      const owned = ownedItems(n);
      const last = (loadProgress().equipBy?.[currentHero()] ?? []).filter((id) => owned.includes(id));
      const items: string[] = [];
      for (const id of last) if (!equipError([...items, id].map((x) => bdContent.items![x]), sc.level)) items.push(id);
      ui.flow = { kind: 'prep', number: n, upgrades: [], items, difficulty: loadProgress().difficulty ?? 'estandar' };
      render();
    };
  for (const f of q('[data-flip]'))
    f.onclick = (ev) => {
      if ((ev.target as HTMLElement).closest('.mark')) return;
      const k = f.dataset.flip!;
      if (ui.flipped.has(k)) ui.flipped.delete(k);
      else ui.flipped.add(k);
      f.classList.toggle('flipped');
    };
  // Menú de inicio: el cursor (el tejón) sigue a la opción que se señala.
  for (const b of q('.h-opt'))
    b.onpointerenter = () => {
      const cur = root.querySelector('.h-cur');
      if (!cur || b.classList.contains('on')) return;
      for (const o of q('.h-opt')) o.classList.remove('on');
      b.classList.add('on');
      b.prepend(cur);
    };
  for (const b of q('[data-login]')) b.onclick = () => toast('Iniciar sesión estará disponible pronto.');
  for (const b of q('[data-continue]'))
    b.onclick = () => {
      ui.flow = { kind: 'game' };
      render();
      autoStep();
    };
  for (const b of q('[data-hero]'))
    b.onclick = () => {
      saveProgress({ ...loadProgress(), hero: b.dataset.hero! });
      render();
    };
  for (const b of q('[data-up]'))
    b.onclick = (ev) => {
      ev.stopPropagation();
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
      startGame(f.number, f.upgrades, f.items, f.difficulty);
    };
  for (const b of q('[data-diff]'))
    b.onclick = () => {
      (ui.flow as Extract<Flow, { kind: 'prep' }>).difficulty = b.dataset.diff!;
      render();
    };
  for (const b of q('[data-equip]'))
    b.onclick = () => {
      const f = ui.flow as Extract<Flow, { kind: 'prep' }>;
      const id = b.dataset.equip!;
      if (f.items.includes(id)) f.items = f.items.filter((x) => x !== id);
      else {
        const lvl = bdContent.scenarios[f.number].level;
        const err = equipError([...f.items, id].map((x) => bdContent.items![x]), lvl);
        if (err) {
          // Si choca con otro de la misma carta o no hay lugar, se cambia por el nuevo cuando se puede.
          const d = bdContent.items![id];
          const rest = f.items.filter((x) => bdContent.items![x].scenario !== d.scenario && (d.slot === 'pocket') === (bdContent.items![x].slot === 'pocket'));
          const others = f.items.filter((x) => (d.slot === 'pocket') !== (bdContent.items![x].slot === 'pocket'));
          const swap = [...others, ...rest, id];
          if (!equipError(swap.map((x) => bdContent.items![x]), lvl)) f.items = swap;
          else return toast(err);
        } else f.items.push(id);
      }
      render();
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
  for (const b of q('[data-askuse]')) b.onclick = () => act(() => answerItemAsk(s, [b.dataset.askuse!]));
  for (const b of q('[data-askno]')) b.onclick = () => act(() => answerItemAsk(s, []));
  for (const b of q('[data-useitem]'))
    b.onclick = () => {
      const id = b.dataset.useitem!;
      const d = s.defs.items![id];
      if (Array.isArray(d.effects)) return act(() => heroUseItem(s, id));
      const conds = s.hero.conditions.filter((c) => NEGATIVE.includes(c.c));
      if (!('control' in d.effects) && conds.length === 1) return act(() => heroUseItem(s, id, { condition: conds[0].c }));
      ui.itemUse = { id };
      render();
    };
  for (const b of q('[data-itemcond]'))
    b.onclick = () => {
      const id = ui.itemUse!.id;
      ui.itemUse = null;
      act(() => heroUseItem(s, id, { condition: b.dataset.itemcond as BdCondition }));
    };
  for (const b of q('[data-itemcancel]'))
    b.onclick = () => {
      ui.itemUse = null;
      render();
    };
  for (const b of q('[data-itemok]'))
    b.onclick = () => {
      const u = ui.itemUse!;
      ui.itemUse = null;
      act(() => heroUseItem(s, u.id, { targets: [u.target!], ...(u.moveTo ? { moveTo: u.moveTo } : {}) }));
    };
  for (const b of q('[data-atkitem]'))
    b.onclick = () => {
      const p = ui.pick!;
      const c = p.choices[p.itemAt!];
      const id = b.dataset.atkitem!;
      c.items = c.items?.includes(id) ? c.items.filter((x) => x !== id) : [...(c.items ?? []), id];
      render();
    };
  for (const b of q('[data-atkgo]'))
    b.onclick = () => {
      ui.pick!.itemAt = undefined;
      advancePick();
    };
  for (const b of q('[data-dismiss]'))
    b.onclick = () => {
      const a = s.active.find((x) => x.card.id === b.dataset.dismiss);
      if (a?.duration === 'persistent' && confirm('¿Retirar esta carta activa? Pierdes su efecto y vuelve a tu mano o descarte.')) act(() => dismissActive(s, b.dataset.dismiss!));
    };
  for (const b of q('[data-shortrest]')) b.onclick = () => act(() => shortRest(s));
  for (const b of q('[data-skiprest]')) b.onclick = () => act(() => skipRest(s));
  for (const b of q('[data-reroll]')) b.onclick = () => act(() => shortRestReroll(s));
  for (const b of q('[data-confirmrest]')) b.onclick = () => act(() => confirmShortRest(s));
  for (const b of q('[data-longmark]'))
    b.onclick = (ev) => {
      ev.stopPropagation();
      ui.loseSel = ui.loseSel === b.dataset.longmark ? null : b.dataset.longmark!;
      render();
    };
  for (const b of q('[data-longlose]'))
    b.onclick = () => {
      const id = b.dataset.longlose;
      if (!id) return;
      ui.loseSel = null;
      act(() => heroLongRest(s, id));
    };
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
      const u = ui.itemUse;
      if (u?.target && itemHighlights(s).moves.has(k)) {
        ui.itemUse = null;
        act(() => heroUseItem(s, u.id, { targets: [u.target!], moveTo: parseKey(k) }));
        return;
      }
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
      const u = ui.itemUse;
      if (u && !u.target && itemHighlights(s).targets.has(id)) {
        u.target = id;
        render();
        return;
      }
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
  for (const b of q('[data-take]'))
    b.onclick = () => {
      ui.negSel = null;
      ui.discardB = [];
      act(() => resolveDamage(s, { type: 'take' }));
    };
  for (const b of q('[data-negsel]'))
    b.onclick = (ev) => {
      ev.stopPropagation();
      const [tag, id] = b.dataset.negsel!.split('|');
      if (tag === 'B') {
        ui.negSel = null;
        ui.discardB = ui.discardB.includes(id) ? ui.discardB.filter((x) => x !== id) : [...ui.discardB, id].slice(-2);
      } else {
        ui.discardB = [];
        const type = tag === 'A' ? 'discardA' : 'lose';
        ui.negSel = ui.negSel?.type === type && ui.negSel.id === id ? null : { type, id };
      }
      render();
    };
  for (const b of q('[data-negok]'))
    b.onclick = () => {
      const n = ui.negSel;
      const ids = ui.discardB;
      ui.negSel = null;
      ui.discardB = [];
      if (ids.length === 2) act(() => resolveDamage(s, { type: 'discardB', cardIds: ids }));
      else if (n?.type === 'discardA') act(() => resolveDamage(s, { type: 'discardA', cardId: n.id }));
      else if (n?.type === 'lose') act(() => resolveDamage(s, { type: 'lose', cardId: n.id }));
    };
}

function startGame(n: number, upgrades: string[], items: string[], difficulty: string) {
  const hero = currentHero();
  ui.s = createGame(bdContent, n, hero, upgrades, Date.now() % 2147483647, { items, difficulty });
  const p = loadProgress();
  saveProgress({ ...p, difficulty, equipBy: { ...p.equipBy, [hero]: items } });
  ui.itemUse = null;
  ui.fxSeen = ui.s.fxSeq ?? 0;
  ui.flow = { kind: 'game' };
  ui.pick = null;
  save();
  render();
  autoStep();
}

// ---------- Animaciones ----------

const SVGNS = 'http://www.w3.org/2000/svg';
const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const FAST = () => (typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches ? 0.4 : 1);

/** Tira de cuadros que se reproduce una vez sobre el mapa (o dentro de una figura). */
function playStrip(parent: Element, st: Strip, x: number, y: number, size: number, fps: number, opts: { flip?: boolean; frame?: number; keep?: boolean; rot?: number; loops?: number } = {}) {
  const fs = opts.frame ?? st.px ?? 64;
  const g = document.createElementNS(SVGNS, 'g');
  const tf: string[] = [];
  if (opts.flip) tf.push(`translate(${2 * x} 0) scale(-1 1)`);
  if (opts.rot) tf.push(`rotate(${opts.rot} ${x} ${y})`);
  if (tf.length) g.setAttribute('transform', tf.join(' '));
  g.setAttribute('class', 'noev');
  const svg = document.createElementNS(SVGNS, 'svg');
  svg.setAttribute('x', String(x - size / 2));
  svg.setAttribute('y', String(y - size / 2));
  svg.setAttribute('width', String(size));
  svg.setAttribute('height', String(size));
  svg.setAttribute('viewBox', `0 0 ${fs} ${fs}`);
  const img = document.createElementNS(SVGNS, 'image');
  img.setAttribute('href', ASSET(st.file));
  img.setAttribute('width', String(fs * st.frames));
  img.setAttribute('height', String(fs));
  img.setAttribute('style', 'image-rendering:pixelated');
  svg.appendChild(img);
  g.appendChild(svg);
  parent.appendChild(g);
  return new Promise<Element>((res) => {
    let i = 0;
    const total = st.frames * (opts.loops ?? 1);
    const tick = () => {
      img.setAttribute('x', String(-(i % st.frames) * fs));
      i += 1;
      if (i < total) setTimeout(tick, (1000 / fps) * FAST());
      else
        setTimeout(() => {
          if (!opts.keep) g.remove();
          res(g);
        }, (1000 / fps) * FAST());
    };
    tick();
  });
}

function popup(svg: Element, x: number, y: number, text: string, cls: string) {
  const el = document.createElementNS(SVGNS, 'text');
  el.setAttribute('x', String(x));
  el.setAttribute('y', String(y));
  el.setAttribute('class', `pop ${cls} noev`);
  el.textContent = text;
  svg.appendChild(el);
  el.animate([{ transform: 'translate(0,0)', opacity: 1 }, { transform: 'translate(0,-26px)', opacity: 1, offset: 0.6 }, { transform: 'translate(0,-34px)', opacity: 0 }], {
    duration: 900 * FAST(),
    easing: 'ease-out',
  });
  setTimeout(() => el.remove(), 950 * FAST());
}

async function playFx(s: State, list: Fx[]) {
  const svg = root.querySelector('svg.map');
  if (!svg) return;
  const figEl = (id: string) => svg.querySelector<SVGGElement>(`[data-fig="${id}"]`);
  const pos = new Map<string, Hex>();
  for (const f of [s.hero, ...s.enemies]) pos.set(f.id, f.pos);
  // Los que mueren en esta tanda vuelven como fantasma hasta su animación de muerte.
  for (const e of list)
    if (e.t === 'die' && !figEl(e.id)) {
      const c = center(s, e.pos);
      const g = document.createElementNS(SVGNS, 'g');
      g.setAttribute('class', 'fig enemy ghost');
      g.setAttribute('data-fig', e.id);
      g.innerHTML = sprite(lookOf(s, e.defId).file, lookOf(s, e.defId).frames, c.x, c.y - 2, figSize(s, e.defId), 0.7, lookOf(s, e.defId).px);
      svg.appendChild(g);
      pos.set(e.id, e.pos);
    }
  // Posición final de cada figura y desplazamiento actual (para que todos partan desde donde estaban).
  const off = new Map<string, { x: number; y: number }>();
  const setOff = (id: string, k: string) => {
    const a = center(s, parseKey(k)), b = center(s, pos.get(id)!);
    const o = { x: a.x - b.x, y: a.y - b.y };
    off.set(id, o);
    const el = figEl(id);
    if (el) el.style.transform = `translate(${o.x}px, ${o.y}px)`;
  };
  const firstMove = new Set<string>();
  for (const e of list)
    if (e.t === 'move' && !firstMove.has(e.id) && pos.has(e.id)) {
      firstMove.add(e.id);
      setOff(e.id, e.path[0]);
    }
  const at = (id: string) => {
    const p = center(s, pos.get(id) ?? s.hero.pos);
    const o = off.get(id) ?? { x: 0, y: 0 };
    return { x: p.x + o.x, y: p.y + o.y };
  };
  const look = (id: string) => {
    if (id === 'hero') return lookOf(s, 'hero');
    const f = s.enemies.find((x) => x.id === id);
    return lookOf(s, f?.defId ?? '');
  };
  const sizeOf = (id: string) => figSize(s, id === 'hero' ? 'hero' : s.enemies.find((x) => x.id === id)?.defId ?? '');

  for (const e of list) {
    if (e.t === 'move') {
      const el = figEl(e.id);
      if (!el || e.path.length < 2) continue;
      const lk = look(e.id);
      const segs = e.path.length - 1;
      // Caminar: 1 a 2 s hasta el destino, casilla por casilla (el camino ya rodea obstáculos).
      // Saltar o volar: un arco directo. Empujes y atracciones: rápidos.
      const total = (e.forced ? 260 * segs : e.jump ? Math.min(1600, Math.max(1000, 320 * segs)) : Math.min(2000, Math.max(1000, 420 * segs))) * FAST();
      const step = total / segs;
      const rel = (k: string) => {
        const a = center(s, parseKey(k)), b = center(s, pos.get(e.id)!);
        return { x: a.x - b.x, y: a.y - b.y };
      };
      let frames: Keyframe[] = e.path.map((k) => {
        const o = rel(k);
        return { transform: `translate(${o.x}px, ${o.y}px)` };
      });
      if (e.jump) {
        const a = rel(e.path[0]), b = rel(e.path[segs]);
        const lift = 18 + 6 * Math.min(segs, 4);
        frames = Array.from({ length: 11 }, (_, i) => i / 10).map((t) => ({
          transform: `translate(${a.x + (b.x - a.x) * t}px, ${a.y + (b.y - a.y) * t - lift * 4 * t * (1 - t)}px)`,
        }));
      }
      const goLeft = center(s, parseKey(e.path[segs])).x < center(s, parseKey(e.path[0])).x;
      el.classList.add('moving');
      let runner: Promise<Element> | null = null;
      if (lk.run) {
        el.classList.add('acting');
        const c = center(s, pos.get(e.id)!);
        const loops = Math.max(1, Math.ceil(total / ((1000 / 14) * lk.run.frames * FAST())));
        runner = playRun(el, lk.run, loops, c.x, c.y - 2, sizeOf(e.id), goLeft);
      }
      if (!e.jump)
        for (let i = 1; i < e.path.length; i++) {
          const p = center(s, parseKey(e.path[i - 1]));
          setTimeout(() => void playStrip(svg, { file: 'fx-polvo.png', frames: 8 }, p.x, p.y + 12, 26, 20, { frame: 48 }), step * (i - 1));
        }
      await el.animate(frames, { duration: total, easing: 'linear', fill: 'forwards' }).finished;
      setOff(e.id, e.path[e.path.length - 1]);
      el.getAnimations().forEach((a) => a.cancel());
      if (runner) await runner;
      el.classList.remove('moving', 'acting');
    } else if (e.t === 'attack') {
      const a = figEl(e.from), b = figEl(e.to);
      const pa = at(e.from), pb = at(e.to);
      const lk = look(e.from);
      const left = pb.x < pa.x;
      const anim: Promise<unknown>[] = [];
      if (a) {
        a.classList.add('acting');
        const sc = lk.atkScale ?? 1;
        const c = center(s, pos.get(e.from)!);
        anim.push(playStrip(a, lk.atk, c.x, c.y - 2, sizeOf(e.from) * sc, 12, { frame: lk.atk.px ?? 64 * sc, flip: e.from === 'hero' ? left : false }));
        if (!e.ranged) {
          const dx = (pb.x - pa.x) * 0.3, dy = (pb.y - pa.y) * 0.3;
          const o = off.get(e.from) ?? { x: 0, y: 0 };
          a.animate(
            [{ transform: `translate(${o.x}px, ${o.y}px)` }, { transform: `translate(${o.x + dx}px, ${o.y + dy}px)` }, { transform: `translate(${o.x}px, ${o.y}px)` }],
            { duration: 330 * FAST(), easing: 'ease-in-out' },
          );
        }
      }
      if (e.ranged) {
        const dot = document.createElementNS(SVGNS, 'circle');
        dot.setAttribute('r', '4');
        dot.setAttribute('class', 'shot noev');
        dot.setAttribute('cx', String(pa.x));
        dot.setAttribute('cy', String(pa.y));
        svg.appendChild(dot);
        await wait(140 * FAST());
        await dot.animate([{ transform: 'translate(0,0)' }, { transform: `translate(${pb.x - pa.x}px, ${pb.y - pa.y}px)` }], { duration: 260 * FAST(), easing: 'ease-in', fill: 'forwards' }).finished;
        dot.remove();
        void playStrip(svg, { file: 'fx-golpe.png', frames: 8 }, pb.x, pb.y, 46, 18, { frame: 64 });
      } else {
        await wait(170 * FAST());
        void playStrip(svg, { file: 'fx-corte.png', frames: 3 }, pb.x, pb.y - 2, 58, 14, { frame: 96, flip: left, rot: Math.round(Math.random() * 50 - 25) });
      }
      if (b) b.classList.add('flash');
      popup(svg, pb.x, pb.y - 18, e.dmg > 0 ? `−${e.dmg}` : '0', e.to === 'hero' ? 'bad' : 'dmg');
      await Promise.all(anim);
      a?.classList.remove('acting');
      await wait(180 * FAST());
      b?.classList.remove('flash');
    } else if (e.t === 'mod') {
      await playDice(s, e);
    } else if (e.t === 'hit') {
      const p = at(e.id);
      const b = figEl(e.id);
      b?.classList.add('flash');
      void playStrip(svg, { file: 'fx-golpe.png', frames: 8 }, p.x, p.y, 46, 18, { frame: 64 });
      popup(svg, p.x, p.y - 18, `−${e.amount}`, e.id === 'hero' ? 'bad' : 'dmg');
      await wait(420 * FAST());
      b?.classList.remove('flash');
    } else if (e.t === 'heal') {
      const p = at(e.id);
      popup(svg, p.x, p.y - 18, '+', 'heal');
      await wait(300 * FAST());
    } else if (e.t === 'die') {
      const el = figEl(e.id);
      const lk = lookOf(s, e.defId);
      if (!el) continue;
      el.classList.add('acting');
      const c = center(s, e.pos);
      if (lk.die) await playStrip(el, lk.die, c.x, c.y - 2, figSize(s, e.defId), 16, { keep: true });
      await el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 250 * FAST(), fill: 'forwards' }).finished;
      el.remove();
    }
  }
}

// Dado de 6 caras con los símbolos de las 3 columnas (− ○ +), cada uno en dos caras opuestas.
const SYM = [
  '<svg viewBox="0 0 40 40"><rect x="7" y="16.5" width="26" height="7" rx="3.5"/></svg>',
  '<svg viewBox="0 0 40 40"><circle cx="20" cy="20" r="10.5" fill="none" stroke-width="6"/></svg>',
  '<svg viewBox="0 0 40 40"><path d="M16.5 7.5h7v9h9v7h-9v9h-7v-9h-9v-7h9z" stroke-linejoin="round" stroke-width="1.5"/></svg>',
];
// cara: [símbolo, giro X, giro Y que la deja al frente]
const FACES: [string, number, number, number][] = [
  ['front', 0, 0, 0], ['back', 0, 0, 180], ['right', 1, 0, -90], ['left', 1, 0, 90], ['top', 2, -90, 0], ['bottom', 2, 90, 0],
];
const cubeHtml = () => `<div class="cube">${FACES.map(([f, k]) => `<div class="face ${f}">${SYM[k]}</div>`).join('')}</div>`;

/**
 * Dado de modificadores: muestra el dado y la tabla completa con la fila en juego,
 * espera a que el jugador toque «Tirar», rueda, cae en una columna (1-3) y marca la casilla.
 */
async function playDice(s: State, e: Extract<Fx, { t: 'mod' }>) {
  const nameOf = (id?: string) => (!id ? '' : id === 'hero' ? s.defs.hero.name : s.enemies.find((f) => f.id === id)?.name ?? '');
  const mine = e.id === 'hero';
  const who = mine ? `${esc(nameOf('hero'))} ataca${e.to ? ` a ${esc(nameOf(e.to))}` : ''}` : `${esc(nameOf(e.id))} te ataca`;
  const table = e.table ?? [e.cells];
  const rowAt = e.table ? e.row : 0;
  const ov = document.createElement('div');
  ov.className = 'dice-ov';
  const rows = table
    .map(
      (r, i) => `<tr class="${i === rowAt ? 'on' : ''}"><th>${i === rowAt ? '▶' : ''}${i + 1}</th>${r
        .map((c, j) => `<td${i === rowAt ? ` data-col="${j}"` : ''}>${esc(modLabel(c))}</td>`)
        .join('')}</tr>`,
    )
    .join('');
  ov.innerHTML = `<div class="dice ${mine ? 'd-mine' : 'd-foe'}">
    <div class="d-who">${who}</div>
    <div class="d-val">Ataque ${e.value}${e.two ? ` · <b>${e.two === 'adv' ? 'ventaja: 2 dados, el mejor' : 'desventaja: 2 dados, el peor'}</b>` : ''}</div>
    <div class="d-dice">${e.picks.map(() => `<div class="die3d"><div class="shadow"></div>${cubeHtml()}</div>`).join('')}</div>
    <table class="d-table"><thead><tr><th>Fila</th>${SYM.map((x) => `<th><i>${x}</i></th>`).join('')}</tr></thead><tbody>${rows}</tbody></table>
    <div class="d-res">&nbsp;</div>
    <button class="btn d-roll">🎲 Tirar</button>
  </div>`;
  root.appendChild(ov);
  const T = FAST();
  ov.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 160 * T });
  const dice = [...ov.querySelectorAll<HTMLElement>('.die3d')];
  // En reposo: cada dado muestra una cara al azar y se balancea un poco.
  const idle = dice.map((d) => {
    const [, , rx, ry] = FACES[Math.floor(Math.random() * FACES.length)];
    d.querySelector<HTMLElement>('.cube')!.style.transform = `rotateX(${rx - 18}deg) rotateY(${ry + 24}deg)`;
    return d.animate([{ transform: 'translateY(0)' }, { transform: 'translateY(-4px)' }, { transform: 'translateY(0)' }], { duration: 1200, iterations: Infinity, easing: 'ease-in-out' });
  });
  const btn = ov.querySelector<HTMLButtonElement>('.d-roll')!;
  ov.querySelector<HTMLElement>('tr.on')?.scrollIntoView?.({ block: 'nearest' });
  await new Promise<void>((r) => (btn.onclick = () => r()));
  btn.disabled = true;
  btn.textContent = '…';
  idle.forEach((a) => a.cancel());
  const rolls = dice.map((d, i) => {
    const opts = FACES.filter((f) => f[1] === e.picks[i]);
    const [, , rx, ry] = opts[Math.floor(Math.random() * opts.length)];
    const sx = (Math.random() < 0.5 ? -1 : 1) * (720 + Math.floor(Math.random() * 3) * 90);
    const sy = (Math.random() < 0.5 ? -1 : 1) * (540 + Math.floor(Math.random() * 3) * 90);
    const cube = d.querySelector<HTMLElement>('.cube')!;
    const dur = (1000 + i * 140) * T;
    const spin = cube.animate(
      [
        { transform: `rotateX(${rx + sx}deg) rotateY(${ry + sy}deg) rotateZ(${Math.random() * 90}deg)` },
        { transform: `rotateX(${rx + sx * 0.15}deg) rotateY(${ry + sy * 0.1}deg) rotateZ(8deg)`, offset: 0.7 },
        { transform: `rotateX(${rx}deg) rotateY(${ry}deg) rotateZ(0deg)` },
      ],
      { duration: dur, easing: 'cubic-bezier(.2,.7,.3,1)', fill: 'forwards' },
    );
    // Salta desde la mano y rebota dos veces en la mesa.
    d.animate(
      [
        { transform: 'translate(0, 0)' },
        { transform: `translate(${(i ? 1 : -1) * 18}px, -46px)`, offset: 0.25 },
        { transform: 'translate(0, 4px)', offset: 0.5 },
        { transform: 'translate(0, -14px)', offset: 0.68 },
        { transform: 'translate(0, 2px)', offset: 0.84 },
        { transform: 'translate(0, -3px)', offset: 0.93 },
        { transform: 'translate(0, 0)' },
      ],
      { duration: dur, easing: 'ease-out', fill: 'forwards' },
    );
    return spin.finished;
  });
  await Promise.all(rolls);
  dice.forEach((d, i) => {
    if (dice.length > 1 && i !== e.used) d.classList.add('lost');
  });
  const col = e.picks[e.used];
  for (const c of ov.querySelectorAll<HTMLElement>('td[data-col]')) {
    const k = Number(c.dataset.col);
    if (k === col) c.classList.add('hit');
    else if (e.picks.includes(k)) c.classList.add('alt');
  }
  const res = ov.querySelector<HTMLElement>('.d-res')!;
  res.textContent = `${e.value} ${modLabel(e.cells[col])} → ${e.total}`;
  res.animate([{ transform: 'scale(.6)', opacity: 0 }, { transform: 'scale(1.15)', opacity: 1 }, { transform: 'scale(1)', opacity: 1 }], { duration: 260 * T, fill: 'forwards' });
  btn.style.visibility = 'hidden';
  await wait(1300 * T);
  await ov.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 220 * T, fill: 'forwards' }).finished;
  ov.remove();
}

/** Tira de carrera en bucle durante el desplazamiento. */
function playRun(parent: Element, st: Strip, loops: number, x: number, y: number, size: number, flip: boolean) {
  return playStrip(parent, st, x, y, size, 14, { flip, loops });
}
