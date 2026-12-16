# Guía maestra: equipos de agentes (agent teams) en Claude Code

Referencia para diseñar, lanzar y mejorar equipos de agentes en este proyecto (Bugs Dungeon).
Escrita el 16-dic-2026 a partir de la documentación oficial leída ese día. La función es **experimental** y la
documentación cambia seguido: ante cualquier duda, manda la página oficial (enlaces en la sección 14).

---

## 0. Resumen en 10 líneas

1. Un equipo = una sesión **líder** (la tuya) + varios **compañeros** (teammates), cada uno una sesión de Claude Code
   completa, con su propio contexto, una **lista de tareas compartida** y un **buzón** para escribirse entre ellos.
2. Se activa con `CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS=1` (ya hecho en el `settings.json` de Max).
3. **Solo funciona en la terminal (CLI)**, no en la pestaña Code de la app de escritorio. Hay que abrir una terminal y
   ejecutar `claude` dentro de la carpeta del repo (ver sección 3).
4. Se pide en lenguaje natural: «Crea un equipo de 3 compañeros: uno para…, otro para…».
5. Úsalo cuando el trabajo se divide en partes **independientes** que se benefician de discutir entre sí (investigar,
   revisar, hipótesis rivales, módulos separados). Para tareas secuenciales o que tocan el mismo archivo, mejor una sola
   sesión o subagentes.
6. Cuesta mucho más (cada compañero es otra instancia de Claude; hasta ~7 veces más tokens en modo plan). Empezar con
   **3 a 5 compañeros** y **5 o 6 tareas por compañero**.
7. Regla de oro: **cada compañero es dueño de archivos distintos**. Dos agentes editando el mismo archivo se pisan.
8. Los compañeros cargan CLAUDE.md, skills y MCP, pero **no** la conversación del líder: el mensaje de creación (spawn
   prompt) debe traer todo el contexto de la tarea.
9. Los roles reutilizables se definen como **subagentes** en `.claude/agents/*.md`; luego se pide «crea un compañero
   usando el tipo de agente X».
10. Los **hooks** `TeammateIdle`, `TaskCreated` y `TaskCompleted` sirven de control de calidad (p. ej. no dar una tarea
    por terminada si `npm test` falla).

---

## 1. ¿Equipo, subagentes, workflow o una sola sesión?

Antes de armar un equipo, comprobar si basta algo más liviano. La documentación lo recomienda explícitamente.

| | Una sesión | Subagentes | Equipo de agentes | Workflow dinámico | Mensajes entre sesiones |
| :- | :- | :- | :- | :- | :- |
| Qué es | Tú y Claude | Ayudantes que Claude lanza y que le devuelven un resultado | Líder + compañeros que se escriben y comparten tareas | Un script JS que Claude escribe y que lanza muchos subagentes | Tus propias sesiones se pasan mensajes |
| Quién decide el siguiente paso | Claude | Claude, turno a turno | El líder, turno a turno | El script | Tú / cada sesión |
| Comunicación | — | Solo devuelven el resultado al que los llamó | Directa entre compañeros (buzón) | Variables del script | Texto plano entre sesiones |
| Dónde viven los resultados intermedios | Contexto | Contexto del principal (resumido) | Lista de tareas compartida | Variables del script | Cada sesión |
| Escala típica | 1 | Pocas tareas por turno | Un puñado de pares de larga duración | Decenas a cientos de agentes | Las que abras |
| Costo | Bajo | Bajo-medio (vuelve un resumen) | Alto (cada compañero es una instancia) | Alto (muchos agentes) | Cada mensaje cuenta como un prompt |
| ¿En la app de escritorio? | Sí | Sí | **No, solo CLI** | Sí | Sí |
| Ideal para | Casi todo | Tareas enfocadas donde solo importa el resultado; aislar salidas largas (tests, logs) | Trabajo complejo que requiere discutir, desafiarse y coordinarse | Barridos grandes y repetibles (auditar 50 escenarios, migraciones) | Pasar un hallazgo de un hilo a otro |

