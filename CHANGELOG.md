# Emporio — changelog

## Hito 1 — La economía funciona (sin pantalla) · 2026-12-16

Estado: cerrado. Felipe aprobó las siete reglas el 2026-12-16; están en el GDD v1.1 (D26 a D32). Tag `hito-1`.

### Qué hay
- **Base del proyecto:** TypeScript estricto, Vite, Vitest; Node ejecuta el código directo.
- **Contrato del núcleo:** tipos, especificación paso a paso de la ronda y todos los números del juego dentro del estado de la partida.
- **Núcleo de reglas:** población y alimentación, producción, clima con pronóstico, depósito con tope, mercado de precios con cupo y diferencial, ciudades, edificios de la Era I (almacén y mercado), mejora a Ciudad, fundación de colonias, prestigio por Ciudades, final de partida.
- **Generador de mapas con semilla:** mar interior con islas, provincias irregulares, bienes agrupados por zonas, cuatro inicios costeros con territorios parejos y separados.
- **Rivales:** una IA básica y una variante que no comercia (control).
- **Simulador sin pantalla** con siete tandas comparables y reporte HTML generado desde los datos.

### Evidencia (corrida reproducida por el orquestador)
- Tipos sin errores; 96 pruebas automáticas pasan.
- 6.300 partidas IA contra IA sin errores.
- Determinismo: 140 de 140 repeticiones idénticas.
- 0 violaciones de invariantes en 149.161 rondas.
- Velocidad medida: unas 235 partidas por segundo; un mapa, unos 2 milisegundos.
- Datos: `salida\sim_hito1.json`. Reporte: `salida\reporte_hito1.html`. Se regeneran con `npm run sim` y `npm run reporte`.

### Reglas que cambian o completan el GDD (aprobadas, D26 a D32)
1. El grano rinde el doble que los demás bienes.
2. Todos los imperios arrancan con una suma de calidad de grano entre 2 y 4.
3. Fundar cuesta un colono de una ciudad con 3 o más pobladores.
4. El precio de ejecución incluye la mitad del movimiento de precios de la ronda.
5. Escala de moneda ×10.
6. Alcance para fundar: 2 regiones por tierra, o por mar entre costas cercanas con recargo.
7. De los rivales se ve moneda, prestigio, ciudades y edificios; no el depósito ni las tareas.

### Problemas conocidos
- Arrancar con poco grano (suma 2) da 16,1% de victorias contra 32,3% con suma 4. Mejoró mucho, no está parejo.
- El 20,8% de los imperios nunca funda: con 44 regiones no hay tierra para todos.
- El 23% de las colonias nace con una sola región para trabajar; ahí se concentra el 84% de los pobladores sin tarea.
- La carrera por la tierra no desapareció: pasó de la ronda 1 a las rondas 4 y 5.
- Cobre y lino no tienen uso todavía; la moneda se acumula. Esperable hasta el Hito 3.
- Nadie llega a la meta de 10 de prestigio (el ganador promedia 3,52). Esperable hasta el Hito 4.
- El generador de mapas es determinista dentro de un mismo motor de JavaScript; falta verificar que dé el mismo mapa en el navegador del celular.
- Los rivales juegan todos con la misma receta (primero Ciudad, después colonos); los números de fundación dependen de eso.

### Fuera de este hito
Pantalla, tratos, rutas, elaborados, eras II y III, piratas, mercenarios, crédito, objetivos secretos.

## Hito 2 — Se juega en el celular · en prueba desde el 2026-12-16

Estado: construido y probado en la PC a tamaño de celular. Falta la prueba en el celular de Felipe (fluidez, gestos con los dedos y cantidad de regiones), que es lo que cierra el hito.

### Qué hay
- **Pantalla de juego en vertical:** barra de tiempo con clima y pronóstico, carrera de prestigio, mapa, depósito con lo que va a quedar al cierre, terminar ronda y las secciones Mapa, Mercado e Imperio.
- **Mapa en SVG** con costas de aspecto natural, se mueve con un dedo y hace zoom con dos. Cada región muestra su bien (color e ícono) y su calidad.
- **Todo lo del Hito 1 se puede jugar:** asignar pobladores, construir, mejorar a Ciudad, crecer, fundar colonias, comprar y vender.
- **Consecuencias antes de decidir:** el núcleo responde qué pasaría con el plan cargado (`prever`), y la pantalla lo muestra en el depósito, en cada acción y en los avisos antes de cerrar la ronda.
- **Resumen de ronda** con el precio real de cada operación contra el estimado, y pantalla final con posiciones.
- **Guardado automático** en el navegador; cada orden cargada se puede deshacer.
- **Tutorial** (adelantado del Hito 7 a pedido de Felipe): seis tarjetas de "Cómo se juega" con el texto que aprobó, y una primera partida guiada con un consejero que da una tarea por vez, marca dónde tocar, avisa cuánto vender para no perder y se puede saltear. Siguiendo la guía se funda en la ronda 4 y se llega a Ciudad en la 9 (medido con script).
- **Pruebas** en la pantalla de inicio: tamaño del mapa (30, 38, 44 o 50 regiones) y medidor de fluidez.
- **Capa de sesión** (una persona contra tres rivales) y **geometría de dibujo del mapa**, las dos sin pantalla y con pruebas.

### Evidencia
- Tipos sin errores; 155 pruebas automáticas pasan; build de 60 kB comprimido (corrido por el orquestador).
- La simulación del Hito 1 da idéntica después de los cambios al núcleo (7 variantes comparadas).
- Una ronda completa jugada por el orquestador a 375 px de ancho, sin errores en consola.
- Reportado por el agente de interfaz, no repetido: dos partidas cortas enteras con toques simulados (construir, mejorar, fundar y comerciar), cada ronda resuelta en 2 ms o menos; el build funciona servido desde una subcarpeta; fluidez de 60 cuadros por segundo en la PC.

### Problemas conocidos
- Nada está probado en un celular real: fluidez, pellizco con dedos y comportamiento en iPhone.
- En la región más chica medida entra un marcador de unos 26 px sin zoom; la regla de toque cómodo es 44 px.
- El mapa de fundación (qué puedo pagar hoy) y la ficha de la región (qué se cumpliría al cierre) pueden no coincidir; la ficha lo explica en palabras.
- "Fundar dos veces desde la misma ciudad" está cubierto por una prueba sin pantalla, no por toques.
- Identidad de los imperios, nombres de ciudades, íconos y animación de cierre son provisorios (Hito 6).
- Sin tutorial (Hito 7) y sin pestaña de Tratos (Hito 3).
