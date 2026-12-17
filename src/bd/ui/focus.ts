// Cursor de foco del teclado. El estado vive en `ui.cursor` (no en el DOM): tras cada render se
// etiquetan los elementos con `data-fid` estables y se vuelve a marcar el que corresponde.
// PUNTO DE ENCHUFE (backend): cuando exista `legalActions(s)`, `candidates()` puede filtrar/ordenar
// con esas acciones en lugar de recorrer el DOM.
import { key } from '../../engine/hex';
import { ui } from './state';
import type { Zone } from './state';

const SVGNS = 'http://www.w3.org/2000/svg';

/** Todo lo que se puede activar. `button[data-fig]` son las fichas de enemigo; las figuras del mapa se alcanzan por su casilla. */
export const INTERACTIVE = [
  '[data-go]', '[data-inishift]', '[data-inino]', '[data-tutorial]', '[data-tutnext]', '[data-tutskip]', '[data-tutretry]', '[data-tutend]', '[data-sc]', '[data-continue]', '[data-login]', '[data-hero]', '[data-up]', '[data-start]', '[data-diff]', '[data-equip]',
  '[data-card]', '[data-play]', '[data-longrest]', '[data-askuse]', '[data-askno]', '[data-useitem]', '[data-itemcond]', '[data-itemcancel]',
  '[data-itemok]', '[data-atkitem]', '[data-atkgo]', '[data-haste]', '[data-splashrot]', '[data-splashset]', '[data-splashok]', '[data-flipsel]', '[data-flipok]', '[data-dismiss]', '[data-shortrest]', '[data-skiprest]', '[data-reroll]',
  '[data-confirmrest]', '[data-longmark]', '[data-longlose]', '[data-half]', '[data-cancel]', '[data-skip]', '[data-next]', '[data-area]',
  '[data-take]', '[data-negsel]', '[data-negok]', '[data-speed]', '[data-hints]', '[data-pause]', '[data-log]', '[data-dlg]', '[data-info-close]',
  'button[data-fig]', '[data-legend]', 'polygon[data-hex]', '.d-roll', '.h-opt', '[data-flip]:not(:has(.mark))',
].join(',');

const ATTRS = ['go', 'inishift', 'inino', 'tutorial', 'tutnext', 'tutskip', 'tutretry', 'tutend', 'sc', 'continue', 'login', 'hero', 'up', 'start', 'diff', 'equip', 'card', 'play', 'longrest', 'askuse', 'askno', 'useitem', 'itemcond',
  'itemcancel', 'itemok', 'atkitem', 'atkgo', 'haste', 'splashrot', 'splashset', 'splashok', 'flipsel', 'flipok', 'dismiss', 'shortrest', 'skiprest', 'reroll', 'confirmrest', 'longmark', 'longlose', 'half', 'cancel',
  'skip', 'next', 'area', 'take', 'negsel', 'negok', 'speed', 'hints', 'pause', 'log', 'dlg', 'info-close', 'fig', 'hex', 'flip', 'legend'];

const modalRoot = (): HTMLElement | null => {
  const all = [...document.querySelectorAll<HTMLElement>('.dialog-ov, .dice-ov, .sheet')];
  return all.length ? all[all.length - 1] : null;
};
export const hasModal = () => !!modalRoot();

const visible = (el: Element) => (el as HTMLElement).getClientRects().length > 0 && !(el as HTMLButtonElement).disabled;

const fidOf = (el: HTMLElement): string => {
  if (el.classList.contains('d-roll')) return 'roll';
  if (el.classList.contains('h-opt')) return 'home:' + (el.textContent ?? '').trim();
  for (const a of ATTRS) if (el.hasAttribute('data-' + a)) return `${a}:${el.getAttribute('data-' + a)}`;
  return 'x:' + (el.textContent ?? '').trim().slice(0, 20);
};

export const zoneOf = (el: Element): Zone => {
  const m = modalRoot();
  if (m && m.contains(el)) return 'modal';
  if (el.closest('svg.map')) return 'map';
  if (el.closest('.foes')) return 'foes';
  return 'main';
};

/** Pone `data-fid` único a todo lo activable de la pantalla. */
export function tagFocusables() {
  const seen = new Map<string, number>();
  for (const el of document.querySelectorAll<HTMLElement>(INTERACTIVE)) {
    let f = fidOf(el);
    const n = seen.get(f) ?? 0;
    seen.set(f, n + 1);
    if (n) f += '#' + n;
    el.dataset.fid = f;
  }
}

/** Elementos a los que puede ir el cursor ahora (si hay hoja o diálogo, solo los de ella). */
export function candidates(zone?: Zone): HTMLElement[] {
  const m = modalRoot();
  const all = [...document.querySelectorAll<HTMLElement>('[data-fid]')].filter(visible);
  if (m) return all.filter((e) => m.contains(e));
  return all.filter((e) => (zone ? zoneOf(e) === zone : true));
}

