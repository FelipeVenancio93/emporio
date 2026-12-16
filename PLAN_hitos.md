# Emporio — plan técnico por hitos

**Versión 1 · 2026-12-16 · Estado: aprobado por Felipe el 2026-12-16. Hito 1 cerrado.**
Responde al `GDD_emporio.md` v1.0. Si hay contradicción, manda el GDD.

---

## 1. Con qué se construye

Versiones verificadas el 2026-12-16 con `node -v` y `npm view` en esta PC.

| Pieza | Herramienta | Versión | Para qué |
|---|---|---|---|
| Entorno | Node | 26.14.0 (instalado) | Correr herramientas, pruebas y simulaciones |
| Lenguaje | TypeScript | 7.0.2 | Todo el código, con tipos estrictos |
| Armado | Vite | 8.4.4 | Servidor de desarrollo y build final |
| Pruebas | Vitest | 5.1.2 | Pruebas del núcleo de reglas |
| Interfaz | Preact + Signals | 11.3.0 / 2.12.0 | Paneles, barras y fichas. Liviano para celular |
| Mapa | SVG propio + d3-delaunay | 6.0.6 | Provincias irregulares generadas con semilla |
| Instalable | vite-plugin-pwa | 2.0.0 | Que se pueda "instalar" en el celular y abrir sin conexión (Hito 7) |

### Dos decisiones técnicas que tomo y por qué

**El mapa se dibuja en SVG, no en un motor gráfico.** El estilo "fresco egeo" son formas planas de color: es exactamente lo que el SVG hace bien. Se ve nítido con cualquier zoom, cada provincia es tocable sin cálculos extra y los agentes pueden inspeccionarlo y probarlo solos. El GDD decía "motor de dibujo 2D acelerado"; lo corrijo a esto. **Resguardo:** en el Hito 2 se mide la fluidez en tu celular. Si no alcanza, la capa del mapa se pasa a PixiJS (8.23.0, ya verificada); como las reglas están separadas de la pantalla, el cambio queda acotado al mapa.

**El núcleo de reglas no depende de nada.** Es TypeScript puro, sin librerías, sin pantalla y con azar por semilla. Es lo que permite simular miles de partidas, reproducir cualquier partida y sumar online después.

