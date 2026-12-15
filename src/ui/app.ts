import {
  canRest,
  canStep,
  cardDef,
  chooseCards,
  chooseLongRest,
  confirmShortRest,
  createGame,
  currentActor,
  damageOptions,
  describeEffects,
  describeHalf,
  ELEMENT_NAMES,
  ELEMENTS,
  halfFor,
  heroLongRest,
  heroMoveOptions,
  heroPlayHalf,
  key,
  parseKey,
  playableHalves,
  resolveDamage,
  shortRest,
  shortRestReroll,
  skipRest,
  step,
  targetsInRange,
  type CardState,
  type DamageChoice,
  type GameState,
  type Half,
  type HalfName,
  type Hex,
} from '../engine';
import { content } from '../content';
import { renderMap, type MapHighlights } from './map';
import { clearSave, loadGame, saveGame } from './storage';

const SCENARIO = 'raices-del-roble';
const HERO = 'oso-guerrero';
const ENEMY_DELAY = 750;

type Targeting = {
  cardId: string;
  half: HalfName;
  basic: boolean;
  def: Half;
  step: 'move' | 'attack' | 'recover';
  moveTo?: Hex;
  moveDone?: boolean;
  attackAsked?: boolean;
  targets: string[];
  recoverId?: string;
};

type Ui = {
  screen: 'title' | 'game';
  sel: string[];
  ini: string | null;
  targeting: Targeting | null;
  modal: null | 'log' | 'rules' | 'restart';
  timer: number | null;
  error: string | null;
};

const ELEMENT_ICONS: Record<string, string> = { fire: '🔥', ice: '❄️', air: '🌬️', earth: '🪨', light: '☀️', dark: '🌑' };

const esc = (t: string) => t.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