**Regla práctica:**
- ¿Los trabajadores necesitan hablar entre sí o desafiarse? → **equipo**.
- ¿Solo necesito el resultado de cada uno? → **subagentes** (o **workflow** si son muchos o quiero repetirlo).
- ¿Pasos en orden, mismo archivo, muchas dependencias? → **una sola sesión**.

### Los casos fuertes de un equipo (según la documentación)
- **Investigación y revisión**: varios ángulos a la vez que luego se contrastan.
- **Módulos o funciones nuevas**: cada compañero es dueño de una pieza separada.
- **Depuración con hipótesis rivales**: cada uno prueba una teoría e intenta refutar las de los demás.
- **Cambios que cruzan capas**: interfaz, motor y tests, cada capa con su dueño.

---

## 2. Arquitectura

| Componente | Qué hace |
| :- | :- |
| **Líder (team lead)** | La sesión principal. Crea compañeros, reparte tareas y sintetiza. Es líder toda la sesión (no se transfiere). |
| **Compañeros (teammates)** | Instancias de Claude Code separadas; cada una trabaja sus tareas con su propio contexto. |
| **Lista de tareas** | Tareas compartidas con estados *pendiente*, *en curso*, *completada*, y dependencias (una tarea bloqueada no se toma sola). |
| **Buzón (mailbox)** | Mensajes entre agentes; se entregan solos. Para escribir a todos hay que mandar uno por destinatario. |

Archivos que crea Claude Code (no editarlos a mano):
- Configuración del equipo: `~/.claude/teams/{equipo}/config.json` (se borra al cerrar bien la sesión del líder).
  Contiene `members` con nombre, id y tipo de agente; el líder es `team-lead`. Los compañeros pueden leerlo para saber
  quién está.
- Buzones: `~/.claude/teams/{equipo}/inboxes/{agente}.json`.
- Tareas: `~/.claude/tasks/{equipo}/` (queda en disco; se limpia según `cleanupPeriodDays`).
- El nombre del equipo es `session-` + los primeros 8 caracteres del id de la sesión.

**No existe configuración de equipo a nivel de proyecto.** Un archivo como `.claude/teams/teams.json` en el repo no se
reconoce. Para roles reutilizables se usan **definiciones de subagente** (sección 6).

### Cómo se forma un equipo
Claude lanza un compañero cuando usa la herramienta Agent con un `name` mientras los equipos están activados (salvo que
sea un *fork* o pase `isolation`). No pide confirmación.

> Efecto secundario importante: con los equipos activados, **un subagente al que Claude le pone nombre se lanza como
> compañero**, aunque no hayas pedido un equipo. Si eso molesta, desactivar con
> `CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS=0` (se aplica sin reiniciar).

---

## 3. Activación y puesta en marcha (Windows, caso de Max)

### 3.1 Variables en `~/.claude/settings.json`
```json
{
  "env": {
    "CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS": "1",
    "CLAUDE_CODE_ENABLE_TODO_TOOLS": "1"
  }
}
```
- `CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS=1`: activa los equipos (ya hecho).
- `CLAUDE_CODE_ENABLE_TODO_TOOLS=1` (**recomendado**): las herramientas de tareas (`TaskCreate`, `TaskList`,
  `TaskUpdate`, `TaskGet`) vienen activadas por defecto solo en modelos antiguos (Opus 4.7, Sonnet 4.6, Haiku 4.5 y
  anteriores). En los modelos nuevos no aparecen, y **sin ellas no hay lista de tareas compartida**: los compañeros solo se
  coordinan por mensajes. Con esta variable vuelven en todos los modelos. (Fuente: tools-reference, «Task tool availability».)

### 3.2 Dónde ejecutarlo
- **La pestaña Code de la app de escritorio no tiene equipos de agentes** (la página de Desktop lo dice: «available in
  the CLI, not in Desktop»). En la app sí funcionan subagentes, workflows dinámicos y mensajes entre sesiones.
