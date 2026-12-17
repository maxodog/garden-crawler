import { defeatQuip } from './historia';
import { bdContent } from '../content';
import { COND_ICON, COND_TEXT, describeEffect } from '../describe';
import { cardDef, damageOptions } from '../engine';
import type { State } from '../engine';
import type { BdItem } from '../types';
import { esc, ui } from './state';
import { itemHtml } from './screens';
import { flipHtml, sideOf } from './hand';

export function infoHtml(s: State, id: string) {
  const f = s.enemies.find((e) => e.id === id);
  if (!f) return '';
  const d = s.defs.enemies[f.defId];
  const col = s.enemyCols[f.defId];
  const cols = d.actions
    .map((a, i) => `<div class="col ${i === col ? 'cur' : ''}"><b>${a.initiative}</b>${a.effects.map((e) => `<div>${esc(describeEffect(e))}</div>`).join('')}</div>`)
    .join('');
  const perm = [
    d.shield ? `🛡️ Escudo ${d.shield}` : '',
    d.retaliate ? `✊ Represalia ${d.retaliate.value}${d.retaliate.range ? ` 🎯${d.retaliate.range}` : ''}` : '',
    d.flying ? '🪽 Vuela' : '',
    d.attackConditions?.length ? `Sus ataques: ${d.attackConditions.map((c) => COND_ICON[c] + COND_TEXT[c]).join(' ')}` : '',
  ]
    .filter(Boolean)
    .join(' · ');
  return `<div class="sheet" data-close><div class="panel"><b>${esc(f.name)}</b> ❤️ ${Math.max(0, f.hp)}/${f.maxHp}
    ${f.conditions.length ? ' · ' + f.conditions.map((c) => COND_ICON[c.c] + COND_TEXT[c.c]).join(' ') : ''}
    <div class="hint">${perm}</div><div class="cols">${cols}</div></div></div>`;
}

export function itemAskHtml(s: State) {
  const a = s.itemAsk!;
  const who = s.enemies.find((e) => e.id === a.attacker)?.name ?? 'Un enemigo';
  const after = a.when === 'afterEnemyAttack';
  return `<div class="sheet"><div class="panel">
    <b>${esc(who)} ${after ? 'te atacó' : 'te va a atacar'}</b>
    <div class="hint">${after ? '¿Respondes con un objeto? (gasta un elemento disponible)' : '¿Usas un objeto contra este ataque?'}</div>
    <div class="items">${a.ids.map((id) => itemHtml(s.defs.items![id], '', `data-askuse="${id}"`, 'Usar')).join('')}</div>
    <div class="row"><button class="btn alt" data-askno>No usar</button></div></div></div>`;
}

export function damageHtml(s: State) {
  const d = s.damage[0];
  const o = damageOptions(s);
  const hero = s.defs.hero;
  const n = ui.negSel;
  const row = (ids: string[], side: (id: string) => 'A' | 'B', tag: string, on: (id: string) => boolean) =>
    `<div class="hand pick">${ids.map((id) => flipHtml(hero, id, side(id), `dmg:${tag}:${id}`, { attr: `data-negsel="${tag}|${id}"`, on: on(id), icon: '✖' })).join('')}</div>`;
  let confirmTxt = '';
  if (n?.type === 'discardA') confirmTxt = `Descartar «${esc(cardDef(s, n.id).sides.A.name)}»`;
  if (n?.type === 'lose') confirmTxt = `Perder «${esc(cardDef(s, n.id).sides.A.name)}»`;
  if (ui.discardB.length === 2) confirmTxt = 'Descartar las 2 cartas por su lado B';
  return `<div class="sheet"><div class="panel">
    <b>Recibes ${d.amount} de daño</b> <span class="hint">(${esc(d.source)})${d.conditions.length ? ' + ' + d.conditions.map((c) => COND_ICON[c] + COND_TEXT[c]).join(' ') : ''}</span>
    <div class="hint">Toca una carta para darla vuelta. Marca con ✖ la que usas para evitar el daño.</div>
    ${o.discardA.length ? `<div class="hint"><b>Descartar 1 carta</b> que está por su lado A:</div>${row(o.discardA, () => 'A', 'A', (id) => n?.type === 'discardA' && n.id === id)}` : ''}
    ${o.discardB.length >= 2 ? `<div class="hint"><b>Descartar 2 cartas</b> que están por su lado B (${ui.discardB.length}/2):</div>${row(o.discardB, () => 'B', 'B', (id) => ui.discardB.includes(id))}` : ''}
    ${o.lose.length ? `<div class="hint"><b>Perder 1 carta</b> de la mano o del descarte:</div>${row(o.lose, (id) => sideOf(s, id), 'L', (id) => n?.type === 'lose' && n.id === id)}` : ''}
    <div class="row sticky"><button class="btn danger" data-take>Recibir el daño (❤️ ${Math.max(0, s.hero.hp)} → ${Math.max(0, s.hero.hp - d.amount)})</button>
    ${confirmTxt ? `<button class="btn" data-negok>${confirmTxt}</button>` : ''}</div>
    </div></div>`;
}

