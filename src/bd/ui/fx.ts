import { parseKey } from '../../engine/hex';
import { COND_ICO, iconUrl, iconize } from './icons';
import { modLabel } from '../engine';
import type { Fx, State } from '../engine';
import type { Hex } from '../../engine/types';
import { ASSET } from './assets';
import type { Strip } from './assets';
import { esc, root, ui } from './state';
import { applyCursor, refocus, tagFocusables } from './focus';
import { center, figSize, lookOf, sprite } from './board';

// ---------- Animaciones ----------

export const SVGNS = 'http://www.w3.org/2000/svg';
export const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
/** Multiplicador de tiempos: velocidad elegida (1×, 2×, casi instantánea) y «reducir movimiento». */
export const speedK = () => (ui.speed === 3 ? 0.05 : ui.speed === 2 ? 0.5 : 1);
export const FAST = () => speedK() * (typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches ? 0.4 : 1);

/** Tira de cuadros que se reproduce una vez sobre el mapa (o dentro de una figura). */
export function playStrip(parent: Element, st: Strip, x: number, y: number, size: number, fps: number, opts: { flip?: boolean; frame?: number; keep?: boolean; rot?: number; loops?: number } = {}) {
  const fs = opts.frame ?? st.px ?? 64;
  const g = document.createElementNS(SVGNS, 'g');
  const tf: string[] = [];
  if (opts.flip) tf.push(`translate(${2 * x} 0) scale(-1 1)`);
  if (opts.rot) tf.push(`rotate(${opts.rot} ${x} ${y})`);
  if (tf.length) g.setAttribute('transform', tf.join(' '));
  g.setAttribute('class', 'noev');
  const svg = document.createElementNS(SVGNS, 'svg');
  svg.setAttribute('x', String(x - size / 2));
  svg.setAttribute('y', String(y - size / 2));
  svg.setAttribute('width', String(size));
  svg.setAttribute('height', String(size));
  svg.setAttribute('viewBox', `0 0 ${fs} ${fs}`);
  const img = document.createElementNS(SVGNS, 'image');
  img.setAttribute('href', ASSET(st.file));
  img.setAttribute('width', String(fs * st.frames));
  img.setAttribute('height', String(fs));
  img.setAttribute('style', 'image-rendering:pixelated');
  svg.appendChild(img);
  g.appendChild(svg);
  parent.appendChild(g);
  return new Promise<Element>((res) => {
    let i = 0;
    const total = st.frames * (opts.loops ?? 1);
    const tick = () => {
      img.setAttribute('x', String(-(i % st.frames) * fs));
      i += 1;
      if (i < total) setTimeout(tick, (1000 / fps) * FAST());
      else
        setTimeout(() => {
          if (!opts.keep) g.remove();
          res(g);
        }, (1000 / fps) * FAST());
    };
    tick();
  });
}

export function popup(svg: Element, x: number, y: number, text: string, cls: string, icon?: string) {
  const el = document.createElementNS(SVGNS, 'g');
  el.setAttribute('class', `popg ${cls} noev`);
  const tx = document.createElementNS(SVGNS, 'text');
  tx.setAttribute('x', String(x + (icon ? 7 : 0)));
  tx.setAttribute('y', String(y));
  tx.setAttribute('class', `pop ${cls} noev`);
  tx.textContent = text;
  el.appendChild(tx);
  if (icon) {
    const im = document.createElementNS(SVGNS, 'image');
    for (const [k, v] of Object.entries({ href: iconUrl(icon), x: x - 17 + (text ? 0 : 8), y: y - 15, width: 16, height: 16 })) im.setAttribute(k, String(v));
    im.setAttribute('style', 'image-rendering:pixelated');
    el.appendChild(im);
  }
  svg.appendChild(el);
  el.animate([{ transform: 'translate(0,0)', opacity: 1 }, { transform: 'translate(0,-26px)', opacity: 1, offset: 0.6 }, { transform: 'translate(0,-34px)', opacity: 0 }], {
    duration: 900 * FAST(),
    easing: 'ease-out',
  });
  setTimeout(() => el.remove(), 950 * FAST());
}