- Para un equipo: abrir **PowerShell o Windows Terminal**, ir a la carpeta del repo y ejecutar `claude`.
  ```powershell
  cd "C:\ruta\al\repo\garden-crawler"
  claude
  ```
- La sesión debe ser **interactiva**: con `claude -p` (o el Agent SDK) no se crean compañeros.

### 3.3 Modo de visualización
| Modo | Cómo se ve | Requisitos |
| :- | :- | :- |
| **in-process** (por defecto) | Todos dentro de tu terminal; panel de agentes bajo el cuadro de texto | Cualquier terminal (sirve en Windows) |
| **split panes** | Un panel por compañero | tmux o iTerm2. En Windows: Claude Code + tmux dentro de **WSL** |

Ajuste `teammateMode` en `settings.json`: `"in-process"` (defecto), `"auto"`, `"tmux"`, `"iterm2"`.
Para una sola sesión: `claude --teammate-mode auto` (bandera experimental, no sale en `--help`).
**Para Max en Windows: dejar in-process.**

### 3.4 Teclas (modo in-process)
| Tecla | Acción |
| :- | :- |
| ↑ / ↓ | Elegir compañero en el panel |
| Enter | Abrir su transcripción y escribirle directamente |
| Esc | Quitar la selección; viendo a un compañero, interrumpe su turno |
| `x` | Detener al compañero seleccionado |
| Ctrl+T | Mostrar/ocultar la lista de tareas |
| Shift+Tab | Cambiar el modo de permisos del compañero que estás viendo |

- Viendo a un compañero, el texto y las skills van a él; los comandos integrados van al líder. `/compact`, `/clear` y
  `/rewind` piden confirmación (afectan al líder); `/model` y `/fast` no se ejecutan desde esa vista.
- Las filas inactivas se ocultan 30 s después de que todo el panel queda inactivo (el compañero sigue vivo). Con más de 3
  inactivos se agrupan en una fila «N idle agents» (Enter la expande).

---

## 4. Ciclo de vida de un equipo

1. **Pedir el equipo** con roles, nombres, modelo y archivos de cada uno (plantillas en la sección 10).
2. **El líder crea las tareas** y lanza a los compañeros. Si no divide lo suficiente, pedirle que parta el trabajo en
   piezas más chicas.
3. **Reparto**: el líder asigna («dale la tarea X a `revisor`») o cada compañero **toma solo** la siguiente tarea libre y
   no bloqueada al terminar la suya. La toma usa bloqueo de archivo, así que no hay dos dueños de la misma tarea.
4. **Dependencias**: al completar una tarea, las que dependían de ella se desbloquean solas.
5. **Comunicación**: los compañeros se escriben por nombre; cuando uno termina y queda inactivo, avisa al líder con su
   respuesta final (o con el error, si su turno terminó en un error de la API).
6. **Supervisar y corregir**: entrar a la transcripción de un compañero, darle más instrucciones o redirigirlo.
7. **Cierre**: «Pídele al compañero `investigador` que se apague». Puede aceptar o rechazar explicando por qué. El apagado
   puede tardar (termina su llamada en curso).
8. **Síntesis**: el líder junta los resultados. Si empieza a hacer el trabajo él mismo, decirle:
   «Espera a que tus compañeros terminen sus tareas antes de seguir».

### Planificar antes de implementar
- Iniciar el líder con `claude --permission-mode plan` y pedir el compañero: trabaja en modo plan hasta que su plan esté
  listo. Su pedido de aprobación se **aprueba automáticamente** si no cambiaste su modo desde que se creó; luego
  implementa con el modo del líder (o Manual si el líder está en plan).
- Si pones tú a un compañero en modo plan con Shift+Tab, **el líder** revisa ese plan (lo aprueba o lo devuelve).

---

## 5. Modelos, permisos y contexto

