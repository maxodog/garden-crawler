import { parseKey } from '../../engine/hex';
import { objective } from '../api';
import { COND_ICON, COND_TEXT, ELEMENT_ICON, describeEffect } from '../describe';
import { flipCandidates, moveItems, splashOptions, DIFFICULTIES, initiativeItems, NEGATIVE, areaOptions, attackItems, available, cardDef, enemyShield, heroAttackBonus, heroShield, living, modLabel, playableHalves, turnItems } from '../engine';
import type { HalfName, State } from '../engine';
import { ASSET } from './assets';
import { esc, ui } from './state';
import type { Pick } from './state';
import { SLOT_ICON, itemHtml } from './screens';
import { center } from './board';
import { heroTurnInput, highlights, lookOf, mapHtml, moveValue, previewState } from './board';
import { cardHtml, flipHtml } from './hand';
import type { CardPlay } from './hand';
import { legendKinds } from './info';
import { tutHtml } from './tutorial';
import { damageHtml, endHtml, iniAskHtml, infoHtml, itemAskHtml } from './sheets';

/** Objetivo del escenario (lo calcula `objective(s)` de la API). */
export const objectiveText = (s: State): string => objective(s).text;

const legendHtml = () => {
  const l = legendKinds();
  return l.length ? `<div class="legend">${l.map((x) => `<button class="lg" data-legend="${x.k}" aria-label="${esc(x.label)}">${x.img ? `<img class="lg-img" src="${ASSET(x.img)}" alt="">` : x.sw ? `<i class="sw sw-${x.sw}"></i>` : ''}${esc(x.label)}</button>`).join('')}</div>` : '';
};

const SPEEDS: Record<number, string> = { 1: '1×', 2: '2×', 3: '⚡' };

export function gameHtml(s: State): string {
  const hl = highlights(s);
  const els = available(s)
    .map((i) => (i.elements.length >= 6 ? '✨' : i.elements.map((e) => ELEMENT_ICON[e]).join('/')))
    .join(' ');
  const bonus = heroAttackBonus(s);
  const top = `<header class="top">
    <button class="mini" data-go="menu" data-pause aria-label="Pausa">☰</button>
    <div class="title"><b>${s.scenario.number}. ${esc(s.scenario.name)}</b><span class="goal">🎯 ${esc(objectiveText(s))}</span></div>
    <div class="hpbox" aria-label="Vida">❤️ ${Math.max(0, s.hero.hp)}/${s.hero.maxHp}${heroShield(s) ? ` 🛡${heroShield(s)}` : ''}${bonus ? ` ⚔️+${bonus}` : ''}</div>
    <button class="mini speed" data-speed aria-label="Velocidad">${SPEEDS[ui.speed]}</button></header>`;
  const diff = s.difficulty && s.difficulty !== 'estandar' ? ` · ${esc(DIFFICULTIES.find((d) => d.id === s.difficulty)?.name ?? '')}` : '';
  const status = `<div class="status"><span class="rnd">Ronda ${s.round}${diff}</span><span data-elements>Elem. ${els || '—'}</span>${s.hero.conditions
    .map((c) => `<span class="cond" data-cond="${c.c}">${COND_ICON[c.c]} ${COND_TEXT[c.c]}</span>`)
    .join('')}${(s.items ?? [])
    .map((it) => {
      const d = s.defs.items![it.id];
      return `<span class="itm ${it.status}" data-itemid="${it.id}">${SLOT_ICON[d.slot]}${esc(d.name)}${it.status === 'spent' ? ' ⤵' : it.status === 'lost' ? ' ✖' : ''}</span>`;
    })
    .join('')}</div>`;
  const order = `<div class="order">${s.order
    .map((a, i) => {
      const name = a.kind === 'hero' ? '⭐' : `${figName(s, a.figureId)}`;
      return `<span class="${i === s.orderIndex ? 'now' : i < s.orderIndex ? 'past' : ''}">${a.initiative} ${name}</span>`;
    })
    .join('')}</div>`;
  const foes = living(s);
  const bugs = `<div class="foes">${foes
    .map((f) => {
      const lk = lookOf(s, f.defId);
      const sh = enemyShield(s, f);
      const cs = f.conditions.map((x) => COND_ICON[x.c]).join('');
      const low = f.hp <= Math.ceil(f.maxHp / 3) ? ' low' : '';
      return `<button class="foe${low}${s.current?.figureId === f.id ? ' now' : ''}" data-fig="${f.id}" aria-label="${esc(f.name)}">
        <i style="background-image:url('${ASSET(lk.file)}');background-size:${lk.frames * 100}% 100%"></i>
        <b>${f.n}</b><span class="fhp">❤${Math.max(0, f.hp)}<small>/${f.maxHp}</small></span>${sh ? `<span>🛡${sh}</span>` : ''}${cs ? `<span>${cs}</span>` : ''}</button>`;
    })
    .join('')}</div>`;
  const lastLog = s.log.slice(-4).map((l) => `<div>${esc(l)}</div>`).join('');
  const mod = s.lastMod ? `<div class="mod">${esc(s.lastMod.who)}: ${s.lastMod.cells.map((c) => esc(modLabel(c))).join(' / ')}</div>` : '';
  return `<div class="game ${ui.animating ? 'anim' : ''}">${top}
    <aside class="side">${order}${bugs}${status}${legendHtml()}<div class="log" data-log tabindex="-1">${mod}${lastLog}</div></aside>
    <div class="mapwrap">${mapHtml(s, hl)}</div>
    <div class="panel bottom">${bottomHtml(s)}</div>
    ${ui.showLog ? `<div class="sheet" data-close><div class="panel scroll">${s.log.map((l) => `<div>${esc(l)}</div>`).join('')}</div></div>` : ''}
    ${ui.info ? infoHtml(s, ui.info) : ''}
    ${iniPending(s) && !ui.animating ? iniAskHtml(s, initiativeItems(s)) : ''}
    ${s.itemAsk && !ui.animating ? itemAskHtml(s) : ''}
    ${s.damage.length && !ui.animating ? damageHtml(s) : ''}
    ${(s.phase === 'won' || s.phase === 'lost') && !ui.animating && !ui.tut ? endHtml(s) : ''}
    ${ui.tut && !ui.animating ? tutHtml(s) : ''}</div>`;
}