/** Aviso breve de turno o ronda, sobre el mapa; no recibe toques. */
async function banner(text: string, foe = false) {
  const el = document.createElement('div');
  el.className = `turn-banner${foe ? ' foe' : ''}`;
  el.textContent = text;
  root.appendChild(el);
  const T = FAST();
  void el.animate([{ opacity: 0, transform: 'translate(-50%,6px)' }, { opacity: 1, transform: 'translate(-50%,0)', offset: 0.2 }, { opacity: 1, offset: 0.8 }, { opacity: 0 }], { duration: 650 * T, fill: 'forwards' }).finished.then(() => el.remove());
  await wait(140 * T);
}

export async function playFx(s: State, list: Fx[]) {
  const svg = root.querySelector('svg.map');
  if (!svg) return;
  const figEl = (id: string) => svg.querySelector<SVGGElement>(`[data-fig="${id}"]`);
  const pos = new Map<string, Hex>();
  for (const f of [s.hero, ...s.enemies]) pos.set(f.id, f.pos);
  // Los que mueren en esta tanda vuelven como fantasma hasta su animación de muerte.
  for (const e of list)
    if (e.t === 'die' && !figEl(e.id)) {
      const c = center(s, e.pos);
      const g = document.createElementNS(SVGNS, 'g');
      g.setAttribute('class', 'fig enemy ghost');
      g.setAttribute('data-fig', e.id);
      g.innerHTML = sprite(lookOf(s, e.defId).file, lookOf(s, e.defId).frames, c.x, c.y - 2, figSize(s, e.defId), 0.7, lookOf(s, e.defId).px);
      svg.appendChild(g);
      pos.set(e.id, e.pos);
    }
  // Apariciones y placas: la pantalla ya está en el estado final; se esconden hasta su momento.
  for (const e of list) {
    if (e.t === 'spawn') figEl(e.id)?.style.setProperty('opacity', '0');
    if (e.t === 'plate') svg.querySelector(`[data-plate="${e.hex}"]`)?.classList.remove('visited');
  }
  // Posición final de cada figura y desplazamiento actual (para que todos partan desde donde estaban).
  const off = new Map<string, { x: number; y: number }>();
  const setOff = (id: string, k: string) => {
    const a = center(s, parseKey(k)), b = center(s, pos.get(id)!);
    const o = { x: a.x - b.x, y: a.y - b.y };
    off.set(id, o);
    const el = figEl(id);
    if (el) el.style.transform = `translate(${o.x}px, ${o.y}px)`;
  };
  const firstMove = new Set<string>();
  for (const e of list)
    if (e.t === 'move' && !firstMove.has(e.id) && pos.has(e.id)) {
      firstMove.add(e.id);
      setOff(e.id, e.path[0]);
    }
  const at = (id: string) => {
    const p = center(s, pos.get(id) ?? s.hero.pos);
    const o = off.get(id) ?? { x: 0, y: 0 };
    return { x: p.x + o.x, y: p.y + o.y };
  };
  // defId de cada figura: del estado y de los sucesos (quien aparece o ya cayó puede no estar en s.enemies).
  const defs = new Map<string, string>();
  for (const f of s.enemies) defs.set(f.id, f.defId);
  for (const e of list) if (e.t === 'spawn' || e.t === 'die') defs.set(e.id, e.defId);
  const defOf = (id: string) => (id === 'hero' ? 'hero' : defs.get(id) ?? '');
  const look = (id: string) => lookOf(s, defOf(id));
  const sizeOf = (id: string) => figSize(s, defOf(id));

  for (const e of list) {
    if (e.t === 'move') {
      const el = figEl(e.id);
      if (!el || e.path.length < 2) continue;
      const lk = look(e.id);
      const segs = e.path.length - 1;
      // Caminar: 1 a 2 s hasta el destino, casilla por casilla (el camino ya rodea obstáculos).
      // Saltar o volar: un arco directo. Empujes y atracciones: rápidos.
      const total = (e.forced ? 260 * segs : e.jump ? Math.min(1600, Math.max(1000, 320 * segs)) : Math.min(2000, Math.max(1000, 420 * segs))) * FAST();
      const step = total / segs;
      const rel = (k: string) => {
        const a = center(s, parseKey(k)), b = center(s, pos.get(e.id)!);
        return { x: a.x - b.x, y: a.y - b.y };
      };
      let frames: Keyframe[] = e.path.map((k) => {
        const o = rel(k);
        return { transform: `translate(${o.x}px, ${o.y}px)` };
      });
      if (e.jump) {
        const a = rel(e.path[0]), b = rel(e.path[segs]);
        const lift = 18 + 6 * Math.min(segs, 4);
        frames = Array.from({ length: 11 }, (_, i) => i / 10).map((t) => ({
          transform: `translate(${a.x + (b.x - a.x) * t}px, ${a.y + (b.y - a.y) * t - lift * 4 * t * (1 - t)}px)`,
        }));
      }
      const goLeft = center(s, parseKey(e.path[segs])).x < center(s, parseKey(e.path[0])).x;
      el.classList.add('moving');
      let runner: Promise<Element> | null = null;
      if (lk.run) {
        el.classList.add('acting');
        const c = center(s, pos.get(e.id)!);
        const loops = Math.max(1, Math.ceil(total / ((1000 / 14) * lk.run.frames * FAST())));
        runner = playRun(el, lk.run, loops, c.x, c.y - 2, sizeOf(e.id), goLeft);
      }
      if (!e.jump)
        for (let i = 1; i < e.path.length; i++) {
          const p = center(s, parseKey(e.path[i - 1]));
          setTimeout(() => void playStrip(svg, { file: 'fx-polvo.png', frames: 8 }, p.x, p.y + 12, 26, 20, { frame: 48 }), step * (i - 1));
        }
      await el.animate(frames, { duration: total, easing: 'linear', fill: 'forwards' }).finished;
      setOff(e.id, e.path[e.path.length - 1]);
      el.getAnimations().forEach((a) => a.cancel());
      if (runner) await runner;
      el.classList.remove('moving', 'acting');
    } else if (e.t === 'attack') {
      const a = figEl(e.from), b = figEl(e.to);
      const pa = at(e.from), pb = at(e.to);
      const lk = look(e.from);
      const left = pb.x < pa.x;
      const anim: Promise<unknown>[] = [];
      if (a) {
        a.classList.add('acting');
        const sc = lk.atkScale ?? 1;
        const c = center(s, pos.get(e.from)!);
        anim.push(playStrip(a, lk.atk, c.x, c.y - 2, sizeOf(e.from) * sc, 12, { frame: lk.atk.px ?? 64 * sc, flip: e.from === 'hero' ? left : false }));
        if (!e.ranged) {
          const dx = (pb.x - pa.x) * 0.3, dy = (pb.y - pa.y) * 0.3;
          const o = off.get(e.from) ?? { x: 0, y: 0 };
          a.animate(
            [{ transform: `translate(${o.x}px, ${o.y}px)` }, { transform: `translate(${o.x + dx}px, ${o.y + dy}px)` }, { transform: `translate(${o.x}px, ${o.y}px)` }],
            { duration: 330 * FAST(), easing: 'ease-in-out' },
          );
        }
      }
      if (e.ranged) {
        const dot = document.createElementNS(SVGNS, 'circle');
        dot.setAttribute('r', '4');
        dot.setAttribute('class', 'shot noev');
        dot.setAttribute('cx', String(pa.x));
        dot.setAttribute('cy', String(pa.y));
        svg.appendChild(dot);
        await wait(140 * FAST());
        await dot.animate([{ transform: 'translate(0,0)' }, { transform: `translate(${pb.x - pa.x}px, ${pb.y - pa.y}px)` }], { duration: 260 * FAST(), easing: 'ease-in', fill: 'forwards' }).finished;
        dot.remove();
        void playStrip(svg, { file: 'fx-golpe.png', frames: 8 }, pb.x, pb.y, 46, 18, { frame: 64 });
      } else {
        await wait(170 * FAST());
        void playStrip(svg, { file: 'fx-corte.png', frames: 3 }, pb.x, pb.y - 2, 58, 14, { frame: 96, flip: left, rot: Math.round(Math.random() * 50 - 25) });
      }
      if (b) b.classList.add('flash');
      popup(svg, pb.x, pb.y - 18, e.dmg > 0 ? `−${e.dmg}` : '0', e.to === 'hero' ? 'bad' : 'dmg');
      await Promise.all(anim);
      a?.classList.remove('acting');
      await wait(180 * FAST());
      b?.classList.remove('flash');
    } else if (e.t === 'mod') {
      await playDice(s, e);
    } else if (e.t === 'hit') {
      if (e.animated) continue; // el ataque ya mostró su número
      const p = at(e.id);
      const b = figEl(e.id);
      b?.classList.add('flash');
      void playStrip(svg, { file: 'fx-golpe.png', frames: 8 }, p.x, p.y, 46, 18, { frame: 64 });
      popup(svg, p.x, p.y - 18, `−${e.amount}`, e.id === 'hero' ? 'bad' : 'dmg');
      await wait(420 * FAST());
      b?.classList.remove('flash');
    } else if (e.t === 'cond') {
      if (e.op !== 'add' && e.op !== 'remove') continue;
      const p = at(e.id);
      popup(svg, p.x - 4, p.y - 22, e.op === 'add' ? '' : '✕', e.op === 'add' ? 'bad' : 'heal', COND_ICO[e.c]);
      await wait(100 * FAST());
    } else if (e.t === 'round' && e.op === 'start') {
      await banner(`Ronda ${e.round}`);
    } else if (e.t === 'turn' && e.kind !== 'rest') {
      const nm = e.actor === 'hero' ? 'Tu turno' : s.enemies.find((x) => x.id === e.actor)?.name ?? '';
      if (nm) await banner(nm, e.kind === 'enemy');
    } else if (e.t === 'spawn') {
      const el = figEl(e.id);
      const c = center(s, e.pos);
      void playStrip(svg, { file: 'fx-polvo.png', frames: 8 }, c.x, c.y + 12, 40, 16, { frame: 48 });
      popup(svg, c.x, c.y - 24, '!', 'bad');
      const nm = s.defs.enemies[e.defId]?.name;
      if (nm) await banner(e.reason === 'death' ? `${nm} surge` : `Llega ${nm}`, true);
      if (el) {
        el.style.removeProperty('opacity');
        el.classList.add('spawn-in');
      }
      await wait(650 * FAST());
      el?.classList.remove('spawn-in');
    } else if (e.t === 'bell') {
      const g = svg.querySelector<SVGGElement>('g.bell');
      const c = center(s, parseKey(e.hex));
      if (e.op === 'hit') {
        g?.classList.add('ring-hit');
        void playStrip(svg, { file: 'fx-golpe.png', frames: 8 }, c.x, c.y, 46, 18, { frame: 64 });
        popup(svg, c.x, c.y - 24, e.hits >= e.need ? '¡Ding!' : `${e.hits}/${e.need}`, 'heal');
        await wait(600 * FAST());
        g?.classList.remove('ring-hit');
      } else {
        popup(svg, c.x, c.y - 24, (e.left ?? 0) > 0 ? `${e.left}` : '✔', 'heal');
        await wait(350 * FAST());
      }
    } else if (e.t === 'plate') {
      const g = svg.querySelector<SVGGElement>(`[data-plate="${e.hex}"]`);
      g?.classList.add('visited', 'pop');
      const c = center(s, parseKey(e.hex));
      popup(svg, c.x, c.y - 14, e.left > 0 ? `${e.left}` : '✔', 'heal');
      await wait(500 * FAST());
      g?.classList.remove('pop');
    } else if (e.t === 'card' && e.from === e.to) {
      // Volteo de una carta por un objeto (de A a B o al revés): giro corto de la carta y un aviso sobre el héroe.
      const cs = [...document.querySelectorAll<HTMLElement>(`[data-card="${e.cardId}"], [data-cid="${e.cardId}"]`)];
      for (const c of cs) void c.animate([{ transform: 'rotateY(90deg) scale(1.08)', filter: 'brightness(1.5)' }, { transform: 'rotateY(0) scale(1)', filter: 'none' }], { duration: 320 * FAST(), easing: 'ease-out' });
      const p = at('hero');
      popup(svg, p.x, p.y - 22, '', 'heal', 'girar');
      await wait(340 * FAST());
    } else if (e.t === 'heal') {
      const p = at(e.id);
      popup(svg, p.x, p.y - 18, '+', 'heal');
      await wait(300 * FAST());
    } else if (e.t === 'die') {
      const el = figEl(e.id);
      const lk = lookOf(s, e.defId);
      if (!el) continue;
      el.classList.add('acting');
      const c = center(s, e.pos);
      if (lk.die) await playStrip(el, lk.die, c.x, c.y - 2, figSize(s, e.defId), 16, { keep: true });
      await el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 250 * FAST(), fill: 'forwards' }).finished;
      el.remove();
    }
  }
}