export function endHtml(s: State) {
  const sc = bdContent.scenarios[s.scenario.number];
  const won = s.phase === 'won';
  const next = sc.next.find((n) => !n.hero || n.hero === s.defs.hero.id);
  const nextSc = next && bdContent.scenarios[next.scenario];
  return `<div class="sheet"><div class="panel">
    <div class="ribbon small">${won ? '¡Victoria!' : 'Derrota'}</div>
    <p>${esc(won ? sc.outro : (s.endReason ?? ''))}</p>
    ${won ? '' : `<p class="quip"><b>Pipa:</b> ${esc(defeatQuip(s.scenario.number))}</p>`}
    ${won && sc.items.length ? `<div class="hint">Objetos de esta carta para ${esc(s.defs.hero.name)}:</div><div class="items">${sc.items.map((id) => bdContent.items?.[id]).filter((d): d is BdItem => !!d).map((d) => itemHtml(d)).join('')}</div>` : ''}
    <div class="row"><button class="btn alt" data-go="menu">Menú</button>
    ${won && nextSc ? `<button class="btn" data-sc="${nextSc.number}">Seguir: ${nextSc.number}. ${esc(nextSc.name)}</button>` : ''}
    ${!won ? `<button class="btn" data-sc="${s.scenario.number}">Reintentar</button>` : ''}
    ${won && !nextSc ? '<span class="hint">Por ahora hay 5 escenarios.</span>' : ''}</div></div></div>`;
}

/** Justo después de fijar la iniciativa: ofrece objetos que la cambian (rueda dentada). */
export function iniAskHtml(s: State, ids: string[]) {
  const ini = s.order.find((a) => a.kind === 'hero')?.initiative ?? 0;
  const rows = ids
    .map((id) => {
      const d = s.defs.items![id];
      const e = (d.effects as { type: string; value: number }[]).find((x) => x.type === 'initiativeShift');
      const v = e?.value ?? 10;
      return `<div class="ini-item"><b>${esc(d.name)}</b><small>${esc(d.text)}</small>
        <div class="row"><button class="btn alt" data-inishift="${id}|${-v}" ${ini - v < 1 ? 'disabled' : ''}>− ${v}</button><button class="btn alt" data-inishift="${id}|${v}" ${ini + v > 99 ? 'disabled' : ''}>+ ${v}</button></div></div>`;
    })
    .join('');
  return `<div class="sheet ini-ask"><div class="panel">
    <b>Tu iniciativa es ${ini}</b>
    <div class="hint">¿Usas un objeto para cambiarla antes de que empiece la ronda?</div>
    ${rows}<div class="row"><button class="btn" data-inino>Seguir con ${ini}</button></div></div></div>`;
}
