# Informe QA 03 · Fase 3 (critico-qa, 17-dic-2026)
Base: `bugs-dungeon` 9ba3dd3. Pruebas: `npm test` 355 verdes + 2 `it.fails` (B-1); `npx playwright test` 23 verdes, 19 omitidas (4 de celular-solo-PC, `fixme` del teclado, exploración con `EXPLORAR=1`).
Capturas clave: `/mnt/project-files/fase3/qa/` y `test/capturas/`.

## Defectos
| # | Sev. | Dueño | Defecto y cómo reproducirlo |
| :- | :- | :- | :- |
| B-1 | **Bloqueante** | frontend | Los escenarios 6–10 no se pueden jugar: faltan `public/bd/piso6..10.png` (`board.ts:46` pide `piso${n}.png`) y el sprite de los 14 enemigos nuevos (`SPRITE` en `ui/assets.ts`; `game.ts:56` lanza `TypeError ... 'file'`). Repro: sembrar `doneBy.tejon=[1,2,4,5]`, elegir etapa 6, Empezar → la página se recarga sola (el `<image>` roto dispara la recarga de `bugs-dungeon/index.html`) y vuelve a la portada. Pruebas: `test/sprites.test.ts` (`it.fails`, pasar a `it` al arreglar). |
| B-2 | Alta | frontend | Escenario 8: `pageerror` en `playFx` (`ui/fx.ts:134`, `look()` usa `lookOf(s, f?.defId ?? '')`, devuelve `undefined` cuando el enemigo del suceso ya no/aún no está en `s.enemies`, p. ej. el que aparece). Repro: `EXPLORAR=1 npx playwright test exploracion -g "escenario 8"` (marcado `test.fail`). |
| B-3 | Alta | frontend | Escenario 8: el encabezado dice «Derrota a los N enemigos» pero el objetivo es pisar 4 placas (`goal: visitTiles`); N además cambia al aparecer enemigos. Captura `explo-e8-pc-2-objetivo.png`. |
| B-4 | Alta | frontend | Escenario 8: las placas (`P`) y los puntos de aparición (`A,B,C`) **no se dibujan** en el mapa; solo el registro dice «Casilla cumplida. Faltan 3.». Un jugador nuevo no puede saber dónde pisar ni de dónde salen los enemigos nuevos. Captura `explo-e8-pc-1-inicio.png`. |
| M-1 | Media | frontend | Historia en celular: la lámina es un tablón de madera vacío (≈60 % de la pantalla) con el tejón en una esquina y un pergamino como «narrador»; no hay arte de escena. El narrador usa el pergamino aunque el héroe está dibujado. `historia-prologo-celular.png`. Se entiende, pero no «da ganas de seguir». Prólogo de 8 láminas: aceptable, con Saltar visible. |
| M-2 | Media | frontend | Teclado: elegir objetivo o casilla exige caminar el cursor hex a hex (≈10 flechas por ataque/mover); el escenario 1 no cabe en 120 pulsaciones. Falta un atajo «siguiente objetivo/casilla marcada» (Tab o Espacio). Prueba en `fixme`. |
| M-3 | Media | frontend | Escenario 6: la trampa de veneno es un charco verde con «1» y una calavera diminuta, sin leyenda; al celular se lee, pero no dice «1 daño + veneno». Mejor tocar/mantener para ver la ficha de casilla. |
| M-4 | Media | backend/frontend | La hoja de dificultad/mejoras (preparación) mide más que la pantalla en PC (los pares de cartas de nivel 2 se cortan); hay que desplazarse para llegar a «Empezar». `explo-e6-pc-0b-…png`. |
| B-5 | Baja | frontend | Con `bd.progreso.v2` sembrado el juego guarda la partida y la portada muestra «Continuar»/«Nueva partida»: correcto. Pero tras la recarga automática de B-1 el jugador queda sin explicación (solo vuelve a la portada). Mostrar el error. |
| B-6 | Baja | qa | Las capturas de PC se comparan al 2 %: los sprites en reposo cambian de cuadro entre corridas (animations:'disabled' no los detiene). Sugerencia a frontend: respetar `prefers-reduced-motion` también en los sprites. |
| B-7 | Baja | frontend | `game.ts` conserva ❤ y 🛡 en el HTML de la ficha del enemigo (se ven como íconos en pantalla por sustitución, pero en lectores de pantalla y copiar-pegar salen emojis). |

## Revisión por criterios
- **Funciona**: motor y 600 partidas verdes. Escenario 1 y 6 (con arte prestado) se juegan de punta a punta sin errores de consola, en PC y celular. Escenario 8 falla (B-2). Escenario 0 y tutorial: sin pantalla, no probados en interfaz.
- **Se ve bien**: íconos propios coherentes con la paleta; a 390 px se leen bien (espada, escudo, bota, dado, estados). Título de portada de PC bien resuelto (franja central con fondo difuminado; sobra mucho espacio lateral). Historia: ver M-1.
- **Se entiende**: el turno, el dado y el daño sí. Escenario 8 no (B-3, B-4). Los enemigos aparecidos no avisan.
- **Entretiene**: el dado a mano se mantiene (se tira con el botón en todas las tiradas observadas); no encontré automatismos nuevos que quiten una decisión: la historia nunca avanza sola y los dados siguen a mano. Descanso corto sale como pregunta explícita.
- **Controles**: historia con Enter/Esc/toque/Saltar verificada; los atajos del juego no se cuelan en la historia. Objetivos táctiles ≥ 44 px y mantener el dedo siguen verdes.

## Mejoras priorizadas
1. B-1, B-2 (sin ellas la fase 3 no se puede jugar más allá del 5). 2. B-3/B-4 (objetivo y placas). 3. Atajo de teclado a objetivos (M-2). 4. Arte de escena para la historia (M-1). 5. Ficha de casilla de peligro (M-3).

## Pruebas nuevas
`test/e2e/historia.spec.ts` (11 casos), `test/e2e/exploracion.spec.ts` (`EXPLORAR=1`), `test/sprites.test.ts`, `sembrar()`/`conSpritesPrestados()` en `helpers.ts`, referencias de captura regeneradas (íconos, etapas 6–10).