/** ¿Hay que preguntar por un objeto de iniciativa antes de seguir? */
export const iniPending = (s: State) => !ui.iniDone && !s.itemAsk && !s.damage.length && initiativeItems(s).length > 0;

export const figName = (s: State, id: string) => {
  const f = s.enemies.find((e) => e.id === id)!;
  return `${f.n}`;
};

export function bottomHtml(s: State): string {
  if (s.phase === 'won' || s.phase === 'lost') return '';
  if (s.phase === 'select') {
    const hand = s.hand
      .map((c) => {
        const sel = ui.selected.includes(c.id);
        const ini = ui.initiative === c.id;
        return cardHtml(s.defs.hero, c.id, c.side, `${sel ? 'sel' : ''} ${ini ? 'ini' : ''}`, `data-card="${c.id}"`);
      })
      .join('');
    const active = s.active.length
      ? `<div class="hint">Activas: ${s.active
          .map((a) => `<button class="chip" data-dismiss="${a.card.id}">${esc(cardDef(s, a.card.id).sides[a.card.side].name)} ${a.duration === 'persistent' ? '♾️ ✕' : '⏳'}</button>`)
          .join(' ')}</div>`
      : '';
    const ready = ui.selected.length === 2;
    return `<div class="hint hl"><span>Elige 2 cartas · ⭐ da la iniciativa</span><span class="cnt">Mano ${s.hand.length} · Desc. ${s.discard.length} · Perd. ${s.lost.length}</span></div>${active}
      <div class="hand sel">${hand}</div>
      <div class="row"><button class="btn alt" data-longrest ${s.hand.length + s.discard.length >= 2 ? '' : 'disabled'}>Descanso largo</button>
      <button class="btn" data-play ${ready ? '' : 'disabled'}>Jugar</button></div>`;
  }
  if (s.phase === 'endRound') {
    if (s.restPick)
      return `<div class="hint">Descanso corto: pierdes <b>${esc(cardDef(s, s.restPick.candidate).sides.A.name)}</b>. Tócala para ver su otro lado.</div>
        <div class="hand pick">${flipHtml(s.defs.hero, s.restPick.candidate, 'A', `rest:${s.restPick.candidate}`)}</div>
        <div class="row"><button class="btn alt" data-reroll ${s.restPick.rerolled ? 'disabled' : ''}>Cambiar (1 daño)</button><button class="btn" data-confirmrest>Aceptar</button></div>`;
    return `<div class="hint">Fin de ronda. ¿Descanso corto? Recuperas el descarte (${s.discard.length}) y pierdes 1 carta al azar.</div>
      <div class="row"><button class="btn alt" data-shortrest>Descanso corto</button><button class="btn" data-skiprest>Seguir</button></div>`;
  }
  if (heroTurnInput(s) && s.selection?.longRest) {
    const all = [...s.hand.map((c) => ({ c, where: 'Mano' })), ...s.discard.map((c) => ({ c, where: 'Descarte' }))];
    const cards = all
      .map(({ c, where }) => `<div class="pick-it"><small>${where}</small>${flipHtml(s.defs.hero, c.id, c.side, `long:${c.id}`, { attr: `data-longmark="${c.id}"`, on: ui.loseSel === c.id, icon: '✖' })}</div>`)
      .join('');
    const sel = ui.loseSel && all.some((x) => x.c.id === ui.loseSel) ? ui.loseSel : null;
    return `<div class="hint">Descanso largo: te curas 2 y pierdes 1 carta. Toca una carta para darla vuelta; marca con ✖ la que pierdes.</div>
      <div class="hand pick">${cards}</div>
      <div class="row"><button class="btn danger" data-longlose="${sel ?? ''}" ${sel ? '' : 'disabled'}>${sel ? `Perder «${esc(cardDef(s, sel).sides.A.name)}»` : 'Marca una carta con ✖'}</button></div>`;
  }
  if (heroTurnInput(s) && ui.itemUse) return itemUseHtml(s);
  if (heroTurnInput(s)) {
    if (ui.pick) return pickHtml(s, ui.pick);
    const opts = playableHalves(s);
    const can = (id: string, h: HalfName) => opts.some((o) => o.cardId === id && o.half === h);
    const cards = s.inPlay
      .map((c) => {
        const play: CardPlay = {};
        if (can(c.id, 'top')) {
          play.top = `data-half="${c.id}|top|0"`;
          play.basicTop = `data-half="${c.id}|top|1"`;
        }
        if (can(c.id, 'bottom')) {
          play.bottom = `data-half="${c.id}|bottom|0"`;
          play.basicBottom = `data-half="${c.id}|bottom|1"`;
        }
        const used = s.heroTurn?.used.some((u) => u.cardId === c.id);
        return cardHtml(s.defs.hero, c.id, c.side, used ? 'used' : '', '', play);
      })
      .join('');
    return `<div class="hint">Tu turno: arriba de una carta y abajo de la otra.</div>${turnItemsHtml(s)}<div class="hand play">${cards}</div>`;
  }
  return `<div class="hint">${s.current ? `Turno de ${esc(s.current.figureId === 'hero' ? s.hero.name : figure(s, s.current.figureId).name)}…` : 'Los enemigos actúan…'}</div>`;
}