### 5.1 Qué modelo usa cada compañero (el primero que aplique)
1. El modelo que nombra tu pedido para ese compañero («usa Sonnet para cada compañero»).
2. El `model` de la definición de subagente usada (`inherit` = el del líder).
3. `CLAUDE_CODE_SUBAGENT_MODEL`, si no es `inherit`.
4. El modelo actual del líder.

- `CLAUDE_CODE_SUBAGENT_MODEL_FORCE=1` ignora los puntos 1 y 2 (v2.1.257+).
- `teammateDefaultModel` **ya no existe** (eliminado en v2.1.234).
- El modelo y el modo rápido de un compañero quedan fijos al crearlo.
- El esfuerzo (effort) se hereda del líder si usa el mismo modelo.
- Recomendación oficial de costo: **Sonnet para los compañeros**; el líder puede ir con Opus.

### 5.2 Permisos
- No se puede fijar un modo de permisos distinto por compañero al crearlo: **empiezan con el del líder** (incluido
  `bypassPermissions`). Si el líder está en `dontAsk`, empiezan en Manual.
- En modo in-process, si el líder está en `acceptEdits`, `auto` o `bypassPermissions`, el compañero usa ese modo aunque
  su barra diga Manual.
- Los pedidos de permiso de los compañeros **aparecen en la sesión del líder**: hay que aprobarlos ahí.
  Para no ahogarse en preguntas, **preaprobar** lo habitual en `permissions.allow` antes de lanzar el equipo, por ejemplo:
  ```json
  { "permissions": { "allow": ["Bash(npm test*)", "Bash(npx vitest*)", "Bash(git status*)", "Bash(git diff*)"] } }
  ```
- Un mensaje de otro agente **nunca** cuenta como tu aprobación ni responde un pedido de permiso. En modo auto, el
  clasificador revisa los `SendMessage` y trata como no confiable un «ya lo aprobó el usuario» que venga de otro agente.

### 5.3 Contexto
- Cada compañero carga lo mismo que una sesión normal: **CLAUDE.md, servidores MCP y skills**.
- Recibe el **mensaje de creación** del líder. **No** recibe la conversación del líder.
- Todo lo que pongas en el mensaje de creación ocupa contexto desde el inicio: preciso, sin relleno.
- Ponles **nombres predecibles** en el pedido para poder referirte a ellos después.

---

## 6. Roles reutilizables: definiciones de subagente

Un rol (p. ej. `revisor-reglas`) se define una vez como subagente y sirve tanto como subagente como compañero de equipo:
«Crea un compañero usando el tipo de agente revisor-reglas para revisar el escenario 6».

### 6.1 Dónde se guardan (prioridad de mayor a menor si chocan nombres)
1. Configuración administrada (organización)
2. Bandera `--agents` (solo esa sesión)
3. `.claude/agents/` del proyecto ← **la que usaremos (va en git)**
4. `~/.claude/agents/` del usuario
5. Carpeta `agents/` de un plugin

La identidad la da el campo `name`, no el nombre del archivo. Las carpetas se recorren de forma recursiva.

### 6.2 Formato
```markdown
---
name: revisor-reglas
description: Revisa que el motor y el contenido de Bugs Dungeon cumplan el manual. Úsalo de forma proactiva tras cambios en src/bd/engine.ts o content/bd/.
tools: Read, Grep, Glob, Bash
model: sonnet
---

Eres el revisor de reglas de Bugs Dungeon. (Instrucciones detalladas aquí: qué revisar, formato del informe…)
```
Campos (solo `name` y `description` son obligatorios; nombres sensibles a mayúsculas; los desconocidos se ignoran):
`tools`, `disallowedTools`, `model` (`sonnet`, `opus`, `haiku`, `fable`, id completo o `inherit`), `permissionMode`,
`maxTurns`, `autoCompactWindow`, `skills`, `mcpServers`, `hooks`, `memory` (`user`/`project`/`local`), `background`,
`omitClaudeMd`, `effort`, `isolation` (`worktree`), `color`, `initialPrompt`.

