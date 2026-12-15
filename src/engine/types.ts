// Tipos del motor de reglas. Todo es JSON serializable para poder guardar la partida.

export type Hex = { q: number; r: number };

export type Element = 'fire' | 'ice' | 'air' | 'earth' | 'light' | 'dark';
export const ELEMENTS: Element[] = ['fire', 'ice', 'air', 'earth', 'light', 'dark'];

export type Condition = 'wound' | 'poison' | 'immobilize' | 'disarm' | 'stun' | 'strengthen';
/** Estados que duran hasta el fin del próximo turno de quien los tiene. */
export const TIMED_CONDITIONS: Condition[] = ['immobilize', 'disarm', 'stun', 'strengthen'];

export type Effect =
  | { type: 'move'; value: number; jump?: boolean }
  | {
      type: 'attack';
      value: number;
      range?: number;
      targets?: number;
      push?: number;
      pierce?: number;
      conditions?: Condition[];
      consume?: { element: Element; bonus?: number; conditions?: Condition[] };
    }
  | { type: 'shield'; value: number }
  | { type: 'heal'; value: number }
  | { type: 'condition'; condition: Condition }
  | { type: 'element'; element: Element }
  | { type: 'recover'; value: number };

export type Half = { effects: Effect[]; lost?: boolean };
export type CardSide = { initiative: number; top: Half; bottom: Half };
export type CardDef = { id: string; name: string; sides: { A: CardSide; B: CardSide } };

export type HeroDef = { id: string; name: string; hp: number[]; cards: CardDef[] };

export type EnemyAction = { initiative: number; effects: Effect[] };
/** Valores de la versión élite: vida y escudo propios, y extras que se suman a cada Mover y Atacar. */
export type EliteDef = { hp: number; shield?: number; attack?: number; move?: number };
export type EnemyDef = { id: string; name: string; hp: number; shield?: number; elite?: EliteDef; actions: EnemyAction[] };

export type Tile = 'floor' | 'obstacle' | 'difficult';

export type ScenarioDef = {
  id: string;
  number: number;
  name: string;
  level: number;
  goal: string;
  intro?: string;
  /** Filas del mapa (desplazamiento odd-r): '.' suelo, 'R' obstáculo, 'd' terreno difícil, 'H' inicio del héroe, ' ' sin casilla. */
  map: string[];
  /** Letras del mapa que ponen un enemigo, por ejemplo { "a": "arana-saltadora" }. */
  enemies: Record<string, string>;
  /** Letras de enemies que aparecen en versión élite. */
  elites?: string[];
};

export type Content = {
  heroes: Record<string, HeroDef>;
  enemies: Record<string, EnemyDef>;
  scenarios: Record<string, ScenarioDef>;
};

export type Side = 'A' | 'B';
export type CardState = { id: string; side: Side };

export type ActiveCondition = { c: Condition; t: number };

export type Figure = {
  id: string;
  kind: 'hero' | 'enemy';
  defId: string;
  name: string;
  pos: Hex;
  hp: number;
  maxHp: number;
  shield: number;
  roundShield: number;
  conditions: ActiveCondition[];
  elite?: boolean;
};

export type Modifier = '0' | '+1' | '-1' | '+2' | '-2' | 'x2' | 'null';
export type ModTable = { cells: Modifier[]; row: number };

export type Actor = { kind: 'hero'; initiative: number } | { kind: 'enemy'; figureId: string; initiative: number };

export type HalfName = 'top' | 'bottom';
export type UsedHalf = { cardId: string; half: HalfName; lost: boolean };

export type Pending =
  | { type: 'damage'; amount: number; conditions: Condition[]; source: string }
  | { type: 'shortRest'; candidate: string; rerolled: boolean };

export type Phase = 'select' | 'turns' | 'endRound' | 'won' | 'lost';

export type GameState = {
  version: 1;
  rng: number;
  scenario: { id: string; number: number; name: string; goal: string };
  /** Copia de las definiciones usadas, así una partida guardada no depende de cambios en el contenido. */
  defs: { hero: HeroDef; enemies: Record<string, EnemyDef> };
  tiles: Record<string, Tile>;
  hero: Figure;
  enemies: Figure[];
  hand: CardState[];
  inPlay: CardState[];
  discard: CardState[];
  lost: CardState[];
  round: number;
  phase: Phase;
  elements: Record<Element, number>;
  mods: { hero: ModTable; enemy: ModTable };
  /** Columna (0, 1 o 2) que usa cada tipo de enemigo esta ronda. */
  enemyActions: Record<string, number>;
  order: Actor[];
  orderIndex: number;
  selection: null | { cards: string[]; initiativeCard: string | null; longRest: boolean };
  heroTurn: null | { used: UsedHalf[] };
  turnCounter: number;
  current: null | { figureId: string; effectIndex: number; turnStart: number };
  pending: Pending | null;
  log: string[];
  endReason?: string;
};