export const figure = (s: State, id: string) => s.enemies.find((e) => e.id === id)!;

/** Objetos de «en tu turno» que se pueden usar ahora: el juego los ofrece en el turno. */
export function turnItemsHtml(s: State) {
  const ids = turnItems(s);
  if (!ids.length) return '';
  return `<div class="hint">Puedes usar ahora: ${ids.map((id) => `<button class="chip itemchip" data-useitem="${id}">${SLOT_ICON[s.defs.items![id].slot]} ${esc(s.defs.items![id].name)}</button>`).join(' ')}</div>`;
}

/** Objeto que pide elegir (enemigo y casilla, o estado a quitar). */
export function itemUseHtml(s: State) {
  const u = ui.itemUse!;
  const d = s.defs.items![u.id];
  let ask = '';
  if (u.flip) {
    const lvl = (Array.isArray(d.effects) ? d.effects.find((x) => x.type === 'flipCard') : undefined) as { level?: 1 | 2 } | undefined;
    const ids = flipCandidates(s, lvl?.level);
    return `<div class="hint"><b>${SLOT_ICON[d.slot]} ${esc(d.name)}</b>: ${esc(d.text)}</div>
      <div class="hint">Elige la carta que vuelve a su lado A (tócala para ver ese lado; marca con ✔).</div>
      <div class="hand pick">${ids.map((id) => flipHtml(s.defs.hero, id, 'B', `flipit:${id}`, { attr: `data-flipsel="${id}"`, on: u.cardId === id, icon: '✔' })).join('')}</div>
      <div class="row"><button class="btn alt" data-itemcancel>Cancelar</button><button class="btn" data-flipok ${u.cardId ? '' : 'disabled'}>${u.cardId ? `Voltear «${esc(cardDef(s, u.cardId).sides.A.name)}»` : 'Marca una carta'}</button></div>`;
  }
  if (!Array.isArray(d.effects) && 'control' in d.effects)
    ask = u.target ? 'Toca la casilla verde adonde lo mueves (o Aceptar para no moverlo).' : `Toca un enemigo a ${d.effects.control.range} casillas o menos.`;
  else
    ask = `Elige el estado que te quitas: ${s.hero.conditions
      .filter((c) => NEGATIVE.includes(c.c))
      .map((c) => `<button class="chip" data-itemcond="${c.c}">${COND_ICON[c.c]} ${COND_TEXT[c.c]}</button>`)
      .join(' ')}`;
  return `<div class="hint"><b>${SLOT_ICON[d.slot]} ${esc(d.name)}</b>: ${esc(d.text)}</div><div class="hint">${ask}</div>
    <div class="row"><button class="btn alt" data-itemcancel>Cancelar</button>${u.target ? '<button class="btn" data-itemok>Aceptar</button>' : ''}</div>`;
}