### 6.3 Qué partes se aplican cuando el rol se usa como **compañero**
| Parte | ¿Se aplica? |
| :- | :- |
| `tools` | Sí, limita sus herramientas (in-process: además se le agregan `SendMessage` y las de tareas) |
| `model` | Sí, si tu pedido no nombra otro |
| `disallowedTools` | Sí en in-process (`SendMessage` y tareas no se pueden quitar) |
| `effort`, `autoCompactWindow` | Sí en in-process |
| Cuerpo (instrucciones) | In-process: se **agrega** al prompt de sistema. Split panes: lo **reemplaza** |
| `skills` | **No**. El compañero carga las skills del proyecto y del usuario |
| `mcpServers` | Solo en split panes; in-process usa los del proyecto/usuario |

- Si un compañero in-process se detuvo y el líder le escribe, vuelve en la misma sesión con su conversación guardada.
  Para reaplicar una definición de `.claude/agents/` del proyecto, la carpeta debe estar marcada como **confiable**.

### 6.4 Memoria persistente de un rol
`memory: project` guarda notas en `.claude/agent-memory/<nombre>/` (se cargan las primeras 200 líneas o 25 KB de su
`MEMORY.md`). Útil para que el revisor recuerde criterios ya confirmados por Max entre sesiones.

---

## 7. Hooks como control de calidad

Tres eventos propios de equipos (sin `matcher`: se disparan siempre):

| Evento | Cuándo | Salida con código 2 (o `{"decision":"block","reason":"…"}` con código 0) |
| :- | :- | :- |
| `TeammateIdle` | Un compañero va a quedar inactivo | Sigue trabajando con tu mensaje como indicación |
| `TaskCreated` | Se va a crear una tarea | Se cancela la creación y el mensaje vuelve a Claude |
| `TaskCompleted` | Se va a marcar una tarea como completada | La tarea sigue abierta |

`continue: false` en `TeammateIdle` deja al compañero inactivo. También existen `SubagentStart` / `SubagentStop`
(con `matcher` por tipo de agente).

Ejemplo para este proyecto (en `.claude/settings.json`): no dejar cerrar una tarea con la suite en rojo.
```json
{
  "hooks": {
    "TaskCompleted": [
      {
        "hooks": [
          {
            "type": "command",
            "command": "npm test --silent >/dev/null 2>&1 || { echo 'npm test falla: arregla antes de cerrar la tarea' >&2; exit 2; }",
            "timeout": 300
          }
        ]
      }
    ]
  }
}
```
> En Windows los hooks de tipo `command` corren con Git Bash si está instalado (la sintaxis de arriba es de bash). Probar
> el hook con `/hooks` antes de confiar en él. Ojo: si varios compañeros cierran tareas a la vez, la suite corre varias
> veces; si molesta, usar el hook solo en tareas de código o en `TeammateIdle`.

---

## 8. Costos y tamaño

- El consumo crece **de forma lineal con el número de compañeros** y con cuánto trabaja cada uno.
- En modo plan, un equipo usa aproximadamente **7 veces** más tokens que una sesión normal.
- La caché de un compañero in-process dura 5 min por defecto; `subagentPromptCacheTtl: "1h"` la alarga (la escritura de
  1 h se cobra más cara).
- Recomendaciones oficiales:
  - **Sonnet para los compañeros**.
  - **3 a 5 compañeros** para empezar. Con 15 tareas independientes, 3 compañeros es buen punto de partida.
    «Tres compañeros enfocados suelen rendir más que cinco dispersos».
  - **5 o 6 tareas por compañero**, cada una autocontenida y con un entregable claro (un archivo, una revisión, un test).
    - Muy chicas: la coordinación cuesta más que el beneficio.
    - Muy grandes: trabajan mucho sin revisión y se desperdicia esfuerzo.
  - Mensajes de creación enfocados.
  - Para tareas rutinarias, una sola sesión sale más barata.
- Ver consumo con `/usage` (incluye reparto por subagentes).

---

## 9. Buenas prácticas (oficiales + del proyecto)

