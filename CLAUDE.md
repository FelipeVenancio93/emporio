# Emporio

Juego de estrategia y construcción por turnos simultáneos, ambientado en el Mediterráneo antiguo y centrado en comercio y desarrollo de imperios. Web, celular primero, en vertical.

**El `GDD_emporio.md` prevalece sobre todo lo demás.** Una vez aprobado por Felipe, no se abren preguntas creativas nuevas sin su autorización.

## Estado
- 2026-12-16: GDD v1.0 aprobado por Felipe (decisiones D1 a D25). Plan técnico en `PLAN_hitos.md`, aprobado.
- 2026-12-16: Hito 1 cerrado (economía sin pantalla, simulador, reporte), tag `hito-1`. Felipe aprobó siete reglas nuevas: GDD v1.1, decisiones D26 a D32. Sigue el Hito 2 (se juega en el celular).
- 2026-12-19: Hito 2 construido y publicado para prueba en https://felipevenancio93.github.io/emporio/ (repo público `FelipeVenancio93/emporio`, Pages desde la rama `gh-pages`, que lleva solo el build). Falta la prueba en el celular de Felipe para cerrarlo.

## Publicar
- `npx vite build`, copiar `dist\` a la rama `gh-pages` (más `.nojekyll`) con un worktree aparte, commit y push. Antes de cada push, decirle a Felipe qué archivos suben. Nunca `--force`.

## Comandos
- `npx tsc --noEmit` · verificar tipos
- `npx vitest run` · pruebas
- `npm run sim` · simular las siete tandas (unos 30 segundos) → `salida\sim_hito1.json`
- `npm run reporte` · armar `salida\reporte_hito1.html` desde esos datos
- `node src/mapa/dibujar_debug.ts <semilla>` · dibujar un mapa en `salida\`

## Reglas de este proyecto
- **Modelos:** Fable orquesta. Todo agente o subagente corre con un modelo inferior: Opus para trabajo con criterio, y modelos más chicos (Sonnet o Haiku) para tareas mecánicas. Pedido explícito de Felipe del 2026-12-16.
- **Plataforma:** web en TypeScript, no Godot. Felipe pidió elegir lo mejor disponible sin basarse en lo que usó antes. El fundamento está en la sección 17 del GDD.
- **Celular primero, vertical:** toda pantalla se diseña y se prueba primero a ancho de celular.
- **Decisiones creativas:** se le preguntan a Felipe de a una, con 2 o 3 opciones y una recomendación.
- **Balance:** con partidas simuladas y números medidos. Nunca inventar resultados.
- El núcleo de reglas va separado de la pantalla y es determinista (azar con semilla). `nucleo`, `mapa`, `ia` y `sim` nunca importan de `ui`.
- No instalar otro navegador automatizado: usar el navegador de la app o el Puppeteer de `Claude\_compartido\render\`.
- Juego independiente: no copiar código ni assets de otros juegos de `4-Juegos\`.

## Forma de trabajo
1. Cerrar dinámica (GDD) → cerrar estética y UX → plan técnico por hitos → aprobación de Felipe.
2. Después, desarrollo autónomo por hitos grandes.
3. Cierre de cada hito: build, evidencia de pruebas, lista de bugs, `CHANGELOG.md`, tag de git y aprobación.
