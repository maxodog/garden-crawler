// Formato del contenido equivalente de Bugs Dungeon (content/bd). Aún no lo usa el motor:
// describe lo que hay en las cartas para que el motor lo pueda leer después sin cambiar los datos.

import type { Hex } from '../engine/types';

export type BdElement = 'fire' | 'ice' | 'air' | 'earth' | 'light' | 'dark';
export type BdCondition =
  | 'wound'
  | 'poison'
  | 'immobilize'
  | 'disarm'
  | 'muddle'
  | 'strengthen'
  | 'invisible';

/** Casilla relativa al que ataca (0,0) en coordenadas axiales; el patrón se puede rotar y espejar. */
export type AreaHex = [number, number];

/** Consumir uno de los elementos listados (si son dos, es un elemento mixto: cualquiera de los dos). */
export type Consume = {
  elements: BdElement[];
  bonus?: number;
  pierce?: number;
  conditions?: BdCondition[];
  /** Empujar al objetivo X casillas. */
  push?: number;
  /** El ataque pasa a tener este alcance (si es mayor que el que traía). */
  range?: number;
  /** Objetos del héroe: suma este alcance al ataque (si se gasta el elemento). */
  rangeBonus?: number;
};

export type Duration = 'round' | 'persistent';

export type BdEffect =
  /** consume: si se gasta ese elemento, el movimiento suma `bonus`. */
  | { type: 'move'; value: number; jump?: boolean; consume?: Consume[] }
  | {
      type: 'attack';
      value: number;
      range?: number;
      targets?: number;
      /** Patrón de área: casillas rojas respecto del atacante en (0,0). */
      area?: AreaHex[];
      /** «Todos los enemigos atravesados con el movimiento anterior». */
      targetMovedThrough?: boolean;
      push?: number;
      pull?: number;
      pierce?: number;
      conditions?: BdCondition[];
      consume?: Consume[];
      /** «Todos los enemigos adyacentes». */
      allAdjacent?: boolean;
      /** +X si tienes Invisible al atacar. */
      invisibleBonus?: number;
    }
  | { type: 'shield'; value: number; duration?: Duration }
  | { type: 'retaliate'; value: number; range?: number; duration?: Duration; conditions?: BdCondition[]; push?: number }
  /** Sin `self` y con `range`: cura a un aliado (otro enemigo) a ese alcance. Con `consume`: solo si se gasta el elemento. */
  | { type: 'heal'; value: number; self?: boolean; range?: number; consume?: Consume[] }
  | { type: 'condition'; conditions: BdCondition[]; target: 'self' | 'adjacentEnemies' | 'enemyInRange' | 'allies'; range?: number; targets?: number }
  /** Empujar o atraer al héroe sin atacar (efecto de enemigo), con estados opcionales. */
  | { type: 'force'; push?: number; pull?: number; range?: number; conditions?: BdCondition[] }
  | { type: 'attackBonus'; value: number; duration: Duration }
  | { type: 'infuse'; elements: BdElement[] }
  /** +X a tu próximo ataque (si whileInvisible, solo mientras tengas Invisible); se retira al usarse. */
  | { type: 'nextAttackBonus'; value: number; whileInvisible?: boolean }
  /** Anula la próxima fuente de daño; con effects, si es un ataque, también sus efectos añadidos. Se retira al usarse. */
  | { type: 'negateNext'; effects?: boolean }
  /** La próxima vez que un enemigo entre en una casilla a distancia ≤ range, sufre damage. Se retira al usarse. */
  | { type: 'ambush'; range: number; damage: number }
  /** Estados añadidos a todos tus ataques. */
  | { type: 'attackConditions'; conditions: BdCondition[]; duration?: Duration }
  /** Ventaja en todos tus ataques. */
  | { type: 'advantage'; duration?: Duration }
  /** Controlar a un enemigo a distancia ≤ range: mover N y luego recibe los estados. */
  | { type: 'control'; range: number; move: number; conditions?: BdCondition[] }
  /** Objeto: suma o resta `value` a tu iniciativa recién fijada. */
  | { type: 'initiativeShift'; value: number }
  /** Objeto: crea `count` elementos comodín (valen como cualquiera) hasta el fin de la ronda. */
  | { type: 'createElements'; count: number }
  /** Objeto: voltea al lado A una carta de tu mano o descarte (si `level`, solo de ese nivel). Elige la pantalla con `EffectChoice.cardId`. */
  | { type: 'flipCard'; level?: 1 | 2 };

export type BdHalf = { effects: BdEffect[]; lost?: boolean; active?: Duration };
export type BdSide = { name: string; initiative: number; element?: BdElement; top: BdHalf; bottom: BdHalf };
export type BdCard = { id: string; level: 1 | 2; replaces?: string; sides: { A: BdSide; B: BdSide }; ref?: string };