1. **Dar contexto suficiente** en el mensaje de creación: qué archivos, qué reglas, qué entregar y en qué formato.
2. **Un dueño por archivo**. Repartir por archivos o carpetas, nunca dos compañeros en el mismo archivo.
3. **Empezar por investigación y revisión** (sin escribir código) antes de usar equipos para implementar en paralelo.
4. **Supervisar y dirigir**: no dejar el equipo solo mucho rato; revisar, redirigir, sintetizar a medida que llegan resultados.
5. **Esperar a los compañeros**: si el líder se pone a implementar, pedirle que espere.
6. **Pedir debate** cuando hay incertidumbre: «que intenten refutar las teorías de los demás». Evita el anclaje en la
   primera explicación plausible.
7. **Preaprobar permisos** comunes antes de lanzar.
8. **Nombrar a los compañeros** en el pedido.
9. **Definir «terminado»** de cada tarea (p. ej. «test nuevo en verde y `npm test` completo en verde»).
10. **Verificar el estado de las tareas**: a veces un compañero no marca la suya como completada y bloquea a las
    dependientes; revisar si el trabajo está hecho y actualizarla o pedir al líder que le dé un empujón.

---

## 10. Plantillas de pedidos (copiar y adaptar)

**Investigación / revisión con ángulos distintos**
```text
Crea un equipo de 3 compañeros con Sonnet para revisar el escenario 6 recién transcrito.
- "mapa": compara content/bd/escenarios/06-*.json con la foto (casillas, obstáculos, inicio, enemigos y números de cubo).
- "reglas": revisa recompensas, objetivo y reglas especiales contra el manual.
- "abogado": busca contradicciones entre lo que dicen los otros dos e intenta refutarlas.
Nadie edita archivos: cada uno entrega un informe con hallazgos y nivel de certeza. Al final, sintetiza una lista única.
```

**Hipótesis rivales (depuración)**
```text
En la partida al azar del escenario 3 el héroe a veces queda sin cartas antes de tiempo.
Crea 4 compañeros, cada uno con una hipótesis distinta (descanso corto, pérdida al negar daño, cartas de nivel 2,
objetos). Que se escriban entre ellos para intentar refutar las teorías de los demás, como un debate científico.
Ninguno cambia código hasta que haya consenso; luego uno solo propone el arreglo con su test.
```

**Implementación en paralelo con dueños de archivos**
```text
Crea 3 compañeros con Sonnet:
- "motor": solo edita src/bd/engine.ts y src/bd/engine.test.ts.
- "contenido": solo edita content/bd/ y src/bd/content.test.ts.
- "pantalla": solo edita src/bd/ui.ts y bd.css.
Divide el trabajo en 5–6 tareas por compañero con dependencias claras (la pantalla depende del motor).
Una tarea está terminada solo con `npm test` en verde. Espera a que terminen antes de integrar.
```

**Usar un rol definido**
```text
Crea un compañero usando el tipo de agente revisor-reglas, llamado "revisor", para auditar los cambios de hoy en src/bd/.
```

---

## 11. Problemas frecuentes

| Síntoma | Qué hacer |
| :- | :- |
| No aparecen compañeros | Mirar el panel bajo el cuadro de texto (↑/↓). Una fila oculta por inactividad vuelve al escribirle por nombre. Comprobar que la tarea justificaba un equipo. ¿Estás en la app de escritorio? Los equipos son solo CLI. |
| Claude lanzó subagentes en vez de equipo | El panel muestra ambos. Pedirlo de nuevo diciendo explícitamente «un equipo de agentes». |
| Claude crea compañeros cuando querías subagentes | Desactivar con `CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS=0`. |
| No hay lista de tareas | Falta `CLAUDE_CODE_ENABLE_TODO_TOOLS=1` en modelos nuevos (sección 3.1). |
| Demasiadas preguntas de permisos | Preaprobar en `permissions.allow` antes de lanzar. |
| Un compañero se detiene tras un error | Abrir su transcripción y darle instrucciones, o crear un reemplazo. Un mensaje despierta a uno que espera reintentar. |
| El líder da todo por terminado antes de tiempo | Decirle que siga. |
| Tarea «atascada» | Ver si el trabajo está hecho y marcarla, o pedir al líder que empuje al compañero. |
| Sesiones tmux huérfanas (solo split panes) | `tmux -L claude-swarm-<pid> kill-session -t claude-swarm` tras comprobar que el líder salió. |