**Lo que no se instala:** otro navegador automatizado. Para capturas y pruebas en pantalla se usa el navegador de la app y el Puppeteer compartido de `Claude\_compartido\render\`.

---

## 2. Estructura del proyecto

```
emporio\
├── GDD_emporio.md        diseño (manda)
├── PLAN_hitos.md         este plan
├── CHANGELOG.md          qué cambió en cada hito
├── REGISTRO.md           decisiones, pendientes y aprendizajes
├── src\
│   ├── nucleo\           reglas puras: estado, ronda, mercado, rutas, prestigio
│   ├── mapa\             generación del mapa con semilla
│   ├── ia\               rivales y personalidades
│   ├── sim\              simulador sin pantalla y reportes de balance
│   ├── ui\               pantalla: mapa SVG, paneles, fichas
│   └── datos\            números del juego en un solo lugar (costos, precios, puntos)
├── pruebas\              pruebas del núcleo
└── salida\               reportes de simulación (fuera de git)
```

Regla de oro: `nucleo`, `mapa`, `ia` y `sim` **nunca** importan nada de `ui`. Todos los números del GDD viven en `datos\`, así el balance se ajusta sin tocar reglas.

---

## 3. El equipo

Fable orquesta. Todo agente corre con un modelo inferior, según tu pedido.

| Rol | Modelo | Qué hace |
|---|---|---|
| Productor y director de diseño | Fable (yo) | Plan, diseño de sistemas, dirección de arte, revisión final, trato con vos |
| Programador de núcleo | Opus | Reglas, mercado, rutas, prestigio |
| Programador de IA y simulación | Opus | Rivales, personalidades, simulador |
| Programador de interfaz | Opus | Mapa, paneles, animaciones |
| Playtester crítico | Opus | Juega en el navegador a ancho de celular y reporta lo que molesta |
| Pruebas y tareas de apoyo | Sonnet | Pruebas, refactors, documentación |
| Tareas mecánicas | Haiku | Correr simulaciones, tabular resultados, changelog |

Reglas del equipo:
- Dos agentes nunca tocan el mismo archivo a la vez.
- Antes de implementar un sistema, otro agente critica el planteo.
- Ningún cambio estructural ni decisión creativa nueva sin tu aprobación. Las creativas, de a una y con opciones.
- Balance solo con números medidos. Nunca se inventa un resultado.

---

## 4. Los hitos

Cada hito cierra igual: build que corre, evidencia de pruebas, lista de bugs conocidos, `CHANGELOG.md`, tag de git y tu aprobación. Entre un cierre y el siguiente trabajo sin consultarte archivo por archivo.

### Hito 1 — La economía funciona (sin pantalla)
**Qué se construye:** base del proyecto; mapa como red de regiones con terreno y calidad; población y alimentación; producción; clima y pronóstico; depósito con tope; mercado de precios con cupo y diferencial; ciudades y edificios de la Era I; prestigio del Constructor; un rival de IA mínimo; simulador sin pantalla.
**Se cierra cuando:**
- 1.000 partidas IA contra IA terminan sin errores.
- La misma semilla da exactamente la misma partida.
- Hay un primer reporte medido: rondas por partida, evolución de precios, bienes que sobran y que faltan.
**Lo que vos ves:** el reporte, con gráficos de precios. Todavía no se juega.

### Hito 2 — Se juega en el celular
**Qué se construye:** mapa SVG generado con provincias irregulares, costas e islas; zoom y desplazamiento con el dedo; pantalla principal según el GDD; paneles Mapa, Mercado e Imperio; fichas de ciudad y región; asignar pobladores; construir; terminar ronda; tarjeta de resumen.
**Se cierra cuando:**
- Una partida corta de la economía básica se juega de punta a punta en vertical.
- **Prueba de legibilidad:** definimos con vos cuántas regiones entran sin que cueste tocarlas.
- **Fluidez medida** en tu celular al mover y hacer zoom. Meta: 60 cuadros por segundo. Si no llega, el mapa pasa a PixiJS.
**Lo que vos ves:** el juego en tu celular. Es el primer punto donde sabemos si se siente bien.
**Decisión tuya en este hito:** dónde alojarlo para que lo abras desde el celular (te lo planteo con opciones cuando lleguemos).

### Hito 3 — Comercio completo
**Qué se construye:** tratos directos con la IA (ofertas, contraofertas); confianza; rutas marítimas y terrestres con naves y caravanas en el mapa; emporios neutrales; Eras II y III; talleres y los tres elaborados; avances; panel de Tratos; prestigio del Mercader.
**Se cierra cuando:** en las simulaciones los tratos directos se usan y convienen más que el mercado, y las rutas rinden según lo complementarias que son las puntas. Ambas cosas, medidas.

### Hito 4 — Presión, finanzas y final
**Qué se construye:** piratas y bandidos contratables; mercenarios (escoltar, bloquear, pacificar); crédito del templo; títulos que se roban; objetivos secretos; las cuatro vías completas; final de partida y pantalla de resultado.
**Se cierra cuando:** una partida completa del GDD se juega de principio a fin, en el celular y en simulación.

### Hito 5 — Rivales y balance
**Qué se construye:** las cuatro personalidades de IA; tres dificultades; simulación masiva; ajuste de los números del GDD.
**Se cierra cuando**, con datos medidos:
- La partida dura en rondas lo que pide el GDD.
- Ninguna vía gana demasiado ni queda inútil.
- Ninguna posición inicial tiene ventaja clara.
- El freno al líder se usa y achica la brecha sin anular al que juega bien.
- Los valores iniciales del GDD se reemplazan por los medidos, con el reporte adjunto.
Los umbrales exactos de "demasiado" los fijamos al empezar el hito, a la vista del primer reporte.

### Hito 6 — Arte y sonido
**Qué se construye:** tipografía, íconos de silueta, emblemas de los cuatro imperios, grecas, vida en el mapa (naves, olas, humo), animación de cierre de ronda, sonido y música.
**Cómo:** te muestro propuestas a la vista y decidís de a una. La dirección de arte la llevo yo; la ejecución, los agentes.
**Se cierra cuando:** aprobás el aspecto final y el contraste de texto pasa la verificación en pantalla.

### Hito 7 — Primera partida guiada y publicación
**Qué se construye:** primera partida guiada; guardado automático; menú y ajustes; versión instalable en el celular; adaptación a PC; verificación de los nombres de época contra fuentes; pulido.
**Se cierra cuando:** alguien que no conoce el juego termina la primera partida sin ayuda externa, y vos aprobás publicar.
**Publicación:** itch.io, solo con tu OK explícito y avisándote antes qué se sube.

---

## 5. Riesgos y cómo se cubren

| Riesgo | Cuándo se sabe | Qué se hace |
|---|---|---|
| El mapa no se lee en un celular | Hito 2 | Se baja la cantidad de regiones |
| El SVG no es fluido | Hito 2 | El mapa pasa a PixiJS |
| Comerciar con la IA es aburrido | Hito 3 | Se refuerza el mercado y se simplifican los tratos |
| La partida dura más de 45 minutos | Hitos 2 y 5 | Se bajan rondas o la meta de prestigio |
| Una vía domina | Hito 5 | Se ajustan puntos y costos con datos |
| El juego crece a lo ancho | Siempre | Nada entra si no está en el GDD |

---

## 6. Git

- Un commit por paso con sentido, en ramas por hito. Tag al cerrar cada hito (`hito-1`, `hito-2`…).
- Sin repositorio remoto por ahora. Antes de cualquier `push` te digo qué archivos suben. Nunca `git add -A` a ciegas, nunca `--force`.
- `salida\`, `node_modules\`, `dist\` y `.env*` quedan fuera de git.
