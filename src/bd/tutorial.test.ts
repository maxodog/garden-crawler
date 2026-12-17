import { describe, expect, it } from 'vitest';
import { bdContent } from './content';
import { legalActions, reachFor, type LegalAction } from './api';
import { stageScenarios, routeFor, emptyProgress } from './campaign';
import { heroRoutes, chooseCards, confirmShortRest, heroPlayHalf, living, resolveDamage, skipRest, shortRest, step, type State } from './engine';
import { distance, parseKey } from '../engine/hex';
import { TUTORIAL_STEPS, tutorialAdvance, tutorialAllows, tutorialStart, tutorialView } from './tutorial';
import { playRandom } from './testkit';

const hexOf = (k: string) => {
  const h = parseKey(k);
  return { q: h.q, r: h.r };
};

/** Hace una acción de `legalActions` como lo haría la pantalla (elige casillas y blancos con criterio). */
function perform(s: State, a: LegalAction): State {
  if (a.kind === 'step') return step(s);
  if (a.kind === 'choose') {
    const ids = legalActions(s).filter((x) => x.kind === 'choose').map((x) => x.cardId!);
    return chooseCards(s, [ids[0], ids[1]], ids[0]);
  }
  if (a.kind === 'take') return resolveDamage(s, { type: 'take' });
  if (a.kind === 'skipRest') return skipRest(s);
  if (a.kind === 'shortRest') return shortRest(s);
  if (a.kind === 'confirmRest') return confirmShortRest(s);
  if (a.kind === 'half' || a.kind === 'basic') {
    const basic = a.kind === 'basic';
    const r = reachFor(s, { cardId: a.cardId!, half: a.half!, basic });
    const choices: Record<number, { moveTo?: { q: number; r: number }; targets?: string[]; area?: number }> = {};
    for (const e of r.effects) {
      if (e.type === 'move') {
        const foe = living(s)[0];
        const best = [...e.hexes].sort((x, y) => {
          const hz = (k: string) => (s.tiles[k].kind === 'hazard' ? 50 : 0);
          return hz(x) + distance(parseKey(x), foe.pos) - (hz(y) + distance(parseKey(y), foe.pos));
        })[0];
        if (best) choices[e.index] = { moveTo: hexOf(best) };
      } else if (e.type === 'attack' && e.targets.length) choices[e.index] = { targets: [e.targets[0]] };
    }
    return heroPlayHalf(s, { cardId: a.cardId!, half: a.half!, basic, choices });
  }
  throw new Error('Acción no soportada: ' + a.id);
}

/** Acción que haría un jugador que sigue el paso actual del tutorial (o undefined si hay que pulsar «Siguiente»). */
function guided(s: State, idx: number): LegalAction | undefined {
  const acts = legalActions(s);
  const forced = acts.find((a) => a.kind === 'step' || a.kind === 'take');
  if (forced) return forced;
  const id = TUTORIAL_STEPS[idx]?.id;
  if (id === 'elegir' || (id === 'ganar' && acts.some((a) => a.kind === 'choose'))) return acts.find((a) => a.kind === 'choose');
  const pick = (f: (a: LegalAction) => boolean) => acts.find((a) => (a.kind === 'half' || a.kind === 'basic') && f(a));
  if (id === 'mover') return pick((a) => a.half === 'bottom' && a.needs === 'hex');
  const rest = () => acts.find((a) => a.kind === 'shortRest' || a.kind === 'confirmRest') ?? acts.find((a) => a.kind === 'skipRest');
  if (id === 'atacar' || id === 'ganar')
    return (
      pick((a) => a.half === 'top' && reachFor(s, { cardId: a.cardId!, half: 'top', basic: a.kind === 'basic' }).targets.length > 0) ??
      pick((a) => a.half === 'bottom' && a.needs === 'hex') ??
      (id === 'ganar' ? rest() : undefined)
    );
  return rest();
}

