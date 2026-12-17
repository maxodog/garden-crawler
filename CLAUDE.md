# Bugs Dungeon (sobre la base de Garden Crawler) — MODO EQUIVALENCIA

Juego táctico de cartas para una persona, para celular (PWA). Rama de trabajo: `bugs-dungeon`.
Material de referencia en el PC de Max: `Claude Programas/Bugs Dungeon/` (manual `Bugs_Dungeon_Manual_Completo.docx`,
`NOTAS_Bugs_Dungeon.md`, fotos en `Recursos base/` con índice en `_hojas/indice_archivos.txt`).

## Modo equivalencia (decisión de Max, dic-2026)
- Max tiene la copia física del juego de referencia (Buttons & Bugs). Este proyecto reproduce **los mismos efectos**:
  mismas cartas por equivalencia (valores, iniciativas, áreas, estados), mismos mapas con la misma disposición y el
  mismo orden de escenarios, mismas tablas de modificadores y mismos enemigos.
- Lo que **sí es propio**: nombres (héroes, cartas, enemigos, objetos, escenarios), textos de historia, arte, íconos y diagramas.
- **Nunca** copiar textos literales de cartas o escenarios, ni nombres, logos o arte de la marca. Las descripciones se
  escriben con palabras propias. Créditos visibles: «inspirado en las reglas de Buttons & Bugs».
- Si un dato de una foto no se lee bien, se marca en el campo `dudas` del JSON y se pregunta a Max; no se inventa.

## Publicación (decisión de Max, 15-dic-2026)
- Max decidió publicar en este mismo repo público (`maxodog/garden-crawler`). `main` publica en GitHub Pages en cada push.
- Bugs Dungeon se juega en `https://maxodog.github.io/garden-crawler/bugs-dungeon/`; la raíz sigue siendo Garden Crawler.
- Se publica solo lo propio o con licencia: nombres y textos propios, valores por equivalencia, arte del «Free pack» de Max
  con licencia (Foozle CC0, Tiny Swords de Pixel Frog, Nimbekit). Nunca fotos, textos ni arte del juego de referencia
  (la hoja de revisión con nombres originales queda solo en el PC de Max). `Hex Samples` y `terrain 2.png`: según Max,
  de librerías gratuitas para uso no comercial (su caso); se pueden usar, sin fines comerciales.
- Publicar solo con la suite en verde.
- Flujo entre hilos (decisión de Max, 16-dic-2026): cada hilo sube sus cambios **solo a `bugs-dungeon`** (integrando
  antes lo que otros hilos hayan subido) y muestra GIF o capturas para revisar. A `main` se publica todo junto, una sola
  vez, **solo cuando Max dice «publica»** (así la espera de 2–3 min de GitHub Pages se paga una vez y no por hilo).

## Stack
- TypeScript + Vite, sin motor de juegos. Mapa de hexágonos en SVG. Tests con Vitest (`npm test`).
- `src/engine/`: reglas puras, sin DOM. Toda regla nueva lleva test.
- `src/ui/`: pantalla vertical, mapa arriba y mano abajo.
- `content/`: contenido propio de Garden Crawler (lo carga `src/content.ts`).
- `content/bd/`: contenido equivalente de Bugs Dungeon; lo carga `src/bd/content.ts` y lo valida `src/bd/content.test.ts`.
- `src/bd/engine.ts`: motor de Bugs Dungeon según el manual y el reglamento oficial (tests en `engine.test.ts`, incluye
  partidas al azar en los 5 escenarios). `src/bd/ui.ts` + `bd.css`: pantalla para celular; entrada `bugs-dungeon/index.html`.
- `public/bd/`: arte recortado del Free pack (bichos, guerrero, pisos, obstáculos, trampas, papel y botones).
  Animaciones (16-dic): bichos con tiras `-ataque` (fila 4 de Foozle, trae el zarpazo) y `-muere` (fila 7); héroes con
  `-corre` y `-ataque` (cuadros de 128, el doble de tamaño); `fx-corte` (arco del ataque del guerrero), `fx-golpe`, `fx-polvo`.
  Las genera `gen/fx.py` desde el Free pack. El tejón usa sprites propios de Max (16-dic, `smaller badger sprites.png`
  del Free pack): cuadros de 128 px, reposo 4, corre 6, ataque 6 (el corte viene dibujado); los recorta `gen/tejon.py`.
  Una `Look` puede indicar `px` (tamaño de cuadro), `size` y `dur`; `ownLook(nombre, atk2)` arma la de los sprites propios.
