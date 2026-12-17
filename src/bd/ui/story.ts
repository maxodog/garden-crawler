// Pantallas de historia: prólogo, introducción y conclusión de cada escenario, y final.
// Enter / Espacio / toque avanzan (la primera vez completan el texto); Esc o «Saltar» cierra. Nunca avanza sola.
import { bdContent } from '../content';
import { markScene, nextAfter } from '../campaign';
import { PERSONAJES, SCENE, sceneData, sceneLines } from './historia';
import type { Line, Persona } from './historia';
import { ASSET, FLOOR, HD, HERO_SPRITE, tejonLook } from './assets';
import { iconUrl } from './icons';
import { esc, currentHero, loadProgress, saveProgress, ui, root } from './state';
import { render } from './actions';
import { speedK } from './fx';

let timer: ReturnType<typeof setInterval> | undefined;
let typing = false;
let full = '';

export function seen(id: string): boolean {
  return loadProgress().scenes.includes(id);
}

/** Muestra una escena una sola vez por partida guardada; si ya se vio o no hay láminas, sigue de largo. */
export function playScene(id: string, after: () => void, force = false) {
  const hero = currentHero();
  const m = /^c(\d+)$/.exec(id);
  const next = m ? nextAfter(bdContent, +m[1], hero) : null;
  const lines = sceneLines(id, hero, next);
  if (!lines.length || (!force && seen(id))) return after();
  const d = sceneData(id)!;
  ui.flow = { kind: 'story', id, title: d.titulo, lines, at: 0, after };
  render();
}

function finish() {
  const f = ui.flow;
  if (f.kind !== 'story') return;
  stopTyping();
  saveProgress(markScene(loadProgress(), f.id));
  f.after();
}

function stopTyping() {
  if (timer) clearInterval(timer);
  timer = undefined;
  typing = false;
}

export function advance() {
  const f = ui.flow;
  if (f.kind !== 'story') return;
  if (typing) return void showAll();
  if (f.at + 1 >= f.lines.length) return finish();
  f.at += 1;
  render();
}
export const skip = () => finish();

function showAll() {
  stopTyping();
  const t = root.querySelector<HTMLElement>('.st-text');
  if (t) t.textContent = full;
  root.querySelector('.story')?.classList.add('done');
}

function who(q: string): Persona & { nombre: string } {
  const p = PERSONAJES[q];
  if (q === 'heroe') return { ...p, nombre: bdContent.heroes[currentHero()]?.name ?? 'Tú' };
  return p;
}

function figure(p: Persona, cls: string): string {
  const r = p.retrato;
  if (r.sprite) return `<div class="st-fig ${cls}"><div class="st-spr" style="background-image:url(${ASSET(r.sprite)})"></div></div>`;
  return `<div class="st-fig ${cls}"><div class="st-ico"><img src="${iconUrl(r.icono ?? 'pergamino')}" alt=""></div></div>`;
}
const heroFigure = (cls: string) => {
  const look = HERO_SPRITE[currentHero()] ?? tejonLook;
  return `<div class="st-fig hero ${cls}"><div class="st-spr hspr" style="background-image:url(${ASSET(HD(look.file))})"></div></div>`;
};

const BG = (id: string) => {
  const m = /(\d+)$/.exec(id);
  const n = m ? +m[1] : 1;
  return ASSET(`piso${FLOOR[n] ?? (n <= 5 ? n : 1)}.png`);
};

export function storyHtml(f: Extract<typeof ui.flow, { kind: 'story' }>): string {
  const l: Line = f.lines[f.at];
  const p = who(l.quien);
  const narr = l.quien === 'narrador';
  const dots = f.lines.map((_, i) => `<i class="${i === f.at ? 'on' : i < f.at ? 'pas' : ''}"></i>`).join('');
  full = l.texto;
  return `<div class="story ${narr ? 'narr' : ''}" style="--bg:url(${BG(f.id)});--who:${p.color}" data-story>
    <div class="st-top"><span class="st-title">${esc(f.title)}</span><button class="mini st-skip" data-story-skip aria-label="Saltar historia">Saltar</button></div>
    <div class="st-stage" data-story-stage><i class="st-mote m1"></i><i class="st-mote m2"></i><i class="st-mote m3"></i>${heroFigure(l.quien === 'heroe' ? 'talk' : narr ? '' : 'quiet')}${l.quien === 'heroe' ? '' : figure(narr ? PERSONAJES.narrador : p, narr ? 'quiet' : 'talk')}</div>
    <div class="st-box" data-story-next>
      <b class="st-name">${esc(p.nombre)}</b>
      <p class="st-text" aria-live="polite"></p>
      <div class="st-foot"><span class="st-dots">${dots}</span><button class="btn st-next" data-story-next>${f.at + 1 >= f.lines.length ? 'Seguir' : 'Siguiente ›'}</button></div>
    </div></div>`;
}

/** Se llama tras pintar la pantalla de historia: máquina de escribir y eventos. */
export function bindStory() {
  const el = root.querySelector<HTMLElement>('[data-story]');
  if (!el) return;
  const t = el.querySelector<HTMLElement>('.st-text')!;
  stopTyping();
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduce) {
    t.textContent = full;
    el.classList.add('done');
  } else {
    let i = 0;
    typing = true;
    timer = setInterval(() => {
      i += 1;
      t.textContent = full.slice(0, i);
      if (i >= full.length) {
        stopTyping();
        el.classList.add('done');
      }
    }, 26 * speedK());
  }
  for (const b of el.querySelectorAll<HTMLElement>('[data-story-next]')) {
    b.onclick = (ev) => {
      ev.stopPropagation();
      advance();
    };
  }
  el.querySelector<HTMLElement>('[data-story-skip]')!.onclick = (ev) => {
    ev.stopPropagation();
    skip();
  };
  el.querySelector<HTMLElement>('.st-stage')!.onclick = () => advance();
}

/** Teclado: Enter / Espacio avanzan, Esc salta. Se registra antes que el resto para tapar sus atajos. */
export function initStory() {
  document.addEventListener(
    'keydown',
    (e) => {
      if (ui.flow.kind !== 'story') return;
      e.stopImmediatePropagation();
      if (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowRight') {
        e.preventDefault();
        advance();
      } else if (e.key === 'Escape' || e.key === 'Backspace') {
        e.preventDefault();
        skip();
      }
    },
    true,
  );
}

export { SCENE };
