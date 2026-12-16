import { ELEMENT_ICON, describeEffect } from '../describe';
import type { State } from '../engine';
import type { BdHalf, BdHero } from '../types';
import { ASSET, HERO_SPRITE } from './assets';
import { esc, ui } from './state';

/** Una línea por habilidad: lo principal grande y el resto chico. */
export function effLines(h: BdHalf) {
  return h.effects
    .map((e) => {
      const txt = describeEffect(e).replace(/ ?(♾️|⏳ronda)/g, '');
      const [main, ...rest] = txt.split(' · ');
      return `<div class="c-eff"><span>${esc(main)}</span>${rest.length ? `<small>${esc(rest.join(' · '))}</small>` : ''}</div>`;
    })
    .join('');
}

export function halfHtml(h: BdHalf, pos: 'top' | 'bottom', attrs: string, extra: string) {
  const mark = h.lost ? '<i class="mk lost" title="Se pierde">✖</i>' : h.active === 'persistent' ? '<i class="mk per" title="Persistente">♾️</i>' : h.active === 'round' ? '<i class="mk rnd" title="Esta ronda">⏳</i>' : '';
  return `<div class="c-half ${pos === 'top' ? 'c-top' : 'c-bot'} ${extra}" ${attrs}>${mark}${effLines(h)}</div>`;
}

export type CardPlay = { top?: string; bottom?: string; basicTop?: string; basicBottom?: string };

export function cardHtml(hero: BdHero, id: string, side: 'A' | 'B', extra = '', attrs = '', play?: CardPlay) {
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
  return `<div class="card hero-${hid} side-${side} ${extra}" data-cid="${id}" data-cside="${side}" data-hid="${hid}" ${attrs}>
    <div class="c-head"><span class="c-side">${side}</span><b>${esc(c.name)}</b><span class="c-lvl">${def.level}</span></div>
    ${c.element ? `<span class="c-el" title="Elemento">${ELEMENT_ICON[c.element]}</span>` : ''}
    ${halfHtml(c.top, 'top', play?.top ?? '', play && !play.top ? 'off' : '')}
    <div class="c-mid">${tag('top')}<span class="c-ini">${c.initiative}</span>${tag('bottom')}</div>
    ${halfHtml(c.bottom, 'bottom', play?.bottom ?? '', play && !play.bottom ? 'off' : '')}
    <div class="c-foot"><span class="c-emb" style="background-image:url('${ASSET(look.file)}');background-size:${look.frames * 100}% 100%"></span></div></div>`;
}

/** Carta que se da vuelta al tocarla (A ↔ B), con una marca opcional en la esquina para elegirla. */
export function flipHtml(hero: BdHero, id: string, side: 'A' | 'B', key: string, mark?: { attr: string; on: boolean; icon: string }, extra = '') {
  const other = side === 'A' ? 'B' : 'A';
  return `<div class="flip ${ui.flipped.has(key) ? 'flipped' : ''} ${mark?.on ? 'marked' : ''} ${extra}" data-flip="${key}">
    <div class="flip-in"><div class="fside front">${cardHtml(hero, id, side)}</div><div class="fside back">${cardHtml(hero, id, other)}</div></div>
    ${mark ? `<button class="mark ${mark.on ? 'on' : ''}" ${mark.attr} aria-label="Elegir">${mark.icon}</button>` : ''}
    <span class="flip-hint">↻</span></div>`;
}
export const sideOf = (s: State, id: string): 'A' | 'B' => [...s.hand, ...s.discard, ...s.inPlay].find((c) => c.id === id)?.side ?? 'A';
