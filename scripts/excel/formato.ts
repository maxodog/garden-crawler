// Conversión entre la planilla Excel de enemigos y los JSON de /content.
// Sin dependencias: recibe y devuelve datos simples, así se puede probar con Vitest.
import type { Condition, Effect, Element, EnemyAction, EnemyDef, ScenarioDef } from '../../src/engine/types';

export const ESTADOS: Record<string, Condition> = {
  herida: 'wound',
  veneno: 'poison',
  inmovilizar: 'immobilize',
  desarmar: 'disarm',
  aturdir: 'stun',
  fortalecer: 'strengthen',
};

export const ELEMENTOS: Record<string, Element> = {
  fuego: 'fire',
  hielo: 'ice',
  aire: 'air',
  tierra: 'earth',
  luz: 'light',
  oscuridad: 'dark',
};

/** Una celda leída del Excel: número, texto o vacía. */
export type Celda = string | number | null | undefined;

export type FilaEnemigo = {
  nombre: Celda;
  vida: Celda;
  escudo: Celda;
  vidaElite: Celda;
  escudoElite: Celda;
  ataqueElite: Celda;
  moverElite: Celda;
};

export type FilaAccion = {
  enemigo: Celda;
  columna: Celda;
  iniciativa: Celda;
  mover: Celda;
  salta: Celda;
  atacar: Celda;
  alcance: Celda;
  objetivos: Celda;
  empuja: Celda;
  perfora: Celda;
  estados: Celda;
  escudo: Celda;
  cura: Celda;
  elemento: Celda;
};

export type FilaColocacion = { escenario: Celda; casilla: Celda; enemigo: Celda; elite: Celda };

const texto = (c: Celda): string => (c === null || c === undefined ? '' : String(c).trim());
const vacia = (c: Celda): boolean => texto(c) === '';
const sinTildes = (s: string): string => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const esSi = (c: Celda): boolean => ['si', 's', 'x', 'elite'].includes(sinTildes(texto(c)));

/** "Araña saltadora" → "arana-saltadora" (igual que los nombres de archivo). */
export const idDe = (nombre: string): string =>
  sinTildes(nombre.trim())
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

function numero(c: Celda, dondeEsta: string, errores: string[], min = 0): number | undefined {
  if (vacia(c)) return undefined;
  const n = Number(texto(c).replace(',', '.'));
  if (!Number.isInteger(n) || n < min) {
    errores.push(`${dondeEsta}: "${texto(c)}" no es un número entero válido.`);
    return undefined;
  }
  return n;
}

function lista<T>(c: Celda, tabla: Record<string, T>, que: string, dondeEsta: string, errores: string[]): T[] {
  const out: T[] = [];
  for (const parte of texto(c).split(/\s*(?:,|;|\sy\s)\s*/)) {
    const p = sinTildes(parte.trim());
    if (!p) continue;
    if (tabla[p] === undefined) errores.push(`${dondeEsta}: ${que} "${parte.trim()}" no existe (usa: ${Object.keys(tabla).join(', ')}).`);
    else out.push(tabla[p]);
  }
  return out;
}

// ---------- Mapas ----------

/** Casillas donde puede ir un enemigo: suelo o una letra de enemigo (no roca, terreno difícil ni inicio). */
const esCasillaLibre = (ch: string): boolean => !' RdH'.includes(ch);

/** Numera de izquierda a derecha y de arriba abajo las casillas donde puede ir un enemigo. */
export function casillasNumeradas(sc: ScenarioDef): { numero: number; col: number; fila: number }[] {
  const out: { numero: number; col: number; fila: number }[] = [];
  sc.map.forEach((linea, fila) =>
    [...linea].forEach((ch, col) => {
      if (esCasillaLibre(ch)) out.push({ numero: out.length + 1, col, fila });
    }),
  );
  return out;
}

// ---------- Importación ----------

export type Resultado = {
  enemigos: EnemyDef[];
  escenarios: ScenarioDef[];
  errores: string[];
};

/**
 * Aplica lo que trae el Excel sobre el contenido actual.
 * Solo cambia lo que viene lleno: un enemigo sin vida o un escenario sin filas quedan como están.
 */
