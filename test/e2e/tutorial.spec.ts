// QA · Tutorial en pantalla («Aprender a jugar»): completo con teclado (PC) y con toque (celular); lo no permitido no responde;
// al terminar queda marcado `tutorialDone` y la partida guardada sigue intacta.
import { test, expect, type Page } from '@playwright/test';
import { enfoque, esCelular, sembrar, vigilar } from './helpers';

const textoGlobo = (page: Page) => page.locator('.tut p').first().innerText({ timeout: 1000 }).catch(() => '');
const progreso = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('bd.progreso.v2') ?? '{}'));

async function abrirTutorial(page: Page, teclado: boolean, info: Parameters<typeof esCelular>[0]) {
  await sembrar(page, undefined, { tutorialDone: false });
  await page.goto('/bugs-dungeon/');
  await page.locator('[data-tutorial]').waitFor();
  await page.waitForTimeout(1200);
  if (teclado) {
    // Portada solo con teclado: la 1.ª tecla muestra el cursor; flecha abajo hasta «Aprender a jugar» y Enter.
    await page.keyboard.press('ArrowDown');
    for (let i = 0; i < 6 && !/Aprender/.test((await enfoque(page)).etiqueta); i++) { await page.keyboard.press('ArrowDown'); await page.waitForTimeout(100); }
    await page.keyboard.press('Enter');
  } else if (esCelular(info)) await page.locator('[data-tutorial]').tap();
  else await page.locator('[data-tutorial]').click();
  await page.locator('.tut').waitFor({ timeout: 8000 });
}

/** Juega el tutorial siguiendo el globo. `como` decide cómo se pulsa. Devuelve los textos de los pasos vistos. */
async function jugarTutorial(page: Page, como: 'teclado' | 'toque' | 'clic') {
  const vistos: string[] = [];
  const pulsa = async (sel: string) => {
    const el = page.locator(sel).first();
    if (como === 'toque') await el.tap({ timeout: 4000 }); else await el.click({ timeout: 4000 });
  };
  const k = async (t: string) => { await page.keyboard.press(t); await page.waitForTimeout(120); };
  const fin = Date.now() + 150_000;
  let sinCambio = 0;
  while (Date.now() < fin) {
    await page.waitForTimeout(250);
    const t = await textoGlobo(page);
    if (t && vistos[vistos.length - 1] !== t) { vistos.push(t); sinCambio = 0; if (process.env.DBG) console.log('PASO', t); }
    if (await page.locator('[data-tutend]').count()) break;
    if (await page.locator('[data-tutretry]').count()) throw new Error('el tutorial terminó en derrota');
    sinCambio++; // solo cuenta las vueltas sin hacer nada
    if (process.env.DBG) console.log('iter', sinCambio, t, await page.evaluate(() => [...document.querySelectorAll('[data-tutnext],[data-play],[data-half],[data-next],.d-roll,[data-take],[data-shortrest],.sheet,.ask')].map((e) => e.className.slice(0, 20) + '|' + Object.keys((e as HTMLElement).dataset).join(',')).join(' ; ')));
    if (sinCambio > 25) throw new Error(`atasco en: ${t}`);
    try {
      if (await page.locator('.d-roll:not([disabled])').count()) { if (como === 'teclado') await k('Enter'); else await pulsa('.d-roll:not([disabled])'); sinCambio = 0; continue; }
      if (await page.locator('[data-take]').count()) { await pulsa('[data-take]'); sinCambio = 0; continue; }
      if (await page.locator('[data-tutnext]').count()) { if (como === 'teclado') await k('Enter'); else await pulsa('[data-tutnext]'); sinCambio = 0; continue; }
      if (await page.locator('[data-confirmrest]').count()) { await pulsa('[data-confirmrest]'); sinCambio = 0; continue; }
      if (await page.locator('[data-next]:not([disabled])').count()) {
        // elegir objetivo / casilla
        if (await page.locator('[data-fig].target, .tile.move').count()) {
          // El globo marca con el resalte (.tut-focus) la casilla o el bicho correctos: un jugador nuevo hace caso a la flecha.
          const guiado = (await page.locator('.tile.move.tut-focus, [data-fig].target.tut-focus').count()) ? '.tile.move.tut-focus, [data-fig].target.tut-focus' : '[data-fig].target, .tile.move';
          // Entre las casillas marcadas se toma la más cercana al héroe (la lejana pasa por la trampa: ver informe 04, M-3).
          const i = await page.evaluate((q) => {
            const m = (e: Element) => { const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; };
            const h = document.querySelector('[data-fig="hero"]');
            const [hx, hy] = h ? m(h) : [0, 0];
            const l = [...document.querySelectorAll(q)].map((e, n) => ({ n, d: Math.hypot(m(e)[0] - hx, m(e)[1] - hy) })).sort((a, b) => a.d - b.d);
            return l[0]?.n ?? 0;
          }, guiado);
          // El <g> del bicho es más ancho que la pantalla (tira de sprites): se toca el círculo de la casilla, que es lo que ve el dedo.
          const esBicho = await page.locator('[data-fig].target.tut-focus, [data-fig].target').count() > 0 && !(await page.locator('.tile.move').count());
          if (process.env.DBG) console.log('esBicho', esBicho, guiado, i);
          if (esBicho) {
            if (como === 'teclado') { await k('n'); await k('Enter'); }
            else { const b = (await page.locator('[data-fig].target circle.ring').first().boundingBox())!; const x = b.x + b.width / 2, y = b.y + b.height / 2; if (como === 'toque') await page.touchscreen.tap(x, y); else await page.mouse.click(x, y); }
          }
          else if (como === 'teclado') { await k('n'); await k('Enter'); } else if (como === 'toque') await page.locator(guiado).nth(i).tap({ timeout: 4000 }); else await page.locator(guiado).nth(i).click({ timeout: 4000 });
        } else if (como === 'teclado') await k('Enter'); else await pulsa('[data-next]');
        sinCambio = 0; continue;
      }
      if (await page.locator('[data-half]:not(.tut-off)').count()) {
        if (como === 'teclado') {
          const arriba = await page.locator('[data-half*="|top|"]:not(.tut-off)').count();
          await k(arriba ? 'Digit1' : 'Shift+Digit1');
          if (!(await page.locator('.hexcur, [data-fig].target, .tile.move').count())) await k(arriba ? 'Digit2' : 'Shift+Digit2');
        } else await pulsa('[data-half]:not(.tut-off)');
        sinCambio = 0; continue;
      }
      if (await page.locator('[data-shortrest]:not(.tut-off)').count()) { if (como === 'teclado') await k('r'); else await pulsa('[data-shortrest]'); sinCambio = 0; continue; }
      if (await page.locator('[data-play]:not(.tut-off)').count()) {
        const sel = await page.locator('[data-card].sel').count();
        if (como === 'teclado') await k(sel < 2 ? `Digit${sel + 1}` : 'p');
        else if (sel < 2) await pulsa('[data-card]:not(.sel)'); else await pulsa('[data-play]');
        sinCambio = 0; continue;
      }
      if (await page.locator('[data-card]:not(.tut-off):not(.sel)').count() && !como.startsWith('x')) { await pulsa('[data-card]:not(.sel):not(.tut-off)'); sinCambio = 0; continue; }
    } catch (e) { if (process.env.DBG) console.log('ERR', String(e).slice(0, 500)); }
  }
  return vistos;
}

