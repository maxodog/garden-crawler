// Crea la plantilla Excel vacía para llenar enemigos y su ubicación en los escenarios.
// Uso: npm run plantilla -- [salida.xlsx]   (por defecto: plantilla-enemigos.xlsx)
import ExcelJS from 'exceljs';
import { leerContenido } from './contenido.ts';
import { casillasNumeradas, ELEMENTOS, ESTADOS } from './formato.ts';

const salida = process.argv[2] ?? 'plantilla-enemigos.xlsx';
const { enemigos, escenarios } = leerContenido();

const wb = new ExcelJS.Workbook();
wb.creator = 'Guerra en el jardín';

const VERDE = 'FF2F4A2A';
const relleno = (argb: string): ExcelJS.Fill => ({ type: 'pattern', pattern: 'solid', fgColor: { argb } });
const borde: Partial<ExcelJS.Borders> = {
  top: { style: 'thin', color: { argb: 'FF7A8F6A' } },
  bottom: { style: 'thin', color: { argb: 'FF7A8F6A' } },
  left: { style: 'thin', color: { argb: 'FF7A8F6A' } },
  right: { style: 'thin', color: { argb: 'FF7A8F6A' } },
};

function encabezado(ws: ExcelJS.Worksheet, columnas: { titulo: string; ancho: number; nota?: string }[]): void {
  ws.columns = columnas.map((c) => ({ header: c.titulo, width: c.ancho }));
  const fila = ws.getRow(1);
  fila.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  fila.fill = relleno(VERDE);
  fila.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
  fila.height = 32;
  // Las ayudas van como mensaje al elegir la celda (no como comentarios, que otras apps guardan distinto).
  columnas.forEach((c, i) => {
    if (!c.nota) return;
    const col = fila.getCell(i + 1).col;
    ws.dataValidations.add(`${ws.getColumn(col).letter}1`, { type: 'any', showInputMessage: true, promptTitle: c.titulo, prompt: c.nota } as ExcelJS.DataValidation);
  });
  ws.views = [{ state: 'frozen', ySplit: 1 }];
}

function lista(ws: ExcelJS.Worksheet, rango: string, formula: string, error: string): void {
  ws.dataValidations.add(rango, { type: 'list', allowBlank: true, formulae: [formula], showErrorMessage: true, error });
}

function entero(ws: ExcelJS.Worksheet, rango: string, min: number, max: number): void {
  ws.dataValidations.add(rango, {
    type: 'whole',
    operator: 'between',
    allowBlank: true,
    formulae: [min, max],
    showErrorMessage: true,
    error: `Escribe un número entero entre ${min} y ${max}.`,
  });
}

// ---------- Instrucciones ----------
const ins = wb.addWorksheet('Instrucciones');
ins.getColumn(1).width = 110;
[
  ['Guerra en el jardín: plantilla de enemigos', true],
  [''],
  ['1. Hoja Enemigos: una fila por tipo de enemigo. Llena Vida (y Escudo si tiene). Para tener versión élite, llena Vida élite;', false],
  ['   los extras de ataque y movimiento se suman a todas sus acciones. Puedes agregar enemigos nuevos en las filas vacías.', false],
  ['2. Hoja Acciones: cada enemigo tiene 3 columnas de acción; cada ronda el dado elige una (1-2 → columna 1, 3-4 → 2, 5-6 → 3).', false],
  ['   Llena Iniciativa (1 a 99, menor actúa antes) y lo que haga: Mover, Atacar, Alcance (vacío = cuerpo a cuerpo), etc.', false],
  ['   El orden dentro de la acción es: mover, atacar, escudo, curar, elemento.', false],
  [`   Estados (separados por coma): ${Object.keys(ESTADOS).join(', ')}.`, false],
  [`   Elementos: ${Object.keys(ELEMENTOS).join(', ')}.`, false],
  ['3. Hoja Escenarios: una fila por enemigo colocado. Mira el número de casilla en la hoja "Mapa" del escenario.', false],
  ['   Élite: escribe "sí" o déjalo vacío. Un escenario sin filas queda como está hoy en el juego.', false],
  ['4. Lo que dejes vacío no cambia: un enemigo sin Vida conserva sus valores actuales.', false],
  [''],
  ['En los mapas: número = casilla libre, gris = roca, café = terreno difícil (no se puede poner enemigo), H = inicio del héroe.', false],
].forEach(([t, negrita], i) => {
  const c = ins.getCell(i + 1, 1);
  c.value = t as string;
  if (negrita) c.font = { bold: true, size: 14, color: { argb: VERDE } };
});

