// Entrada: teclado (cursor de foco), mantener el dedo 400 ms (información) y bloqueo del menú contextual.
// Esquema de teclas:
//   Flechas / WASD  mover el cursor (casillas del mapa, cartas, botones)
//   Enter / Espacio confirmar   ·   Esc / Retroceso volver   ·   Tab / Mayús+Tab cambiar de zona (mapa, mano, enemigos)
//   1–4 elegir carta (en tu turno 1–2 = mitad de arriba, Mayús+1–2 = mitad de abajo)   ·   P jugar   ·   R descansar
//   N / Mayús+N  siguiente / anterior casilla u objetivo elegible   ·   I o ?  información   ·   F voltear carta   ·   T tirar el dado   ·   V velocidad   ·   M registro   ·   H ayuda de teclas
import { applyCursor, cycleZone, focusedEl, hasModal, moveCursor, nextValid, tagFocusables } from './focus';
import type { Dir } from './focus';
import { closeInfo, infoOpen, showInfo } from './info';
import { ui } from './state';
import { render } from './actions';
import { key } from '../../engine/hex';

const DIRS: Record<string, Dir> = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down', a: 'left', d: 'right', w: 'up', s: 'down', A: 'left', D: 'right', W: 'up', S: 'down' };

const click = (sel: string): boolean => {
  const el = document.querySelector<HTMLElement>(sel);
  if (!el || (el as HTMLButtonElement).disabled) return false;
  el.click();
  return true;
};

function activate() {
  if (ui.animating && !hasModal()) return;
  const el = focusedEl();
  if (!el) return applyCursor();
  if (el.tagName.toLowerCase() === 'polygon') {
    // En el mapa, si hay una figura en la casilla se actúa sobre ella (igual que tocarla).
    const s = ui.s;
    const k = el.dataset.hex!;
    const f = s && [s.hero, ...s.enemies.filter((e) => e.hp > 0)].find((x) => key(x.pos) === k);
    const g = f ? document.querySelector<SVGGElement>(`g[data-fig="${f.id}"]`) : s?.rules?.bell?.key === k ? document.querySelector<SVGGElement>('g[data-fig="bell"]') : null;
    (g ?? el).dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
    return;
  }
  el.click();
}

function back() {
  if (infoOpen()) return closeInfo();
  if (click('.dialog-ov [data-dlg="no"]')) return;
  const sheet = document.querySelector<HTMLElement>('.sheet[data-close]');
  if (sheet) return sheet.click();
  if (click('[data-inino]')) return;
  if (hasModal()) return;
  if (ui.flow.kind === 'game') {
    if (click('[data-itemcancel]') || click('[data-cancel]')) return;
    click('[data-pause]');
    return;
  }
  if (ui.flow.kind === 'menu') return void click('.who[data-go="heroes"]');
  click('.btn.alt[data-go]');
}

function numberKey(n: number, shift: boolean) {
  const s = ui.s;
  if (ui.flow.kind !== 'game' || !s || hasModal()) return;
  if (s.phase === 'select') return void document.querySelectorAll<HTMLElement>('[data-card]')[n - 1]?.click();
  const sel = `[data-half$="|${shift ? 'bottom' : 'top'}|0"]`;
  const cards = [...document.querySelectorAll<HTMLElement>('.hand.play .card')];
  // El número elige esa carta; si ya no ofrece esa mitad y solo otra la ofrece, se usa esa.
  const offering = cards.filter((c) => c.querySelector(sel));
  (cards[n - 1]?.querySelector<HTMLElement>(sel) ?? (offering.length === 1 ? offering[0].querySelector<HTMLElement>(sel) : null))?.click();
}