export type ModCell = {
  m: '-2' | '-1' | '0' | '+1' | '+2' | '+3' | 'x2' | 'null';
  pierce?: number;
  push?: number;
  conditions?: BdCondition[];
  self?: BdCondition[];
};
/** 6 filas × 3 columnas (dado −, 0, +). */
export type ModTable = ModCell[][];

export type BdHero = {
  id: string;
  name: string;
  hp: number[];
  cards: BdCard[];
  /** Tablas de modificadores propias por nivel 2–5 (el nivel 1 usa la base de modificadores.json). */
  modifiers: Record<string, ModTable>;
  ref?: string;
  dudas?: string[];
  revisado?: string;
  notas?: string[];
};

export type BdEnemyAction = { initiative: number; effects: BdEffect[] };
export type BdEnemy = {
  id: string;
  name: string;
  hp: number;
  boss?: boolean;
  shield?: number;
  retaliate?: { value: number; range?: number; conditions?: BdCondition[]; push?: number };
  flying?: boolean;
  /** Estados a los que es inmune (no se le pueden poner). */
  immune?: BdCondition[];
  /** Perforar X en todos sus ataques. */
  attackPierce?: number;
  /** Atrae al héroe X casillas en todos sus ataques. */
  attackPull?: number;
  /** Estados que agrega a todos sus ataques. */
  attackConditions?: BdCondition[];
  actions: [BdEnemyAction, BdEnemyAction, BdEnemyAction];
  ref?: string;
  dudas?: string[];
  notas?: string[];
};

export type BdItem = {
  id: string;
  name: string;
  slot: 'hand' | 'twoHands' | 'pocket';
  use: 'spent' | 'lost' | 'passive';
  /** Cuándo se puede usar. */
  when: 'yourTurn' | 'yourAttack' | 'yourMeleeAttack' | 'yourRangedAttack' | 'yourSingleMeleeAttack' | 'yourSingleRangedAttack' | 'yourMove' | 'yourTopAction' | 'enemyAttack' | 'afterEnemyAttack' | 'afterInitiative';
  /** Elementos que hay que gastar (uno de ellos) para usarlo (p. ej. «después del ataque de un enemigo»). */
  consume?: BdElement[];
  /** Efecto especial: en tu ataque, un modificador negativo cuenta como +0. */
  special?: 'minusAsZero' | 'splashTriangle' | 'alsoBottom';
  /** Ataque cuerpo a cuerpo de un solo objetivo: además golpea a los enemigos en línea recta detrás (hasta esa longitud total). */
  line?: number;
  effects: BdEffect[] | { control: { range: number; effects: BdEffect[] } } | { removeNegativeCondition: true; consume: BdElement[] };
  text: string;
  scenario: number;
  ref?: string;
  notas?: string[];
};

export type BdHazard = { damage: number; conditions?: BdCondition[] };

export type BdScenario = {
  id: string;
  number: number;
  name: string;
  level: number;
  layout: 'pointy' | 'flat';
  map: string[];
  enemies: Record<string, string>;
  hazards?: Record<string, BdHazard>;
  /** killAll = derrotar a todos; visitTiles = terminar al menos un turno en cada casilla de `goalTiles`;
   *  killAllAt = derrotar a todos y terminar un turno en la casilla de `goalTiles` (con todos derrotados). */
  goal: 'killAll' | 'visitTiles' | 'ringBell' | 'killAllAt';
  /** Letras mayúsculas del mapa (una casilla cada una) que hay que pisar al terminar un turno (goal visitTiles). */
  goalTiles?: string[];
  /** Aparición de enemigos al empezar cada ronda desde `fromRound` (por defecto 2): uno si hay menos de `max`, en el siguiente punto. */
  spawns?: { enemy: string; points: string[]; max: number; fromRound?: number };
  /** Elementos infundidos al empezar el escenario (siguen hasta que se gasten). */
  startElements?: (BdElement | 'any')[];
  /** goal ringBell: la casilla `goalTiles[0]` es la campana (se ataca, no se pisa): `hits` ataques y luego sobrevivir `survive` rondas. */
  bell?: { hits: number; survive: number };
  /** Cuando cae un enemigo de tipo `when`, aparece `spawn`: en la misma casilla (ahora, actúa esa ronda) o en los puntos (al empezar la ronda siguiente, rotando). */
  spawnOnDeath?: { when: string; spawn: string; where: 'sameHex' | 'points'; points?: string[] };
  /** Cuando cae un enemigo de tipo `when`, aparecen ahora (y actúan esa ronda) los enemigos de `spawns`, cada uno junto a su punto del mapa. */
  spawnOnDeathAt?: { when: string; spawns: { enemy: string; point: string }[] };
  /** Al empezar el escenario todas las cartas de habilidad quedan de este lado. */
  startSide?: 'B';
  specialRules: string[];
  requiresHero?: string;
  /** Escenario de práctica: queda fuera de la lista de etapas y de la campaña. */
  tutorial?: boolean;
  intro: string;
  outro: string;
  next: { hero?: string; scenario: number }[];
  items: string[];
  ref?: string;
  dudas?: string[];
};