---

## 12. Limitaciones actuales (experimental)

- **Salir y reanudar** la sesión deja detenidos a los compañeros in-process: pedir al líder que cree nuevos.
- **El estado de las tareas puede atrasarse** (ver sección 11).
- **El apagado puede ser lento.**
- **Un equipo por sesión**; no se comparten equipos entre sesiones.
- **Sin equipos anidados**: un compañero no puede crear compañeros. Solo el líder gestiona el equipo.
- **Sin subagentes en segundo plano** desde compañeros in-process (los suyos corren en primer plano; `background: true`
  da error).
- **El líder es fijo**: no se transfiere el liderazgo.
- **Sin modo de permisos por compañero** al crearlo.
- **Split panes** solo con tmux o iTerm2 (en Windows, vía WSL).
- **No funciona en la pestaña Code de la app de escritorio** ni en modo `-p`.

---

## 13. Aplicación a Bugs Dungeon

### 13.1 Reglas del proyecto que todo agente debe respetar
Van en el mensaje de creación o en el cuerpo de cada definición de agente (además de CLAUDE.md, que se carga solo):
- **Modo equivalencia**: mismos efectos del juego de referencia, pero nombres, textos, arte e íconos **propios**. Nunca
  copiar textos literales, nombres, logos ni arte de la marca.
- Si un dato de una foto **no se lee bien**, va al campo `dudas` del JSON y se pregunta a Max. **No se inventa.**
- «Siempre seguir las reglas del manual»; ante contradicción entre manual y carta, **manda la carta**.
- Toda regla nueva del motor lleva test; `npm test` en verde antes de cerrar.
- Español neutro en interfaz y commits.
- Se sube **solo a la rama `bugs-dungeon`**; a `main` únicamente cuando Max dice «publica». Mostrar GIF o capturas.
- Lo ideal: **solo el líder hace commit y push**, al final, después de integrar y correr la suite.

### 13.2 Mapa de dueños de archivos (para repartir sin choques)
| Zona | Archivos | Comentario |
| :- | :- | :- |
| Motor | `src/bd/engine.ts`, `src/bd/engine.test.ts`, `src/bd/items.test.ts` | Un solo dueño a la vez: es un archivo grande y central |
| Contenido | `content/bd/escenarios/NN-*.json`, `enemigos/*.json`, `objetos/*.json`, `heroes/*.json`, `modificadores.json` | Se puede repartir **un escenario por compañero** |
| Validación de contenido | `src/bd/content.test.ts`, `src/bd/maps.ts`, `src/bd/types.ts` | Dueño único; cambios de formato aquí afectan a todos |
| Pantalla | `src/bd/ui.ts`, `bd.css`, `bugs-dungeon/index.html` | Un dueño |
| Arte | `gen/*.py`, `public/bd/` | Un dueño; necesita el material del PC de Max |
| Documentación | `CLAUDE.md`, `docs/` | Solo el líder |

### 13.3 Equipos candidatos

**A. Transcripción de escenarios desde fotos** (encaja muy bien: tareas independientes por escenario)
- Líder: reparte los escenarios, integra y corre la suite.
- `transcriptor-N` (2–3, Sonnet): cada uno dueño de **un** `content/bd/escenarios/NN-*.json` (+ enemigos/objetos nuevos
  con nombre de archivo propio). Lee la foto, escribe el JSON con el formato de CLAUDE.md, marca `dudas`.
