import { bdContent } from '../content';
import { routeFor, stageScenarios } from '../campaign';
import { DIFFICULTIES, equipError, equipSlots, itemsOwned } from '../engine';
import type { BdItem } from '../types';
import { ASSET, HD, HERO_SPRITE } from './assets';
import { currentHero, doneFor, esc, loadProgress, ui } from './state';
import type { Flow } from './state';
import { flipHtml } from './hand';

// Retratos de la imagen de héroes de Max (bd/retrato-*.jpg).
export const PORTRAIT: Record<string, string> = { tejon: 'tejon', comadreja: 'ardilla' };
export const SOON: [string, string][] = [
  ['gato', 'Gato mago'],
  ['zorro', 'Zorro arquero'],
  ['erizo', 'Erizo guardián'],
  ['buho', 'Búho mentalista'],
];

export const CREDITS = `<p class="credits">Inspirado en las reglas de Buttons &amp; Bugs. Arte: Spire Enemy Pack (Foozle, CC0),
    Tiny Swords (Pixel Frog), Interior Small Fantasy (Nimbekit). Retratos y sprites de héroes: Max.</p>`;
export const portraitOf = (id: string) => ASSET(`retrato-${PORTRAIT[id] ?? id}.jpg`);
export const savedGame = () => (ui.s && ui.s.phase !== 'won' && ui.s.phase !== 'lost' ? ui.s : null);

export function homeHtml(): string {
  const g = savedGame();
  const items: [string, string][] = [
    ...(g ? ([['data-continue', 'Continuar']] as [string, string][]) : []),
    ['data-go="heroes"', g ? 'Nueva partida' : 'Jugar'],
    ['data-tutorial', 'Aprender a jugar'],
    ['data-login', 'Iniciar sesión'],
  ];
  const lk = HERO_SPRITE.tejon;
  const cursor = `<i class="h-cur" style="background-image:url('${ASSET(HD(lk.file))}');background-size:${lk.frames * 100}% 100%;--f:${lk.frames}"></i>`;
  return `<div class="home">
    <h1 class="sr-only">Garden Crawler</h1>
    <picture><source media="(min-width: 900px) and (min-aspect-ratio: 4/3)" srcset="${ASSET('portada-pc.jpg')}">
      <img class="h-cover" src="${ASSET('portada.jpg')}" alt="Garden Crawler"></picture>
    <nav class="h-menu">${items.map(([a, t], i) => `<button class="h-opt ${i === 0 ? 'on' : ''}" ${a}>${i === 0 ? cursor : ''}<span>${esc(t)}</span></button>`).join('')}</nav></div>`;
}

export function heroesHtml(): string {
  const HERO = currentHero();
  const playable = Object.values(bdContent.heroes)
    .map((h) => `<button class="hero-pick ${h.id === HERO ? 'on' : ''}" data-hero="${h.id}">
      <img src="${portraitOf(h.id)}" alt=""><span>${esc(h.name)}</span></button>`)
    .join('');
  const soon = SOON.map(([img, name]) => `<div class="hero-pick soon"><img src="${ASSET(`retrato-${img}.jpg`)}" alt=""><span>${name}</span><em>Próximamente</em></div>`).join('');
  return `<div class="menu"><div class="brand">Garden Crawler</div>
    <div class="ribbon">Elige tu héroe</div>
    <div class="panel"><div class="hero-grid">${playable}${soon}</div>
      <div class="row"><button class="btn alt" data-go="home">Volver</button><button class="btn" data-go="menu">Elegir etapa ›</button></div></div></div>`;
}

export function menuHtml(): string {
  const p = loadProgress();
  const HERO = currentHero();
  const doneList = doneFor(p, HERO);
  const scs = stageScenarios(bdContent);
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
  return `<div class="menu"><div class="brand">Garden Crawler</div>
    <div class="ribbon">Elige la etapa</div>
    <div class="panel">
      <button class="who" data-go="heroes"><img src="${portraitOf(HERO)}" alt=""><span><b>${esc(h.name)}</b><small>Cambiar héroe</small></span></button>
      <p class="hint">Con ${esc(h.name.toLowerCase())} la historia va ${routeFor(bdContent, HERO).join(' → ')}.</p>${rows}
      <div class="row"><button class="btn alt" data-go="home">Inicio</button></div></div>
    ${CREDITS}</div>`;
}

export const SLOT_ICON: Record<BdItem['slot'], string> = { hand: '✋', twoHands: '🙌', pocket: '👝' };
export const USE_TXT: Record<BdItem['use'], string> = { spent: 'se gasta', lost: 'se pierde', passive: 'sin límite' };
export const itemHtml = (d: BdItem, extra = '', attrs = '', status = '') =>
  `<button class="item ${extra}" ${attrs}><b>${SLOT_ICON[d.slot]} ${esc(d.name)}</b><small>${esc(d.text)}</small><i>${status || USE_TXT[d.use]}</i></button>`;

/** Objetos del héroe para este escenario. */
export const ownedItems = (n: number) => itemsOwned(bdContent, doneFor(loadProgress(), currentHero()), n);

export function itemsPrepHtml(f: Extract<Flow, { kind: 'prep' }>) {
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

export function prepHtml(f: Extract<Flow, { kind: 'prep' }>): string {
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
  return `<div class="menu prep"><div class="brand">Garden Crawler</div><div class="ribbon">${sc.number}. ${esc(sc.name)}</div>
    <div class="panel"><div class="ribbon small">Dificultad de los enemigos</div>
    <div class="diffs">${DIFFICULTIES.map((d) => `<button class="chip ${f.difficulty === d.id ? 'on' : ''}" data-diff="${d.id}">${esc(d.name)}</button>`).join('')}</div>
    <p class="hint">Cambia la tabla de modificadores de los enemigos.</p>
    ${need ? '<div class="ribbon small">Cartas de nivel 2</div>' : ''}${ups}<div class="ups">${pairs}</div>${itemsPrepHtml(f)}
    <div class="row sticky"><button class="btn alt" data-go="menu">Volver</button>
    <button class="btn" data-start ${f.upgrades.length === need ? '' : 'disabled'}>Empezar</button></div></div></div>`;
}
