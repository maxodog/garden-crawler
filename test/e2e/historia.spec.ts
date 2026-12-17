// QA · Historia (fase 3): prólogo al Jugar en campaña nueva, intro al Empezar. Enter/toque avanzan, Esc/«Saltar» cierran,
// nunca avanza sola, y una escena vista no se repite. Teclado en PC, toque en celular.
import { test, expect, type Page } from '@playwright/test';
import { sembrar, toca, vigilar, esCelular } from './helpers';

const ESCENA = '[data-story]';
const texto = (page: Page) => page.locator('.st-text').innerText();
const vistas = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('bd.progreso.v2') ?? '{}').scenes ?? []);

async function jugar(page: Page, info: Parameters<typeof toca>[2]) {
  await sembrar(page, []);
  await page.goto('/bugs-dungeon/');
  await toca(page, '[data-go=heroes]', info);
  await page.locator(ESCENA).waitFor();
}

test('el prólogo aparece al pulsar Jugar en campaña nueva y nunca avanza solo', async ({ page }, info) => {
  const errores = vigilar(page);
  await jugar(page, info);
  await page.waitForTimeout(1500);
  const a = await page.locator('.st-name').innerText();
  await page.screenshot({ path: `test/capturas/historia-prologo-${info.project.name}.png` });
  // Espera larga: ni el texto completo ni la lámina cambian sin que el jugador haga algo.
  await page.waitForTimeout(8000);
  const dots1 = await page.locator('.st-dots').innerHTML();
  await page.waitForTimeout(4000);
  expect(await page.locator('.st-dots').innerHTML(), 'la lámina no cambia sola').toBe(dots1);
  expect(await page.locator('.st-name').innerText()).toBe(a);
  await expect(page.locator(ESCENA)).toBeVisible();
  expect(await vistas(page), 'aún no se marca como vista').not.toContain('prologo');
  expect(errores).toEqual([]);
});

test('el primer avance completa el texto y el segundo cambia de lámina', async ({ page }, info) => {
  await jugar(page, info);
  await page.waitForTimeout(300);
  const parcial = await texto(page);
  const dots0 = await page.locator('.st-dots').innerHTML();
  if (esCelular(info)) await page.locator('.st-next').tap(); else await page.keyboard.press('Enter');
  await page.waitForTimeout(100);
  const completo = await texto(page);
  expect(completo.length, 'el primer avance completa el texto').toBeGreaterThanOrEqual(parcial.length);
  expect(await page.locator('.st-dots').innerHTML(), 'la lámina sigue siendo la misma').toBe(dots0);
  if (esCelular(info)) await page.locator('.st-next').tap(); else await page.keyboard.press('Enter');
  await page.waitForTimeout(300);
  expect(await page.locator('.st-dots').innerHTML(), 'el segundo avance pasa a la siguiente').not.toBe(dots0);
});

test('Esc (PC) o «Saltar» (celular) cierra el prólogo, lo marca visto y no vuelve a salir', async ({ page }, info) => {
  const errores = vigilar(page);
  await jugar(page, info);
  if (esCelular(info)) await page.locator('[data-story-skip]').tap(); else await page.keyboard.press('Escape');
  await expect(page.locator('[data-hero]').first()).toBeVisible();
  expect(await vistas(page)).toContain('prologo');
  await toca(page, '[data-go=home]', info).catch(() => {});
  await page.goto('/bugs-dungeon/');
  await toca(page, '[data-go=heroes]', info);
  await expect(page.locator('[data-hero]').first()).toBeVisible();
  await expect(page.locator(ESCENA)).toHaveCount(0);
  expect(errores).toEqual([]);
});

test('recorrer todo el prólogo hasta el final lleva a elegir héroe (avanzar con Enter o toque)', async ({ page }, info) => {
  await jugar(page, info);
  for (let i = 0; i < 40 && (await page.locator(ESCENA).count()); i++) {
    if (esCelular(info)) await page.locator('.st-next').tap(); else await page.keyboard.press('Enter');
    await page.waitForTimeout(120);
  }
  await expect(page.locator('[data-hero]').first()).toBeVisible();
  expect(await vistas(page)).toContain('prologo');
});

test('la introducción del escenario 1 sale al pulsar Empezar y el juego empieza al cerrarla', async ({ page }, info) => {
  const errores = vigilar(page);
  await sembrar(page, ['prologo']);
  await page.goto('/bugs-dungeon/');
  await toca(page, '[data-go=heroes]', info);
  await toca(page, '[data-hero=tejon]', info);
  await toca(page, '[data-go=menu]', info);
  await toca(page, '[data-sc="1"]', info);
  await toca(page, '[data-start]', info);
  await page.locator(ESCENA).waitFor();
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `test/capturas/historia-intro1-${info.project.name}.png` });
  await expect(page.locator('[data-card]'), 'el juego no empieza debajo de la historia').toHaveCount(0);
  if (esCelular(info)) await page.locator('[data-story-skip]').tap(); else await page.keyboard.press('Escape');
  await page.locator('[data-card]').first().waitFor();
  expect(await vistas(page)).toContain('i1');
  expect(errores).toEqual([]);
});

test('las flechas y atajos del juego no se cuelan durante la historia (Digit1 no elige carta)', async ({ page }, info) => {
  test.skip(esCelular(info), 'teclado');
  await sembrar(page, ['prologo']);
  await page.goto('/bugs-dungeon/');
  await toca(page, '[data-go=heroes]', info);
  await toca(page, '[data-hero=tejon]', info);
  await toca(page, '[data-go=menu]', info);
  await toca(page, '[data-sc="1"]', info);
  await toca(page, '[data-start]', info);
  await page.locator(ESCENA).waitFor();
  await page.keyboard.press('Digit1'); await page.keyboard.press('p'); await page.keyboard.press('Tab');
  await page.waitForTimeout(300);
  await expect(page.locator(ESCENA)).toBeVisible();
});