// ---------- Enemigos ----------
const MAX_ENEMIGOS = 30;
const en = wb.addWorksheet('Enemigos');
encabezado(en, [
  { titulo: 'Nombre', ancho: 22 },
  { titulo: 'Vida', ancho: 8 },
  { titulo: 'Escudo', ancho: 8 },
  { titulo: 'Vida élite', ancho: 10 },
  { titulo: 'Escudo élite', ancho: 10 },
  { titulo: 'Ataque extra élite', ancho: 12, nota: 'Se suma a cada Atacar del élite.' },
  { titulo: 'Mover extra élite', ancho: 12, nota: 'Se suma a cada Mover del élite.' },
]);
const nombres = Object.values(enemigos)
  .sort((a, b) => a.hp - b.hp)
  .map((e) => e.name);
nombres.forEach((n) => en.addRow([n]));
entero(en, `B2:G${MAX_ENEMIGOS + 1}`, 0, 99);
const LISTA_ENEMIGOS = `Enemigos!$A$2:$A$${MAX_ENEMIGOS + 1}`;

// ---------- Acciones ----------
const MAX_ACCIONES = 90;
const ac = wb.addWorksheet('Acciones');
encabezado(ac, [
  { titulo: 'Enemigo', ancho: 22 },
  { titulo: 'Columna (1-3)', ancho: 9, nota: 'Dado 1-2 → columna 1; 3-4 → 2; 5-6 → 3.' },
  { titulo: 'Iniciativa', ancho: 10, nota: 'De 1 a 99. Menor actúa antes.' },
  { titulo: 'Mover', ancho: 7 },
  { titulo: 'Salta', ancho: 7, nota: '"sí" si el movimiento pasa por encima de rocas y figuras.' },
  { titulo: 'Atacar', ancho: 7 },
  { titulo: 'Alcance', ancho: 8, nota: 'Vacío o 1 = cuerpo a cuerpo.' },
  { titulo: 'Objetivos', ancho: 9 },
  { titulo: 'Empuja', ancho: 7 },
  { titulo: 'Perfora', ancho: 7 },
  { titulo: 'Estados', ancho: 22, nota: `Separados por coma: ${Object.keys(ESTADOS).join(', ')}.` },
  { titulo: 'Escudo', ancho: 7, nota: 'Escudo para el resto de la ronda.' },
  { titulo: 'Cura', ancho: 7 },
  { titulo: 'Elemento', ancho: 11, nota: `Genera: ${Object.keys(ELEMENTOS).join(', ')}.` },
]);
for (const n of nombres) for (const col of [1, 2, 3]) ac.addRow([n, col]);
lista(ac, `A2:A${MAX_ACCIONES + 1}`, LISTA_ENEMIGOS, 'Elige un enemigo de la hoja Enemigos.');
lista(ac, `B2:B${MAX_ACCIONES + 1}`, '"1,2,3"', 'La columna es 1, 2 o 3.');
entero(ac, `C2:C${MAX_ACCIONES + 1}`, 1, 99);
lista(ac, `E2:E${MAX_ACCIONES + 1}`, '"sí,no"', 'Escribe sí o no.');
for (const c of ['D', 'F', 'G', 'H', 'I', 'J', 'L', 'M']) entero(ac, `${c}2:${c}${MAX_ACCIONES + 1}`, 0, 20);
lista(ac, `N2:N${MAX_ACCIONES + 1}`, `"${Object.keys(ELEMENTOS).join(',')}"`, 'Elige un elemento.');
// Separa visualmente cada enemigo (3 filas).
for (let r = 2; r <= nombres.length * 3 + 1; r++) {
  if ((r - 2) % 3 === 0) ac.getRow(r).eachCell({ includeEmpty: true }, (c) => (c.border = { top: { style: 'medium' } }));
}