// ---------- Sucesos para la pantalla (s.fx) ----------

/** De dónde viene un daño. */
export type HitSource = 'attack' | 'trap' | 'wound' | 'poison' | 'retaliate' | 'ambush' | 'item' | 'rest';
export type CardZone = 'hand' | 'inPlay' | 'active' | 'discard' | 'lost';
export type BonusKind = 'attack' | 'nextAttack' | 'advantage' | 'negateNext' | 'ambush' | 'conds';

/**
 * Sucesos en orden causal (n estrictamente creciente): turn → column → mod → attack → cond/hit → die.
 * Regla: la suma de hit.amount del héroe es la vida que perdió; cada cond coincide con un cambio en conditions.
 */
export type Fx =
  /** forced: empuje/atracción (pull); un suceso por casilla recorrida. */
  | { n: number; t: 'move'; id: string; path: string[]; jump?: boolean; forced?: boolean; pull?: boolean; from?: string }
  | { n: number; t: 'attack'; from: string; to: string; dmg: number; ranged: boolean; retaliate?: boolean }
  /** amount = daño REAL aplicado (≥ 1); hp = vida restante. animated: ya se mostró con un suceso attack. */
  | {
      n: number;
      t: 'hit';
      id: string;
      amount: number;
      source: HitSource;
      fromId?: string;
      base?: number;
      mod?: number;
      shielded?: number;
      hp: number;
      animated?: boolean;
    }
  | { n: number; t: 'die'; id: string; defId: string; pos: Hex; source?: HitSource }
  | { n: number; t: 'heal'; id: string; amount: number; blockedByPoison?: boolean }
  /** Tirada del dado de modificadores: tabla completa, fila en juego, columnas salidas (0-2) y cuál se usó. */
  | { n: number; t: 'mod'; id: string; to?: string; table: ModTable; row: number; rows: number; cells: ModCell[]; picks: number[]; used: number; value: number; total: number; two?: 'adv' | 'dis'; asZero?: boolean }
  | { n: number; t: 'round'; round: number; op: 'start' | 'end' }
  | { n: number; t: 'turn'; actor: string; initiative: number; kind: 'hero' | 'enemy' | 'rest' }
  | { n: number; t: 'column'; defId: string; col: number; initiative: number }
  | { n: number; t: 'hazard'; id: string; hex: string; damage: number; conditions: BdCondition[] }
  | { n: number; t: 'cond'; id: string; c: BdCondition; op: 'add' | 'refresh' | 'remove' | 'expire'; source?: string }
  | { n: number; t: 'shield'; id: string; value: number; op: 'gain' | 'absorb' | 'end'; absorbed?: number }
  | { n: number; t: 'retaliate'; id: string; value: number; range: number; op: 'gain' | 'end' }
  | { n: number; t: 'element'; key: string; el: BdElement; op: 'infuse' | 'consume' | 'refresh'; source: 'card' | 'enemy' | 'item' | 'rule'; by?: string; wild?: boolean }
  | { n: number; t: 'bonus'; id: string; kind: BonusKind; value?: number; op: 'gain' | 'use' | 'end' }
  | { n: number; t: 'item'; itemId: string; op: 'use' | 'spent' | 'lost' | 'recovered' }
  | { n: number; t: 'card'; cardId: string; from: CardZone; to: CardZone; side: 'A' | 'B' }
  | { n: number; t: 'rest'; kind: 'short' | 'long' | 'skip'; lost?: string }
  | { n: number; t: 'skip'; id: string; why: 'disarm' | 'immobilize' | 'invisible' | 'noPath' }
  /** Un enemigo aparece por una regla del escenario (spawns). */
  | { n: number; t: 'spawn'; id: string; defId: string; pos: Hex; point: string; reason?: 'round' | 'death' }
  /** Campana (goal ringBell): op hit = un ataque la alcanzó (hits/need); survive = ronda sobrevivida tras tocarla (left = faltan). */
  | { n: number; t: 'bell'; hex: string; op: 'hit' | 'survive'; hits: number; need: number; left?: number }
  /** El héroe terminó su turno en una casilla objetivo; `left` = las que faltan. */
  | { n: number; t: 'plate'; hex: string; ch: string; left: number }
  | { n: number; t: 'end'; result: 'objective' | 'won' | 'lost'; why?: string };
