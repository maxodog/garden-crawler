# Informe QA 04 · Fase 4 (critico-qa, 17-dic-2026)
Base: `bugs-dungeon` 27c5c1e. Pruebas: `npm test` 455 verdes; `npx playwright test` 27 verdes, 37 omitidas (exploración con `EXPLORAR=1`, solo-PC/solo-celular y 1 `fixme`), 0 fallos. Capturas clave: `/mnt/project-files/fase4/qa/` y `test/capturas/`.

## Cierre de informe 03
| # | Estado | Nota |
| :- | :- | :- |
| B-1 sprites/pisos 6–10 | Resuelto | `test/sprites.test.ts` ya es `it`; escenarios 8–20 arrancan sin errores en PC y celular. |
| B-2 pageerror en escenario 8 | Resuelto | 0 errores de consola (`EXPLORAR=1`, escenario 8 ya sin `test.fail`). |
| B-3 objetivo del 8 | Resuelto | Cabecera «Pisa las placas: 0/4». |
| B-4 placas y apariciones | Resuelto en el 8 | Placas rojas, A/B/C punteadas con letra, leyenda «Placa / Aparición». Falta en 17 y 20: ver D-2. |
| M-1 arte de historia | Resuelto en gran parte | Fondo por escenario + héroe grande; narrador y héroes distintos. En PC el cuadro es una columna estrecha (D-9). |
| M-2 teclado | Parcial | Atajo N funciona (atacar = N + Enter). El bot de escenario 1 sigue en `fixme`: ≈14 pulsaciones por ronda, no cabe en 120; además el descanso largo pide marcar ✖ la carta perdida y el bot no lo sabe. Pendiente de un bot con estrategia, no es un defecto del juego. |
| M-3 ficha de trampa | Resuelto | Leyenda con «1 ❤ ⚙» / «2 ❤ ⬆»; se lee en celular. |
| M-4 preparación más alta que la pantalla | Resuelto | «Empezar» y «Volver» fijos abajo. |

## Defectos nuevos
| # | Sev. | Dueño | Defecto y cómo reproducirlo |
| :- | :- | :- | :- |
| D-1 | Media | backend (`src/bd/tutorial.ts`, `approachHexes`) | Tutorial, paso «Mitad de abajo: muévete junto al bicho»: el resalte marca 3 casillas, y una (la más lejana) solo se alcanza **pisando la trampa** (única ruta de 2 pasos). Quien hace caso a la flecha se hiere justo antes de aprender a atacar. Repro: `tutorial.spec.ts` (el bot elige la más cercana al héroe; con la primera del DOM recibe 1 de daño). Excluir casillas cuyo camino cruza el peligro. |
| D-2 | Media | frontend (`board.ts`) | Escenarios 17 y 20: el objetivo y el aviso dicen «casilla A», «aparecen… en la A y en la B», pero el mapa no rotula ni marca A ni B (en el 8 sí). `explo-e20-pc-1-inicio.png`, `explo-e17-pc-1-inicio.png`. |
| D-3 | Media | frontend | Los contornos **morados** (terreno difícil) no tienen leyenda; en 17 hay ocho y no se sabe qué son. Añadir chip «Difícil: cuesta 2» a la leyenda. |
| D-4 | Media | frontend | Celular: el aviso de objetivo (tostada) aparece **encima de la mano y de «Jugar/Descanso largo»** al empezar (390×844, escenarios 15/17/20) y tapa 3 cartas. `explo-e17-celular-1-inicio.png`. En PC tapa los botones pero con menos daño. Ponerlo arriba del mapa o descartarlo con el primer toque. |
| D-5 | Media | frontend | Elegir orientación de un área (escenario 13, «Empellón»): botones «1:2» y «2:1» sin explicación ni vista previa clara; el jugador nuevo no sabe qué elige. Dibujar la dirección (flechas) o resaltar el área al pasar. `explo-e13-pc-2-atasco.png`. |
| D-6 | Baja | frontend | Cabecera de celular recorta el objetivo («Derrota a los 3 enemigo…», «Objetivo cumplido: termin…»). |
| D-7 | Baja | frontend | Celular, cartas: la marca ♾ pisa «Escudo 1»; «Muralla de púas» y «Raíz enganchadora» pierden letras al estrecharse (carta 2 de 4 en 390 px). Preparación PC: la marca ✔ tapa el nombre de la carta («Muralla de púas»). |
| D-8 | Baja | frontend | Preparación: nombres de objetos largos se cortan en la tarjeta («Daga de espina de sal…»). |
| D-9 | Baja | frontend | Historia en PC: cuadro de ≈490 px en una pantalla de 1280, texto pequeño y bordes vacíos; en el final de 5 láminas el cierre es breve (dos frases). |
| D-10 | Baja | backend | El tutorial «muy fácil» dura 5 rondas con un jugador torpe y baja a 5/12 de vida; con un bot sin plan se acaba por casualidad. Correcto, pero la intro «Mantén el dedo… (tecla I)» y el dado quedan como pasos de leer: considerar que el paso del dado pida tirarlo. |
| D-11 | Baja | qa/frontend | El `<g>` del bicho mide más que la pantalla (tira de sprites, 915 px): `boundingBox()`/`tap()` de Playwright sobre `[data-fig]` falla o cuelga; se toca el círculo `.ring`. Mejor `overflow`/clip en el `<g>` o `pointer-events` solo en el círculo. |

## Revisión por criterios
- **Funciona**: 0 errores de consola en tutorial (PC y celular), escenarios 8, 10, 13, 15, 17, 20 (ambos tamaños) y 5 escenas de historia por tamaño. El tutorial se completa con teclado y con toque; lo no permitido no responde (la carta no se elige y el texto no cambia) y al terminar `tutorialDone` queda en `true`.
- **Se ve bien**: una sola dirección de arte; pisos por escenario distintos (azul 13, piedra 17, ladrillo 15/20); la letra ya no sale con ligadura rota («fi»). Ver D-7/D-8 de cortes.
- **Se entiende**: bien el turno, el dado, el daño de trampa y las placas del 8; flojo A/B (D-2), terreno difícil (D-3) y orientación del área (D-5).
- **Entretiene**: el dado sigue a mano y nada se decide solo; la historia no avanza sola. Las bifurcaciones se notan en la voz del héroe (tejón «De frente»/ardilla «Por la grieta»), buen detalle.
- **Controles**: tutorial entero con Enter/flechas/N; táctil verificado; foco visible.

## Mejoras que más subirían la calidad
1. Rotular A/B y las casillas especiales en todos los mapas (D-2) y completar la leyenda con «difícil» (D-3): es lo que más confunde en 17–20.
2. Mover el aviso de objetivo fuera de la mano en celular (D-4) y no recortar el objetivo de la cabecera (D-6).
3. Hacer evidente la orientación de áreas (D-5), con vista previa del área en el mapa.
4. Tutorial: que no se pueda elegir una casilla que cruce la trampa por error (D-1) y que el paso del dado se tire a mano.
5. Un bot de teclado con estrategia y un atajo para el descanso largo («marcar la carta que pierdes» con Espacio) para poder cerrar el `fixme`; y usar el ancho en PC para la historia (D-9).

## Pruebas nuevas
`test/e2e/tutorial.spec.ts` (teclado PC, toque celular, lo no permitido); `test/e2e/exploracion.spec.ts` ahora recorre 8, 10, 13, 15, 17 y 20 y 5 escenas de historia con `EXPLORAR=1`; `test/e2e/teclado-pc.spec.ts` usa el atajo N (queda `fixme` justificado).
