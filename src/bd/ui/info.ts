// Información de lo señalado: mantener el dedo 400 ms (celular), I o ? (teclado). Una sola función para carta,
// enemigo, casilla, estado, elemento y objeto. PUNTO DE ENCHUFE (backend): `describeHex(s, hex)` y `enemyPlan(s, id)`.
import { key } from '../../engine/hex';
import { ASSET } from './assets';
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

const HZ_IMG: Record<string, string> = { poison: 't/veneno.png', wound: 't/herida.png', muddle: 't/aturdir.png' };
const tileImg = (f: string) => `<img class="lg-img" src="${ASSET(f)}" alt="" draggable="false">`;

/** Ficha de un tipo de casilla: dibujo grande y qué hace, con íconos. `kind` = hz|daño|estado, difficult, plate, spawn, bell, obstacle. */
export function legendInfo(kind: string): string {
  const [k, dmg, cond] = kind.split('|');
  if (k === 'hz') {
    const c = cond ? (cond as BdCondition) : undefined;
    return `<div class="lg-head">${tileImg(c ? HZ_IMG[c] ?? 't/trampa.png' : 't/trampa.png')}<b>Trampa</b></div>
      <p>Quien la pisa o cae en ella pierde <b>${dmg} ❤</b>${c ? ` y recibe <b>${COND_ICON[c]} ${COND_TEXT[c]}</b>` : ''}.</p>
      ${c ? `<p class="lg-sub">${COND_HELP[c]}</p>` : ''}<p class="lg-sub">Los bichos las esquivan; empujarlos hacia ellas les cuesta vida.</p>`;
  }
  if (k === 'difficult') return '<div class="lg-head"><b>Terreno difícil</b></div><p>Entrar cuesta <b>2</b> de movimiento en vez de 1.</p>';
  if (k === 'obstacle') return '<div class="lg-head"><b>Obstáculo</b></div><p>No se pisa ni se cruza (salvo saltando).</p>';
  if (k === 'plate') return '<div class="lg-head"><b>Placa de presión</b></div><p>Termina tu turno encima para activarla. Hay que activarlas todas.</p>';
  if (k === 'mark') return '<div class="lg-head"><b>Casillas A y B</b></div><p>Cuando caiga el jefe, aparecen aquí dos bichos nuevos que actúan esa misma ronda.</p>';
  if (k === 'spawn') return '<div class="lg-head"><b>Punto de aparición</b></div><p>Desde aquí salen bichos nuevos al empezar cada ronda.</p>';
  if (k === 'bell') {
    const b = ui.s?.rules?.bell;
    return `<div class="lg-head"><b>🔔 Campana</b></div><p>Ataca a la campana (a tu alcance, sin dado): <b>${b?.need ?? 2} golpes</b>${b ? ` (van ${b.hits})` : ''}. Luego <b>sobrevive ${b?.survive ?? 5} rondas</b>.</p>`;
  }
  return '';
}

/** Casillas especiales que tiene este escenario (para la leyenda de la pantalla). */
export function legendKinds(): { k: string; img: string; label: string; sw?: string }[] {
  const s = ui.s;
  if (!s) return [];
  const out = new Map<string, { k: string; img: string; label: string; sw?: string }>();
  for (const t of Object.values(s.tiles)) {
    if (t.kind === 'hazard') {
      const c = t.hazard?.conditions?.[0];
      const k = `hz|${t.hazard?.damage ?? 1}|${c ?? ''}`;
      out.set(k, { k, img: c ? HZ_IMG[c] ?? 't/trampa.png' : 't/trampa.png', label: `${t.hazard?.damage ?? 1}❤${c ? COND_ICON[c] : ''}` });
    } else if (t.kind === 'difficult') out.set('difficult', { k: 'difficult', img: '', label: 'Difícil: cuesta 2', sw: 'diff' });
  }
  if (s.rules?.plates?.length) out.set('plate', { k: 'plate', img: '', label: 'Placa', sw: 'plate' });
  if (s.rules?.spawn) out.set('spawn', { k: 'spawn', img: '', label: 'Aparición', sw: 'spawn' });
  if (s.rules?.spawnAt) out.set('mark', { k: 'mark', img: '', label: 'A/B Aparición', sw: 'spawn' });
  if (s.rules?.bell) out.set('bell', { k: 'bell', img: '', label: 'Campana' });
  return [...out.values()];
}

function hexInfo(k: string): string {
  const s = ui.s;
  const t = s?.tiles[k];
  if (!s || !t) return '';
  const occ = [s.hero, ...s.enemies.filter((e) => e.hp > 0)].find((f) => key(f.pos) === k);
  const lines: string[] = [];
  if (s.rules?.bell?.key === k) lines.push(legendInfo('bell'));
  else if (s.rules?.plates?.some((p) => p.key === k)) lines.push(legendInfo('plate') + (s.rules.visited.includes(k) ? '<p>✔ Ya activada.</p>' : ''));
  else if (s.rules?.spawnAt?.spawns.some((x) => x.point === k)) lines.push(legendInfo('mark'));
  else if (s.rules?.spawn?.points.includes(k)) lines.push(legendInfo('spawn'));
  else if (t.kind === 'hazard') lines.push(legendInfo(`hz|${t.hazard?.damage ?? 1}|${t.hazard?.conditions?.[0] ?? ''}`));
  else if (t.kind === 'difficult') lines.push(legendInfo('difficult'));
  else if (t.kind === 'obstacle') lines.push(legendInfo('obstacle'));
  else lines.push('<p><b>Suelo libre</b>.</p>');
  if (occ) lines.push(`<p>${occ.kind === 'hero' ? 'Tú' : esc(occ.name)}: vida ${Math.max(0, occ.hp)}/${occ.maxHp}</p>`);
  return lines.join('');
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
  const lg = el.closest<HTMLElement>('[data-legend]');
  if (lg) {
    open(legendInfo(lg.dataset.legend!));
    return true;
  }
  const fig = el.closest<HTMLElement>('[data-fig]');
  if (fig && ui.s) {
    const id = fig.dataset.fig!;
    if (id === 'bell') {
      open(legendInfo('bell'));
      return true;
    }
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
