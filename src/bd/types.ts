// Formato del contenido equivalente de Bugs Dungeon (content/bd). Aún no lo usa el motor:
// describe lo que hay en las cartas para que el motor lo pueda leer después sin cambiar los datos.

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
export type Consume = { elements: BdElement[]; bonus?: number; pierce?: number; conditions?: BdCondition[] };

export type Duration = 'round' | 'persistent';

export type BdEffect =
  | { type: 'move'; value: number; jump?: boolean }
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
  | { type: 'retaliate'; value: number; range?: number; duration?: Duration; conditions?: BdCondition[] }
  | { type: 'heal'; value: number; self?: boolean }
  | { type: 'condition'; conditions: BdCondition[]; target: 'self' | 'adjacentEnemies' | 'enemyInRange'; range?: number }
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
  | { type: 'control'; range: number; move: number; conditions?: BdCondition[] };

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
  retaliate?: { value: number; range?: number };
  flying?: boolean;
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
  when: 'yourTurn' | 'yourAttack' | 'yourMeleeAttack' | 'yourMove' | 'enemyAttack';
  effects: BdEffect[] | { control: { range: number; effects: BdEffect[] } } | { removeNegativeCondition: true; consume: BdElement[] };
  text: string;
  scenario: number;
  ref?: string;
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
  goal: 'killAll';
  specialRules: string[];
  requiresHero?: string;
  intro: string;
  outro: string;
  next: { hero?: string; scenario: number }[];
  items: string[];
  ref?: string;
  dudas?: string[];
};