- Sprites propios de Max para héroes futuros (16-dic): `heroe-ardilla` (squirrel rogue), `heroe-gato` (cat mage),
  `heroe-zorro` (fox archer, versión «más pixel» elegida por Max). Los recorta `gen/heroes.py`; su ataque va en un cuadro
  del doble (`atk2`). La ardilla es el sprite de la comadreja y el héroe se llama «Ardilla sigilosa» (decisión de Max; el id sigue siendo `comadreja` para no perder partidas ni progreso); gato y zorro esperan sus héroes.
- Selección de héroe con retratos (`bd/retrato-*.jpg`, recortados de `Heroes.jpeg` de Max): tejón y ardilla (comadreja)
  jugables; gato, zorro, erizo y búho como «Próximamente».
- Flujo de pantallas (16-dic): inicio (`homeHtml`: portada de Max `bd/portada.jpg` a pantalla completa y menú de texto retro JUGAR / INICIAR SESIÓN (sin cuentas aún) con el tejón de cursor, fuente Silkscreen OFL vía @fontsource; «Continuar» si hay partida guardada; los créditos quedan en la pantalla de etapas) → héroe (`heroesHtml`) →
  etapa (`menuHtml`) → mejoras (`prepHtml`) → juego. La partida guardada ya no se abre sola al cargar.
- Cartas volteables (`flipHtml`): al tocarlas giran A ↔ B; una marca en la esquina (✖ o ✔) las elige. Se usan en el
  descanso largo, el descanso corto, evitar daño (descartar A, 2 por B o perder) y en las mejoras de nivel (nivel 1 y 2 lado a lado).
- App en pantalla de inicio: Bugs Dungeon tiene su propio `public/bugs-dungeon/manifest.webmanifest` e íconos `bd/icono-*.png`
  (tejón). Si un archivo del juego no carga (página vieja guardada), `bugs-dungeon/index.html` recarga una vez sin caché y,
  si sigue fallando, muestra el error en pantalla (también los de promesas).
- Vida de enemigos (16-dic): fila de fichas bajo el orden de turno (sprite, número, ❤vida/máx, escudo, estados; tocar una
  ficha equivale a tocar al bicho). Max pidió quitar las barras de vida del tablero. Mapa limitado a 36vh de alto.
- Dado de modificadores: el motor deja un suceso `mod` (fila, columnas salidas, cuál se usó, valor y total) antes de cada
  `attack`, con la tabla completa y a quién ataca (`to`); la pantalla lo muestra con `playDice`: recuadro en la parte de abajo
  (el mapa queda a la vista) con el dado 3D en CSS (símbolos − ○ +, dibujo propio, cada uno en dos caras), la tabla 6×3
  completa con la fila en juego marcada y el botón «Tirar» (decisión de Max, 16-dic: en cada tirada, propia o de un enemigo,
  el dado rueda solo cuando él lo toca); luego marca la casilla y el resultado y se cierra solo.
- Movimiento en pantalla (16-dic): caminar va casilla por casilla por el camino del motor (rodea obstáculos) y tarda de 1 a
  2 s hasta el destino; saltar y volar hacen un arco directo; empujar y atraer (`forced`) son rápidos. El motor deja sucesos en `s.fx` (mover, atacar, golpe, curar, morir) y la
  pantalla los reproduce en orden antes de mostrar hojas de daño o de fin (`playFx` en `ui.ts`).
- Cartas en pantalla con forma de carta (cabecera con A/B y nivel, mitades arriba/abajo, iniciativa al centro, básicas ⚔️2/👣2,
  marcas ♾️ ⏳ ✖, elemento). En el turno se toca la mitad de la carta para jugarla.
  - `escenarios/NN-*.json`, `enemigos/*.json`, `objetos/*.json`, `heroes/*.json`, `modificadores.json`.
  - Tipos del formato: `src/bd/types.ts`. Lectura de mapas: `src/bd/maps.ts`.

