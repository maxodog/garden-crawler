# Criterios de aceptación · Fase 2 (critico-qa, 16-dic-2026)

`npm test` queda en verde con el código actual: lo pendiente va como `it.fails` con el comentario «pendiente fase 2 – dueño».
Cuando el dueño lo arregla, esa prueba se pone roja («Expect test to fail»): se cambia `it.fails` por `it`.
Las pruebas de interfaz (`npx playwright test`, proyectos `pc` 1280×800 y `celular` 390×844 táctil) pueden estar rojas hasta que frontend termine.

| # | Criterio medible | Prueba | Dueño | Hoy |
| :- | :- | :- | :- | :- |
| 1 | 600 partidas al azar (2 héroes × 5 escenarios × 5 dificultades × 12 semillas) terminan sin errores, sin cartas duplicadas ni perdidas, sin figuras apiladas ni sobre obstáculos, en < 30 s (≈7 s) | `test/invariantes.test.ts` «600 partidas…» | backend | verde |
| 2 | Vida de héroe y enemigos siempre entre 0 y el máximo | `invariantes` `it.fails` «la vida nunca es menor que 0» | backend (B0) | `it.fails` |
| 3 | Misma semilla y mismas decisiones = mismo estado y mismos sucesos; guardar/cargar JSON no cambia el estado en ningún paso | `invariantes` «determinismo y guardado» | backend | verde |
| 4 | Iniciativa ordenada, empate a favor del héroe, entre iguales por número de cubo (200 rondas) | `manual-reglas` «iniciativa» | backend | verde |
| 5 | Descanso corto (todo a A, pierdes 1, cambiar cuesta 1 y una sola vez), largo (iniciativa 99, curar 2, recupera objetos), requisito de 2 cartas, agotamiento | `manual-reglas` «descansos y agotamiento» | backend | verde |
| 6 | Elemento gastado una vez por ronda y renovado en la siguiente | `manual-reglas` «elementos» | backend | verde |
| 7 | Dado: cubo baja una fila por tirada y vuelve arriba tras la 6ª (héroe y enemigos, 40 partidas); tablas 6×3 incluidas las de dificultad | `manual-reglas` «tabla de modificadores» | backend | verde |
| 8 | Fin: matar al último enemigo termina al cerrar la ronda; caer en esa ronda = derrota | `manual-reglas` «fin del escenario» | backend | verde |
| 9 | Si un ataque te deja en 0: pierdes en ese momento y la represalia NO ocurre | `manual-reglas` «represalia…» (`it.fails` la parte de represalia, hoy se aplica antes de saber si caes) | backend | `it.fails` |
| 10 | Vida negativa por daño de sobra | `manual-reglas` `it.fails` «nunca queda negativa» | backend (B0) | `it.fails` |
| 11 | `s.fx.n` estrictamente creciente; todo ataque va precedido de su `mod` (salvo represalia) | `manual-reglas` «sucesos» | backend | verde |
| 12 | Todo daño al héroe deja `hit` con id «hero» por la cantidad perdida | `manual-reglas` `it.fails` | backend (A3) | `it.fails` |
| 13 | Existen los sucesos `round`, `turn`, `column`, `rest`, `cond`, `shield` | `manual-reglas` `it.fails` | backend (A3) | `it.fails` |
| 14 | Regresión de pantalla: mismos `data-*` en el mismo orden y capturas con ≤ 0,5 % de diferencia (portada, héroe, etapas, preparación, selección vacía y con 2, turno, mover) en PC y celular | `test/e2e/caracterizacion.spec.ts` (referencias en `…-snapshots/`; copias en `/mnt/project-files/fase2/qa-referencia/`) | frontend (refactor de `ui.ts`) | verde |
| 15 | Escenario 1 solo con teclado: ≤ 120 pulsaciones, 0 `pageerror`, foco nunca en `<body>`, anillo de foco visible | `test/e2e/teclado-pc.spec.ts` (bot con Tab/Enter; contrato: cartas, mitades, casillas y figuras enfocables) | frontend | rojo (cartas no enfocables) |
| 16 | Portada operable con Tab+Enter; Escape cierra la ficha y devuelve el foco | `teclado-pc.spec.ts` | frontend | portada verde, Escape rojo |
| 17 | Celular 390×844: las 4 cartas y «Jugar» visibles sin scroll | `celular.spec.ts` | frontend | rojo (2 de 4) |
| 18 | Todo objetivo táctil ≥ 44×44 px en portada, héroe, etapas, preparación y selección | `celular.spec.ts` | frontend | rojo |
| 19 | Mantener el dedo ≈ 400 ms sobre carta o ficha de enemigo muestra información (`[data-info]` o `[role=dialog]`) en ≤ 500 ms, soltar la cierra y no elige; un toque corto sigue eligiendo; desplazar la mano no abre información | `celular.spec.ts` | frontend | rojo (los dos últimos casos ya pasan) |

## Notas para los dueños
- Teclado: la prueba solo usa Tab, Enter y Escape; cualquier esquema extra (flechas, 1–4) es bienvenido pero estas teclas deben bastar. Selectores que el bot espera: `[data-card]`, `[data-half]`, `[data-play]`, `[data-next]`, `[data-take]`, `.d-roll`, `[data-fig].target`, `.tile.move`; si el refactor renombra algo, avisar a critico-qa (no cambiar el criterio).
- Referencias visuales: se regeneran a propósito con `npx playwright test caracterizacion --update-snapshots`, tras acordarlo con QA.
- Pendiente de Max (cruce-backend b6): confirmar que la represalia no ocurre si el ataque te agota (ya anotado en CLAUDE.md; las pruebas lo asumen).
