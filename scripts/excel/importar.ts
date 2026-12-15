// Lee la planilla de enemigos llena y actualiza los JSON de /content.
// Uso: npm run importar -- planilla.xlsx
import ExcelJS from 'exceljs';
import { escribirEnemigo, escribirEscenario, leerContenido } from './contenido.ts';
import { importar, type Celda, type FilaAccion, type FilaColocacion, type FilaEnemigo } from './formato.ts';

const archivo = process.argv[2];
if (!archivo) {
  console.error('Uso: npm run importar -- planilla.xlsx');
  process.exit(1);
}

const wb = new ExcelJS.Workbook();
await wb.xlsx.readFile(archivo);

function valor(v: ExcelJS.CellValue): Celda {
  if (v === null || v === undefined) return null;
  if (typeof v === 'number' || typeof v === 'string') return v;
  if (typeof v === 'boolean') return v ? 'sí' : '';
  if (typeof v === 'object' && 'richText' in v) return v.richText.map((t) => t.text).join('');
  if (typeof v === 'object' && 'result' in v) return valor(v.result as ExcelJS.CellValue);
  if (typeof v === 'object' && 'text' in v) return String(v.text);
  return String(v);
}

/** Lee una hoja como filas de objetos, en el orden de las columnas dado (desde la fila 2). */
function hoja<T>(nombre: string, campos: (keyof T)[]): T[] {
  const ws = wb.getWorksheet(nombre);
  if (!ws) throw new Error(`Falta la hoja "${nombre}" en ${archivo}`);
  const filas: T[] = [];
  for (let r = 2; r <= ws.rowCount; r++) {
    const fila = ws.getRow(r);
    filas.push(Object.fromEntries(campos.map((c, i) => [c, valor(fila.getCell(i + 1).value)])) as T);
  }
  return filas;
}

const actuales = leerContenido();
const res = importar(
  {
    enemigos: hoja<FilaEnemigo>('Enemigos', ['nombre', 'vida', 'escudo', 'vidaElite', 'escudoElite', 'ataqueElite', 'moverElite']),
    acciones: hoja<FilaAccion>('Acciones', [
      'enemigo', 'columna', 'iniciativa', 'mover', 'salta', 'atacar', 'alcance',
      'objetivos', 'empuja', 'perfora', 'estados', 'escudo', 'cura', 'elemento',
    ]),
    colocaciones: hoja<FilaColocacion>('Escenarios', ['escenario', 'casilla', 'enemigo', 'elite']),
  },
  actuales,
);

if (res.errores.length) {
  console.error(`No se cambió nada. Hay ${res.errores.length} problema(s) en la planilla:`);
  for (const e of res.errores) console.error(`  - ${e}`);
  process.exit(1);
}
for (const e of res.enemigos) escribirEnemigo(e);
for (const sc of res.escenarios) escribirEscenario(actuales.archivosEscenario[sc.id], sc);
console.log(`Listo: ${res.enemigos.length} enemigo(s) y ${res.escenarios.length} escenario(s) actualizados.`);
console.log('Corre "npm test" para revisar que todo siga jugable.');