- `verificador` (Sonnet, sin edición): revisa cada JSON contra su foto y contra las reglas del formato (un solo `H`, todo
  número/letra definido, casillas alcanzables) y le escribe directamente al transcriptor lo que encuentre.
- Hook `TaskCompleted` con `npm test` (sección 7).
- Alternativa más barata si no hace falta discusión: **workflow** («usa un workflow para transcribir los escenarios 6 a
  10, uno por agente, y verificar cada uno de forma adversarial»), que además corre en la app de escritorio.

**B. Revisión de reglas** (empezar por aquí: sin escribir código)
- `motor` revisa `src/bd/engine.ts` contra el manual; `contenido` revisa los JSON; `reglamento` contrasta con las
  precisiones del reglamento oficial en CLAUDE.md; `abogado` intenta refutar los hallazgos. Entregan un informe; nadie edita.

**C. Bot de equilibrio** (pendiente en CLAUDE.md)
- Fase 1 (equipo de investigación): un compañero diseña el simulador (dónde vive, cómo usa `createGame`), otro define las
  métricas (tasa de victoria por escenario, dificultad y héroe; rondas; cartas perdidas), otro propone las estrategias del
  bot (al azar, codiciosa, conservadora). Debaten y el líder escribe un plan.
- Fase 2 (implementación): `simulador` (archivo nuevo, p. ej. `src/bd/balance.ts`), `estrategias` (`src/bd/bots/`),
  `informe` (script que corre N partidas y resume). El motor no se toca salvo por el líder.

### 13.4 Definiciones de agentes sugeridas (para crear en `.claude/agents/` cuando Max lo pida)
- `transcriptor-escenarios`: tools `Read, Write, Edit, Glob, Grep`; model `sonnet`; instrucciones = formato de mapas,
  modo equivalencia, campo `dudas`, «no inventar».
- `revisor-reglas`: tools `Read, Grep, Glob, Bash`; model `sonnet`; `memory: project` para recordar criterios
  confirmados por Max; entrega informe con archivo:línea y certeza.
- `bot-equilibrio`: tools completas; model `sonnet`; dueño de `src/bd/balance.ts` y `src/bd/bots/`.

### 13.5 Lista de verificación antes de lanzar un equipo
- [ ] ¿De verdad necesitan hablar entre sí? Si no, subagentes o workflow.
- [ ] ¿Estoy en la **terminal** (no en la pestaña Code) y en la carpeta del repo, rama `bugs-dungeon`?
- [ ] `CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS=1` y `CLAUDE_CODE_ENABLE_TODO_TOOLS=1`.
- [ ] Permisos comunes preaprobados.
- [ ] 3–5 compañeros, con **nombre**, **modelo** (Sonnet) y **archivos propios** cada uno.
- [ ] Definición de «terminado» por tarea (tests en verde).
- [ ] Reglas del proyecto (13.1) en el mensaje de creación.
- [ ] Quién hace commit (el líder) y a qué rama (`bugs-dungeon`).

---

## 14. Fuentes (leídas el 16-dic-2026)

- Equipos de agentes: https://code.claude.com/docs/en/agent-teams
- Subagentes: https://code.claude.com/docs/en/sub-agents
- Hooks: https://code.claude.com/docs/en/hooks
- Costos (sección «Agent team token costs»): https://code.claude.com/docs/en/costs
- Disponibilidad de herramientas de tareas: https://code.claude.com/docs/en/tools-reference#task-tool-availability
- Ajuste `teammateMode`: https://code.claude.com/docs/en/settings-reference#teammatemode
- App de escritorio (equipos solo en CLI): https://code.claude.com/docs/en/desktop
- Workflows dinámicos: https://code.claude.com/docs/en/workflows
- Mensajes entre sesiones: https://code.claude.com/docs/en/cross-session-messaging
- Índice completo de la documentación: https://code.claude.com/docs/llms.txt

> Mantener esta guía viva: cuando un equipo real funcione bien o mal en este proyecto, anotar aquí qué se aprendió
> (sección 13) para mejorar el siguiente.