export function onKey(e: KeyboardEvent) {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  const k = e.key;
  const handled = () => {
    e.preventDefault();
    e.stopPropagation();
  };
  if (infoOpen()) {
    if (['Escape', 'Enter', ' ', 'i', 'I', '?', 'Backspace'].includes(k)) {
      handled();
      closeInfo();
    }
    return;
  }
  if (!ui.kb) {
    // La primera tecla solo muestra el cursor (salvo las de acción directa).
    if (k === 'Tab' || k in DIRS || k === 'Enter' || k === ' ' || k === 'Escape') {
      handled();
      ui.kb = true;
      tagFocusables();
      ui.cursor = null;
      applyCursor();
      if (k === 'Enter' || k === ' ') activate();
      return;
    }
    ui.kb = true;
  }
  if (k in DIRS) { handled(); return moveCursor(DIRS[k]); }
  if (k === 'Enter' || k === ' ') {
    handled();
    if (document.querySelector('.dice-ov .d-roll:not(:disabled)')) return void click('.dice-ov .d-roll');
    // Tutorial: en los pasos informativos Enter/Espacio = «Siguiente» (salvo que el cursor esté en algo permitido).
    const fe = focusedEl();
    if (ui.tut && !hasModal() && (!fe || fe.classList.contains('tut-off')) && click('[data-tutnext]')) return;
    return activate();
  }
  if (k === 'Escape' || k === 'Backspace') { handled(); return back(); }
  if (k === 'Tab') { handled(); return cycleZone(e.shiftKey); }
  if (k === 'i' || k === 'I' || k === '?') {
    handled();
    const el = focusedEl();
    if (el) showInfo(el);
    return;
  }
  if ((k === 'n' || k === 'N') && !hasModal()) { handled(); nextValid(e.shiftKey); return; }
  if (k === 'h' || k === 'H') { handled(); ui.hints = !ui.hints; return hintsRefresh(); }
  if (k === 'v' || k === 'V') { handled(); return void click('[data-speed]'); }
  if ((k === 'm' || k === 'M') && !hasModal()) { handled(); ui.showLog = !ui.showLog; return void render(); }
  if (k === 't' || k === 'T') { handled(); return void click('.d-roll'); }
  if (k === 'p' || k === 'P') { handled(); return void click('[data-play]'); }
  if (k === 'r' || k === 'R') { handled(); return void (click('[data-longrest]') || click('[data-shortrest]')); }
  if (k === 'f' || k === 'F') {
    handled();
    const el = focusedEl();
    (el?.closest<HTMLElement>('[data-flip]') ?? el?.querySelector<HTMLElement>('[data-flip]'))?.click();
    return;
  }
  const code = e.code;
  const m = /^Digit([1-4])$/.exec(code);
  if (m) { handled(); numberKey(Number(m[1]), e.shiftKey); }
}

// ---------- Ayuda de teclas (discreta, solo con puntero fino) ----------
let keysEl: HTMLElement | null = null;
export function hintsRefresh() {
  if (!keysEl) {
    keysEl = document.createElement('div');
    keysEl.id = 'keys';
    document.body.appendChild(keysEl);
  }
  const s = ui.s;
  const ctx =
    ui.flow.kind !== 'game' || !s ? '⏎ elegir · Esc volver'
    : s.phase === 'select' ? '1–4 carta · P jugar · R descanso'
    : ui.pick ? '← ↑ ↓ → casilla · N siguiente objetivo · ⏎ confirmar · Esc cancelar'
    : '1–2 arriba · ⇧1–2 abajo';
  keysEl.textContent = ui.hints ? `${ui.pick ? '' : '← ↑ ↓ → mover · '}${ctx} · Tab zona · I info · V velocidad · H ocultar` : 'H teclas';
}

// ---------- Mantener el dedo ----------
const HOLD = 400;
const INFO_SEL = '[data-cid],[data-legend],[data-fig],[data-hex],[data-cond],[data-elements],[data-itemid]';
let lpAt = -1e9;

function pointerDown(e: PointerEvent) {
  ui.kb = false;
  applyCursor();
  if (e.button > 0 || infoOpen()) return;
  const t = (e.target as Element).closest(INFO_SEL);
  if (!t) return;
  const x0 = e.clientX, y0 = e.clientY;
  const ring = document.createElement('div');
  ring.className = 'lp-ring';
  ring.style.left = x0 + 'px';
  ring.style.top = y0 + 'px';
  document.body.appendChild(ring);
  const end = () => {
    clearTimeout(timer);
    ring.remove();
    removeEventListener('pointermove', move, true);
    removeEventListener('pointerup', end, true);
    removeEventListener('pointercancel', end, true);
  };
  const move = (ev: PointerEvent) => {
    if (Math.hypot(ev.clientX - x0, ev.clientY - y0) > 8) end();
  };
  const timer = setTimeout(() => {
    end();
    if (!document.contains(t)) return;
    lpAt = performance.now();
    navigator.vibrate?.(10);
    showInfo(t);
  }, HOLD);
  addEventListener('pointermove', move, true);
  addEventListener('pointerup', end, true);
  addEventListener('pointercancel', end, true);
}

export function initInput() {
  document.addEventListener('keydown', onKey, true);
  document.addEventListener('pointerdown', pointerDown, true);
  // Lo que sigue a una pulsación larga no cuenta como toque.
  document.addEventListener('click', (e) => {
    if (performance.now() - lpAt < 700) {
      e.stopPropagation();
      e.preventDefault();
      lpAt = -1e9;
    }
  }, true);
  document.addEventListener('contextmenu', (e) => e.preventDefault());
  hintsRefresh();
}

/** Se llama al terminar cada render. */
export function afterRender() {
  tagFocusables();
  applyCursor();
  hintsRefresh();
}
