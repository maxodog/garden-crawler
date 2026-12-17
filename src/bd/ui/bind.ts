import { targetsFor } from '../api';
import { ask } from './dialog';
import { key, parseKey } from '../../engine/hex';
import { bdContent } from '../content';
import { halfDef, NEGATIVE, answerItemAsk, splashOptions, heroShiftInitiative, chooseCards, chooseLongRest, confirmShortRest, controlMoveOptions, dismissActive, equipError, heroLongRest, heroMoveOptions, heroUseItem, resolveDamage, shortRest, shortRestReroll, skipRest, targetsInRange } from '../engine';
import type { HalfName } from '../engine';
import type { BdCondition } from '../types';
import { currentHero, loadProgress, root, saveProgress, toast, ui } from './state';
import type { Flow } from './state';
import { ownedItems } from './screens';
import { itemHighlights, itemsNow, moveValue, pickBusy, previewState } from './board';
import { exitTutorial, retryTutorial, startTutorial, tutNext } from './tutorial';
import { showInfo } from './info';
import { playScene, SCENE } from './story';
import { act, advancePick, autoStep, beginPick, render, startGame } from './actions';

export function bind() {
  const q = <T extends HTMLElement>(sel: string) => [...root.querySelectorAll<T>(sel)];
  for (const b of q('[data-go]'))
    b.onclick = async () => {
      const go = b.dataset.go as 'menu' | 'home' | 'heroes';
      if (ui.tut) return exitTutorial(render);
      if (go === 'heroes' && ui.flow.kind === 'home' && !loadProgress().tutorialDone) {
        // Primera vez: se ofrece el tutorial; decir que no (o terminarlo) lo da por visto.
        if (await ask('¿Quieres aprender a jugar antes de empezar? Dura un minuto.', 'Aprender', 'Saltar')) return startTutorial(render);
        saveProgress({ ...loadProgress(), tutorialDone: true });
      }
      if (ui.flow.kind === 'game' && ui.s && ui.s.phase !== 'won' && ui.s.phase !== 'lost' && !(await ask('¿Salir al menú? La partida se guarda.', 'Salir', 'Seguir jugando'))) return;
      if (go === 'heroes' && ui.flow.kind === 'home')
        return playScene(SCENE.prologo, () => {
          ui.flow = { kind: 'heroes' };
          render();
        });
      ui.flow = { kind: go };
      render();
    };
  for (const b of q('[data-speed]'))
    b.onclick = () => {
      ui.speed = ui.speed === 1 ? 2 : ui.speed === 2 ? 3 : 1;
      render();
    };
  for (const b of q('[data-sc]'))
    b.onclick = async () => {
      const n = Number(b.dataset.sc);
      const sc = bdContent.scenarios[n];
      ui.selected = [];
      ui.initiative = null;
      ui.pick = null;
      if (ui.flow.kind === 'menu' && ui.s && ui.s.scenario.number === n && ui.s.defs.hero.id === currentHero() && ui.s.phase !== 'won' && ui.s.phase !== 'lost' && (await ask('Hay una partida guardada de este escenario. ¿Continuarla?', 'Continuar', 'Empezar de nuevo'))) {
        ui.flow = { kind: 'game' };
        render();
        autoStep();
        return;
      }
      // Preparación: dificultad, cartas de nivel 2 y objetos. Se propone el último equipo del héroe que siga valiendo.
      const owned = ownedItems(n);
      const last = (loadProgress().equipBy?.[currentHero()] ?? []).filter((id) => owned.includes(id));
      const items: string[] = [];
      for (const id of last) if (!equipError([...items, id].map((x) => bdContent.items![x]), sc.level)) items.push(id);
      ui.flow = { kind: 'prep', number: n, upgrades: [], items, difficulty: loadProgress().difficulty ?? 'estandar' };
      render();
    };
  for (const f of q('[data-flip]'))
    f.onclick = (ev) => {
      if ((ev.target as HTMLElement).closest('.mark')) return;
      const k = f.dataset.flip!;
      if (ui.flipped.has(k)) ui.flipped.delete(k);
      else ui.flipped.add(k);
      f.classList.toggle('flipped');
    };
  // Menú de inicio: el cursor (el tejón) sigue a la opción que se señala.
  for (const b of q('.h-opt'))
    b.onpointerenter = () => {
      const cur = root.querySelector('.h-cur');
      if (!cur || b.classList.contains('on')) return;
      for (const o of q('.h-opt')) o.classList.remove('on');
      b.classList.add('on');
      b.prepend(cur);
    };
  for (const b of q('[data-legend]')) b.onclick = () => showInfo(b);
  for (const b of q('[data-tutorial]')) b.onclick = () => startTutorial(render);
  for (const b of q('[data-tutnext]'))
    b.onclick = () => {
      tutNext();
      render();
    };
  for (const b of q('[data-tutskip]')) b.onclick = () => exitTutorial(render);
  for (const b of q('[data-tutend]')) b.onclick = () => exitTutorial(render);
  for (const b of q('[data-tutretry]')) b.onclick = () => retryTutorial(render);
  for (const b of q('[data-login]')) b.onclick = () => toast('Iniciar sesión estará disponible pronto.');
  for (const b of q('[data-continue]'))
    b.onclick = () => {
      ui.flow = { kind: 'game' };
      render();
      autoStep();
    };
  for (const b of q('[data-hero]'))
    b.onclick = () => {
      saveProgress({ ...loadProgress(), hero: b.dataset.hero! });
      render();
    };
  for (const b of q('[data-up]'))
    b.onclick = (ev) => {
      ev.stopPropagation();
      const f = ui.flow as Extract<Flow, { kind: 'prep' }>;
      const id = b.dataset.up!;
      const need = Math.min(4, bdContent.scenarios[f.number].level - 1);
      if (f.upgrades.includes(id)) f.upgrades = f.upgrades.filter((x) => x !== id);
      else if (f.upgrades.length < need) f.upgrades.push(id);
      render();
    };
  for (const b of q('[data-start]'))
    b.onclick = () => {
      const f = ui.flow as Extract<Flow, { kind: 'prep' }>;
      playScene(SCENE.intro(f.number), () => startGame(f.number, f.upgrades, f.items, f.difficulty));
    };
  for (const b of q('[data-diff]'))
    b.onclick = () => {
      (ui.flow as Extract<Flow, { kind: 'prep' }>).difficulty = b.dataset.diff!;
      render();
    };
  for (const b of q('[data-equip]'))
    b.onclick = () => {
      const f = ui.flow as Extract<Flow, { kind: 'prep' }>;
      const id = b.dataset.equip!;
      if (f.items.includes(id)) f.items = f.items.filter((x) => x !== id);
      else {
        const lvl = bdContent.scenarios[f.number].level;
        const err = equipError([...f.items, id].map((x) => bdContent.items![x]), lvl);
        if (err) {
          // Si choca con otro de la misma carta o no hay lugar, se cambia por el nuevo cuando se puede.
          const d = bdContent.items![id];
          const rest = f.items.filter((x) => bdContent.items![x].scenario !== d.scenario && (d.slot === 'pocket') === (bdContent.items![x].slot === 'pocket'));
          const others = f.items.filter((x) => (d.slot === 'pocket') !== (bdContent.items![x].slot === 'pocket'));
          const swap = [...others, ...rest, id];
          if (!equipError(swap.map((x) => bdContent.items![x]), lvl)) f.items = swap;
          else return toast(err);
        } else f.items.push(id);
      }
      render();
    };
  const s = ui.s;
  if (!s || ui.flow.kind !== 'game') return;
  for (const c of q('[data-card]'))
    c.onclick = () => {
      const id = c.dataset.card!;
      if (ui.selected.includes(id)) {
        if (ui.initiative === id) {
          ui.selected = ui.selected.filter((x) => x !== id);
          ui.initiative = ui.selected[0] ?? null;
        } else ui.initiative = id;
      } else if (ui.selected.length < 2) {
        ui.selected.push(id);
        if (!ui.initiative) ui.initiative = id;
      } else {
        ui.selected = [ui.selected[1], id];
        if (!ui.selected.includes(ui.initiative!)) ui.initiative = ui.selected[0];
      }
      render();
    };
  for (const b of q('[data-play]'))
    b.onclick = () => {
      const cards = [...ui.selected];
      const ini = ui.initiative!;
      ui.selected = [];
      ui.initiative = null;
      act(() => chooseCards(s, cards, ini));
    };
  for (const b of q('[data-longrest]')) b.onclick = () => act(() => chooseLongRest(s));
  for (const b of q('[data-askuse]')) b.onclick = () => act(() => answerItemAsk(s, [b.dataset.askuse!]));
  for (const b of q('[data-inishift]'))
    b.onclick = () => {
      const [id, d] = b.dataset.inishift!.split('|');
      ui.iniDone = true;
      act(() => heroShiftInitiative(s, id, Number(d)));
    };
  for (const b of q('[data-inino]'))
    b.onclick = () => {
      ui.iniDone = true;
      render();
      autoStep();
    };
  for (const b of q('[data-askno]')) b.onclick = () => act(() => answerItemAsk(s, []));
  for (const b of q('[data-useitem]'))
    b.onclick = () => {
      const id = b.dataset.useitem!;
      const d = s.defs.items![id];
      if (Array.isArray(d.effects) && d.effects.some((x) => x.type === 'flipCard')) {
        ui.itemUse = { id, flip: true };
        return render();
      }
      if (Array.isArray(d.effects)) return act(() => heroUseItem(s, id));
      const conds = s.hero.conditions.filter((c) => NEGATIVE.includes(c.c));
      if (!('control' in d.effects) && conds.length === 1) return act(() => heroUseItem(s, id, { condition: conds[0].c }));
      ui.itemUse = { id };
      render();
    };
  for (const b of q('[data-itemcond]'))
    b.onclick = () => {
      const id = ui.itemUse!.id;
      ui.itemUse = null;
      act(() => heroUseItem(s, id, { condition: b.dataset.itemcond as BdCondition }));
    };
  for (const b of q('[data-itemcancel]'))
    b.onclick = () => {
      ui.itemUse = null;
      render();
    };
  for (const b of q('[data-itemok]'))
    b.onclick = () => {
      const u = ui.itemUse!;
      ui.itemUse = null;
      act(() => heroUseItem(s, u.id, { targets: [u.target!], ...(u.moveTo ? { moveTo: u.moveTo } : {}) }));
    };
  /** Tocar una casilla marcada gira el polvo hasta una orientación que la cubra. */
  const spinSplash = (k: string) => {
    const p = ui.pick!;
    const c = p.choices[p.splashAt!];
    const o = splashOptions(previewState(s, p), c.targets![0]);
    const hit = o.map((x, i) => (x.hexes.includes(k) ? i : -1)).filter((i) => i >= 0);
    if (hit.length) c.area = hit.find((i) => i !== c.area) ?? hit[0];
    render();
  };
  for (const b of q('[data-flipsel]'))
    b.onclick = (ev) => {
      ev.stopPropagation();
      const u = ui.itemUse!;
      u.cardId = u.cardId === b.dataset.flipsel ? undefined : b.dataset.flipsel!;
      render();
    };
  for (const b of q('[data-flipok]'))
    b.onclick = () => {
      const u = ui.itemUse!;
      ui.itemUse = null;
      act(() => heroUseItem(s, u.id, { cardId: u.cardId }));
    };
  for (const b of q('[data-haste]'))
    b.onclick = () => {
      const p = ui.pick!;
      const id = b.dataset.haste!;
      p.hasteAsk = undefined;
      if (id) {
        p.haste = id;
        p.topLen = p.effects.length;
        p.effects = [...p.effects, ...halfDef(s, p.cardId, 'bottom', false).effects];
      }
      advancePick();
    };
  for (const b of q('[data-atkitem]'))
    b.onclick = () => {
      const p = ui.pick!;
      const id = b.dataset.atkitem!;
      const list = p.itemPre ? p.pre![p.itemAt!] : (p.choices[p.itemAt!].items ??= []);
      const next = list.includes(id) ? list.filter((x) => x !== id) : [...list, id];
      if (p.itemPre) p.pre![p.itemAt!] = next;
      else p.choices[p.itemAt!].items = next;
      render();
    };
  for (const b of q('[data-atkgo]'))
    b.onclick = () => {
      const p = ui.pick!;
      p.itemAt = undefined;
      p.itemPre = false;
      advancePick();
    };
  for (const b of q('[data-splashrot]'))
    b.onclick = () => {
      const p = ui.pick!;
      const c = p.choices[p.splashAt!];
      const d = Number(b.dataset.splashrot);
      c.area = c.area === undefined ? (d > 0 ? 0 : 5) : (c.area + d + 6) % 6;
      render();
    };
  for (const b of q('[data-splashset]'))
    b.onclick = () => {
      ui.pick!.choices[ui.pick!.splashAt!].area = Number(b.dataset.splashset);
      render();
    };
  for (const b of q('[data-splashok]'))
    b.onclick = () => {
      const p = ui.pick!;
      if (p.choices[p.splashAt!]?.area === undefined) return;
      p.splashAt = undefined;
      advancePick();
    };
  for (const b of q('[data-dismiss]'))
    b.onclick = async () => {
      const a = s.active.find((x) => x.card.id === b.dataset.dismiss);
      if (a?.duration === 'persistent' && (await ask('¿Retirar esta carta activa? Pierdes su efecto y vuelve a tu mano o descarte.', 'Retirar', 'Dejarla'))) act(() => dismissActive(s, b.dataset.dismiss!));
    };
  for (const b of q('[data-shortrest]')) b.onclick = () => act(() => shortRest(s));
  for (const b of q('[data-skiprest]')) b.onclick = () => act(() => skipRest(s));
  for (const b of q('[data-reroll]')) b.onclick = () => act(() => shortRestReroll(s));
  for (const b of q('[data-confirmrest]')) b.onclick = () => act(() => confirmShortRest(s));
  for (const b of q('[data-longmark]'))
    b.onclick = (ev) => {
      ev.stopPropagation();
      ui.loseSel = ui.loseSel === b.dataset.longmark ? null : b.dataset.longmark!;
      render();
    };
  for (const b of q('[data-longlose]'))
    b.onclick = () => {
      const id = b.dataset.longlose;
      if (!id) return;
      ui.loseSel = null;
      act(() => heroLongRest(s, id));
    };
  for (const b of q('[data-half]'))
    b.onclick = () => {
      const [cardId, half, basic] = b.dataset.half!.split('|');
      beginPick(cardId, half as HalfName, basic === '1');
    };
  for (const b of q('[data-cancel]'))
    b.onclick = () => {
      ui.pick = null;
      render();
    };
  for (const b of q('[data-skip]'))
    b.onclick = () => {
      const p = ui.pick!;
      p.choices[p.index] = {};
      p.index += 1;
      advancePick();
    };
  for (const b of q('[data-next]'))
    b.onclick = () => {
      const p = ui.pick!;
      if (!p.choices[p.index]) p.choices[p.index] = {};
      p.index += 1;
      advancePick();
    };
  for (const b of q('[data-area]')) {
    const show = (on: boolean) => {
      const hs = (b.dataset.hexes ?? '').split(' ');
      for (const el of document.querySelectorAll<SVGElement>('svg.map polygon[data-hex]')) el.classList.toggle('area-prev', on && hs.includes(el.dataset.hex!));
    };
    b.onmouseenter = b.onfocus = () => show(true);
    b.onmouseleave = b.onblur = () => show(false);
  }
  for (const b of q('[data-area]'))
    b.onclick = () => {
      const p = ui.pick!;
      p.choices[p.index] = { area: Number(b.dataset.area) };
      render();
    };
  for (const t of q<SVGElement & HTMLElement>('[data-hex]'))
    t.onclick = () => {
      const p = ui.pick;
      const k = t.dataset.hex!;
      const u = ui.itemUse;
      if (u?.target && itemHighlights(s).moves.has(k)) {
        ui.itemUse = null;
        act(() => heroUseItem(s, u.id, { targets: [u.target!], moveTo: parseKey(k) }));
        return;
      }
      if (!p) return;
      if (p.splashAt !== undefined) return spinSplash(k);
      if (pickBusy(p)) return;
      const e = p.effects[p.index];
      const ctl = p.choices[p.index]?.targets?.[0];
      if (e?.type === 'control' && ctl && controlMoveOptions(previewState(s, p), ctl, e.move).has(k)) {
        p.choices[p.index] = { targets: [ctl], moveTo: parseKey(k) };
        p.index += 1;
        advancePick();
        return;
      }
      if (e?.type === 'move' && heroMoveOptions(previewState(s, p), moveValue(s, p, e), !!e.jump).has(k)) {
        p.choices[p.index] = { moveTo: parseKey(k) };
        p.preview = parseKey(k);
        p.index += 1;
        advancePick();
      }
    };
  for (const g of q<SVGElement & HTMLElement>('[data-fig]'))
    g.onclick = (ev) => {
      const id = g.dataset.fig!;
      const u = ui.itemUse;
      if (u && !u.target && itemHighlights(s).targets.has(id)) {
        u.target = id;
        render();
        return;
      }
      const p = ui.pick;
      if (p && pickBusy(p)) {
        ev.stopPropagation();
        const f = id === 'hero' ? s.hero : s.enemies.find((x) => x.id === id);
        if (p.splashAt !== undefined && f) spinSplash(key(f.pos));
        return;
      }
      const e = p?.effects[p.index];
      if (p && e?.type === 'attack' && !e.area && !e.targetMovedThrough && !e.allAdjacent && targetsFor(previewState(s, p), e, itemsNow(p)).includes(id)) {
        const max = e.targets ?? 1;
        const inRange = targetsFor(previewState(s, p), e, itemsNow(p)).length;
        const cur = p.choices[p.index]?.targets ?? [];
        const sel = cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id];
        p.choices[p.index] = { targets: sel };
        if (sel.length >= Math.min(max, inRange)) {
          p.index += 1;
          advancePick();
        } else render();
        return;
      }
      if (p && (e?.type === 'control' || (e?.type === 'condition' && e.target === 'enemyInRange')) && targetsInRange(previewState(s, p), e.range ?? 1).some((f) => f.id === id)) {
        p.choices[p.index] = { targets: [id] };
        if (e.type === 'condition' || controlMoveOptions(previewState(s, p), id, e.move).size === 0) {
          p.index += 1;
          advancePick();
        } else render();
        return;
      }
      if (p && e?.type === 'move') {
        // tocar al héroe o a un enemigo no mueve; deja pasar el toque a la casilla de abajo
        const f = id === 'hero' ? s.hero : s.enemies.find((x) => x.id === id);
        const k = f ? key(f.pos) : (s.rules?.bell?.key ?? '');
        if (heroMoveOptions(previewState(s, p), moveValue(s, p, e), !!e.jump).has(k)) {
          p.choices[p.index] = { moveTo: parseKey(k) };
          p.preview = parseKey(k);
          p.index += 1;
          advancePick();
          return;
        }
      }
      if (id === 'bell') {
        showInfo(g);
      } else if (id !== 'hero') {
        ui.info = id;
        render();
      }
      ev.stopPropagation();
    };
  for (const b of q('[data-close]'))
    b.onclick = () => {
      ui.info = null;
      ui.showLog = false;
      render();
    };
  for (const b of q('[data-log]'))
    b.onclick = () => {
      ui.showLog = true;
      render();
    };
  for (const b of q('[data-take]'))
    b.onclick = () => {
      ui.negSel = null;
      ui.discardB = [];
      act(() => resolveDamage(s, { type: 'take' }));
    };
  for (const b of q('[data-negsel]'))
    b.onclick = (ev) => {
      ev.stopPropagation();
      const [tag, id] = b.dataset.negsel!.split('|');
      if (tag === 'B') {
        ui.negSel = null;
        ui.discardB = ui.discardB.includes(id) ? ui.discardB.filter((x) => x !== id) : [...ui.discardB, id].slice(-2);
      } else {
        ui.discardB = [];
        const type = tag === 'A' ? 'discardA' : 'lose';
        ui.negSel = ui.negSel?.type === type && ui.negSel.id === id ? null : { type, id };
      }
      render();
    };
  for (const b of q('[data-negok]'))
    b.onclick = () => {
      const n = ui.negSel;
      const ids = ui.discardB;
      ui.negSel = null;
      ui.discardB = [];
      if (ids.length === 2) act(() => resolveDamage(s, { type: 'discardB', cardIds: ids }));
      else if (n?.type === 'discardA') act(() => resolveDamage(s, { type: 'discardA', cardId: n.id }));
      else if (n?.type === 'lose') act(() => resolveDamage(s, { type: 'lose', cardId: n.id }));
    };
}
