// Tutorial en pantalla: globo corto, resalte pulsante del elemento en foco y acciones apagadas que no responden.
// La lógica (pasos, avance, qué se permite) vive en `src/bd/tutorial.ts`; aquí solo se dibuja y se bloquea.
import { bdContent } from '../content';
import { tutorialAdvance, tutorialAllows, tutorialStart, tutorialView } from '../tutorial';
import type { TutorialFocus } from '../tutorial';
import type { State } from '../engine';
import { parseKey } from '../../engine/hex';
import { center } from './board';
import { loadProgress, root, saveProgress, ui } from './state';
import { esc } from './state';

const SVGNS = 'http://www.w3.org/2000/svg';
const TOPIC_ICON: Record<string, string> = { cartas: '🃏', enemigos: '🐛', trampas: '⚠️', mover: '👣', atacar: '⚔️', dado: '🎲', turnos: '⏳', descanso: '💤', ganar: '🏆' };

export const tutActive = () => !!ui.tut;

export function startTutorial(render: () => void) {
  const p = loadProgress();
  ui.tut = { idx: 0, stash: ui.s, seed: ui.tut?.seed ?? 7 };
  ui.s = tutorialStart(bdContent, ui.tut.seed);
  ui.fxSeen = ui.s.fxSeq ?? 0;
  ui.selected = [];
  ui.initiative = null;
  ui.pick = null;
  ui.info = null;
  ui.flow = { kind: 'game' };
  void p;
  render();
}

export function retryTutorial(render: () => void) {
  const t = ui.tut!;
  t.seed += 1;
  t.idx = 0;
  ui.s = tutorialStart(bdContent, t.seed);
  ui.fxSeen = ui.s.fxSeq ?? 0;
  ui.selected = [];
  ui.initiative = null;
  ui.pick = null;
  render();
}

/** Sale del tutorial (terminado o saltado): se marca como visto y se vuelve al inicio con la partida guardada intacta. */
export function exitTutorial(render: () => void) {
  const t = ui.tut;
  if (!t) return;
  saveProgress({ ...loadProgress(), tutorialDone: true });
  ui.s = t.stash;
  ui.tut = null;
  ui.fxSeen = ui.s?.fxSeq ?? 0;
  ui.pick = null;
  ui.selected = [];
  ui.initiative = null;
  ui.flow = { kind: 'home' };
  render();
}

/** Tras cada acción del motor: ¿pasa al paso siguiente? */
export function tutAfterAct(prev: State | null, now: State) {
  if (ui.tut) ui.tut.idx = tutorialAdvance(now, prev, ui.tut.idx);
}

export function tutNext() {
  if (ui.tut && ui.s) ui.tut.idx = tutorialAdvance(ui.s, null, ui.tut.idx, true);
}

export function tutHtml(s: State): string {
  const t = ui.tut!;
  const v = tutorialView(s, t.idx);
  const dots = Array.from({ length: v.total }, (_, i) => `<i class="${i < v.idx ? 'd' : i === v.idx ? 'n' : ''}"></i>`).join('');
  let body: string;
  if (v.lost)
    body = `<p>Te derrotaron. ¡Se aprende probando!</p><div class="tut-btns"><button class="btn" data-tutretry>Reintentar</button><button class="btn alt" data-tutskip>Salir</button></div>`;
  else if (v.finished)
    body = `<p>🏆 ¡Lo lograste! Ya sabes jugar.</p><div class="tut-btns"><button class="btn" data-tutend>Listo</button></div>`;
  else
    body = `<p><span class="tut-ico">${TOPIC_ICON[v.step.topic] ?? '❔'}</span>${esc(v.step.text)}</p>
      <div class="tut-btns">${v.step.ack ? '<button class="btn" data-tutnext>Siguiente ⏎</button>' : ''}<button class="tut-skip" data-tutskip>Saltar</button></div>`;
  return `<div class="tut ${v.step.ack ? 'ack' : ''}" role="status"><div class="tut-dots">${dots}</div>${body}</div>`;
}