// Dado de 6 caras con los símbolos de las 3 columnas (− ○ +), cada uno en dos caras opuestas.
export const SYM = [
  '<svg viewBox="0 0 40 40"><rect x="7" y="16.5" width="26" height="7" rx="3.5"/></svg>',
  '<svg viewBox="0 0 40 40"><circle cx="20" cy="20" r="10.5" fill="none" stroke-width="6"/></svg>',
  '<svg viewBox="0 0 40 40"><path d="M16.5 7.5h7v9h9v7h-9v9h-7v-9h-9v-7h9z" stroke-linejoin="round" stroke-width="1.5"/></svg>',
];
// cara: [símbolo, giro X, giro Y que la deja al frente]
export const FACES: [string, number, number, number][] = [
  ['front', 0, 0, 0], ['back', 0, 0, 180], ['right', 1, 0, -90], ['left', 1, 0, 90], ['top', 2, -90, 0], ['bottom', 2, 90, 0],
];
export const cubeHtml = () => `<div class="cube">${FACES.map(([f, k]) => `<div class="face ${f}">${SYM[k]}</div>`).join('')}</div>`;

/**
 * Dado de modificadores: muestra el dado y la tabla completa con la fila en juego,
 * espera a que el jugador toque «Tirar», rueda, cae en una columna (1-3) y marca la casilla.
 */