export function startApp(root: HTMLElement): void {
  let game: GameState | null = loadGame();
  const ui: Ui = { screen: 'title', sel: [], ini: null, targeting: null, modal: null, timer: null, error: null };

  const update = (next: GameState) => {
    game = next;
    ui.error = null;
    saveGame(game);
    render();
  };

  const tryUpdate = (fn: () => GameState) => {
    try {
      update(fn());
    } catch (e) {
      ui.error = (e as Error).message;
      render();
    }
  };

  // ---------- Avance automático de los enemigos ----------
  function schedule(): void {
    if (!game || ui.timer !== null || !canStep(game)) return;
    const actor = currentActor(game);
    const delay = actor?.kind === 'hero' ? 0 : ENEMY_DELAY;
    ui.timer = window.setTimeout(() => {
      ui.timer = null;
      if (game && canStep(game)) update(step(game));
    }, delay);
  }

  // ---------- Jugar una mitad ----------
  function beginHalf(cardId: string, half: HalfName, basic: boolean): void {
    if (!game) return;
    const def = halfFor(game, cardId, half, basic);
    ui.targeting = { cardId, half, basic, def, step: 'move', targets: [] };
    advanceTargeting();
  }

  function heroAt(pos: Hex | undefined): GameState {
    return pos ? { ...game!, hero: { ...game!.hero, pos } } : game!;
  }

  function advanceTargeting(): void {
    const t = ui.targeting;
    if (!t || !game) return;
    const move = t.def.effects.find((e) => e.type === 'move');
    if (move?.type === 'move' && !t.moveDone) {
      if (heroMoveOptions(game, move.value, move.jump).size > 1) {
        t.step = 'move';
        return render();
      }
      t.moveDone = true;
    }
    const atk = t.def.effects.find((e) => e.type === 'attack');
    if (atk?.type === 'attack' && !t.attackAsked) {
      t.attackAsked = true;
      if (targetsInRange(heroAt(t.moveTo), atk.range ?? 1).length) {
        t.step = 'attack';
        return render();
      }
    }
    const rec = t.def.effects.find((e) => e.type === 'recover');
    if (rec && game.lost.length > 1 && !t.recoverId) {
      t.step = 'recover';
      return render();
    }
    commitHalf();
  }

  function commitHalf(): void {
    const t = ui.targeting!;
    ui.targeting = null;
    tryUpdate(() =>
      heroPlayHalf(game!, {
        cardId: t.cardId,
        half: t.half,
        basic: t.basic,
        moveTo: t.moveTo,
        targets: t.targets,
        recoverId: t.recoverId,
      }),
    );
  }

  // ---------- Eventos ----------
  root.addEventListener('click', (ev) => {
    const el = (ev.target as Element).closest<HTMLElement | SVGElement>('[data-action],[data-hex],[data-fig]');
    if (!el) return;
    const d = (el as HTMLElement).dataset;
    if (d.action) return onAction(d.action, d);
    if (d.fig) return onFigure(d.fig);
    if (d.hex) return onHex(d.hex);
  });

  function onHex(k: string): void {
    const t = ui.targeting;
    if (!t || t.step !== 'move' || !game) return;
    const move = t.def.effects.find((e) => e.type === 'move');
    if (move?.type !== 'move' || !heroMoveOptions(game, move.value, move.jump).has(k)) return;
    t.moveTo = parseKey(k);
    t.moveDone = true;
    advanceTargeting();
  }

  function onFigure(id: string): void {
    const t = ui.targeting;
    if (!t || !game) return;
    if (t.step === 'move') {
      // Tocar al héroe = quedarse en el lugar.
      if (id === 'hero') {
        t.moveDone = true;
        advanceTargeting();
      }
      return;
    }
    if (t.step !== 'attack') return;
    const atk = t.def.effects.find((e) => e.type === 'attack');
    if (atk?.type !== 'attack') return;
    if (!targetsInRange(heroAt(t.moveTo), atk.range ?? 1).some((e) => e.id === id)) return;
    const max = atk.targets ?? 1;
    t.targets = t.targets.includes(id) ? t.targets.filter((x) => x !== id) : [...t.targets, id].slice(-max);
    if (max === 1) advanceTargeting();
    else render();
  }

  function onAction(action: string, d: DOMStringMap): void {
    switch (action) {
      case 'new':
        clearSave();
        ui.sel = [];
        ui.ini = null;
        ui.targeting = null;
        ui.modal = null;
        ui.screen = 'game';
        update(createGame(content, SCENARIO, HERO, (Date.now() ^ (Math.random() * 1e9)) | 0));
        return;
      case 'continue':
        ui.screen = 'game';
        return render();
      case 'title':
        ui.screen = 'title';
        ui.modal = null;
        return render();
      case 'modal':
        ui.modal = (d.modal as Ui['modal']) ?? null;
        return render();
      case 'pick': {
        const id = d.card!;
        if (ui.sel.includes(id)) ui.sel = ui.sel.filter((x) => x !== id);
        else ui.sel = [...ui.sel, id].slice(-2);
        if (!ui.ini || !ui.sel.includes(ui.ini)) ui.ini = ui.sel[0] ?? null;
        return render();
      }
      case 'ini':
        ui.ini = d.card!;
        return render();
      case 'play': {
        const [a, b] = ui.sel;
        const ini = ui.ini!;
        ui.sel = [];
        ui.ini = null;
        return tryUpdate(() => chooseCards(game!, [a, b], ini));
      }
      case 'longRest':
        ui.sel = [];
        return tryUpdate(() => chooseLongRest(game!));
      case 'half':
        return beginHalf(d.card!, d.half as HalfName, d.basic === '1');
      case 'cancel':
        ui.targeting = null;
        return render();
      case 'stay':
        if (ui.targeting) {
          ui.targeting.moveDone = true;
          advanceTargeting();
        }
        return;
      case 'noAttack':
        if (ui.targeting) {
          ui.targeting.targets = [];
          advanceTargeting();
        }
        return;
      case 'confirmAttack':
        return advanceTargeting();
      case 'recover':
        if (ui.targeting) {
          ui.targeting.recoverId = d.card;
          advanceTargeting();
        }
        return;
      case 'loseRest':
        return tryUpdate(() => heroLongRest(game!, d.card!));
      case 'damage': {
        const choice: DamageChoice =
          d.kind === 'take'
            ? { type: 'take' }
            : d.kind === 'discardA'
              ? { type: 'discardA', cardId: d.card! }
              : d.kind === 'discardB'
                ? { type: 'discardB', cardIds: d.card!.split('|') }
                : { type: 'lose', cardId: d.card! };
        return tryUpdate(() => resolveDamage(game!, choice));
      }
      case 'shortRest':
        return tryUpdate(() => shortRest(game!));
      case 'skipRest':
        return tryUpdate(() => skipRest(game!));
      case 'reroll':
        return tryUpdate(() => shortRestReroll(game!));
      case 'confirmRest':
        return tryUpdate(() => confirmShortRest(game!));
    }
  }

  // ---------- Dibujo ----------
  const cardName = (id: string) => cardDef(game!, id).name;

  function cardHtml(c: CardState, opts: { action?: string; selected?: boolean; ini?: boolean; halves?: boolean; dim?: boolean }): string {
    const side = cardDef(game!, c.id).sides[c.side];
    const half = (h: HalfName) => {
      const txt = esc(describeHalf(side[h]));
      if (!opts.halves) return `<div class="half ${h}">${txt}</div>`;
      const can = playableHalves(game!).some((p) => p.cardId === c.id && p.half === h);
      const basic = h === 'top' ? 'Atacar 2' : 'Moverse 2';
      return `<div class="half ${h}">
        <button class="half-btn" data-action="half" data-card="${c.id}" data-half="${h}" ${can ? '' : 'disabled'}>${txt}</button>
        <button class="basic-btn" data-action="half" data-card="${c.id}" data-half="${h}" data-basic="1" ${can ? '' : 'disabled'}>o ${basic}</button>
      </div>`;
    };
    const attrs = opts.action ? `data-action="${opts.action}" data-card="${c.id}"` : '';
    return `<div class="card side-${c.side}${opts.selected ? ' selected' : ''}${opts.dim ? ' dim' : ''}" ${attrs}>
      <div class="card-head"><span class="init${opts.ini ? ' is-ini' : ''}">${side.initiative}</span><span class="name">${esc(cardName(c.id))}</span><span class="side">${c.side}</span></div>
      ${half('top')}${half('bottom')}
    </div>`;
  }

  function header(s: GameState): string {
    const els = ELEMENTS.filter((e) => s.elements[e] > 0)
      .map((e) => `<span class="el ${s.elements[e] === 1 ? 'waning' : ''}" title="${ELEMENT_NAMES[e]}">${ELEMENT_ICONS[e]}</span>`)
      .join('');
    return `<header class="bar">
      <button class="icon" data-action="title" aria-label="Menú">☰</button>
      <div class="stat">❤️ ${s.hero.hp}/${s.hero.maxHp}</div>
      <div class="stat">Ronda ${s.round}</div>
      <div class="els">${els}</div>
      <div class="piles" title="Mano / descarte / perdidas">🂠 ${s.hand.length} · ♻ ${s.discard.length} · ✖ ${s.lost.length}</div>
    </header>`;
  }

  function orderStrip(s: GameState): string {
    if (s.phase !== 'turns' && s.phase !== 'endRound') {
      return `<div class="strip"><span class="goal">🎯 ${esc(s.scenario.goal)}</span></div>`;
    }
    const chips = s.order
      .map((a, i) => {
        const done = i < s.orderIndex ? ' done' : i === s.orderIndex && s.phase === 'turns' ? ' now' : '';
        if (a.kind === 'hero') return `<span class="chip hero${done}">${a.initiative} 🐻</span>`;
        const f = s.enemies.find((e) => e.id === a.figureId)!;
        if (f.hp <= 0) return '';
        return `<span class="chip${done}">${a.initiative} 🕷️${f.id.split('-').pop()}</span>`;
      })
      .join('');
    const actions = Object.entries(s.enemyActions)
      .map(([t, col]) => {
        const def = s.defs.enemies[t];
        return `<div class="enemy-act">🕷️ ${esc(def.name)}s (${def.actions[col].initiative}): ${esc(describeEffects(def.actions[col].effects))}</div>`;
      })
      .join('');
    return `<div class="strip">${chips}</div>${actions}`;
  }

  function panel(s: GameState): string {
    if (s.phase === 'won' || s.phase === 'lost') {
      return `<div class="panel end ${s.phase}">
        <h2>${s.phase === 'won' ? '¡Victoria!' : 'Derrota'}</h2>
        <p>${esc(s.endReason ?? '')}</p>
        <button class="primary" data-action="new">Jugar de nuevo</button>
      </div>`;
    }
    if (s.phase === 'select') {
      const sel = ui.sel;
      const cards = s.hand
        .map((c) => cardHtml(c, { action: 'pick', selected: sel.includes(c.id), ini: ui.ini === c.id }))
        .join('');
      const iniChoice =
        sel.length === 2
          ? `<div class="ini-choice">Iniciativa: ${sel
              .map((id) => {
                const c = s.hand.find((x) => x.id === id)!;
                return `<button class="${ui.ini === id ? 'on' : ''}" data-action="ini" data-card="${id}">${cardDef(s, id).sides[c.side].initiative} ${esc(cardName(id))}</button>`;
              })
              .join('')}</div>`
          : '';
      const canPlay = s.hand.length >= 2;
      return `<div class="panel">
        <p class="hint">${canPlay ? 'Elige 2 cartas. La marcada da tu iniciativa.' : 'No te quedan 2 cartas: debes descansar.'}</p>
        <div class="hand">${cards}</div>
        ${iniChoice}
        <div class="actions">
          ${canRest(s) ? '<button data-action="longRest">Descanso largo</button>' : ''}
          ${canPlay ? `<button class="primary" data-action="play" ${sel.length === 2 ? '' : 'disabled'}>Jugar</button>` : ''}
        </div>
      </div>`;
    }
    if (s.phase === 'endRound') {
      return `<div class="panel">
        <p class="hint">Fin de la ronda ${s.round}. ¿Haces un descanso corto? Recuperas el descarte (${s.discard.length}) y pierdes una carta al azar.</p>
        <div class="actions"><button data-action="skipRest">Seguir</button><button class="primary" data-action="shortRest">Descanso corto</button></div>
      </div>`;
    }
    // Turnos
    if (s.current?.figureId === 'hero' && !s.pending) {
      if (s.selection?.longRest) {
        return `<div class="panel">
          <p class="hint">Descanso largo: elige qué carta del descarte pierdes. Te curas 2.</p>
          <div class="hand">${s.discard.map((c) => cardHtml(c, { action: 'loseRest' })).join('')}</div>
        </div>`;
      }
      const t = ui.targeting;
      if (t) return targetingPanel(t);
      const used = s.heroTurn?.used ?? [];
      const cards = s.inPlay.map((c) => cardHtml(c, { halves: true, dim: used.some((u) => u.cardId === c.id) })).join('');
      return `<div class="panel">
        <p class="hint">Tu turno: usa la parte de arriba de una carta y la de abajo de la otra.</p>
        <div class="hand two">${cards}</div>
      </div>`;
    }
    const actor = currentActor(s);
    const who = actor?.kind === 'enemy' ? s.enemies.find((e) => e.id === actor.figureId)?.name : '';
    return `<div class="panel"><p class="hint waiting">${who ? `Turno de ${esc(who)}…` : '…'}</p></div>`;
  }

  function targetingPanel(t: Targeting): string {
    const s = game!;
    const desc = esc(describeHalf(t.def));
    if (t.step === 'move') {
      return `<div class="panel"><p class="hint"><b>${desc}</b><br>Toca una casilla iluminada para moverte.</p>
        <div class="actions"><button data-action="cancel">Cancelar</button><button data-action="stay">No moverme</button></div></div>`;
    }
    if (t.step === 'attack') {
      const atk = t.def.effects.find((e) => e.type === 'attack');
      const multi = atk?.type === 'attack' && (atk.targets ?? 1) > 1;
      return `<div class="panel"><p class="hint"><b>${desc}</b><br>Toca ${multi ? 'hasta ' + (atk.targets ?? 1) + ' arañas' : 'la araña'} que quieres atacar.</p>
        <div class="actions"><button data-action="cancel">Cancelar</button><button data-action="noAttack">No atacar</button>
        ${multi ? `<button class="primary" data-action="confirmAttack" ${t.targets.length ? '' : 'disabled'}>Atacar</button>` : ''}</div></div>`;
    }
    return `<div class="panel"><p class="hint">Elige qué carta perdida recuperas.</p>
      <div class="hand">${s.lost.map((c) => cardHtml(c, { action: 'recover' })).join('')}</div></div>`;
  }

  function pendingModal(s: GameState): string {
    const p = s.pending;
    if (!p) return '';
    if (p.type === 'shortRest') {
      return `<div class="modal"><div class="sheet">
        <h3>Descanso corto</h3>
        <p>Pierdes <b>${esc(cardName(p.candidate))}</b>.</p>
        <div class="actions col">
          ${p.rerolled ? '' : '<button data-action="reroll">Recibir 1 de daño y cambiarla</button>'}
          <button class="primary" data-action="confirmRest">Aceptar</button>
        </div></div></div>`;
    }
    const o = damageOptions(s);
    const pairs: string[][] = [];
    for (let i = 0; i < o.discardB.length; i++) for (let j = i + 1; j < o.discardB.length; j++) pairs.push([o.discardB[i], o.discardB[j]]);
    const btn = (kind: string, card: string, label: string) =>
      `<button data-action="damage" data-kind="${kind}" data-card="${card}">${label}</button>`;
    return `<div class="modal"><div class="sheet">
      <h3>${esc(p.source)}: ${p.amount} de daño</h3>
      <p>Tienes ${s.hero.hp} de vida. Puedes evitar el daño con cartas.</p>
      <div class="actions col">
        <button class="primary" data-action="damage" data-kind="take">Recibir ${p.amount} de daño</button>
        ${o.discardA.map((id) => btn('discardA', id, `Descartar ${esc(cardName(id))} (lado A)`)).join('')}
        ${pairs.map(([a, b]) => btn('discardB', `${a}|${b}`, `Descartar ${esc(cardName(a))} y ${esc(cardName(b))} (lado B)`)).join('')}
        ${o.lose.map((id) => btn('lose', id, `Perder ${esc(cardName(id))}`)).join('')}
      </div></div></div>`;
  }

  function otherModal(s: GameState | null): string {
    if (ui.modal === 'log' && s) {
      return `<div class="modal" data-action="modal"><div class="sheet log-full">${s.log
        .slice()
        .reverse()
        .map((l) => `<div>${esc(l)}</div>`)
        .join('')}</div></div>`;
    }
    if (ui.modal === 'rules') {
      return `<div class="modal" data-action="modal"><div class="sheet rules">${RULES}</div></div>`;
    }
    return '';
  }

  function highlights(s: GameState): MapHighlights {
    const hl: MapHighlights = { activeId: s.current?.figureId ?? null };
    const t = ui.targeting;
    if (!t) return hl;
    if (t.step === 'move') {
      const move = t.def.effects.find((e) => e.type === 'move');
      if (move?.type === 'move') {
        const m = heroMoveOptions(s, move.value, move.jump);
        m.delete(key(s.hero.pos));
        hl.moves = new Set(m.keys());
      }
    } else if (t.step === 'attack') {
      const atk = t.def.effects.find((e) => e.type === 'attack');
      if (atk?.type === 'attack') hl.targets = new Set(targetsInRange(heroAt(t.moveTo), atk.range ?? 1).map((e) => e.id));
      hl.selectedTargets = new Set(t.targets);
    }
    return hl;
  }

  function titleScreen(): string {
    const canContinue = game && game.phase !== 'won' && game.phase !== 'lost';
    const sc = content.scenarios[SCENARIO];
    return `<div class="title">
      <div class="logo">🐻🌿🕷️</div>
      <h1>Guerra en el jardín</h1>
      <p class="sub">Un hechizo te dejó del tamaño de un insecto. Cruza el jardín peleando para encontrar quien lo deshaga.</p>
      <div class="scenario-card">
        <b>Escenario ${sc.number}: ${esc(sc.name)}</b>
        <p>${esc(sc.intro ?? '')}</p>
        <p>🎯 ${esc(sc.goal)}</p>
      </div>
      <div class="actions col">
        ${canContinue ? `<button class="primary" data-action="continue">Continuar (ronda ${game!.round})</button>` : ''}
        <button class="${canContinue ? '' : 'primary'}" data-action="new">Nueva partida</button>
        <button data-action="modal" data-modal="rules">Cómo jugar</button>
      </div>
      ${otherModal(null)}
    </div>`;
  }

  function render(): void {
    if (ui.screen === 'title' || !game) {
      root.innerHTML = titleScreen();
      return;
    }
    const s = game;
    const lastLog = s.log.slice(-2).map((l) => `<div>${esc(l)}</div>`).join('');
    root.innerHTML = `
      ${header(s)}
      <div class="board">${renderMap(s, highlights(s))}</div>
      ${orderStrip(s)}
      <div class="log" data-action="modal" data-modal="log">${lastLog}</div>
      ${ui.error ? `<div class="error">${esc(ui.error)}</div>` : ''}
      ${panel(s)}
      ${pendingModal(s)}
      ${otherModal(s)}`;
    schedule();
  }

  if (game && game.phase !== 'won' && game.phase !== 'lost') ui.screen = 'title';
  render();
}