## Formato de mapas (`content/bd/escenarios`)
- `layout: "pointy"`: hexágonos de punta arriba; filas con desplazamiento **odd-r** (filas impares corridas a la derecha).
- `layout: "flat"`: hexágonos de lado plano arriba (escenario 5); `map` sigue siendo una lista de filas, pero las
  columnas pares van corridas media casilla **hacia abajo** (**even-q**).
- Caracteres: `.` suelo, `R` obstáculo, `d` terreno difícil, `H` inicio, espacio = sin casilla, dígitos `1-9` = enemigo
  con ese número de cubo (`enemies: {"1": "id"}`), minúsculas = peligros definidos en `hazards`
  (`{"x": {"damage": 1, "conditions": ["immobilize"]}}`), mayúsculas distintas de R/H = casillas notables para reglas especiales.
- Validar siempre: un solo `H`, todo número/letra usado está definido y viceversa, todas las casillas libres alcanzables.

## Reglas del juego de referencia (resumen; detalle en el manual de Max)
- Mano de 4 cartas de doble cara (A/B). Se juegan 2 por ronda; la de arriba da la iniciativa. Acción superior de una y
  la inferior de la otra; básicas: Ataque 2 arriba / Mover 2 abajo. Lado A usado → vuelve a la mano por B; lado B → descarte.
- Nivel del escenario N: vida del héroe según su ficha, N−1 cartas de nivel 1 cambiadas por su versión de nivel 2,
  tabla de modificadores del nivel N, objetos de bolsillo = ⌈N/2⌉ (más 2 manos o 1 a dos manos).
- Modificadores: **tabla fija** de 6 filas × 3 columnas (−, 0, +). Se tira el dado de 3 caras, se lee la fila del cubo y
  el cubo baja una fila (vuelve arriba al final). Ventaja/desventaja: dos tiradas en la misma fila.
- Enemigos: carta con vida, efectos permanentes (escudo, represalia, vuelo, estados al atacar) y 3 columnas; el dado elige
  la columna de cada especie por ronda. Mismo tipo actúa en orden de número de cubo.
- Elementos: no hay tablero; un elemento está disponible si su ícono se ve en cartas jugadas, en la mano, en el área activa o
  en la columna activa de un enemigo en juego; cada uno se consume una vez por ronda.
- Descanso corto (fin de ronda): descarte a la mano, todo a lado A, pierdes 1 al azar de la mano (1 de daño para cambiarla, una vez).
  Descanso largo (iniciativa 99): todo a A, eliges qué perder, Curar 2, recuperas objetos gastados.
  Requisito de ambos: 2 cartas entre mano y descarte. Agotamiento: no puedes jugar 2 ni descansar.
- Fin de escenario: al cumplir el objetivo se termina la ronda; si también caes en esa ronda, pierdes.

## Estado del motor de Bugs Dungeon (`src/bd/engine.ts`, 15-dic-2026)
Hecho: tabla fija 6×3 por nivel con efectos por casilla, elementos visibles una vez por ronda (mixtos incluidos), área activa
de ronda y persistente (retirar persistentes), represalia (héroe y enemigos, con estados), áreas rotables/espejables,
todos los adyacentes, atraer, estampida, empujar hacia trampas, trampas con daño + estado, IA que evita trampas, vuelo,
mapas de lado plano, números de cubo, bonificaciones de columna al terminar el turno, consumo de elementos de enemigos,
descansos y agotamiento según el manual, cartas de nivel 2 elegidas al empezar, fin al terminar la ronda.
Comadreja (16-dic): Invisible propio, +X al próximo ataque con Invisible, +X si tienes Invisible, anular la próxima fuente de
daño (y sus efectos), emboscada (enemigo que entra a alcance N sufre X), estados en todos tus ataques, ventaja por ronda,
controlar a un enemigo (mover N + estados; el jugador elige destino y el camino prefiere trampas), estado a un enemigo a alcance,
ataque a todos los adyacentes, ataques de varios objetivos en la interfaz. Las bonificaciones de un uso se retiran al usarse.
Objetos y dificultad (16-dic): ver la sección «Objetos y dificultad» más abajo.
Falta: línea de visión con casillas infranqueables (no hay en 1–5), control de enemigos, bot de equilibrio.

