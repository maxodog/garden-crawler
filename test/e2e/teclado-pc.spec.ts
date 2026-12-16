// QA · PC 1280×800 solo con teclado: completar el escenario 1 sin ratón, sin pageerror y sin perder el foco.
// Criterios (plan fase 2): ≤ 120 pulsaciones, 0 errores, el foco nunca queda en <body> tras una pulsación,
// cada elemento enfocado lleva anillo visible. Prohibido page.mouse / click en toda la prueba.
// El bot solo usa Tab, Shift+Tab, Enter, Espacio y Escape (teclas que cualquier esquema debe aceptar).
import { test, expect, type Page } from '@playwright/test';
import { enfoque, vigilar } from './helpers';

test.beforeEach(({}, info) => { test.skip(info.project.name !== 'pc', 'solo PC'); });

const MAX_PULSACIONES = 120;

class Teclista {
  pulsaciones = 0;
  focoEnCuerpo: string[] = [];
  sinAnillo: string[] = [];
  constructor(private page: Page) {}
  async tecla(k: string) {
    this.pulsaciones++;
    await this.page.keyboard.press(k);
    await this.page.waitForTimeout(60);
    const f = await enfoque(this.page);
    if (f.cuerpo) this.focoEnCuerpo.push(`${k} (#${this.pulsaciones})`);
    else if (!/solid|auto|dashed|sombra/.test(f.contorno ?? '') || /\b0px\b/.test(f.contorno ?? '') && !/sombra/.test(f.contorno ?? '')) this.sinAnillo.push(f.etiqueta);
    return f;
  }
  /** Tab hasta que el foco esté en un elemento que cumpla `sel`; devuelve false si no llega en `tope` pulsaciones. */
  async irA(sel: string, tope = 30) {
    const coincide = () => this.page.evaluate((s) => !!document.activeElement?.matches(s), sel);
    for (let i = 0; i <= tope; i++) {
      if (await coincide()) return true;
      await this.tecla('Tab');
    }
    return false;
  }
  async activar(sel: string) {
    if (!(await this.irA(sel))) throw new Error(`No se llega con Tab a «${sel}» (pulsaciones ${this.pulsaciones}, foco ${JSON.stringify(await enfoque(this.page))})`);
    await this.tecla('Enter');
  }
}

const visible = (page: Page, sel: string) => page.locator(sel).first().isVisible().catch(() => false);

test('escenario 1 completo solo con teclado', async ({ page }) => {
  const errores = vigilar(page);
  const t = new Teclista(page);
  await page.goto('/bugs-dungeon/');
  await page.locator('[data-go=heroes]').waitFor();
  await t.activar('[data-go=heroes]');
  await page.locator('[data-hero]').first().waitFor();
  await t.activar('[data-go=menu]');
  await page.locator('[data-sc="1"]').waitFor();
  await t.activar('[data-sc="1"]');
  await t.activar('[data-start]');
  await page.locator('[data-card]').first().waitFor();

  let ronda = 0;
  for (let paso = 0; paso < 80 && t.pulsaciones < MAX_PULSACIONES; paso++) {
    await page.waitForTimeout(250);
    if (await visible(page, '.d-roll')) { await t.activar('.d-roll'); continue; }
    if (await visible(page, '.sheet [data-take], [data-take]')) { await t.activar('[data-take]'); continue; }
    if (await visible(page, '[data-confirmrest]')) { await t.activar('[data-confirmrest]'); continue; }
    if (await visible(page, '[data-skiprest]')) { await t.activar('[data-skiprest]'); continue; }
    if (await visible(page, '[data-next]:not([disabled])')) {
      // elegir objetivo/casilla con el teclado si la hoja lo pide
      const pideObjetivo = await page.locator('.hint').filter({ hasText: /Toca/ }).count();
      if (pideObjetivo && (await visible(page, '[data-fig].target, .tile.move'))) {
        await t.activar('[data-fig].target, .tile.move');
        continue;
      }
      await t.activar('[data-next]');
      continue;
    }
    if (await visible(page, '.sheet:has-text("Victoria"), .sheet:has-text("Derrota")')) break;
    const elegidas = await page.locator('[data-card].sel').count();
    if (await visible(page, '[data-play]') && elegidas < 2) { ronda++; await t.activar('[data-card]:not(.sel)'); continue; }
    if (await visible(page, '[data-play]:not([disabled])')) { await t.activar('[data-play]'); continue; }
    if (await visible(page, '[data-half]')) {
      const usadas = await page.locator('[data-half].used, [data-half][disabled]').count();
      await t.activar(usadas === 0 ? '[data-half$="|top|1"]' : '[data-half$="|bottom|1"]');
      continue;
    }
  }
  await page.screenshot({ path: 'test/capturas/teclado-pc-final.png' });

  expect(errores, 'errores de página').toEqual([]);
  expect(t.focoEnCuerpo, 'el foco nunca debe quedar en <body>').toEqual([]);
  expect(t.sinAnillo, 'todo elemento enfocado muestra un anillo de foco').toEqual([]);
  const terminado = await visible(page, '.sheet:has-text("Victoria"), .sheet:has-text("Derrota")');
  expect(terminado, `escenario terminado con ${t.pulsaciones} pulsaciones`).toBe(true);
  expect(t.pulsaciones, 'pulsaciones').toBeLessThanOrEqual(MAX_PULSACIONES);
});

test('la portada es operable con teclado: el foco empieza en una opción y Enter avanza', async ({ page }) => {
  await page.goto('/bugs-dungeon/');
  await page.locator('[data-go=heroes]').waitFor();
  await page.keyboard.press('Tab');
  const f = await enfoque(page);
  expect(f.cuerpo, 'tras Tab el foco está en un control').toBe(false);
  await page.keyboard.press('Enter');
  await expect(page.locator('[data-hero]').first()).toBeVisible();
});

test('Escape cierra la ficha de un enemigo y el foco vuelve a un control', async ({ page }) => {
  await page.goto('/bugs-dungeon/');
  const t = new Teclista(page);
  await t.activar('[data-go=heroes]');
  await t.activar('[data-go=menu]');
  await t.activar('[data-sc="1"]');
  await t.activar('[data-start]');
  await t.activar('.foe');
  await expect(page.locator('.sheet, [data-info], [role=dialog]').first()).toBeVisible();
  await t.tecla('Escape');
  await expect(page.locator('.sheet, [data-info], [role=dialog]')).toHaveCount(0);
  expect((await enfoque(page)).cuerpo, 'foco tras Escape').toBe(false);
});
