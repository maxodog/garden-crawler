// Ayudas comunes de las pruebas de interfaz (dueño: critico-qa).
import { expect, type Page, type TestInfo } from '@playwright/test';

/** Recoge errores de página y de consola; `errores.length` debe ser 0 al final. */
export function vigilar(page: Page) {
  const errores: string[] = [];
  page.on('pageerror', (e) => errores.push(`pageerror: ${e.message} @ ${(e.stack ?? '').split('\n').slice(1, 3).map((l) => l.trim().replace(/http:\/\/127.0.0.1:5190/, '')).join(' < ')}`));
  page.on('console', (m) => {
    if (m.type() === 'error' && !/favicon|manifest|Failed to load resource/.test(m.text())) errores.push(`console: ${m.text()}`);
  });
  return errores;
}

/** Todas las escenas de historia (prólogo, intro/conclusión 1–20, final). */
export const TODAS_LAS_ESCENAS = ['prologo', 'final', ...Array.from({ length: 20 }, (_, i) => [`i${i + 1}`, `c${i + 1}`]).flat()];

/** Siembra en localStorage (`bd.progreso.v2`) las escenas ya vistas, antes de que cargue la página. Solo si no hay progreso previo,
 *  así lo guardado durante la prueba sobrevive a las recargas. `escenas: []` = jugador nuevo (verá toda la historia). */
export async function sembrar(page: Page, escenas: string[] = TODAS_LAS_ESCENAS, extra: Record<string, unknown> = {}) {
  await page.addInitScript(([esc, ex]) => {
    if (localStorage.getItem('bd.progreso.v2')) return;
    localStorage.setItem('bd.progreso.v2', JSON.stringify({ v: 2, doneBy: {}, equipBy: {}, choices: {}, scenes: esc, tutorialDone: true, ...(ex as object) }));
  }, [escenas, extra] as const);
}

/** Abre el juego y espera a que acepte entradas (defecto baja: lo pulsado en el primer ~1 s se pierde; ver informe 02). */
export async function cargar(page: Page, escenas: string[] | null = TODAS_LAS_ESCENAS) {
  if (escenas) await sembrar(page, escenas);
  await page.goto('/bugs-dungeon/');
  await page.locator('[data-go=heroes]').waitFor();
  await page.waitForTimeout(1200);
}

export const esCelular = (info: TestInfo) => info.project.name === 'celular';

/** Toca (celular) o hace clic (PC) en un elemento. Solo para las pruebas que no son «solo teclado». */
export async function toca(page: Page, sel: string, info: TestInfo) {
  const el = page.locator(sel).first();
  await el.waitFor({ state: 'visible', timeout: 8000 });
  // Un toque en los primeros ~300 ms tras cargar se pierde (defecto baja, informe 02); un jugador real no lo nota.
  await page.waitForTimeout(1000);
  if (esCelular(info)) await el.tap();
  else await el.click();
}

/** Portada → héroe → etapa 1 → preparación → «Empezar» (con ratón o dedo). */
export async function irAlEscenario1(page: Page, info: TestInfo, heroe = 'tejon') {
  await sembrar(page);
  await page.goto('/bugs-dungeon/');
  await toca(page, '[data-go=heroes]', info);
  await toca(page, `[data-hero=${heroe}]`, info);
  await toca(page, '[data-go=menu]', info);
  await toca(page, '[data-sc="1"]', info);
  await toca(page, '[data-start]', info);
  await page.locator('[data-card]').first().waitFor();
}

/** Esqueleto de la pantalla: etiquetas y atributos data-* en orden. Sirve para detectar regresiones del refactor. */
export async function esqueleto(page: Page): Promise<string> {
  return page.evaluate(() => {
    const out: string[] = [];
    for (const e of document.querySelectorAll('#app *')) {
      const datos = [...e.attributes].filter((a) => a.name.startsWith('data-') && !/^data-(hex|f|fid)$/.test(a.name));
      if (!datos.length) continue;
      const cls = (typeof (e as HTMLElement).className === 'string' ? (e as HTMLElement).className : '').split(/\s+/).filter((c) => /^(btn|card|foe|tile|fig|chip|sc|hero-pick|c-half|c-basic|sheet|dice)$/.test(c)).join('.');
      out.push(`${e.tagName.toLowerCase()}${cls ? '.' + cls : ''} ${datos.map((a) => a.name + '=' + a.value).join(' ')}`);
    }
    return out.join('\n');
  });
}

export async function quietud(page: Page, ms = 700) {
  await page.waitForTimeout(ms);
}

/** Cursor de teclado de la pantalla nueva (`.kb-focus`, marcado con data-fid). */
export const enfoque = (page: Page) =>
  page.evaluate(() => {
    const hc = document.querySelector('.hexcur');
    if (hc) return { cuerpo: false as const, id: 'hex', etiqueta: 'casilla', contorno: `dashed ${getComputedStyle(hc).strokeWidth}` };
    const a = document.querySelector<HTMLElement>('.kb-focus');
    if (!a) return { cuerpo: true as const, id: '', etiqueta: '', contorno: '' };
    const cs = getComputedStyle(a);
    const sv = a instanceof SVGElement ? `${cs.stroke} ${cs.strokeWidth} ${cs.filter}` : '';
    return {
      cuerpo: false as const,
      id: a.getAttribute('data-fid') ?? '',
      etiqueta: (a.getAttribute('aria-label') ?? a.textContent ?? '').trim().replace(/\s+/g, ' ').slice(0, 40),
      contorno: `${cs.outlineStyle} ${cs.outlineWidth} ${cs.boxShadow !== 'none' ? 'sombra' : ''} ${sv}`.trim(),
    };
  });

export { expect };

/** SOLO EXPLORACIÓN: el juego no trae sprite de los 14 enemigos nuevos (informe 03, B-1) y se rompe al empezar el escenario 6+.
 *  Esta ayuda sirve el módulo `assets.ts` con un sprite prestado para poder mirar el resto de la pantalla. */
export async function conSpritesPrestados(page: Page, ids: string[]) {
  await page.route(/src\/bd\/ui\/assets\.ts/, async (route) => {
    const r = await route.fetch();
    const extra = ids.map((i) => `if (!SPRITE[${JSON.stringify(i)}]) SPRITE[${JSON.stringify(i)}] = SPRITE['hormiga-guardiana'];`).join('\n');
    const headers = { ...r.headers() };
    delete headers['content-length']; delete headers['content-encoding']; delete headers.etag;
    await route.fulfill({ status: r.status(), headers, body: (await r.text()) + '\n' + extra });
  });
}

/** SOLO EXPLORACIÓN: faltan `piso6..10.png` (informe 03, B-1); se sirve `piso5.png` en su lugar. */
export async function conPisosPrestados(page: Page) {
  await page.route(/\/bd\/piso(6|7|8|9|10)\.png/, async (route) => {
    const r = await route.fetch({ url: new URL('/bd/piso5.png', route.request().url()).toString() });
    await route.fulfill({ response: r });
  });
}
