// Tutorial guiado: lógica pura (sin DOM). Se juega en el escenario de práctica (número 0) con el dado y la tabla reales.
// La pantalla guarda solo `idx` (número de paso), muestra `tutorialView` y consulta `tutorialAllows` antes de cada acción.
import { neighbors, key } from '../engine/hex';
import { createGame, heroRoutes, type BdContent, type State } from './engine';
import { legalActions, reachFor, type LegalAction } from './api';

export const TUTORIAL_SCENARIO = 0;
export const TUTORIAL_HERO = 'tejon';
export const TUTORIAL_SEED = 7;
export const TUTORIAL_DIFFICULTY = 'muy-facil';

/** Qué resaltar en la pantalla. */
export type TutorialFocus =
  | { kind: 'hex'; hex: string }
  | { kind: 'enemy'; id: string }
  | { kind: 'panel'; id: 'hand' | 'order' | 'enemies' | 'dice' }
  | { kind: 'button'; id: 'next' | 'step' | 'rest-short' };

export type TutorialStep = {
  /** Clave estable. */
  id: string;
  topic: 'cartas' | 'enemigos' | 'trampas' | 'mover' | 'atacar' | 'dado' | 'turnos' | 'descanso' | 'ganar';
  /** Texto corto (máx. 8 palabras). */
  text: string;
  /** Paso informativo: avanza solo cuando la pantalla llama a `tutorialAdvance(..., true)` (botón «Siguiente»). */
  ack?: boolean;
  /** Condición de avance con el estado nuevo y el anterior a la acción. */
  done: (s: State, prev: State | null) => boolean;
  /** Qué acciones del héroe (mitades, objetos) permite el paso; lo forzoso (daño, avanzar turno) siempre se permite. */
  allow: (s: State, a: LegalAction) => boolean;
  focus?: (s: State) => TutorialFocus[];
};

const FLOW: LegalAction['kind'][] = ['choose', 'shortRest', 'reroll', 'confirmRest'];
const FORCED: LegalAction['kind'][] = ['step', 'take', 'discardA', 'discardB', 'lose', 'itemAsk', 'elementAsk'];
const isHalf = (a: LegalAction) => a.kind === 'half' || a.kind === 'basic';
const newFx = (s: State, prev: State | null) => (s.fx ?? []).filter((f) => f.n > (prev?.fxSeq ?? Infinity));
const enemy = (s: State) => s.enemies.find((e) => e.hp > 0);
const trapHex = (s: State) => Object.keys(s.tiles).find((k) => s.tiles[k].kind === 'hazard');
const canHit = (s: State, a: LegalAction) => reachFor(s, { cardId: a.cardId!, half: a.half!, basic: a.kind === 'basic' }).targets.length > 0;
const isMove = (a: LegalAction) => isHalf(a) && a.half === 'bottom' && a.needs === 'hex';

/** Casillas junto al enemigo a las que llega un movimiento básico (sin la trampa). */
function approachHexes(s: State): string[] {
  const e = enemy(s);
  const card = s.selection?.cards[0];
  if (!e || !card || s.current?.figureId !== 'hero') return [];
  const near = new Set(neighbors(e.pos).map(key));
  const hexes = reachFor(s, { cardId: card, half: 'bottom', basic: true }).hexes.filter((k) => near.has(k) && s.tiles[k].kind !== 'hazard');
  // Se descartan las casillas cuya ruta más corta pisa una trampa (el motor camina por esa ruta).
  const routes = heroRoutes(s, 2, false);
  return hexes.filter((k) => !(routes.get(k) ?? []).some((c) => s.tiles[c]?.kind === 'hazard'));
}