// ---------- Escenarios ----------
const MAX_COLOCACIONES = 400;
const es = wb.addWorksheet('Escenarios');
encabezado(es, [
  { titulo: 'Escenario (n.º)', ancho: 11 },
  { titulo: 'Casilla (n.º)', ancho: 11, nota: 'El número de la casilla en la hoja Mapa del escenario.' },
  { titulo: 'Enemigo', ancho: 22 },
  { titulo: 'Élite', ancho: 8, nota: '"sí" para la versión élite; vacío = normal.' },
  { titulo: 'Nombre del escenario', ancho: 32, nota: 'Se llena solo.' },
]);
entero(es, `A2:A${MAX_COLOCACIONES + 1}`, 1, escenarios.length);
entero(es, `B2:B${MAX_COLOCACIONES + 1}`, 1, 200);
lista(es, `C2:C${MAX_COLOCACIONES + 1}`, LISTA_ENEMIGOS, 'Elige un enemigo de la hoja Enemigos.');
lista(es, `D2:D${MAX_COLOCACIONES + 1}`, '"sí,no"', 'Escribe sí o no.');
const listaNombres = escenarios.map((sc) => `${sc.number}. ${sc.name}`);
for (let r = 2; r <= MAX_COLOCACIONES + 1; r++) {
  es.getCell(`E${r}`).value = {
    formula: `IF(A${r}="","",CHOOSE(A${r},${listaNombres.map((n) => `"${n.replace(/"/g, '""')}"`).join(',')}))`,
  };
  es.getCell(`E${r}`).font = { color: { argb: 'FF777777' } };
}

// ---------- Un mapa por escenario ----------
for (const sc of escenarios) {
  const ws = wb.addWorksheet(`Mapa ${String(sc.number).padStart(2, '0')}`);
  const ancho = Math.max(...sc.map.map((l) => l.length));
  for (let c = 1; c <= ancho * 2 + 2; c++) ws.getColumn(c).width = 4.5;
  ws.getCell('A1').value = `${sc.number}. ${sc.name} (nivel ${sc.level})`;
  ws.getCell('A1').font = { bold: true, size: 14, color: { argb: VERDE } };
  ws.getCell('A2').value = `Objetivo: ${sc.goal}`;
  const numeros = new Map(casillasNumeradas(sc).map((c) => [`${c.col},${c.fila}`, c.numero]));
  const PRIMERA = 4;
  sc.map.forEach((linea, fila) => {
    const r = PRIMERA + fila;
    ws.getRow(r).height = 30;
    [...linea].forEach((ch, col) => {
      if (ch === ' ') return;
      // Desplazamiento odd-r: las filas impares van media casilla a la derecha.
      const c = 1 + col * 2 + (fila & 1);
      ws.mergeCells(r, c, r, c + 1);
      const celda = ws.getCell(r, c);
      celda.alignment = { horizontal: 'center', vertical: 'middle' };
      celda.border = borde;
      if (ch === 'R') celda.fill = relleno('FF9E9E9E');
      else if (ch === 'd') celda.fill = relleno('FFB08A5A');
      else if (ch === 'H') {
        celda.value = 'H';
        celda.font = { bold: true, color: { argb: 'FFFFFFFF' } };
        celda.fill = relleno('FF3B6EA8');
      } else {
        celda.value = numeros.get(`${col},${fila}`)!;
        celda.fill = relleno('FFD9EAC9');
      }
    });
  });
  const leyenda = PRIMERA + sc.map.length + 1;
  ws.getCell(leyenda, 1).value = 'Número = casilla libre · gris = roca · café = terreno difícil · H = inicio del héroe';
  ws.getCell(leyenda, 1).font = { italic: true, color: { argb: 'FF777777' } };
}

await wb.xlsx.writeFile(salida);
console.log(`Plantilla creada: ${salida} (${escenarios.length} escenarios, ${nombres.length} enemigos)`);