## Motor antiguo de Garden Crawler (`src/engine`, revisado 15-dic-2026) frente al modo equivalencia
Ya está (sirve tal cual o casi):
- Coordenadas axiales, vecinos, distancia; caminos con terreno difícil = 2, salto, aliados atravesables.
- Iniciativa con empate a favor del héroe; 2 cartas, mitades arriba/abajo, básicas Ataque 2 / Mover 2, A→B→descarte, perdidas.
- Ataque: alcance, objetivos múltiples, perforar, empujar (dirección automática), estados, veneno +1, desventaja a distancia
  pegado, ventaja/desventaja con el mejor/peor, escudo permanente del enemigo y escudo de ronda.
- Estados: herida, veneno (bloquea la curación), inmovilizado, desarmado, fortalecido, «stun» (= Aturdido/Muddle, renombrar).
- Negar daño (1 A, 2 B o perder 1), descanso largo con Curar 2, recuperar perdidas, derrota por vida 0.
- IA de enemigos: camino más corto a casilla de ataque, los de distancia evitan quedar pegados; curación propia y generar elementos.
Falta o difiere (por orden de prioridad):
1. Tabla de modificadores fija 6×3 por nivel con efectos por casilla (perforar, empujar, estados, Fortalecido propio);
   tabla de enemigos con dificultad (hoy: 18 casillas barajadas).
2. Elementos del juego de referencia (visibles en cartas, una vez por ronda, elementos mixtos) en vez de la duración 2→1→0.
3. Bonificaciones activas de ronda y persistentes (área activa): escudo, represalia, +X a todos los ataques; contarlas para
   descansar y negar daño. Represalia (también la permanente de enemigos, con alcance).
4. Áreas de ataque (patrón rotable/espejable desde el atacante), «todos los enemigos adyacentes», Atraer, Estampida (atacar
   a los enemigos atravesados), elegir dirección del empuje.
5. Mapas: `layout` flat (escenario 5), peligros con daño + estado al entrar y IA que los evita, números de cubo, vuelo.
6. Descansos y agotamiento según el manual (corto pierde de la mano y voltea todo a A; requisito mano+descarte ≥ 2).
7. Enemigos: efectos permanentes al atacar (p. ej. herida), consumo de elementos, columnas con efectos de ronda.
8. Objetos (mano, dos manos, bolsillo; gastado/perdido/pasivo; disparadores), nivel de escenario, cartas de nivel 2,
   progresión y bifurcaciones de campaña, Invisible, fin de escenario al terminar la ronda.
9. Interfaz para hexágonos de lado plano, peligros y áreas.

## Estado del contenido equivalente (`content/bd`)
- Escenarios 1–5 transcritos (mapa, enemigos, peligros, objetos de recompensa, siguiente escenario). Ninguno de los 5 tiene
  reglas especiales impresas.
- Enemigos de esos escenarios: 6 (incluye el jefe del 5).
- Objetos: los 10 de las cartas de los escenarios 1–5.
- Héroe 1 `tejon` (equivalente a Bruiser): ficha, 8 cartas (nivel 1 y 2) y tablas de modificadores 1–5. **Revisado por Max** contra
  las cartas físicas (15-dic): pares A/B, iniciativas y tablas correctos. Hoja de revisión: `Bugs_Dungeon_revision_cartas.html` en su carpeta.
- Héroe 2 `comadreja` (equivalente a Silent Knife, 16-dic): ficha, 8 cartas y tablas 2–5 desde las fotos #25–34, #55–58, #101–108.
  **Revisado por Max** (16-dic): correcto. Ruta sin el tejón: 1 → 2 → 3 → 5. Sprite: peón violeta con cuchillo de Tiny Swords.
