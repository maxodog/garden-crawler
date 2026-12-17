import { targetsFor } from '../api';
import { bdContent } from '../content';
import { areaOptions, attackItems, canStep, createGame, halfDef, heroMoveOptions, heroPlayHalf, step, targetsInRange } from '../engine';
import type { HalfName, State } from '../engine';
import { SAVE, setRoot, currentHero, doneFor, loadProgress, root, save, saveProgress, toast, ui } from './state';
import { heroesHtml, homeHtml, menuHtml, prepHtml } from './screens';
import { previewState } from './board';
import { gameHtml, iniPending } from './game';
import { bind } from './bind';
import { afterRender, initInput } from './input';
import { playFx, speedK } from './fx';
import { iconize } from './icons';
import { initTutorial, tutAfterAct, tutApply } from './tutorial';
import { bindStory, initStory, playScene, storyHtml, SCENE } from './story';

export function startBd(el: HTMLElement) {
  setRoot(el);
  initStory();
  initInput();
  initTutorial();
  try {
    const saved = localStorage.getItem(SAVE);
    if (saved) {
      ui.s = JSON.parse(saved) as State;
      ui.fxSeen = ui.s.fxSeq ?? 0;
    }
  } catch {
    /* nada guardado */
  }
  render();
  autoStep();
}

export function act(fn: () => State) {
  const before = ui.s;
  try {
    ui.s = fn();
  } catch (e) {
    toast((e as Error).message);
    return;
  }
  if (ui.s.phase === 'select') ui.iniDone = false;
  const prev = ui.fxSeen;
  ui.fxSeen = ui.s.fxSeq ?? 0;
  const news = (ui.s.fx ?? []).filter((e) => e.n > prev);
  tutAfterAct(before, ui.s);
  if (ui.s.phase === 'won' && !ui.tut) {
    const p = loadProgress();
    const hid = ui.s.defs.hero.id;
    const d = [...doneFor(p, hid)];
    if (!d.includes(ui.s.scenario.number)) d.push(ui.s.scenario.number);
    p.doneBy = { ...p.doneBy, [hid]: d };
    saveProgress(p);
  }
  save();
  if (!news.length || ui.flow.kind !== 'game') {
    render();
    autoStep();
    conclusion();
    return;
  }
  ui.animating = true;
  render();
  playFx(ui.s, news).finally(() => {
    ui.animating = false;
    render();
    autoStep();
    conclusion();
  });
}

/** Al ganar: escena de conclusión (y el final tras el último escenario); luego sigue la hoja de victoria. */
function conclusion() {
  const s = ui.s;
  if (!s || s.phase !== 'won' || ui.flow.kind !== 'game' || ui.tut) return;
  const n = s.scenario.number;
  const back = () => {
    ui.flow = { kind: 'game' };
    render();
  };
  playScene(SCENE.conclusion(n), () => (n === 20 ? playScene(SCENE.final, back) : back()));
}

export function autoStep() {
  const s = ui.s;
  if (!s || ui.flow.kind !== 'game' || ui.busy || ui.animating || !canStep(s) || iniPending(s)) return;
  ui.busy = true;
  setTimeout(() => {
    ui.busy = false;
    if (ui.s && ui.flow.kind === 'game' && canStep(ui.s)) act(() => step(ui.s!));
  }, 550 * speedK());
}

// ---------- Render ----------

export function render() {
  const f = ui.flow;
  if (f.kind === 'home') root.innerHTML = iconize(homeHtml());
  else if (f.kind === 'heroes') root.innerHTML = iconize(heroesHtml());
  else if (f.kind === 'menu') root.innerHTML = iconize(menuHtml());
  else if (f.kind === 'prep') root.innerHTML = iconize(prepHtml(f));
  else if (f.kind === 'story') root.innerHTML = storyHtml(f);
  else root.innerHTML = iconize(gameHtml(ui.s!));
  if (f.kind === 'story') bindStory();
  else bind();
  tutApply();
  afterRender();
}

export function beginPick(cardId: string, half: HalfName, basic: boolean) {
  const s = ui.s!;
  const h = halfDef(s, cardId, half, basic);
  ui.pick = { cardId, half, basic, effects: h.effects, index: 0, choices: {}, preview: s.hero.pos };
  advancePick();
}

/** Avanza a la próxima habilidad que pide una elección; si no queda ninguna, juega la mitad. */
export function advancePick() {
  const p = ui.pick!;
  while (p.index < p.effects.length) {
    const e = p.effects[p.index];
    const asks = (e.type === 'move' && heroMoveOptions(previewState(ui.s!, p), e.value, !!e.jump).size > 0) ||
      ((e.type === 'control' || (e.type === 'condition' && e.target === 'enemyInRange')) && targetsInRange(previewState(ui.s!, p), e.range ?? 1).length > 0) ||
      (e.type === 'attack' && !e.targetMovedThrough && !e.allAdjacent && (e.area ? areaOptions(previewState(ui.s!, p), e.area).length > 0 : targetsFor(previewState(ui.s!, p), e).length > 0));
    if (asks && !p.choices[p.index]) return render();
    p.index += 1;
  }
  // Antes de resolver: ¿usar objetos en algún ataque de esta mitad?
  for (let i = 0; i < p.effects.length; i++) {
    const e = p.effects[i];
    if (e.type !== 'attack' || p.choices[i]?.items) continue;
    const c = p.choices[i] ?? {};
    const hits = e.targetMovedThrough || e.allAdjacent || (c.targets?.length ?? 0) > 0 || c.area !== undefined;
    if (!hits || !attackItems(ui.s!, e).length) continue;
    p.choices[i] = { ...c, items: [] };
    p.itemAt = i;
    return render();
  }
  const play = { cardId: p.cardId, half: p.half, basic: p.basic, choices: p.choices };
  ui.pick = null;
  act(() => heroPlayHalf(ui.s!, play));
}


export function startGame(n: number, upgrades: string[], items: string[], difficulty: string) {
  const hero = currentHero();
  ui.s = createGame(bdContent, n, hero, upgrades, Date.now() % 2147483647, { items, difficulty });
  const p = loadProgress();
  saveProgress({ ...p, difficulty, equipBy: { ...p.equipBy, [hero]: items } });
  ui.itemUse = null;
  ui.iniDone = false;
  ui.fxSeen = ui.s.fxSeq ?? 0;
  ui.flow = { kind: 'game' };
  ui.pick = null;
  save();
  render();
  for (const r of bdContent.scenarios[n].specialRules ?? []) toast(r);
  autoStep();
}
