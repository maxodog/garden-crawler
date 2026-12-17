// QA · Celular 390×844 táctil: la mano cabe sin scroll, objetivos ≥ 44 px, mantener el dedo muestra información.
// Contrato para la información: un elemento visible con [data-info] o [role=dialog] (o .sheet/.info-sheet).
import { test, expect, type Page } from '@playwright/test';
import { irAlEscenario1, quietud, sembrar, toca, vigilar } from './helpers';

test.beforeEach(({}, info) => { test.skip(info.project.name !== 'celular', 'solo celular'); });

const INFO = '[data-info], [role=dialog], .sheet';

async function visibleSinScroll(page: Page, sel: string) {
  return page.evaluate((s) => {
    const vh = window.innerHeight, vw = window.innerWidth;
    return [...document.querySelectorAll<HTMLElement>(s)].map((e) => {
      const r = e.getBoundingClientRect();
      return { ok: r.top >= 0 && r.left >= 0 && r.bottom <= vh && r.right <= vw && r.width > 0, r: [Math.round(r.left), Math.round(r.top), Math.round(r.right), Math.round(r.bottom)] };
    });
  }, sel);
}

/** Objetivos táctiles: todo lo que se toca mide al menos 44×44 px. */
async function chicos(page: Page) {
  return page.evaluate(() => {
    const sel = 'button, [data-card], [data-half], [data-go], [data-sc], [data-hero], [data-diff], [data-equip], [data-fig].foe, [role=button], a[href], input, [tabindex]:not([tabindex="-1"])';
    return [...document.querySelectorAll<HTMLElement>(sel)]
      .filter((e) => { const r = e.getBoundingClientRect(); const cs = getComputedStyle(e); return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && !e.closest('svg') && !(e as HTMLButtonElement).disabled; })
      .map((e) => { const r = e.getBoundingClientRect(); return { w: Math.round(r.width), h: Math.round(r.height), t: (e.getAttribute('aria-label') ?? e.textContent ?? e.className).trim().replace(/\s+/g, ' ').slice(0, 24) }; })
      .filter((x) => x.w < 44 || x.h < 44);
  });
}

test('selección de cartas: las 4 cartas y «Jugar» se ven completas sin hacer scroll', async ({ page }, info) => {
  const errores = vigilar(page);
  await irAlEscenario1(page, info);
  await quietud(page);
  const cartas = await visibleSinScroll(page, '[data-card]');
  expect(cartas).toHaveLength(4);
  expect(cartas.filter((c) => c.ok).length, `cartas dentro de 390×844: ${JSON.stringify(cartas)}`).toBe(4);
  const jugar = await visibleSinScroll(page, '[data-play]');
  expect(jugar[0].ok, `Jugar: ${JSON.stringify(jugar)}`).toBe(true);
  await page.screenshot({ path: 'test/capturas/celular-mano.png' });
  expect(errores).toEqual([]);
});

test('turno del héroe: las mitades de las cartas jugables se ven sin scroll', async ({ page }, info) => {
  await irAlEscenario1(page, info);
  await toca(page, '[data-card] >> nth=0', info);
  await toca(page, '[data-card] >> nth=1', info);
  await toca(page, '[data-play]', info);
  await page.locator('[data-half]').first().waitFor({ timeout: 8000 });
  await quietud(page);
  const mitades = await visibleSinScroll(page, '[data-half$="|0"]');
  expect(mitades.length).toBeGreaterThanOrEqual(4);
  expect(mitades.filter((m) => !m.ok).length, JSON.stringify(mitades)).toBe(0);
});

test('objetivos táctiles ≥ 44×44 px en portada, héroe, etapas, preparación y selección', async ({ page }, info) => {
  const malos: Record<string, unknown[]> = {};
  await sembrar(page);
  await page.goto('/bugs-dungeon/');
  malos.portada = await chicos(page);
  await toca(page, '[data-go=heroes]', info);
  malos.heroes = await chicos(page);
  await toca(page, '[data-go=menu]', info);
  malos.etapas = await chicos(page);
  await toca(page, '[data-sc="1"]', info);
  malos.preparacion = await chicos(page);
  await toca(page, '[data-start]', info);
  await quietud(page);
  malos.seleccion = await chicos(page);
  const total = Object.fromEntries(Object.entries(malos).filter(([, v]) => v.length));
  expect(total, 'elementos táctiles menores de 44 px').toEqual({});
});

/** Mantener el dedo: eventos táctiles reales por CDP (toque largo sin soltar). */
async function mantener(page: Page, sel: string, ms: number) {
  const box = (await page.locator(sel).first().boundingBox())!;
  const x = box.x + box.width / 2, y = box.y + box.height / 2;
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
  await page.waitForTimeout(ms);
  return {
    soltar: () => cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }),
    mover: (dx: number) => cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x + dx, y }] }),
  };
}

test('mantener el dedo ~400 ms sobre una carta muestra su información; soltar la cierra y no la elige', async ({ page }, info) => {
  await irAlEscenario1(page, info);
  await quietud(page);
  const dedo = await mantener(page, '[data-card] >> nth=0', 550);
  await expect(page.locator(INFO).first(), 'información visible mientras se mantiene el dedo').toBeVisible({ timeout: 500 });
  await page.screenshot({ path: 'test/capturas/celular-mantener-carta.png' });
  await dedo.soltar();
  // Diseño nuevo (frontend f2): la información queda abierta al soltar y se cierra con un toque («Toca o pulsa Esc para cerrar»).
  await expect(page.locator('[data-card].sel'), 'soltar tras mantener no debe elegir la carta').toHaveCount(0);
  await page.locator('.info-ov').tap();
  await expect(page.locator(INFO).first()).toBeHidden({ timeout: 1500 });
  await expect(page.locator('[data-card].sel'), 'el toque que cierra la información no debe elegir la carta').toHaveCount(0);
});

test('mantener el dedo sobre la ficha de un enemigo muestra su información', async ({ page }, info) => {
  await irAlEscenario1(page, info);
  const dedo = await mantener(page, '.foe >> nth=0', 550);
  await expect(page.locator(INFO).first()).toBeVisible({ timeout: 500 });
  await dedo.soltar();
});

test('un toque corto sigue eligiendo la carta y no abre información', async ({ page }, info) => {
  await irAlEscenario1(page, info);
  await toca(page, '[data-card] >> nth=0', info);
  await expect(page.locator('[data-card].sel')).toHaveCount(1);
  await expect(page.locator(INFO)).toHaveCount(0);
});

test('desplazar la mano con el dedo no abre información', async ({ page }, info) => {
  await irAlEscenario1(page, info);
  await quietud(page);
  const dedo = await mantener(page, '[data-card] >> nth=1', 100);
  await dedo.mover(-60);
  await page.waitForTimeout(600);
  await expect(page.locator(INFO)).toHaveCount(0);
  await dedo.soltar();
});
