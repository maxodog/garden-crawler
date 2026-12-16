# Informe QA 02 — fase 2 integrada (rama f2b-qa sobre bugs-dungeon 0a74622)

Resultado: `npm test` 269/269. `npx playwright test`: 11 pasan, 2 fallan (defectos reales), 11 omitidos (cada prueba corre solo en su proyecto: PC o celular).
Nota: en este árbol no existe un informe 01 como tal (solo `criterios-fase2.md`); la comparación va contra esos criterios y contra los 12 fallos del primer arranque.
Capturas: `test/capturas/` y `/mnt/project-files/fase2/qa-integrado/`.

## Los 12 fallos iniciales
- 8 eran de la prueba (selectores y esquema nuevo): `data-fid` en el esqueleto, foco ahora = `.kb-focus` / `.hexcur` (no `document.activeElement`), Tab cambia de zona (ya no recorre botones), la información de un enemigo es una `.sheet`, la información de carta queda abierta al soltar y se cierra con un toque. Criterios (≤120 pulsaciones, ≥44 px, sin scroll, 0 errores, anillo visible) sin tocar.
- 2 son defectos reales (ver abajo). 2 más eran efecto de un defecto de carga (D4), que las pruebas ahora esquivan con una espera.

## Funciona
- Sin errores de página/consola en ninguna pantalla recorrida. Celular: cartas y «Jugar» sin scroll, mitades visibles, objetivos >= 44 px, mantener 400 ms muestra información, toque corto elige, deslizar no abre nada. Resuelto respecto al primer arranque.
- **D1 (alta, frontend-dev)** Con teclado, el cursor del mapa no alcanza las filas desplazadas: ↓/↑ saltan dos filas (y 238 → 423 → 608 px, paso de fila 92) y ←/→ solo recorren la fila. Las casillas de filas alternas no se pueden elegir como destino ni como objetivo de ataque. Reproducir: escenario 1, jugar dos cartas, elegir «Mover» abajo y pulsar ↓. Prueba: `teclado-pc.spec.ts` «el cursor del mapa con las flechas alcanza todas las filas» (falla).
- **D2 (alta, frontend-dev)** Al empezar una elección (casilla/objetivo) el cursor no cae en un destino válido; en el escenario 1 el bot de teclado gasta >120 pulsaciones (129 y solo 2 rondas) y no termina. Con D1 corregido y el cursor inicial en el primer destino válido se espera cumplir. Prueba: «escenario 1 completo solo con teclado» (falla por pulsaciones; el umbral NO se relajó).
- **D4 (baja, frontend-dev)** Un toque, clic o Enter en el primer ~1 s tras cargar la portada se pierde (no avanza). Reproducir: `goto` y activar «Jugar» de inmediato.
- No se probó aquí la rama de motor; sin hallazgos nuevos de backend en esta pasada.

## Se ve bien
- Portada de PC: título y menú legibles, cursor de tejón; la tira de ayuda de teclas al pie es muy pequeña (baja).
- Celular: una sola dirección de arte coherente, cartas con forma de carta, fichas de enemigos legibles. Mejor que antes.
- PC: el panel derecho deja el registro como bloque grande casi vacío sobre la mano (media, frontend-dev: el espacio se podría dar a la mano/cartas más grandes).

## Se entiende
- Bien: texto guía «Tu turno: arriba de una carta y abajo de la otra», iniciativa y orden de turno visibles, registro explica el daño.
- Media (frontend-dev): en la elección de objetivo el aro rojo es la única señal; en PC con teclado no se ve cuál es el destino del cursor hasta llegar (ligado a D2).
- Baja: la ayuda de teclas dice «← ↑ ↓ → casilla» pero ↑↓ no recorren todas las filas (D1).

## Entretiene
- Ritmo sin esperas largas en la partida jugada (2 rondas); el dado manual se mantiene. Pendiente de juzgar una partida completa por la falta de D2 en teclado.

## Controles
- Teclado: portada operable (primer Tab muestra cursor, Enter avanza), Esc cierra la ficha de enemigo y el cursor sigue visible, atajos 1–2 / Mayús+1–2 / P funcionan, anillo visible en todo lo enfocado. Falla solo D1/D2.
- Decisión de diseño para Max (media): la información por pulsación larga ya no se cierra al soltar sino con un toque. Es razonable (el dedo tapa la carta) pero cambia el criterio original; la prueba se adaptó y exige que ni soltar ni el toque de cierre elijan la carta.

## Estado de las pruebas e2e
| Prueba | Estado |
|---|---|
| caracterización PC y celular (capturas regeneradas) | pasa |
| celular: 7 pruebas | pasa |
| teclado: portada, Esc | pasa |
| teclado: escenario 1 completo (D2) | falla, defecto real |
| teclado: cursor alcanza todas las filas (D1) | falla, defecto real |
