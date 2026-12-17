import { bdContent } from '../content';
import { doneFor as doneForCamp, loadProgress as loadCamp, saveProgress as saveCamp } from '../campaign';
import type { ProgressV2 } from '../campaign';
import type { EffectChoice, HalfName, State } from '../engine';
import type { Hex } from '../../engine/types';
import type { BdEffect } from '../types';

export const SAVE = 'bd.partida.v1';
export const PROG = 'bd.progreso.v1';

// El progreso vive en `campaign.ts` (v2: héroes, escenarios superados, escenas de historia vistas).
export type Progress = ProgressV2;
export const loadProgress = (): ProgressV2 => loadCamp(localStorage);
export const doneFor = doneForCamp;
export const currentHero = () => {
  const h = loadProgress().hero;
  return h && bdContent.heroes[h] ? h : 'tejon';
};
export const saveProgress = (p: ProgressV2) => saveCamp(localStorage, p);

// ---------- Estado de la pantalla ----------

export type Flow =
  | { kind: 'home' }
  | { kind: 'heroes' }
  | { kind: 'menu' }
  | { kind: 'prep'; number: number; upgrades: string[]; items: string[]; difficulty: string }
  | { kind: 'game' }
  | { kind: 'story'; id: string; title: string; lines: import('./historia').Line[]; at: number; after: () => void };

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
  /** La pregunta de objetos va antes de elegir (movimiento extra, alcance extra): sus respuestas viven en `pre`. */
  itemPre?: boolean;
  pre?: Record<number, string[]>;
  /** Objetos de «también la acción de abajo» que se ofrecen antes de empezar; `haste` = el elegido; `topLen` = habilidades de arriba. */
  hasteAsk?: string[];
  haste?: string;
  topLen?: number;
  /** Índice del ataque cuyo polvo hay que orientar (el jugador elige entre 6 orientaciones). */
  splashAt?: number;
};

export const ui = {
  flow: { kind: 'home' } as Flow,
  /** Objeto de turno que pide elegir enemigo/casilla o estado. */
  itemUse: null as null | { id: string; target?: string; moveTo?: Hex; flip?: boolean; cardId?: string },
  s: null as State | null,
  /** Tutorial en curso: paso, partida guardada que se restaura al salir y semilla. */
  tut: null as null | { idx: number; stash: State | null; seed: number },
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
  /** Ya se decidió (o se descartó) cambiar la iniciativa con un objeto en esta ronda. */
  iniDone: false,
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
    if (ui.s && ui.flow.kind === 'game' && !ui.tut) localStorage.setItem(SAVE, JSON.stringify(ui.s));
    else if (!ui.tut) localStorage.removeItem(SAVE);
  } catch {
    /* sin almacenamiento */
  }
}

import { iconize } from './icons';
/** Aviso breve. `top`: arriba, bajo la cabecera (no tapa la mano); se cierra con un toque. */
export function toast(msg: string, top = false) {
  const t = document.createElement('div');
  t.className = top ? 'toast top' : 'toast';
  t.innerHTML = iconize(esc(msg));
  document.body.appendChild(t);
  const close = () => t.remove();
  if (top) t.onclick = close;
  setTimeout(close, top ? 5000 : 2200);
}

export const esc = (x: string) => x.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
