// Información de lo señalado: mantener el dedo 400 ms (celular), I o ? (teclado). Una sola función para carta,
// enemigo, casilla, estado, elemento y objeto. PUNTO DE ENCHUFE (backend): `describeHex(s, hex)` y `enemyPlan(s, id)`.
import { key } from '../../engine/hex';
import { bdContent } from '../content';
import { COND_ICON, COND_TEXT } from '../describe';
import { iconize } from './icons';
import type { BdCondition } from '../types';
import { cardHtml } from './hand';
import { currentHero, esc, ui } from './state';
import { render } from './actions';

const COND_HELP: Record<BdCondition, string> = {
  wound: 'Pierdes 1 de vida al empezar cada turno, hasta que te cures.',
  poison: 'Pierdes 1 de vida por turno y no puedes curarte. Una curación lo quita.',
  immobilize: 'No puedes moverte por voluntad propia.',
  disarm: 'No puedes atacar.',
  muddle: 'Tus ataques tiran con desventaja.',
  strengthen: 'Tus ataques tiran con ventaja.',
  invisible: 'Los enemigos no te ven ni te atacan.',
};
const USE: Record<string, string> = { spent: 'Se gasta al usarlo (el descanso largo lo recupera).', lost: 'Se pierde al usarlo.', passive: 'Sin límite de uso.' };

let layer: HTMLElement | null = null;
export const infoOpen = () => !!layer;

export function closeInfo() {
  layer?.remove();
  layer = null;
}

function open(html: string, cls = '') {
  closeInfo();
  layer = document.createElement('div');
  layer.className = `info-ov ${cls}`;
  layer.innerHTML = iconize(`<div class="info-box" role="dialog" aria-live="polite">${html}<p class="info-x">Toca o pulsa Esc para cerrar</p></div>`);
  layer.onclick = () => closeInfo();
  document.body.appendChild(layer);
}

function hexInfo(k: string): string {
  const s = ui.s;
  const t = s?.tiles[k];
  if (!s || !t) return '';
  const occ = [s.hero, ...s.enemies.filter((e) => e.hp > 0)].find((f) => key(f.pos) === k);
  const lines: string[] = [];
  if (t.kind === 'hazard') {
    const c = t.hazard?.conditions ?? [];
    lines.push(`<b>Trampa</b>: quien la pisa pierde ${t.hazard?.damage ?? 1}${c.length ? ' y sufre ' + c.map((x) => COND_ICON[x] + ' ' + COND_TEXT[x]).join(', ') : ''}.`);
  } else if (t.kind === 'difficult') lines.push('<b>Terreno difícil</b>: entrar cuesta 2 de movimiento.');
  else if (t.kind === 'obstacle') lines.push('<b>Obstáculo</b>: no se puede cruzar ni pisar.');
  else lines.push('<b>Suelo libre</b>.');
  if (occ) lines.push(`${occ.kind === 'hero' ? 'Tú' : esc(occ.name)}: vida ${Math.max(0, occ.hp)}/${occ.maxHp}`);
  return lines.map((l) => `<p>${l}</p>`).join('');
}

/** Abre la información de un elemento de la pantalla. */
export function showInfo(el: Element | null): boolean {
  if (!el) return false;
  const card = el.closest<HTMLElement>('[data-cid]');
  if (card) {
    const hero = bdContent.heroes[card.dataset.hid ?? currentHero()];
    open(cardHtml(hero, card.dataset.cid!, (card.dataset.cside as 'A' | 'B') ?? 'A', 'big'), 'info-card');
    return true;
  }
  const fig = el.closest<HTMLElement>('[data-fig]');
  if (fig && ui.s) {
    const id = fig.dataset.fig!;
    if (id === 'hero') {
      const h = ui.s.hero;
      open(`<p><b>${esc(h.name)}</b></p><p>Vida ${Math.max(0, h.hp)}/${h.maxHp}</p>${h.conditions.map((c) => `<p>${COND_ICON[c.c]} <b>${COND_TEXT[c.c]}</b>: ${COND_HELP[c.c]}</p>`).join('')}`);
      return true;
    }
    if (ui.s.enemies.some((e) => e.id === id)) {
      closeInfo();
      ui.info = id;
      render();
      return true;
    }
  }
  const cond = el.closest<HTMLElement>('[data-cond]');
  if (cond) {
    const c = cond.dataset.cond as BdCondition;
    open(`<p>${COND_ICON[c]} <b>${COND_TEXT[c]}</b></p><p>${COND_HELP[c]}</p>`);
    return true;
  }
  if (el.closest('[data-elements]')) {
    open('<p><b>Elementos</b></p><p>Un elemento está disponible si lo ves en tus cartas, en el área activa o en un enemigo. Cada uno se gasta una vez por ronda.</p>');
    return true;
  }
  const it = el.closest<HTMLElement>('[data-itemid]');
  if (it && ui.s?.defs.items?.[it.dataset.itemid!]) {
    const d = ui.s.defs.items[it.dataset.itemid!];
    open(`<p><b>${esc(d.name)}</b></p><p>${esc(d.text)}</p><p>${USE[d.use]}</p>`);
    return true;
  }
  const hx = el.closest<HTMLElement>('[data-hex]');
  if (hx) {
    const f = ui.s && [ui.s.hero, ...ui.s.enemies.filter((e) => e.hp > 0)].find((x) => key(x.pos) === hx.dataset.hex);
    const g = f && document.querySelector(`g[data-fig="${f.id}"]`);
    if (g) return showInfo(g);
    open(hexInfo(hx.dataset.hex!));
    return true;
  }
  return false;
}
