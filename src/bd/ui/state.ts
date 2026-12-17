import { bdContent } from '../content';
import type { EffectChoice, HalfName, State } from '../engine';
import type { Hex } from '../../engine/types';
import type { BdEffect } from '../types';

export const SAVE = 'bd.partida.v1';
export const PROG = 'bd.progreso.v1';

export type Progress = { done: number[]; hero?: string; doneBy?: Record<string, number[]>; equipBy?: Record<string, string[]>; difficulty?: string };
export const loadProgress = (): Progress => {
  try {
    const p = JSON.parse(localStorage.getItem(PROG) ?? '') as Progress;
    return { done: p.done ?? [], hero: p.hero, doneBy: p.doneBy ?? {} };
  } catch {
    return { done: [], doneBy: {} };
  }
};
export const doneFor = (p: Progress, hero: string) => p.doneBy?.[hero] ?? (hero === 'tejon' ? p.done : []);
export const currentHero = () => {
  const h = loadProgress().hero;
  return h && bdContent.heroes[h] ? h : 'tejon';
};
export const saveProgress = (p: Progress) => {
  try {
    localStorage.setItem(PROG, JSON.stringify(p));
  } catch {
    /* sin almacenamiento */
  }
};

// ---------- Estado de la pantalla ----------

export type Flow =
  | { kind: 'home' }
  | { kind: 'heroes' }
  | { kind: 'menu' }
  | { kind: 'prep'; number: number; upgrades: string[]; items: string[]; difficulty: string }
  | { kind: 'game' };

export type Pick = {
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

export const ui = {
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
  /** Teclado: el cursor de foco vive aquí (no en el DOM) y se vuelve a dibujar tras cada render. */
  kb: false,
  cursor: null as null | { zone: Zone; fid: string; x: number; y: number },
  memX: 0,
  memY: 0,
  /** Ayuda de teclas visible. */
  hints: true,
  /** Velocidad de animaciones: 1 normal, 2 doble, 3 casi instantánea. */
  speed: 1 as 1 | 2 | 3,
};
export type Zone = 'map' | 'main' | 'foes' | 'modal';

export let root: HTMLElement;
export function setRoot(el: HTMLElement) { root = el; }

export function save() {
  try {
    if (ui.s && ui.flow.kind === 'game') localStorage.setItem(SAVE, JSON.stringify(ui.s));
    else localStorage.removeItem(SAVE);
  } catch {
    /* sin almacenamiento */
  }
}

import { iconize } from './icons';
export function toast(msg: string) {
  const t = document.createElement('div');
  t.className = 'toast';
  t.innerHTML = iconize(esc(msg));
  document.body.appendChild(t);
  setTimeout(() => t.remove(), 2200);
}

export const esc = (x: string) => x.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