export const zonesAvailable = (): Zone[] => {
  if (hasModal()) return ['modal'];
  return (['map', 'main', 'foes'] as Zone[]).filter((z) => candidates(z).length);
};

const center = (el: Element) => {
  const r = el.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
};

function heroPolygon(): HTMLElement | null {
  const s = ui.s;
  return s ? document.querySelector<HTMLElement>(`polygon[data-hex="${key(s.hero.pos)}"]`) : null;
}

/** Casillas elegibles ahora: verdes/rojas (mover, área) y las de los enemigos marcados como objetivo. */
function validHexes(): HTMLElement[] {
  const out = [...document.querySelectorAll<HTMLElement>('polygon.move, polygon.area')];
  const s = ui.s;
  if (s)
    for (const g of document.querySelectorAll<HTMLElement>('g.fig.target')) {
      const f = s.enemies.find((e) => e.id === g.dataset.fig);
      const hx = f ? key(f.pos) : g.dataset.fig === 'bell' ? s.rules?.bell?.key : undefined;
      const p = hx && document.querySelector<HTMLElement>(`polygon[data-hex="${hx}"]`);
      if (p) out.push(p);
    }
  return out;
}

/** Casilla inicial del mapa: la elegible más cercana al héroe; si no hay elección, la del héroe. */
function mapDefault(): HTMLElement | null {
  const v = validHexes();
  const h = heroPolygon();
  if (v.length && h) {
    const c = center(h);
    const d = (e: Element) => { const p = center(e); return (p.x - c.x) ** 2 + (p.y - c.y) ** 2; };
    return v.reduce((a, b) => (d(b) < d(a) ? b : a));
  }
  return v[0] ?? h;
}

function fallback(list: HTMLElement[]) {
  soft = true;
  return list.find((e) => !e.closest('.top, .log')) ?? list[0];
}

function defaultIn(zone: Zone): HTMLElement | null {
  const list = candidates(zone);
  if (!list.length) return null;
  if (zone === 'map') return mapDefault() ?? list[0];
  const pick = (sel: string) => list.find((e) => e.matches(sel));
  if (zone === 'modal')
    return pick('.d-roll') ?? pick('[data-dlg="yes"]') ?? pick('.btn:not(.alt)') ?? list[0];
  return pick('.h-opt.on') ?? pick('[data-hero].on') ?? pick('.sc:not(.done)') ?? pick('[data-sc]') ?? pick('[data-card]') ?? pick('[data-longmark]') ?? pick('[data-longrest]') ?? pick('[data-half]') ?? pick('.btn:not(.alt):not([data-go])') ?? fallback(list);
}

const byFid = (fid: string) => document.querySelector<HTMLElement>(`[data-fid="${CSS.escape(fid)}"]`);

export function setCursor(el: HTMLElement, resetMem = true) {
  const c = center(el);
  ui.cursor = { zone: zoneOf(el), fid: el.dataset.fid!, x: c.x, y: c.y };
  if (resetMem) {
    ui.memX = c.x;
    ui.memY = c.y;
  }
}

function paint(el: HTMLElement) {
  for (const o of document.querySelectorAll('.kb-focus')) o.classList.remove('kb-focus');
  for (const o of document.querySelectorAll('.hexcur')) o.remove();
  if (el.tagName.toLowerCase() === 'polygon') {
    const svg = (el as unknown as SVGElement).ownerSVGElement!;
    const p = document.createElementNS(SVGNS, 'polygon');
    p.setAttribute('points', el.getAttribute('points')!);
    p.setAttribute('class', 'hexcur noev');
    svg.appendChild(p);
  } else {
    el.classList.add('kb-focus');
    el.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  }
  document.body.classList.add('kb-on');
}

/** Vuelve a dibujar el foco después de pintar la pantalla. Nunca lo pierde: si el elemento ya no está, busca el más cercano. */
let lastFlow = '';
/** El cursor se puso por descarte (aún no hay lo principal): se reevalúa en cada pintado hasta que el jugador lo mueva. */
let soft = false;
export function applyCursor() {
  const sig = ui.flow.kind + '|' + (ui.flow.kind === 'game' ? ui.s?.phase : '');
  if (lastFlow !== sig) {
    lastFlow = sig;
    ui.cursor = null; // pantalla nueva: el foco empieza en lo principal
  }
  for (const o of document.querySelectorAll('.kb-focus')) o.classList.remove('kb-focus');
  for (const o of document.querySelectorAll('.hexcur')) o.remove();
  document.body.classList.toggle('kb-on', ui.kb);
  if (!ui.kb) return;
  const list = candidates();
  if (!list.length) return;
  let el = ui.cursor ? byFid(ui.cursor.fid) : null;
  let fresh = false;
  if (!el || !list.includes(el) || soft) {
    soft = false;
    el = recover(list);
    fresh = true;
  }
  if (el) {
    setCursor(el, fresh);
    paint(el);
  }
}