describe('escenario 0 y tutorial', () => {
  it('el escenario 0 no está en las etapas ni en la ruta de ningún héroe', () => {
    expect(bdContent.scenarios[0].tutorial).toBe(true);
    expect(stageScenarios(bdContent).map((s) => s.number)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20]);
    for (const h of Object.keys(bdContent.heroes)) expect(routeFor(bdContent, h)).not.toContain(0);
    expect(emptyProgress().tutorialDone).toBe(false);
  });

  it('es pequeño: una avispa débil, una trampa y vida de práctica', () => {
    const s = tutorialStart(bdContent);
    expect(s.enemies).toHaveLength(1);
    expect(Object.values(s.tiles).filter((t) => t.kind === 'hazard')).toHaveLength(1);
    expect(Object.keys(s.tiles).length).toBeLessThanOrEqual(15);
  });

  it('cada paso tiene a lo sumo 8 palabras y un id distinto', () => {
    for (const st of TUTORIAL_STEPS) expect(st.text.split(/\s+/).length, st.id).toBeLessThanOrEqual(8);
    expect(new Set(TUTORIAL_STEPS.map((x) => x.id)).size).toBe(TUTORIAL_STEPS.length);
  });

  it('se completa siguiendo los pasos con acciones de legalActions, en varias semillas', () => {
    for (const seed of [7, 1, 2, 3, 11, 42]) {
      let s = tutorialStart(bdContent, seed);
      let idx = 0;
      const seen: string[] = [];
      for (let n = 0; n < 400 && s.phase !== 'won' && s.phase !== 'lost'; n++) {
        const v = tutorialView(s, idx);
        if (seen.at(-1) !== v.step.id) seen.push(v.step.id);
        if (v.step.ack) {
          idx = tutorialAdvance(s, null, idx, true);
          continue;
        }
        const a = guided(s, idx);
        expect(a, `seed ${seed} paso ${v.step.id}: sin acción (fase ${s.phase}, actor ${s.current?.figureId}, acciones ${legalActions(s).map((x) => x.id)})`).toBeDefined();
        expect(tutorialAllows(s, idx, a!.id), `seed ${seed} paso ${v.step.id}: ${a!.id} no permitida`).toBe(true);
        const prev = s;
        s = perform(s, a!);
        idx = tutorialAdvance(s, prev, idx);
      }
      if (s.phase === 'lost') continue; // la práctica se puede perder: se reintenta (ver la prueba de abajo)
      expect(s.phase, `seed ${seed}`).toBe('won');
      expect(tutorialView(s, idx).finished).toBe(true);
      // Ningún paso explicativo se salta: aparecen todos los ack en orden.
      const acks = TUTORIAL_STEPS.filter((x) => x.ack).map((x) => x.id);
      expect(seen.filter((x) => acks.includes(x))).toEqual(acks);
    }
  });

  it('la semilla del tutorial se gana siguiendo los pasos', () => {
    let s = tutorialStart(bdContent);
    let idx = 0;
    for (let n = 0; n < 400 && s.phase !== 'won' && s.phase !== 'lost'; n++) {
      if (TUTORIAL_STEPS[idx]?.ack) {
        idx = tutorialAdvance(s, null, idx, true);
        continue;
      }
      const a = guided(s, idx)!;
      const prev = s;
      s = perform(s, a);
      idx = tutorialAdvance(s, prev, idx);
    }
    expect(s.phase).toBe('won');
  });

  it('fuera de guion: en cada paso se permite algo útil y se bloquea lo que lo estropea', () => {
    const s0 = tutorialStart(bdContent);
    // «intro»: solo «Siguiente»; ninguna carta se puede elegir todavía.
    for (const a of legalActions(s0)) expect(tutorialAllows(s0, 0, a.id), a.id).toBe(false);
    // «elegir»: se puede elegir cualquier carta, pero no saltarse la ronda con un descanso largo.
    for (const a of legalActions(s0)) expect(tutorialAllows(s0, 1, a.id), a.id).toBe(a.kind === 'choose');
    // Una acción que no existe nunca se permite.
    expect(tutorialAllows(s0, 1, 'half:no-existe:top')).toBe(false);
  });

  it('en «mover» no se puede atacar y en «atacar» no se gasta el ataque en vano', () => {
    let s = tutorialStart(bdContent);
    const hand = legalActions(s).filter((a) => a.kind === 'choose');
    s = chooseCards(s, [hand[0].cardId!, hand[1].cardId!], hand[0].cardId!);
    while (legalActions(s).some((a) => a.kind === 'step')) s = step(s);
    const mv = TUTORIAL_STEPS.findIndex((x) => x.id === 'mover');
    const at = TUTORIAL_STEPS.findIndex((x) => x.id === 'atacar');
    const acts = legalActions(s).filter((a) => a.kind === 'half' || a.kind === 'basic');
    expect(acts.length).toBeGreaterThan(0);
    for (const a of acts) expect(tutorialAllows(s, mv, a.id), `mover ${a.id}`).toBe(a.half === 'bottom' && a.needs === 'hex');
    // En «atacar», una mitad de arriba que no llega al bicho no se permite.
    for (const a of acts.filter((x) => x.half === 'top')) {
      const hits = reachFor(s, { cardId: a.cardId!, half: 'top', basic: a.kind === 'basic' }).targets.length > 0;
      if (!hits) expect(tutorialAllows(s, at, a.id), `atacar ${a.id}`).toBe(false);
    }
  });

  it('el escenario 0 aguanta 30 partidas al azar sin romperse', () => {
    for (let seed = 1; seed <= 30; seed++) {
      const { s } = playRandom('tejon', 0, seed, { difficulty: 'muy-facil' });
      expect(['won', 'lost']).toContain(s.phase);
    }
  });
});

describe('arreglos 4d', () => {
  it('el resalte de «mover» nunca marca una casilla cuyo camino pisa la trampa', () => {
    for (const seed of [7, 1, 2, 3, 11, 42]) {
      let s = tutorialStart(bdContent, seed);
      const ids = legalActions(s).filter((a) => a.kind === 'choose').map((a) => a.cardId!);
      s = chooseCards(s, [ids[0], ids[1]], ids[0]);
      const idx = TUTORIAL_STEPS.findIndex((x) => x.id === 'mover');
      for (const f of TUTORIAL_STEPS[idx].focus!(s)) {
        if (f.kind !== 'hex') continue;
        const route = heroRoutes(s, 2, false).get(f.hex) ?? [];
        expect(route.some((c) => s.tiles[c].kind === 'hazard'), `seed ${seed} ${f.hex}`).toBe(false);
      }
    }
  });

  it('el paso del dado pide tirarlo: no avanza con una acción sin dado y sí con el suceso mod', () => {
    const st = TUTORIAL_STEPS.find((x) => x.id === 'dado')!;
    expect(st.ack).toBeFalsy();
    const s = tutorialStart(bdContent);
    expect(st.done(s, s)).toBe(false);
    const withMod = { ...s, fxSeq: 5, fx: [{ n: 6, t: 'mod', id: 'e1', to: 'hero' }] } as unknown as State;
    expect(st.done(withMod, s)).toBe(true);
  });
});
