# Garden Crawler

Juego táctico de cartas para una persona, para jugar en el celular (PWA). Animales guerreros achicados por un hechizo contra insectos del jardín.

Diseño: https://claude.ai/artifact/3khGC5J4KwEE61uty2Moh6

## Jugar

Bugs Dungeon (inspirado en las reglas de Buttons & Bugs): https://maxodog.github.io/garden-crawler/bugs-dungeon/

Garden Crawler:

Una vez publicado: https://maxodog.github.io/garden-crawler/

En el celular, abre el enlace y agrégalo a la pantalla de inicio (Android: menú ⋮ → *Instalar app*; iPhone: Safari → Compartir → *Agregar a inicio*). Después funciona sin internet y la partida se guarda sola.

## Desarrollo

```bash
npm install
npm run dev      # servidor local
npm test         # tests del motor de reglas (Vitest)
npm run build    # versión para publicar en dist/
```

- `src/engine/`: reglas puras con tests, sin DOM.
- `src/ui/`: pantalla (mapa SVG arriba, cartas abajo).
- `content/`: héroes, enemigos y escenarios en JSON. Agregar un archivo basta para sumarlo.

### Formato del mapa

Cada escenario trae `map`, una lista de filas de hexágonos (las filas impares van corridas a la derecha):
`.` suelo, `R` obstáculo, `d` terreno difícil, `H` inicio del héroe, espacio = sin casilla.
Las letras de `enemies` ponen enemigos, por ejemplo `{ "a": "arana-saltadora" }`.

Si `elites` lista una letra (por ejemplo `["b"]`), esos enemigos salen en versión élite (`elite` en el JSON del enemigo).

### Planilla de enemigos (Excel)

- `npm run plantilla -- plantilla.xlsx` crea la planilla vacía: hojas Enemigos, Acciones, Escenarios y un mapa numerado por escenario.
- `npm run importar -- plantilla.xlsx` pasa lo que tenga lleno a los JSON de `content/`. Si hay errores no cambia nada y los lista.
- Si cambian rocas, terreno difícil o inicio de un mapa, hay que crear la planilla de nuevo (cambia la numeración).

### Publicación

Cada push a `main` corre los tests y publica en GitHub Pages con `.github/workflows/pages.yml`.
Hace falta activarlo una vez en *Settings → Pages → Source: GitHub Actions*.

## Créditos de arte (Bugs Dungeon)

- Spire Enemy Pack 1 – Foozle (CC0).
- Tiny Swords (Free Pack) – Pixel Frog (guerrero y peón con cuchillo, partículas).
- FREE Interior Small Fantasy Builder Pack – Nimbekit.