const RULES = `
<h3>Cómo jugar</h3>
<p><b>Cada ronda</b> eliges 2 cartas de tu mano. Una de ellas marca tu <b>iniciativa</b>: el número más bajo actúa primero (en empate, tú).</p>
<p><b>En tu turno</b> usas la mitad de arriba de una carta y la de abajo de la otra. Cualquier mitad puede usarse como <b>Atacar 2</b> (arriba) o <b>Moverse 2</b> (abajo).</p>
<p><b>Lado A y lado B:</b> al jugar el lado A la carta se da vuelta y vuelve a tu mano. Al jugar el lado B va al descarte. Las acciones <i>(perdida)</i> sacan la carta del escenario.</p>
<p><b>Descansos:</b> al final de la ronda puedes hacer un descanso corto (el descarte vuelve y pierdes una carta al azar). El descanso largo ocupa tu turno con iniciativa 99: eliges qué carta pierdes y te curas 2.</p>
<p><b>Daño:</b> cuando te golpean puedes recibir el daño o evitarlo descartando 1 carta en lado A, 2 en lado B, o perdiendo 1 carta.</p>
<p><b>Ataques:</b> al valor se suma la tabla de modificadores (se tira un dado) y se resta el escudo. Atacar a distancia a alguien pegado da desventaja.</p>
<p><b>Pierdes</b> si llegas a 0 de vida o si al inicio de una ronda no puedes jugar 2 cartas ni descansar.</p>
<p>Toca el registro bajo el mapa para ver todo lo que pasó.</p>`;