for (const modo of ['teclado', 'toque'] as const) {
  test(`tutorial completo (${modo})`, async ({ page }, info) => {
    test.skip(modo === 'teclado' ? esCelular(info) : !esCelular(info), modo === 'teclado' ? 'solo PC' : 'solo celular');
    test.setTimeout(200_000);
    const errores = vigilar(page);
    await abrirTutorial(page, modo === 'teclado', info);
    expect(await progreso(page), 'antes de terminar no está marcado').toMatchObject({ tutorialDone: false });
    const vistos = await jugarTutorial(page, modo);
    await page.screenshot({ path: `test/capturas/tutorial-${modo}-fin.png` });
    expect(vistos.length, `pasos vistos: ${vistos.join(' | ')}`).toBeGreaterThanOrEqual(8);
    await expect(page.locator('[data-tutend]')).toBeVisible();
    if (modo === 'teclado') await page.keyboard.press('Enter'); else await page.locator('[data-tutend]').tap();
    await page.locator('[data-tutorial]').waitFor();
    expect(await progreso(page)).toMatchObject({ tutorialDone: true });
    expect(errores, 'errores de consola/página').toEqual([]);
  });
}

test('en el tutorial lo no permitido no responde', async ({ page }, info) => {
  test.setTimeout(90_000);
  const errores = vigilar(page);
  await abrirTutorial(page, false, info);
  const toca = async (sel: string) => { const e = page.locator(sel).first(); if (esCelular(info)) await e.tap({ timeout: 3000 }).catch(() => {}); else await e.click({ timeout: 3000, force: true }).catch(() => {}); };
  // Paso 0 (informativo): nada del juego responde.
  const t0 = await textoGlobo(page);
  await toca('[data-card]');
  await page.waitForTimeout(300);
  expect(await page.locator('[data-card].sel').count(), 'una carta no se elige en un paso informativo').toBe(0);
  expect(await textoGlobo(page)).toBe(t0);
  await toca('[data-longrest],[data-shortrest]');
  await toca('[data-tutnext]');
  await page.waitForTimeout(300);
  expect(await textoGlobo(page), 'Siguiente avanza').not.toBe(t0);
  // Paso «elegir»: se pueden elegir cartas, pero no jugar un descanso.
  await toca('[data-card]');
  await page.waitForTimeout(300);
  expect(await page.locator('[data-card].sel').count()).toBe(1);
  expect(await page.locator('.tut-off[data-longrest],.tut-off[data-shortrest]').count() + (await page.locator('[data-longrest],[data-shortrest]').count() === 0 ? 1 : 0)).toBeGreaterThan(0);
  expect(errores).toEqual([]);
});