function recover(list: HTMLElement[]): HTMLElement | null {
  const prev = ui.cursor;
  if (hasModal()) return defaultIn('modal');
  // Eligiendo en el mapa (casillas verdes o enemigos marcados): el foco salta al mapa.
  if ((ui.pick || ui.itemUse) && prev?.zone !== 'map' && document.querySelector('polygon.move, polygon.area, g.fig.target')) return defaultIn('map');
  if (prev && prev.zone !== 'modal') return defaultIn(prev.zone) ?? defaultIn('main') ?? list[0];
  return defaultIn('main') ?? list[0];
}

export type Dir = 'left' | 'right' | 'up' | 'down';

/** Flecha: el candidato más cercano en esa dirección (en el mapa recuerda la columna/fila para que subir y bajar no se desvíe). */
export function moveCursor(dir: Dir) {
  soft = false;
  const list = candidates(hasModal() ? undefined : ui.cursor?.zone);
  const cur = ui.cursor ? byFid(ui.cursor.fid) : null;
  if (!cur || !list.includes(cur)) return applyCursor();
  const c = center(cur);
  const horiz = dir === 'left' || dir === 'right';
  const alongOf = (p: { x: number; y: number }) => (dir === 'right' ? p.x - c.x : dir === 'left' ? c.x - p.x : dir === 'down' ? p.y - c.y : c.y - p.y);
  const perpOf = (p: { x: number; y: number }) => (horiz ? Math.abs(p.y - ui.memY) : Math.abs(p.x - ui.memX));
  let best: HTMLElement | null = null, bs = Infinity;
  const isHex = cur.tagName.toLowerCase() === 'polygon';
  if (isHex) {
    // Vecinos reales de la cuadrícula: los que están a una casilla de distancia (con tolerancia).
    const hexes = list.filter((e) => e !== cur && e.tagName.toLowerCase() === 'polygon');
    const dists = hexes.map((e) => { const p = center(e); return Math.hypot(p.x - c.x, p.y - c.y); });
    const w = Math.min(...dists, Infinity);
    const valid = new Set(validHexes());
    const near = hexes.filter((e, i) => dists[i] <= w * 1.15 && alongOf(center(e)) > 3);
    const pickBy = (arr: HTMLElement[]) => {
      let b: HTMLElement | null = null, s = Infinity;
      for (const e of arr) {
        const p = center(e);
        const sc = Math.round(perpOf(p)) * 1000 + alongOf(p);
        if (sc < s) { s = sc; b = e; }
      }
      return b;
    };
    if (valid.size) {
      // Eligiendo: salta entre casillas elegibles (vecina primero, si no la más cercana en esa dirección).
      best = pickBy(near.filter((e) => valid.has(e)));
      if (!best) {
        for (const e of hexes) {
          if (!valid.has(e)) continue;
          const p = center(e), al = alongOf(p);
          if (al < 3) continue;
          const sc = al + perpOf(p) * 2;
          if (sc < bs) { bs = sc; best = e; }
        }
      }
    }
    best = best ?? pickBy(near);
  }
  if (!best) {
    for (const e of list) {
      if (e === cur) continue;
      const p = center(e);
      const along = alongOf(p);
      if (along < 3) continue;
      const sc = along + perpOf(p) * 2;
      if (sc < bs) { bs = sc; best = e; }
    }
  }
  if (!best) return;
  setCursor(best, false);
  const p = center(best);
  if (horiz) ui.memX = p.x;
  else ui.memY = p.y;
  paint(best);
}

/** Atajo N / Mayús+N: salta a la siguiente (o anterior) casilla elegible o enemigo marcado, de la más cercana al héroe a la más lejana. */
export function nextValid(back: boolean): boolean {
  const v = validHexes();
  const h = heroPolygon();
  if (!v.length) return false;
  soft = false;
  const o = h ? center(h) : { x: 0, y: 0 };
  const d = (e: Element) => { const p = center(e); return (p.x - o.x) ** 2 + (p.y - o.y) ** 2; };
  const sorted = [...new Set(v)].sort((a, b) => d(a) - d(b));
  const cur = ui.cursor ? byFid(ui.cursor.fid) : null;
  const i = cur ? sorted.indexOf(cur) : -1;
  const el = sorted[i < 0 ? (back ? sorted.length - 1 : 0) : (i + (back ? sorted.length - 1 : 1)) % sorted.length];
  setCursor(el);
  paint(el);
  return true;
}

export function cycleZone(back: boolean) {
  soft = false;
  const zs = zonesAvailable();
  if (zs.length < 2) return;
  const i = Math.max(0, zs.indexOf(ui.cursor?.zone ?? 'main'));
  const z = zs[(i + (back ? zs.length - 1 : 1)) % zs.length];
  const el = defaultIn(z);
  if (el) {
    setCursor(el);
    paint(el);
  }
}

export const focusedEl = (): HTMLElement | null => (ui.cursor ? byFid(ui.cursor.fid) : null);

/** Lleva el cursor a un elemento (p. ej. al abrir el dado). */
export function refocus() {
  if (!ui.kb) return;
  tagFocusables();
  ui.cursor = null;
  applyCursor();
}
