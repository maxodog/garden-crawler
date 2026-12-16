# Pruebas de control de calidad (dueño: critico-qa)

- `test/*.test.ts`: pruebas de Vitest (motor, invariantes, partidas completas, tutorial, historia). Corren con `npm test`.
- `test/e2e/*.spec.ts`: pruebas de interfaz con Playwright (solo teclado en PC, táctil en celular). Corren con
  `npx playwright test`; Vitest las ignora.
- `test/capturas/`: capturas generadas por las pruebas (no se suben a git).
- Informes de calidad: `docs/qa/informe-NN.md`.
