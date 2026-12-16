# Equipo para terminar Bugs Dungeon

Equipo pedido por Max el 16-dic-2026. Guía general de equipos: `docs/agent-teams.md`.

## Meta (palabras de Max, resumidas)
Terminar el juego para **celular y PC** con jugabilidad perfecta:
- Que **se entienda lo que está pasando** de forma intuitiva, sin llenar de texto.
- Que **se sienta como el juego de mesa**, pero aprovechando lo digital (personajes animados, efectos).
- **Bonito, armónico** en su estética y lo más pulido posible en animaciones y visualmente.
- Con **narrativa** (historia, no solo niveles) y un **tutorial integrado**.
- Probado por un **control de calidad imparcial** que detecte mejoras en animaciones, imágenes y funciones.
- **Celular**: tocar y mantener el dedo (equivalente al hover). **PC**: se juega **solo con teclado**.

## Integrantes (todos con Sonnet)
| Agente | Definición | Es dueño de |
| :- | :- | :- |
| **backend-dev** | `.claude/agents/backend-dev.md` | `src/bd/engine.ts`, `types.ts`, `maps.ts`, `content.ts`, `describe.ts`, `tutorial.ts` (nuevo), `src/bd/*.test.ts`, `content/bd/` salvo `historia/` |
| **frontend-dev** | `.claude/agents/frontend-dev.md` | `src/bd/ui.ts` (y `src/bd/ui/`), `bd.css`, `main.ts`, `bugs-dungeon/index.html`, `public/bd/`, `public/bugs-dungeon/`, `gen/`, `content/bd/historia/`, `public/bd/CREDITOS.md` |
| **critico-qa** | `.claude/agents/critico-qa.md` | `test/`, `docs/qa/` (no edita el juego) |
| **Líder** (la sesión que lanzas) | — | `package.json`, `vite.config.ts`, `CLAUDE.md`, `docs/` (salvo `qa/`), commits y push a `bugs-dungeon` |

Ya configurado en el repo:
- `.claude/settings.json`: activa la lista de tareas (`CLAUDE_CODE_ENABLE_TODO_TOOLS=1`), preaprueba `npm test`,
  `npm run build`, `npx vitest`, `npx playwright test` y comandos de lectura de git, y un hook `TaskCompleted` que **no deja
  cerrar una tarea si `npm test` falla**.
- `test/` (con `test/e2e/` para Playwright, que Vitest ignora) y `docs/qa/` para los informes.

## Fases sugeridas
1. **Diagnóstico (sin código)**: critico-qa juega y escribe `docs/qa/informe-01.md`; backend-dev lista reglas pendientes
   del manual y lo que falta en `s.fx`; frontend-dev propone dirección de arte, esquema de teclado y de mantener el dedo,
   y un esbozo de la historia. El líder junta todo en un plan y se lo muestra a Max.
2. **Base**: controles completos (teclado y táctil), sucesos completos del motor, pruebas de invariantes y de solo teclado.
3. **Experiencia**: animaciones y retroalimentación visual, tutorial guiado, historia (intro, escenas entre escenarios, final).
4. **Pulido**: ronda de críticas de QA → arreglos → nueva ronda, hasta que no queden puntos bloqueantes ni altos.

## Cómo lanzarlo (en tu PC con Windows)
La pestaña Code de la app **no** tiene equipos: hay que usar la terminal.
1. La primera vez, clona el repo **fuera de OneDrive** (OneDrive se atraganta con `node_modules`) e instala dependencias:
   ```powershell
   cd $HOME
   git clone -b bugs-dungeon https://github.com/maxodog/garden-crawler.git
   cd garden-crawler
   npm install
   ```
   Si falta Git o Node: `winget install Git.Git` y `winget install OpenJS.NodeJS.LTS` (luego abre otra PowerShell).
   Las veces siguientes: `cd $HOME\garden-crawler` y `git pull`.
2. Ejecuta `claude` (con `CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS=1` ya activo en tu `~/.claude/settings.json`).
3. La primera vez, acepta confiar en la carpeta (necesario para que use `.claude/agents/`).
4. Pega la orden de abajo. Con ↑/↓ y Enter ves a cada agente; Ctrl+T muestra las tareas.
5. Para generar arte con Gemini, antes de abrir `claude` define la clave: `$env:GEMINI_API_KEY = "…"`.

### Orden para pegar
```text
Lee docs/equipo-juego.md y docs/agent-teams.md. Crea un equipo de agentes con 3 compañeros, todos con Sonnet:
- "backend-dev" usando el tipo de agente backend-dev
- "frontend-dev" usando el tipo de agente frontend-dev
- "critico-qa" usando el tipo de agente critico-qa
Meta: la de docs/equipo-juego.md. Empieza por la fase 1 (diagnóstico, sin cambiar código): crea las tareas, 5 o 6 por
compañero, cada una con un entregable claro y respetando los dueños de archivos. Que se escriban entre ellos para
contrastar hallazgos. Espera a que terminen y muéstrame un plan único para las fases 2 a 4 antes de implementar.
Tú eres el único que hace commit, y solo a la rama bugs-dungeon, con npm test en verde. Nunca a main.
```

## Notas
- «Sonnet 5»: las definiciones usan `model: sonnet`, que toma la versión más nueva de Sonnet disponible.
- Este archivo y las definiciones de agente se pueden ajustar después de cada fase: anotar aquí lo aprendido.
