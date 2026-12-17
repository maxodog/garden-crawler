// QA · Exploración fase 3-4: juega los escenarios 10, 13, 15, 17 y 20 (ruta del tejón; el 8 verifica B-2..B-4 del informe 03) (con clics o toques) y fotografía cada tipo de pantalla nuevo.
// No verifica reglas: vigila errores de consola y que la partida avance. Las capturas (test/capturas/explo-*) se revisan a mano.
import { test, expect, type Page } from '@playwright/test';
import { esCelular, sembrar, toca, vigilar, TODAS_LAS_ESCENAS } from './helpers';

// Ruta del tejón (content/bd: next de cada escenario).
const RUTA = [1, 2, 4, 5, 6, 8, 10, 11, 13, 14, 15, 17, 19, 20];
const PREVIO = (n: number) => RUTA.slice(0, RUTA.indexOf(n));

async function pulsa(page: Page, sel: string, info: Parameters<typeof esCelular>[0]) {
  const el = page.locator(sel).first();
  if (esCelular(info)) await el.tap({ timeout: 4000 }); else await el.click({ timeout: 4000 });
}

// Lenta (≈1,5 min cada una): solo con EXPLORAR=1. El 8 falla por B-2 (playFx con enemigo aparecido) y se marca como fallo esperado.
for (const n of [8, 10, 13, 15, 17, 20]) {
  test(`explorar escenario ${n}`, async ({ page }, info) => {
    test.skip(!process.env.EXPLORAR, 'exploración manual: EXPLORAR=1');
    test.setTimeout(300_000);
    const errores = vigilar(page);
    const tag = `explo-e${n}-${info.project.name}`;
    await sembrar(page, TODAS_LAS_ESCENAS.filter((x) => x !== `i${n}`), { hero: 'tejon', doneBy: { tejon: PREVIO(n) } });
    await page.goto('/bugs-dungeon/');
    await toca(page, '[data-go=heroes]', info);
    await toca(page, '[data-hero=tejon]', info);
    await toca(page, '[data-go=menu]', info);
    await toca(page, `[data-sc="${n}"]`, info);
    await page.waitForTimeout(600);
    await page.screenshot({ path: `test/capturas/${tag}-0-preparacion.png` });
    // mejoras de nivel: elegir lo que haya hasta que «Empezar» se habilite
    for (let i = 0; i < 8 && (await page.locator('[data-start][disabled]').count()); i++) {
      if (!(await page.locator('button.mark:not(.on)').count())) break;
      await pulsa(page, 'button.mark:not(.on)', info).catch(() => {});
      await page.waitForTimeout(150);
    }
    await page.screenshot({ path: `test/capturas/${tag}-0b-preparacion-lista.png` });
    await toca(page, '[data-start]', info);
    if (await page.locator('[data-story]').waitFor({ timeout: 3000 }).then(() => true, () => false)) {
      await page.waitForTimeout(1500);
      await page.screenshot({ path: `test/capturas/${tag}-0c-historia-intro.png` });
      for (let i = 0; i < 20 && (await page.locator('[data-story]').count()); i++) { await page.keyboard.press('Enter'); await page.waitForTimeout(250); }
    }
    await page.locator('[data-card]').first().waitFor({ timeout: 15000 });
    await page.waitForTimeout(800);
    await page.screenshot({ path: `test/capturas/${tag}-1-inicio.png` });

    const vistos = new Set<string>();
    const foto = async (clave: string) => {
      if (vistos.has(clave) || vistos.size > 14) return;
      vistos.add(clave);
      await page.waitForTimeout(250);
      await page.screenshot({ path: `test/capturas/${tag}-2-${clave}.png` });
    };
    const fin = Date.now() + 90_000;
    let terminado = '';
    let quieto = 0;
    while (Date.now() < fin) {
      await page.waitForTimeout(300);
      const fin1 = await page.locator('.sheet:has-text("Victoria"), .sheet:has-text("Derrota")').count();
      if (fin1) { terminado = (await page.locator('.sheet').first().innerText()).slice(0, 40); await foto('fin'); break; }
      try {
        if (await page.locator('.d-roll').count()) { await foto('dado'); await pulsa(page, '.d-roll', info); quieto = 0; continue; }
        if (await page.locator('[data-take]').count()) { await foto('dano'); await pulsa(page, '[data-take]', info); quieto = 0; continue; }
        if (await page.locator('[data-confirmrest]').count()) { await foto('descanso-corto'); await pulsa(page, '[data-confirmrest]', info); quieto = 0; continue; }
        if (await page.locator('[data-skiprest]').count()) { await pulsa(page, '[data-skiprest]', info); quieto = 0; continue; }
        if (await page.locator('[data-next]:not([disabled])').count()) {
          if (await page.locator('[data-fig].target').count()) { await foto('objetivo'); await pulsa(page, '[data-fig].target', info); }
          else if (await page.locator('.tile.move').count()) { await foto('mover'); await pulsa(page, '.tile.move', info); }
          else await pulsa(page, '[data-next]', info);
          quieto = 0; continue;
        }
        if (await page.locator('[data-half]').count()) {
          await foto('turno');
          const arriba = await page.locator('[data-half*="|top|0"]').count();
          await pulsa(page, arriba ? '[data-half*="|top|0"]' : '[data-half*="|bottom|0"]', info);
          quieto = 0; continue;
        }
        const sel = await page.locator('[data-card]:not(.sel)').count();
        if (await page.locator('[data-play]').count()) {
          if ((await page.locator('[data-card].sel').count()) < 2 && sel) { await pulsa(page, '[data-card]:not(.sel)', info); }
          else await pulsa(page, '[data-play]:not([disabled])', info);
          quieto = 0; continue;
        }
        // hoja desconocida: fotografiar y pulsar su primer botón
        if (await page.locator('.sheet button, .ask button').count()) { await foto('hoja-' + (await page.locator('.sheet, .ask').first().innerText()).slice(0, 18).replace(/\W+/g, '_')); await pulsa(page, '.sheet button, .ask button', info); quieto = 0; continue; }
      } catch { /* el elemento cambió: se reintenta */ }
      if (++quieto > 40) { await foto('atasco'); break; }
    }
    await page.screenshot({ path: `test/capturas/${tag}-3-final.png` });
    console.log(`E${n} ${info.project.name}: ${terminado || 'sin terminar'}; pantallas: ${[...vistos].join(',')}; errores: ${errores.length}`);
    expect(errores, 'errores de consola/página').toEqual([]);
  });
}

