// Ayudas comunes de las pruebas de interfaz (dueño: critico-qa).
import { expect, type Page, type TestInfo } from '@playwright/test';

/** Recoge errores de página y de consola; `errores.length` debe ser 0 al final. */
export function vigilar(page: Page) {
  const errores: string[] = [];
  page.on('pageerror', (e) => errores.push(`pageerror: ${e.message}`));
  page.on('console', (m) => {
    if (m.type() === 'error' && !/favicon|manifest|Failed to load resource/.test(m.text())) errores.push(`console: ${m.text()}`);
  });
  return errores;
}

export const esCelular = (info: TestInfo) => info.project.name === 'celular';

/** Toca (celular) o hace clic (PC) en un elemento. Solo para las pruebas que no son «solo teclado». */
export async function toca(page: Page, sel: string, info: TestInfo) {
  const el = page.locator(sel).first();
  await el.waitFor({ state: 'visible', timeout: 8000 });
  if (esCelular(info)) await el.tap();
  else await el.click();
}

/** Portada → héroe → etapa 1 → preparación → «Empezar» (con ratón o dedo). */
export async function irAlEscenario1(page: Page, info: TestInfo, heroe = 'tejon') {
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
      const datos = [...e.attributes].filter((a) => a.name.startsWith('data-') && !/^data-(hex|f)$/.test(a.name));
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

export const enfoque = (page: Page) =>
  page.evaluate(() => {
    const a = document.activeElement as HTMLElement | null;
    if (!a || a === document.body || a === document.documentElement) return { cuerpo: true as const, id: '', etiqueta: '' };
    const cs = getComputedStyle(a);
    return {
      cuerpo: false as const,
      id: a.getAttribute('data-focus-id') ?? '',
      etiqueta: (a.getAttribute('aria-label') ?? a.textContent ?? '').trim().replace(/\s+/g, ' ').slice(0, 40),
      contorno: `${cs.outlineStyle} ${cs.outlineWidth} ${cs.boxShadow !== 'none' ? 'sombra' : ''}`.trim(),
    };
  });

export { expect };