- Héroes 3–5 (Cragheart, Mindthief, Spellweaver, Tinkerer: equivalentes pendientes): no hay fotos de sus cartas; pedírselas a Max.
- Dudas abiertas: ver campo `dudas` de cada JSON y la lista al final de este archivo.
- Pendiente: escenarios 6–20 y bonus, héroes 3–6 (sin fotos), resto de enemigos y objetos.

## Comandos
```bash
npm install
npm test          # motor + validación de content/bd
npm run dev       # servidor local: / = Garden Crawler, /bugs-dungeon/ = Bugs Dungeon
```

## Forma de trabajo
- Un hilo = una tarea concreta. Cambios pequeños y enfocados; suite completa antes de cerrar.
- Español neutro en interfaz y commits.
- Actualizar este archivo al cerrar cada etapa.
- Equipos de agentes (agent teams) y subagentes: antes de diseñar o lanzar uno, leer `docs/agent-teams.md` (cuándo
  usarlos, activación, roles, reparto de archivos, hooks, costos y equipos candidatos para este proyecto).
- Equipo para terminar el juego (16-dic-2026): `backend-dev`, `frontend-dev` y `critico-qa` en `.claude/agents/`;
  meta, dueños de archivos, fases y orden de lanzamiento en `docs/equipo-juego.md`. Pruebas de QA en `test/`
  (`test/e2e/` = Playwright, Vitest lo ignora); informes en `docs/qa/`.

## Decisiones de Max para terminar el juego (16-dic-2026)
- Título visible del juego: **Garden Crawler** (la portada móvil de Max se hizo con Gemini; la de PC se hace a partir de ella).
- Historia: tomar la del juego de referencia (cartas de historia de cada escenario: introducción, conclusión y
  bifurcaciones) como medida de **profundidad y complejidad**; hay libertad total para inventar la propia.
- Celular: **solo vertical**. PC: aprovechar el ancho para que quepan la mano, la fila de vida de los enemigos y toda la
  información posible; el mapa puede ocupar menos del 50 % de la pantalla.
- **El dado siempre se tira a mano** (también el de los enemigos). Criterio general de Max: no automatizar decisiones ni
  momentos que hacen que el jugador mire el tablero y calcule (p. ej. «¿qué necesito sacar para no morir?»).
- Represalia y agotamiento según el reglamento: si un ataque te agota (vida 0), la represalia no ocurre y **pierdes en
  ese momento**.
- Sonido: solo si hay recursos buenos; si no, sin sonido.
- Hay que crear el escenario 6 y **todo lo que falte del juego** (escenarios 6–20, enemigos y objetos). Material privado
  de referencia (fotos, no publicar) en la carpeta del proyecto `ref-privado/` y en el PC de Max.

## Precisiones del reglamento oficial (https://cephalofairgames.github.io/bnb-rules/, revisado 15-dic-2026)
- Represalia: sus efectos añadidos (estados, empujar) se aplican al atacante después del daño de represalia; no la reduce
  el escudo y no ocurre si quien la tiene muere.
- Elemento mixto = uno de los dos. Infusión de enemigo: al tirar su columna. Si un enemigo gasta un elemento mixto o comodín,
  el jugador elige qué infusión se gasta. Cuando el primer enemigo de un tipo gasta un elemento, todos los de ese tipo tienen el beneficio.
  Puede haber varias infusiones del mismo elemento a la vez. No hay desgaste por rondas.
- Bonificaciones de ronda en la columna de un enemigo (p. ej. escudo) se activan al terminar su turno y duran hasta el fin de ronda.
- Enemigo sin ataque o desarmado: se mueve como para atacar cuerpo a cuerpo y hace el resto de su columna. Sin foco (héroe
  invisible o sin casilla válida): no se mueve ni ataca, pero hace lo demás (curarse, infundir).
- Tabla de modificadores: impresa y fija; un modificador por objetivo; el cubo baja una fila tras cada uno (al llegar al final
  vuelve arriba, según el manual de Max). Dificultad de enemigos con cartas de Esfuerzo/Alivio (Struggle/Ease).