// Historia con bifurcación (c2: el tejón sigue al 4, la ardilla al 3) y el final, sin jugar: se abre la escena con playScene.
for (const [id, heroe] of [['c2', 'tejon'], ['c2', 'comadreja'], ['c5', 'tejon'], ['c20', 'tejon'], ['final', 'tejon']] as const) {
  test(`historia ${id} (${heroe})`, async ({ page }, info) => {
    test.skip(!process.env.EXPLORAR, 'exploración manual: EXPLORAR=1');
    const errores = vigilar(page);
    await sembrar(page, [], { hero: heroe, tutorialDone: true });
    await page.goto('/bugs-dungeon/');
    await page.locator('[data-go=heroes]').waitFor();
    await page.waitForTimeout(1200);
    await page.evaluate(async ([sc]) => {
      const m = await import('/src/bd/ui/story.ts');
      m.playScene(sc, () => {}, true);
    }, [id]);
    await page.locator('[data-story]').waitFor({ timeout: 5000 });
    let n = 0;
    while (await page.locator('[data-story]').count() && n < 25) {
      await page.waitForTimeout(1800);
      await page.screenshot({ path: `test/capturas/explo-historia-${id}-${heroe}-${info.project.name}-${String(n).padStart(2, '0')}.png` });
      await page.keyboard.press('Enter'); await page.waitForTimeout(150); await page.keyboard.press('Enter');
      n++;
    }
    expect(errores).toEqual([]);
  });
}