export async function playDice(s: State, e: Extract<Fx, { t: 'mod' }>) {
  const nameOf = (id?: string) => (!id ? '' : id === 'hero' ? s.defs.hero.name : s.enemies.find((f) => f.id === id)?.name ?? '');
  const mine = e.id === 'hero';
  const who = mine ? `${esc(nameOf('hero'))} ataca${e.to ? ` a ${esc(nameOf(e.to))}` : ''}` : `${esc(nameOf(e.id))} te ataca`;
  const table = e.table ?? [e.cells];
  const rowAt = e.table ? e.row : 0;
  const ov = document.createElement('div');
  ov.className = 'dice-ov';
  const rows = table
    .map(
      (r, i) => `<tr class="${i === rowAt ? 'on' : ''}"><th>${i === rowAt ? '▶' : ''}${i + 1}</th>${r
        .map((c, j) => {
          const zero = e.asZero && i === rowAt && (c.m === '-1' || c.m === '-2');
          return `<td${i === rowAt ? ` data-col="${j}"` : ''}${zero ? ' class="zero"' : ''}>${zero ? `<s>${esc(modLabel(c))}</s> +0` : esc(modLabel(c))}</td>`;
        })
        .join('')}</tr>`,
    )
    .join('');
  ov.innerHTML = iconize(`<div class="dice ${mine ? 'd-mine' : 'd-foe'}">
    <div class="d-who">${who}</div>
    <div class="d-val">Ataque ${e.value}${e.two ? ` · <b>${e.two === 'adv' ? 'ventaja: 2 dados, el mejor' : 'desventaja: 2 dados, el peor'}</b>` : ''}${e.asZero ? '<br><b class="zero-note">🍀 Canica: el − cuenta como +0</b>' : ''}</div>
    <div class="d-dice">${e.picks.map(() => `<div class="die3d"><div class="shadow"></div>${cubeHtml()}</div>`).join('')}</div>
    <table class="d-table"><thead><tr><th>Fila</th>${SYM.map((x) => `<th><i>${x}</i></th>`).join('')}</tr></thead><tbody>${rows}</tbody></table>
    <div class="d-res">&nbsp;</div>
    <button class="btn d-roll">🎲 Tirar</button>
  </div>`);
  root.appendChild(ov);
  const T = FAST();
  ov.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 160 * T });
  const dice = [...ov.querySelectorAll<HTMLElement>('.die3d')];
  // En reposo: cada dado muestra una cara al azar y se balancea un poco.
  const idle = dice.map((d) => {
    const [, , rx, ry] = FACES[Math.floor(Math.random() * FACES.length)];
    d.querySelector<HTMLElement>('.cube')!.style.transform = `rotateX(${rx - 18}deg) rotateY(${ry + 24}deg)`;
    return d.animate([{ transform: 'translateY(0)' }, { transform: 'translateY(-4px)' }, { transform: 'translateY(0)' }], { duration: 1200, iterations: Infinity, easing: 'ease-in-out' });
  });
  const btn = ov.querySelector<HTMLButtonElement>('.d-roll')!;
  ov.querySelector<HTMLElement>('tr.on')?.scrollIntoView?.({ block: 'nearest' });
  // El dado siempre se tira a mano (decisión de Max): Enter, Espacio, T o tocar el recuadro.
  refocus();
  await new Promise<void>((r) => {
    const go = () => r();
    btn.onclick = go;
    ov.querySelector<HTMLElement>('.dice')!.onclick = go;
  });
  btn.disabled = true;
  btn.style.visibility = 'hidden';
  idle.forEach((a) => a.cancel());
  const rolls = dice.map((d, i) => {
    const opts = FACES.filter((f) => f[1] === e.picks[i]);
    const [, , rx, ry] = opts[Math.floor(Math.random() * opts.length)];
    const sx = (Math.random() < 0.5 ? -1 : 1) * (720 + Math.floor(Math.random() * 3) * 90);
    const sy = (Math.random() < 0.5 ? -1 : 1) * (540 + Math.floor(Math.random() * 3) * 90);
    const cube = d.querySelector<HTMLElement>('.cube')!;
    const dur = (1000 + i * 140) * T;
    const spin = cube.animate(
      [
        { transform: `rotateX(${rx + sx}deg) rotateY(${ry + sy}deg) rotateZ(${Math.random() * 90}deg)` },
        { transform: `rotateX(${rx + sx * 0.15}deg) rotateY(${ry + sy * 0.1}deg) rotateZ(8deg)`, offset: 0.7 },
        { transform: `rotateX(${rx}deg) rotateY(${ry}deg) rotateZ(0deg)` },
      ],
      { duration: dur, easing: 'cubic-bezier(.2,.7,.3,1)', fill: 'forwards' },
    );
    // Salta desde la mano y rebota dos veces en la mesa.
    d.animate(
      [
        { transform: 'translate(0, 0)' },
        { transform: `translate(${(i ? 1 : -1) * 18}px, -46px)`, offset: 0.25 },
        { transform: 'translate(0, 4px)', offset: 0.5 },
        { transform: 'translate(0, -14px)', offset: 0.68 },
        { transform: 'translate(0, 2px)', offset: 0.84 },
        { transform: 'translate(0, -3px)', offset: 0.93 },
        { transform: 'translate(0, 0)' },
      ],
      { duration: dur, easing: 'ease-out', fill: 'forwards' },
    );
    return spin.finished;
  });
  await Promise.all(rolls);
  dice.forEach((d, i) => {
    if (dice.length > 1 && i !== e.used) d.classList.add('lost');
  });
  const col = e.picks[e.used];
  for (const c of ov.querySelectorAll<HTMLElement>('td[data-col]')) {
    const k = Number(c.dataset.col);
    if (k === col) c.classList.add('hit');
    else if (e.picks.includes(k)) c.classList.add('alt');
  }
  const res = ov.querySelector<HTMLElement>('.d-res')!;
  res.textContent = `${e.value} ${modLabel(e.cells[col])} → ${e.total}`;
  res.animate([{ transform: 'scale(.6)', opacity: 0 }, { transform: 'scale(1.15)', opacity: 1 }, { transform: 'scale(1)', opacity: 1 }], { duration: 260 * T, fill: 'forwards' });
  btn.style.visibility = 'hidden';
  await wait(1300 * T);
  await ov.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 220 * T, fill: 'forwards' }).finished;
  ov.remove();
  tagFocusables();
  applyCursor();
}

/** Tira de carrera en bucle durante el desplazamiento. */
export function playRun(parent: Element, st: Strip, loops: number, x: number, y: number, size: number, flip: boolean) {
  return playStrip(parent, st, x, y, size, 14, { flip, loops });
}