export function importar(
  filas: { enemigos: FilaEnemigo[]; acciones: FilaAccion[]; colocaciones: FilaColocacion[] },
  actuales: { enemigos: Record<string, EnemyDef>; escenarios: ScenarioDef[] },
): Resultado {
  const errores: string[] = [];
  const conocidos: Record<string, EnemyDef> = structuredClone(actuales.enemigos);
  const nombreAId: Record<string, string> = {};
  for (const e of Object.values(conocidos)) nombreAId[sinTildes(e.name)] = e.id;
  const idDeNombre = (nombre: string): string => nombreAId[sinTildes(nombre)] ?? idDe(nombre);
  const cambiados = new Set<string>();

  // Hoja Enemigos
  filas.enemigos.forEach((f, i) => {
    const donde = `Enemigos, fila ${i + 2}`;
    const nombre = texto(f.nombre);
    if (!nombre || vacia(f.vida)) return;
    const id = idDeNombre(nombre);
    const vida = numero(f.vida, `${donde}, Vida`, errores, 1);
    const escudo = numero(f.escudo, `${donde}, Escudo`, errores);
    const def: EnemyDef = { ...(conocidos[id] ?? { id, actions: [] }), id, name: nombre, hp: vida ?? 1 };
    delete def.shield;
    delete def.elite;
    if (escudo) def.shield = escudo;
    if (!vacia(f.vidaElite)) {
      const hp = numero(f.vidaElite, `${donde}, Vida élite`, errores, 1) ?? 1;
      const elite: NonNullable<EnemyDef['elite']> = { hp };
      const s = numero(f.escudoElite, `${donde}, Escudo élite`, errores);
      const a = numero(f.ataqueElite, `${donde}, Ataque extra élite`, errores);
      const m = numero(f.moverElite, `${donde}, Mover extra élite`, errores);
      if (s) elite.shield = s;
      if (a) elite.attack = a;
      if (m) elite.move = m;
      def.elite = elite;
    }
    conocidos[id] = def;
    nombreAId[sinTildes(nombre)] = id;
    cambiados.add(id);
  });

  // Hoja Acciones
  const accionesPorEnemigo: Record<string, (EnemyAction | undefined)[]> = {};
  filas.acciones.forEach((f, i) => {
    const donde = `Acciones, fila ${i + 2}`;
    const nombre = texto(f.enemigo);
    if (!nombre || vacia(f.iniciativa)) return;
    const id = idDeNombre(nombre);
    if (!conocidos[id]) return void errores.push(`${donde}: el enemigo "${nombre}" no está en la hoja Enemigos.`);
    const col = numero(f.columna, `${donde}, Columna`, errores, 1);
    if (col === undefined || col > 3) return void errores.push(`${donde}: la columna debe ser 1, 2 o 3.`);
    const effects: Effect[] = [];
    const mover = numero(f.mover, `${donde}, Mover`, errores);
    if (mover) effects.push(esSi(f.salta) ? { type: 'move', value: mover, jump: true } : { type: 'move', value: mover });
    const atacar = numero(f.atacar, `${donde}, Atacar`, errores);
    if (atacar !== undefined) {
      const ataque: Extract<Effect, { type: 'attack' }> = { type: 'attack', value: atacar };
      const alcance = numero(f.alcance, `${donde}, Alcance`, errores, 1);
      const objetivos = numero(f.objetivos, `${donde}, Objetivos`, errores, 1);
      const empuja = numero(f.empuja, `${donde}, Empuja`, errores);
      const perfora = numero(f.perfora, `${donde}, Perfora`, errores);
      const estados = lista(f.estados, ESTADOS, 'el estado', `${donde}, Estados`, errores);
      if (alcance && alcance > 1) ataque.range = alcance;
      if (objetivos && objetivos > 1) ataque.targets = objetivos;
      if (empuja) ataque.push = empuja;
      if (perfora) ataque.pierce = perfora;
      if (estados.length) ataque.conditions = estados;
      effects.push(ataque);
    } else if (!vacia(f.estados)) {
      errores.push(`${donde}: los estados van con un ataque; llena también Atacar.`);
    }
    const escudo = numero(f.escudo, `${donde}, Escudo`, errores);
    if (escudo) effects.push({ type: 'shield', value: escudo });
    const cura = numero(f.cura, `${donde}, Cura`, errores);
    if (cura) effects.push({ type: 'heal', value: cura });
    for (const element of lista(f.elemento, ELEMENTOS, 'el elemento', `${donde}, Elemento`, errores)) effects.push({ type: 'element', element });
    const iniciativa = numero(f.iniciativa, `${donde}, Iniciativa`, errores, 1) ?? 99;
    (accionesPorEnemigo[id] ??= [])[col - 1] = { initiative: iniciativa, effects };
  });
  for (const [id, acciones] of Object.entries(accionesPorEnemigo)) {
    if ([0, 1, 2].some((c) => !acciones[c])) {
      errores.push(`Acciones de ${conocidos[id].name}: faltan columnas (hay que llenar las 3 o ninguna).`);
      continue;
    }
    conocidos[id].actions = acciones as EnemyAction[];
    cambiados.add(id);
  }
  for (const id of cambiados) {
    if (conocidos[id].actions.length !== 3) errores.push(`${conocidos[id].name}: es nuevo y le faltan sus 3 acciones en la hoja Acciones.`);
  }

  // Hoja Escenarios
  const porEscenario: Record<number, { fila: number; f: FilaColocacion }[]> = {};
  filas.colocaciones.forEach((f, i) => {
    if (vacia(f.escenario) && vacia(f.casilla) && vacia(f.enemigo)) return;
    const n = numero(f.escenario, `Escenarios, fila ${i + 2}, Escenario`, errores, 1);
    if (n !== undefined) (porEscenario[n] ??= []).push({ fila: i + 2, f });
  });
  const escenarios: ScenarioDef[] = [];
  for (const [nTexto, colocaciones] of Object.entries(porEscenario)) {
    const n = Number(nTexto);
    const sc = actuales.escenarios.find((s) => s.number === n);
    if (!sc) {
      errores.push(`Escenarios: no existe el escenario ${n}.`);
      continue;
    }
    const casillas = casillasNumeradas(sc);
    const mapa = sc.map.map((linea) => [...linea].map((ch) => (esCasillaLibre(ch) ? '.' : ch)));
    const letras: Record<string, string> = {};
    const elites: string[] = [];
    const letraDe = (id: string, elite: boolean): string => {
      const clave = `${id}${elite ? '*' : ''}`;
      if (letras[clave]) return letras[clave];
      const previa = Object.entries(sc.enemies).find(([l, e]) => e === id && !sc.elites?.includes(l))?.[0];
      const usadas = new Set(Object.values(letras));
      // El normal conserva su letra de antes; el élite usa otra para no confundirlos.
      const propias = [previa, id[0]];
      const candidatas = elite ? [...'abcefgijklmnopqstuvwxyz'].filter((l) => !propias.includes(l)) : [...propias, ...'abcefgijklmnopqstuvwxyz'];
      const letra = candidatas.find((l) => !!l && /^[a-z]$/.test(l) && l !== 'd' && !usadas.has(l))!;
      letras[clave] = letra;
      if (elite) elites.push(letra);
      return letra;
    };
    const ocupadas = new Set<number>();
    for (const { fila, f } of colocaciones) {
      const donde = `Escenarios, fila ${fila}`;
      const nombre = texto(f.enemigo);
      const id = idDeNombre(nombre);
      const casilla = numero(f.casilla, `${donde}, Casilla`, errores, 1);
      if (!nombre) {
        errores.push(`${donde}: falta el enemigo.`);
        continue;
      }
      if (!conocidos[id]) {
        errores.push(`${donde}: el enemigo "${nombre}" no existe.`);
        continue;
      }
      const c = casillas.find((x) => x.numero === casilla);
      if (!c) {
        errores.push(`${donde}: el escenario ${n} no tiene la casilla ${texto(f.casilla) || '(vacía)'} (van de 1 a ${casillas.length}).`);
        continue;
      }
      if (ocupadas.has(c.numero)) {
        errores.push(`${donde}: la casilla ${c.numero} del escenario ${n} ya tiene un enemigo.`);
        continue;
      }
      const elite = esSi(f.elite);
      if (elite && !conocidos[id].elite) {
        errores.push(`${donde}: ${conocidos[id].name} no tiene vida élite en la hoja Enemigos.`);
        continue;
      }
      ocupadas.add(c.numero);
      mapa[c.fila][c.col] = letraDe(id, elite);
    }
    const nuevo: ScenarioDef = {
      ...sc,
      map: mapa.map((l) => l.join('')),
      enemies: Object.fromEntries(Object.entries(letras).map(([clave, l]) => [l, clave.replace('*', '')])),
    };
    delete nuevo.elites;
    if (elites.length) nuevo.elites = elites;
    escenarios.push(nuevo);
  }

  return {
    enemigos: [...cambiados].map((id) => conocidos[id]).filter((e) => e.actions.length === 3),
    escenarios,
    errores,
  };
}