/** ¿A qué acción de `legalActions` corresponde este elemento? null = no es una acción del tutorial. */
function actionOf(el: HTMLElement): string | null {
  const d = el.dataset;
  if (d.card) return `choose:${d.card}`;
  if (d.half) {
    const [c, h, b] = d.half.split('|');
    return `${b === '1' ? 'basic' : 'half'}:${c}:${h}`;
  }
  if (d.play !== undefined) return ui.s?.hand[0] ? `choose:${ui.s.hand[0].id}` : null;
  if (d.longrest !== undefined) return 'rest:long';
  if (d.shortrest !== undefined) return 'rest:short';
  if (d.skiprest !== undefined) return 'rest:skip';
  if (d.reroll !== undefined) return 'rest:reroll';
  if (d.confirmrest !== undefined) return 'rest:confirm';
  if (d.dismiss) return `dismiss:${d.dismiss}`;
  if (d.useitem) return `item:${d.useitem}`;
  return null;
}

const FOCUS_SEL: Record<string, string> = { hand: '.bottom .hand', order: '.order', enemies: '.foes', dice: '.log' };

function arrowAt(svg: Element, x: number, y: number) {
  const g = document.createElementNS(SVGNS, 'text');
  g.setAttribute('x', String(x));
  g.setAttribute('y', String(y));
  g.setAttribute('class', 'tut-arrow noev');
  g.textContent = '▼';
  svg.appendChild(g);
}

/** Después de cada dibujo: apaga lo que el paso no permite y resalta el foco. */
export function tutApply() {
  const s = ui.s;
  const t = ui.tut;
  if (!s || !t || ui.flow.kind !== 'game') return;
  const v = tutorialView(s, t.idx);
  const over = v.finished || v.lost;
  for (const el of root.querySelectorAll<HTMLElement>('.tut-off,.tut-hot,.tut-focus')) el.classList.remove('tut-off', 'tut-hot', 'tut-focus');
  root.querySelectorAll('.tut-arrow').forEach((n) => n.remove());
  for (const el of root.querySelectorAll<HTMLElement>('[data-card],[data-half],[data-play],[data-longrest],[data-shortrest],[data-skiprest],[data-reroll],[data-confirmrest],[data-dismiss],[data-useitem]')) {
    const id = actionOf(el);
    if (!id) continue;
    const ok = !over && tutorialAllows(s, t.idx, id);
    el.classList.toggle('tut-off', !ok);
    el.setAttribute('aria-disabled', String(!ok));
    if (ok && (el.dataset.half || el.dataset.shortrest !== undefined)) el.classList.add('tut-hot');
  }
  const svg = root.querySelector('svg.map');
  const mark = (f: TutorialFocus) => {
    if (f.kind === 'hex') {
      root.querySelector(`polygon[data-hex="${f.hex}"]`)?.classList.add('tut-focus');
      if (svg) {
        const c = center(s, parseKey(f.hex));
        arrowAt(svg, c.x - 6, c.y - 20);
      }
    } else if (f.kind === 'enemy') {
      root.querySelectorAll(`[data-fig="${f.id}"]`).forEach((n) => n.classList.add('tut-focus'));
      const e = s.enemies.find((x) => x.id === f.id);
      if (svg && e) {
        const c = center(s, e.pos);
        arrowAt(svg, c.x - 6, c.y - 26);
      }
    } else if (f.kind === 'panel') root.querySelector(FOCUS_SEL[f.id])?.classList.add('tut-focus');
    else if (f.kind === 'button' && f.id === 'rest-short') root.querySelector('[data-shortrest]')?.classList.add('tut-focus');
    else if (f.kind === 'button' && f.id === 'step') root.querySelector('.order')?.classList.add('tut-focus');
  };
  if (!over) v.focus.forEach(mark);
}

/** Un toque en algo apagado no hace nada, pero el globo se sacude para avisar. */
export function initTutorial() {
  document.addEventListener(
    'click',
    (e) => {
      if (!ui.tut) return;
      const off = (e.target as Element).closest?.('.tut-off');
      if (!off) return;
      e.preventDefault();
      e.stopPropagation();
      const b = root.querySelector('.tut');
      b?.classList.remove('nudge');
      void (b as HTMLElement | null)?.offsetWidth;
      b?.classList.add('nudge');
    },
    true,
  );
}

