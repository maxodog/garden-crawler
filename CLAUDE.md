# Garden Crawler (Guerra en el jardín)

Juego táctico de cartas para una persona, para celular (PWA instalable, funciona sin internet en Android y iPhone).
Diseño completo (fuente de verdad): https://claude.ai/artifact/3khGC5J4KwEE61uty2Moh6

## Reglas de contenido
- El sistema de reglas es del tipo de Gloomhaven: Buttons & Bugs, pero TODO el contenido es propio:
  héroes, cartas, enemigos, escenarios, textos y arte. Nunca copiar cartas, valores, escenarios ni texto del juego original.

## Stack
- TypeScript + Vite, sin motor de juegos. Mapa de hexágonos dibujado en SVG.
- `src/engine/`: reglas puras, sin DOM, con tests (Vitest). Toda regla nueva lleva test.
- `src/ui/`: pantalla vertical, mapa arriba y mano de cartas abajo, usable con una mano.
- `content/`: héroes, enemigos y escenarios en JSON. Agregar contenido no debería requerir tocar el motor.
- Guardado de partida en localStorage después de cada turno.

## Forma de trabajo
- Un hilo = una tarea concreta. Cambios pequeños y enfocados.
- Corre solo los tests afectados mientras arreglas; la suite completa antes de abrir el PR.
- Escribe en español en la interfaz, los commits y los PR.