- Momento de los efectos: +X ataque y perforar se aplican en el daño; +objetivos, estados y movimiento forzado, después.
- Área con el hexágono gris del atacante = siempre cuerpo a cuerpo; se puede rotar y espejar.
- Descanso largo: Curar 2 y recuperar objetos gastados son opcionales. Negar daño con cartas cubre una sola fuente.
- Fin: el escenario termina al final de la ronda aunque el objetivo se cumpla antes.

## Decisiones de Max para objetos y dificultad (16-dic-2026)
- Regla general: **siempre seguir las reglas del manual** tal como vienen.
- Dificultad de enemigos (cartas de Esfuerzo/Alivio, fotos #97–#100, aún sin transcribir): se elige al empezar cada escenario.
- Objetos: se ganan como indican las cartas de escenario; cada héroe guarda los suyos; espacios de equipo según el manual
  (bolsillos ⌈N/2⌉ + 2 manos o 1 a dos manos), elegidos en la preparación; el juego pregunta en el momento justo si usar
  un objeto (p. ej. Escudo de botón al recibir un ataque) en vez de un botón aparte.

## Objetos y dificultad (hecho 16-dic-2026)
- Dificultad de enemigos: las fotos #97–#100 son 4 cartas de tabla de enemigos (fácil #97, muy fácil #98, difícil #99,
  muy difícil #100); con la estándar son 5 tablas en `modificadores.json` (`enemigos.<id>`). Se elige en la preparación de
  cada escenario (`createGame(..., { difficulty })`, `DIFFICULTIES`); la pantalla recuerda la última. Las cartas de
  Esfuerzo/Alivio (Struggle/Ease) del reglamento son otro sistema y no hay fotos de ellas.
- Objetos: `itemsOwned(ct, ganados, escenario)` = los de las cartas resueltas o saltadas por ese héroe (≤ mayor ganado y
  < el que empieza; ninguno antes de ganar el 1). Equipo validado por `equipError` (2 manos o 1 a dos manos, bolsillos
  ⌈N/2⌉, uno por carta de escenario). Estado `items` (listo/gastado/perdido); descanso largo recupera gastados.
- Uso: ataque (`EffectChoice.items`, la pantalla pregunta antes de resolver la mitad); turno (`turnItems`/`heroUseItem`,
  la pantalla los ofrece en «Puedes usar ahora»); ataque enemigo (`itemAsk` antes de la tirada, `answerItemAsk`).
  Tests en `src/bd/items.test.ts` (incluye partidas al azar con objetos).

## Estado al 17-dic-2026 (equipo de agentes, fases 2–4)
- Escenarios 1–20 transcritos (20 bichos, 26 objetos, reglas: placas, apariciones, campana, elemento inicial, lado B, `killAllAt`),
  rutas por héroe en `next`; ids provisionales de héroes 3–6: `heroe-mente`, `heroe-inventor`, `heroe-hechicero`, `heroe-roca`.
- Escenario 0 de práctica + `src/bd/tutorial.ts` y su pantalla («Aprender a jugar»); robot `playRobot` en `testkit.ts`.
- Historia propia en `content/bd/historia/` (Hora Dorada, Botón Mayor, grillo Pipa, liebre Mora, Duque Candil) y pantallas en `src/bd/ui/story.ts`.
- Íconos pixel propios (`gen/iconos.py`, `public/bd/iconos/`); bichos nuevos = variantes de color (`gen/recolor.py`), falta arte propio.
- Letra: ligaduras desactivadas (Pixelify Sans dibuja «fi» como «A»).
- Dudas de transcripción 6–20: `/mnt/project-files/fase4/dudas-escenarios-6-15.md` y campo `dudas` de cada JSON. Informes de QA: `docs/qa/informe-0[2-4].md`.

## Dudas abiertas para Max
- Ninguna por ahora. Criterio confirmado por Max: solo cuentan las casillas con el contorno completo; las cortadas
  por el borde o bajo el arte no son casillas.
- El apéndice B del manual tiene errores frente a las cartas (p. ej. Daga de espina = Perforar 1, no +1 ataque; Néctar
  vigorizante sale en el escenario 2, no en el 4; Botas encogidas no está en el 2). Manda la carta.