export function pickHtml(s: State, p: Pick): string {
  if (p.hasteAsk) {
    const d = (id: string) => s.defs.items![id];
    return `<div class="hint"><b>${esc(describeEffect(p.effects[0]))}</b></div><div class="hint">¿Usas un objeto para hacer también la acción de abajo de esta carta?</div>
      <div class="items">${p.hasteAsk.map((id) => itemHtml(d(id), '', `data-haste="${id}"`, 'Usar')).join('')}</div>
      <div class="row"><button class="btn alt" data-cancel>Cancelar</button><button class="btn" data-haste="">Sin objeto</button></div>`;
  }
  if (p.splashAt !== undefined) {
    const c = p.choices[p.splashAt];
    const o = splashOptions(previewState(s, p), c.targets![0]);
    const sel = c.area;
    const chips = o.map((x, i) => `<button class="chip ${sel === i ? 'on' : ''}" data-splashset="${i}" aria-label="Orientación ${i + 1}">${i + 1}${x.targets.length ? `: ${x.targets.map((t) => figure(s, t).n).join('+')}` : ''}</button>`).join('');
    return `<div class="hint"><b>Polvo inestable</b>: ¿hacia dónde cae?</div>
      <div class="hint">Gira con las flechas o toca una casilla marcada del mapa. ${sel === undefined ? 'Elige una orientación.' : o[sel].targets.length ? `Alcanza a ${o[sel].targets.map((t) => figure(s, t).n).join(' y ')}.` : 'No alcanza a nadie.'}</div>
      <div class="rot"><button class="chip" data-splashrot="-1" aria-label="Girar a la izquierda">◀</button>${chips}<button class="chip" data-splashrot="1" aria-label="Girar a la derecha">▶</button></div>
      <div class="row"><button class="btn alt" data-cancel>Cancelar</button><button class="btn" data-splashok ${sel === undefined ? 'disabled' : ''}>Aceptar</button></div>`;
  }
  if (p.itemAt !== undefined) {
    const e = p.effects[p.itemAt];
    const chosen = p.itemPre ? p.pre?.[p.itemAt] ?? [] : p.choices[p.itemAt]?.items ?? [];
    const isMove = e.type === 'move';
    const ids = e.type === 'attack' ? attackItems(s, e) : moveItems(s);
    const q = isMove ? '¿Usas un objeto para moverte más? Toca para marcarlo y mira cuánto alcanzas.' : p.itemPre ? '¿Usas un objeto en este ataque? Algunos amplían el alcance: al marcarlo se resaltan los blancos.' : '¿Usas un objeto en este ataque? Toca para marcarlo.';
    const go = p.itemPre ? (chosen.length ? 'Seguir con objeto' : 'Seguir sin objeto') : chosen.length ? 'Atacar con objeto' : 'Atacar sin objeto';
    return `<div class="hint"><b>${esc(describeEffect(e))}</b></div><div class="hint">${q}</div>
      <div class="items">${ids.map((id) => itemHtml(s.defs.items![id], chosen.includes(id) ? 'on' : '', `data-atkitem="${id}"`, chosen.includes(id) ? '✔ se usa' : '')).join('')}</div>
      <div class="row"><button class="btn alt" data-cancel>Cancelar</button><button class="btn" data-atkgo>${go}</button></div>`;
  }
  const eff = p.effects[p.index];
  let ask = '';
  if (eff.type === 'move') ask = `Toca una casilla verde para ${eff.jump ? 'saltar' : 'moverte'} (hasta ${moveValue(s, p, eff)}${moveValue(s, p, eff) > eff.value ? `, con objeto +${moveValue(s, p, eff) - eff.value}` : ''}).`;
  else if (eff.type === 'attack' && eff.targetMovedThrough) ask = 'Ataca a los enemigos que saltaste.';
  else if (eff.type === 'attack' && eff.area) {
    const o = areaOptions(previewState(s, p), eff.area);
    ask = o.length
      ? `Elige hacia dónde apunta el área (toca o pasa por encima para verla en el mapa):<div class="areas">${o.map((x, i) => `<button class="chip area-opt ${p.choices[p.index]?.area === i ? 'on' : ''}" data-area="${i}" data-hexes="${x.hexes.join(' ')}" aria-label="Área ${i + 1}: golpea a ${x.targets.map((t) => figure(s, t).n).join(' y ')}"><span class="ar" style="transform:rotate(${areaAngle(s, p, x.hexes)}deg)">➤</span>${x.targets.map((t) => `<b class="tn">${figure(s, t).n}</b>`).join('')}</button>`).join('')}</div>`
      : 'No hay enemigos al alcance del área.';
  } else if (eff.type === 'attack' && eff.allAdjacent) ask = 'Ataca a todos los enemigos adyacentes.';
  else if (eff.type === 'attack')
    ask = (eff.targets ?? 1) > 1
      ? `Toca hasta ${eff.targets} enemigos marcados (${p.choices[p.index]?.targets?.length ?? 0} elegidos) y pulsa Aceptar.`
      : `Toca un enemigo marcado para atacar (${describeEffect(eff)}).`;
  else if (eff.type === 'condition' && eff.target === 'enemyInRange') ask = 'Toca el enemigo que recibe el estado.';
  else if (eff.type === 'control')
    ask = p.choices[p.index]?.targets?.length ? 'Toca la casilla verde adonde lo mueves (o Aceptar para no moverlo).' : 'Toca el enemigo que controlas.';
  else ask = esc(describeEffect(eff));
  const needs = eff.type === 'move' || eff.type === 'control' || eff.type === 'condition' || (eff.type === 'attack' && !eff.targetMovedThrough && !eff.allAdjacent);
  return `<div class="hint"><b>${esc(describeEffect(eff))}</b></div><div class="hint">${ask}</div>
    <div class="row"><button class="btn alt" data-cancel>Cancelar</button>
    ${needs ? '<button class="btn alt" data-skip>Saltar</button>' : ''}
    <button class="btn" data-next ${eff.type === 'attack' && eff.area && p.choices[p.index]?.area === undefined ? 'disabled' : ''}>${needs && !p.choices[p.index] ? 'Continuar' : 'Aceptar'}</button></div>`;
}

/** Ángulo (grados, 0 = derecha) desde el héroe hacia el centro de las casillas del área. */
function areaAngle(s: State, p: Pick, hexes: string[]): number {
  const h = center(s, previewState(s, p).hero.pos);
  const cs = hexes.filter((k) => s.tiles[k]).map((k) => center(s, parseKey(k)));
  if (!cs.length) return 0;
  const x = cs.reduce((a, c) => a + c.x, 0) / cs.length - h.x, y = cs.reduce((a, c) => a + c.y, 0) / cs.length - h.y;
  return Math.round((Math.atan2(y, x) * 180) / Math.PI);
}