export const TUTORIAL_STEPS: TutorialStep[] = [
  {
    id: 'intro',
    topic: 'ganar',
    text: 'Vence a la avispa para ganar.',
    ack: true,
    done: () => false,
    allow: () => false,
    focus: (s) => [{ kind: 'enemy', id: enemy(s)?.id ?? 'e1' }],
  },
  {
    id: 'elegir',
    topic: 'cartas',
    text: 'Elige 2 cartas; una marca la iniciativa.',
    done: (s) => s.phase !== 'select' || s.round > 1,
    allow: (_s, a) => a.kind === 'choose',
    focus: () => [{ kind: 'panel', id: 'hand' }],
  },
  {
    id: 'leer-enemigo',
    topic: 'enemigos',
    text: 'Mantén el dedo sobre el bicho (tecla I).',
    ack: true,
    done: () => false,
    allow: () => false,
    focus: (s) => [{ kind: 'enemy', id: enemy(s)?.id ?? 'e1' }, { kind: 'panel', id: 'order' }],
  },
  {
    id: 'trampa',
    topic: 'trampas',
    text: 'La trampa hiere a quien entre.',
    ack: true,
    done: () => false,
    allow: () => false,
    focus: (s) => (trapHex(s) ? [{ kind: 'hex', hex: trapHex(s)! }] : []),
  },
  {
    id: 'mover',
    topic: 'mover',
    text: 'Mitad de abajo: muévete junto al bicho.',
    done: (s, prev) => newFx(s, prev).some((f) => f.t === 'move' && f.id === 'hero' && !f.forced),
    allow: (_s, a) => isMove(a),
    focus: (s) => approachHexes(s).map((hex) => ({ kind: 'hex' as const, hex })),
  },
  {
    id: 'atacar',
    topic: 'atacar',
    text: 'Mitad de arriba: ataca al bicho.',
    done: (s, prev) => newFx(s, prev).some((f) => f.t === 'attack' && f.from === 'hero'),
    // Si el movimiento no dejó al bicho a alcance, se permite acercarse otra vez en vez de gastar el ataque en vano.
    allow: (s, a) => {
      if (!isHalf(a)) return false;
      const anyHit = legalActions(s).some((x) => isHalf(x) && x.half === 'top' && canHit(s, x));
      return anyHit ? a.half === 'top' && canHit(s, a) : isMove(a);
    },
    focus: (s) => (enemy(s) ? [{ kind: 'enemy', id: enemy(s)!.id }] : []),
  },
  {
    id: 'dado',
    topic: 'dado',
    text: 'Pasa turno y tira el dado del bicho.',
    // Se completa al tirar el dado de verdad (suceso `mod` nuevo) o si la ronda acaba sin que el bicho ataque.
    done: (s, prev) => newFx(s, prev).some((f) => f.t === 'mod') || s.phase === 'endRound' || s.phase === 'won' || (s.phase === 'select' && s.round > 1),
    allow: () => false,
    focus: () => [{ kind: 'button', id: 'step' }, { kind: 'panel', id: 'dice' }],
  },
  {
    id: 'turno-bicho',
    topic: 'turnos',
    text: 'Ahora actúa el bicho. Pasa turnos.',
    done: (s) => s.phase === 'endRound' || s.phase === 'select' || s.phase === 'won',
    allow: () => false,
    focus: () => [{ kind: 'button', id: 'step' }, { kind: 'panel', id: 'order' }],
  },
  {
    id: 'descanso',
    topic: 'descanso',
    text: 'Descanso corto: recupera tus cartas.',
    done: (s) => s.phase === 'select' && s.round >= 2,
    allow: () => false,
    focus: () => [{ kind: 'button', id: 'rest-short' }],
  },
  {
    id: 'ganar',
    topic: 'ganar',
    text: 'Termina con la avispa.',
    done: (s) => s.phase === 'won',
    allow: () => true,
    focus: (s) => (enemy(s) ? [{ kind: 'enemy', id: enemy(s)!.id }] : []),
  },
];

const ELEGIR = TUTORIAL_STEPS.findIndex((x) => x.id === 'elegir');

/** Partida de práctica: escenario 0, tejón, dificultad muy fácil y semilla fija (el dado y la tabla son los reales). */
export const tutorialStart = (ct: BdContent, seed = TUTORIAL_SEED): State =>
  createGame(ct, TUTORIAL_SCENARIO, TUTORIAL_HERO, [], seed, { difficulty: TUTORIAL_DIFFICULTY });

export type TutorialView = {
  idx: number;
  total: number;
  /** Ya completó todos los pasos (o ganó). */
  finished: boolean;
  /** Perdió la práctica: hay que ofrecer reintentar con `tutorialStart`. */
  lost: boolean;
  step: Pick<TutorialStep, 'id' | 'topic' | 'text'> & { ack: boolean };
  focus: TutorialFocus[];
};

export function tutorialView(s: State, idx: number): TutorialView {
  const total = TUTORIAL_STEPS.length;
  const i = Math.min(Math.max(idx, 0), total - 1);
  const st = TUTORIAL_STEPS[i];
  return {
    idx: i,
    total,
    finished: idx >= total || s.phase === 'won',
    lost: s.phase === 'lost',
    step: { id: st.id, topic: st.topic, text: st.text, ack: !!st.ack },
    focus: st.focus?.(s) ?? [],
  };
}

/**
 * Siguiente paso tras una acción. Avanza como máximo uno por llamada (nunca salta explicaciones).
 * `ack`: el jugador pulsó «Siguiente» en un paso informativo. Ganar da por terminado el tutorial.
 */
export function tutorialAdvance(s: State, prev: State | null, idx: number, ack = false): number {
  const total = TUTORIAL_STEPS.length;
  if (idx >= total) return total;
  const st = TUTORIAL_STEPS[idx];
  if (s.phase === 'won') return idx === total - 1 ? total : idx;
  if (!(st.ack ? ack : st.done(s, prev))) return idx;
  // Pasos pasivos cuyo momento ya pasó (p. ej. el bicho ya actuó antes que tú) no dejan al jugador atascado.
  let n = idx + 1;
  while (n < total && !TUTORIAL_STEPS[n].ack && TUTORIAL_STEPS[n].id !== 'ganar' && TUTORIAL_STEPS[n].done(s, null)) n++;
  return n;
}

/** ¿El paso actual permite esta acción (id de `legalActions`)? Lo forzoso (daño, avanzar turno) siempre se permite. */
export function tutorialAllows(s: State, idx: number, actionId: string): boolean {
  const a = legalActions(s).find((x) => x.id === actionId);
  if (!a) return false;
  if (FORCED.includes(a.kind) || idx >= TUTORIAL_STEPS.length) return true;
  const st = TUTORIAL_STEPS[idx];
  // Elegir cartas y descansar se permiten desde «elegir» en los pasos que no son informativos.
  if (FLOW.includes(a.kind)) return idx >= ELEGIR && !st.ack;
  // Saltar el descanso, el descanso largo y retirar cartas activas: solo en el último paso (antes se enseña lo básico).
  if (['skipRest', 'longRest', 'loseForRest', 'dismiss'].includes(a.kind)) return idx === TUTORIAL_STEPS.length - 1;
  return st.allow(s, a);
}
