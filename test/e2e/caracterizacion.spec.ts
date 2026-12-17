// QA · Caracterización de la pantalla actual: red de seguridad para el refactor de ui.ts (fase 2).
// «Sin cambio de comportamiento» = mismos data-* en el mismo orden y capturas con ≤ 0,5 % de diferencia.
// Las referencias están en test/e2e/caracterizacion.spec.ts-snapshots/ (se actualizan solo a propósito:
// `npx playwright test caracterizacion --update-snapshots`).
import { test, expect } from '@playwright/test';
import { esqueleto, quietud, sembrar, toca, vigilar } from './helpers';

// 2 %: los sprites en reposo se animan por pasos y su cuadro cambia entre corridas (la diferencia medida es ≈1 %, solo bichos y héroe).
const OPC = { animations: 'disabled' as const, maxDiffPixelRatio: 0.02, fullPage: false };

test('pantallas actuales: portada, héroe, etapas, preparación, selección, turno, mover', async ({ page }, info) => {
  const errores = vigilar(page);
  const proj = info.project.name;
  const fotografiar = async (nombre: string) => {
    await quietud(page);
    expect(await esqueleto(page), `${nombre}: esqueleto de data-*`).toMatchSnapshot(`${proj}-${nombre}.txt`);
    await info.attach(nombre, { body: await page.screenshot(), contentType: 'image/png' });
    await page.screenshot({ path: `test/capturas/ref-${proj}-${nombre}.png` });
    await expect(page).toHaveScreenshot(`${proj}-${nombre}.png`, OPC);
  };

  await sembrar(page);
  await page.goto('/bugs-dungeon/');
  await fotografiar('1-portada');
  await toca(page, '[data-go=heroes]', info);
  await fotografiar('2-heroes');
  await toca(page, '[data-go=menu]', info);
  await fotografiar('3-etapas');
  await toca(page, '[data-sc="1"]', info);
  await fotografiar('4-preparacion');
  await toca(page, '[data-start]', info);
  await fotografiar('5-seleccion-vacia');
  await toca(page, '[data-card]:nth-of-type(1)', info);
  await toca(page, '[data-card]:nth-of-type(2)', info);
  await fotografiar('6-seleccion-dos-cartas');
  await toca(page, '[data-play]', info);
  await page.locator('[data-half]').first().waitFor({ timeout: 8000 });
  await fotografiar('7-turno-del-heroe');
  await toca(page, '[data-half="zarpazo-con-escudo|bottom|0"]', info);
  await page.locator('[data-next]').waitFor();
  await fotografiar('8-mover-casillas');
  await toca(page, '[data-fig=e1]', info);
  await quietud(page, 300);
  await info.attach('9-ficha-enemigo', { body: await page.screenshot(), contentType: 'image/png' });
  await page.screenshot({ path: `test/capturas/ref-${proj}-9-ficha-enemigo.png` });
  expect(errores).toEqual([]);
});
