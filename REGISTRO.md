# Emporio — registro

Decisiones técnicas, pendientes y aprendizajes. Las decisiones de diseño están en el GDD (D1 a D25).

## Decisiones técnicas

| Fecha | Decisión | Por qué |
|---|---|---|
| 2026-12-16 | Mapa en SVG, con PixiJS como resguardo | El estilo son formas planas; se mide fluidez en el Hito 2 |
| 2026-12-16 | Node ejecuta TypeScript directo (sin paso de compilación para simular) | Menos herramientas; obliga a imports con `.ts` y sintaxis borrable |
| 2026-12-16 | El mar no es región: el mapa solo guarda provincias de tierra | Simplifica reglas; las rutas marítimas se calculan entre puertos (Hito 3) |
| 2026-12-16 | El depósito es del imperio, no de cada ciudad | Menos micromanejo en celular |
| 2026-12-16 | Una región admite un solo poblador y rinde su calidad | Regla simple de leer en el mapa; hace valiosa la calidad 3 |
| 2026-12-16 | La IA solo recibe `Vista`, nunca el `Estado` | Garantiza que no vea información oculta |
| 2026-12-16 | El clima de toda la partida y sus pronósticos se generan al inicio | El pronóstico no cambia al recargar una partida guardada |

## Crítica cruzada del contrato (2026-12-16)

Un agente Opus revisó el contrato antes de implementar. 11 hallazgos; qué se hizo con cada uno:

| # | Hallazgo | Resolución |
|---|---|---|
| 1 | Arranque trabado: grano de calidad 1 alimenta solo a quien lo trabaja; con 4 imperios en déficit el grano llega al techo en 5 rondas | **El grano rinde doble** (`rindeFactor.grano = 2`). Cambia una regla del GDD §6: PROPUESTO, a aprobar por Felipe con datos de simulación |
| 2 | Plata sin riesgo: comprar y revender al precio de apertura da ganancia con 4 o más unidades | Las órdenes se ejecutan al **precio de apertura corrido la mitad del impacto de la ronda**. Cambia GDD §9 ("al precio de apertura"): PROPUESTO, a aprobar por Felipe. Tope al cupo (10) |
| 2b | El redondeo hacía que el diferencial real fuera 33% en bienes baratos | **Escala de moneda ×10** (grano base 30). Todo entero. Las cifras en moneda del GDD (40, 30, 15) se multiplican por 10 al llegar a su hito |
| 3 | El hambre sacaba trabajadores antes que ociosos | Las tareas son una lista con prioridad; los ociosos absorben el hambre primero |
| 4 | Los costos se pagaban antes de producir y comerciar (desfase con el GDD) | Obras y fundaciones se validan y pagan después del mercado, como en el GDD. La colonia nueva nace trabajando su región |
| 5 | Se podía crecer dos veces por ronda en una ciudad | Un `crecer` por ciudad y por ronda |
| 6 | Reglas de fundar no escritas en el GDD; prioridad previsible | Prioridad sorteada cada ronda. Límite de distancia por mar. Las reglas de fundar quedan como **propuesta a confirmar con Felipe** |
| 7 | La vista iba a filtrar información oculta al sumar campos | Tipos propios por lista blanca (`ImperioVisible`, `CiudadVisible`) y `eventosPara()` |
| 8 | La IA no tenía de dónde sacar azar; redondeo ambiguo | Firma `Decisor(vista, azar)`; precios enteros con una sola función de redondeo |
| 9 | Algoritmo del pronóstico sin definir | Especificado, con el orden exacto de los sorteos |
| 10 | `Plan` y `asignar` se rompían en hitos 3 y 4 | `Plan` es un objeto; tareas con discriminante; rechazos con código |
| 11 | El Hito 1 no ejercita el final por meta | Las reglas viajan en el estado: el simulador puede correr con una meta de prueba |

### Aprobado por Felipe al cierre del Hito 1 (2026-12-16)
Las siete reglas quedaron aprobadas tal como se propusieron, de a una y con opciones. Están en el GDD v1.1 como D26 a D32. A las cinco de abajo se suman el colono (D28) y el grano inicial acotado (D27), que salieron de la primera simulación.
1. El grano rinde doble.
2. El precio de ejecución incluye la mitad del movimiento de la ronda (no se sabe el precio exacto al ordenar; se muestra un estimado).
3. Escala de moneda ×10.
4. Reglas de fundar: hasta 2 regiones de distancia por tierra, o por mar entre costas cercanas con recargo.
5. Qué se ve de los rivales: moneda, prestigio, ciudades y edificios sí; depósito y tareas no.

## Primera simulación (2026-12-16)

3.300 partidas IA contra IA, 4 variantes sobre las mismas semillas, sin errores; determinismo verificado en 80 repeticiones. Corrida reproducida por el orquestador. Datos en `salida\sim_hito1.json`.

| Hallazgo (medido) | Lectura | Qué se hace |
|---|---|---|
| El grano inicial decide la partida: con un solo grano de calidad 1 (32% de los imperios) se gana 6,7% de las veces; con suma 8, 75% | El grano es el único bien que todos necesitan siempre; repartirlo tan desparejo condena a un tercio | Probar: grano inicial acotado (suma de calidad entre 2 y 4) |
| La primera fundación cae en la ronda 1 (mediana); 22,7% de los imperios nunca funda | Fundar es gratis de decidir y la tierra se reparte por sorteo de prioridad | Probar: fundar cuesta un colono de una ciudad con 3 o más pobladores |
| Con grano simple (regla literal del GDD): 53% nunca funda, 28% nunca llega a Ciudad, prestigio medio 1,10 contra 2,46 | Confirma con datos la propuesta del grano doble | Mantener grano doble |
| Rival que comercia contra rival que no: gana 48,4% contra 1,5% | Comerciar es obligatorio, como pide el pilar 1 | Nada |
| Sin ventaja por asiento (0,267 / 0,237 / 0,259 / 0,237) | El orden de los imperios no pesa | Nada |
| Cobre y lino no se compran nunca; madera, piedra, cobre y lino terminan cerca del piso; la moneda se acumula (mediana 305 en la ronda 24) | Esperable en el Hito 1: todavía no hay elaborados, rutas, mercenarios ni crédito | Volver a medir en el Hito 3. Si con elaborados sigue pasando, es un problema |
| El prestigio máximo fue 9; el ganador promedia 4 | Esperable: en este hito solo puntúan las Ciudades | El ritmo real se mide desde el Hito 4 |
| Vender 10 unidades de golpe para hundir un precio cuesta entre 14 y 20 monedas | Posible forma barata de molestar | Mirarlo cuando la IA sepa hacerlo (Hito 5) |

## Segunda simulación: los dos arreglos, medidos (2026-12-16)

6.300 partidas, 7 variantes sobre las mismas semillas. La variante `anterior` reproduce exactamente la primera corrida (prestigio 2,46; ganador 4,01), así que la IA no cambió su juego con las reglas viejas.

| Pregunta | Medido | Conclusión |
|---|---|---|
| ¿Acotar el grano inicial empareja? | Victoria según grano inicial: de 2,4%–72,3% (desparejo) a 16,1%–32,3% (acotado) | Sí, mucho, pero no del todo. Revisar en el Hito 5, cuando los otros bienes tengan demanda |
| ¿Acotar el grano mata el comercio de grano? | Se siguen comprando 2,2 a 2,8 de grano por ronda; el precio llega a 59 | No |
| ¿El colono frena la expansión? | Ciudades por imperio 2,51 con y sin colono; fundaciones por partida 6,03 contra 6,04 | No: la corre de la ronda 1 a la 5 |
| ¿El colono termina la carrera por la tierra? | Choques por la misma región: 0,41 por partida contra 0,85 | La reduce a la mitad y la mueve a las rondas 4 y 5 |
| ¿El colono perjudica al pobre en grano? | Con grano desparejo, la suma 1 gana 2,4% con colono contra 6,7% sin colono | Sí: otra razón para acotar el grano |
| ¿Por qué hay gente sin tarea? | 84% de los ociosos está en colonias; 23% de las colonias tiene una sola región | Las colonias nacen con territorios chicos. Revisar la regla de territorio en el Hito 2 o 3 |

## Números iniciales que el GDD no fijaba

Todos en `src/datos/reglas.ts`. Son valores de diseño, a reemplazar por medidos en el Hito 5: moneda y depósito de arranque, costos de fundar, construir y mejorar, precios base, sensibilidad y reversión del mercado, mazo de climas.

## Pendientes

- Decidir con Felipe dónde alojar el juego para abrirlo desde el celular (Hito 2).
- Reporte de cierre del Hito 1: HTML propio, generado por el simulador en `salida\` (Felipe delegó el formato el 2026-12-16).
- El prestigio del Hito 1 solo cuenta Ciudades: las partidas simuladas van a terminar por ronda 24, no por meta. El ritmo real se mide desde el Hito 4.

- Tamaño del mapa (Hito 2): con menos de 38 regiones no se pueden garantizar territorios iniciales de 5 o 6 regiones para los cuatro imperios; el generador baja a 4 o 5. Tenerlo en cuenta en la prueba de legibilidad.
- Hito 2: `Mapa` no trae el contorno de la costa; para dibujar costas suavizadas habrá que agregarlo (cambio de contrato).
- El generador es determinista dentro de un mismo motor de JavaScript; entre motores distintos (Chrome y Safari) los últimos decimales de las funciones trigonométricas podrían diferir. Verificar en el Hito 2 si una misma semilla da el mismo mapa en el celular.

## Aprendizajes

- La crítica cruzada antes de implementar encontró dos bloqueantes (hambre en el arranque y plata sin riesgo en el mercado) que las pruebas unitarias no hubieran detectado: se ven haciendo cuentas sobre las reglas, no sobre el código.
- Las pruebas del generador de mapas pasaban y aun así los territorios iniciales eran desparejos (4 a 7 regiones). Mirar el resultado dibujado encontró lo que los invariantes no pedían.

## Hito 2 — Se juega en el celular (abierto el 2026-12-16)

### Decisiones
- **Alojamiento (Felipe, 2026-12-16):** GitHub Pages. Sabe que en cuenta gratuita el repositorio es público. Antes de cada push se le dice qué archivos suben. El build usa rutas relativas, así sirve también para itch.io.
- **Rama de trabajo:** `hito-2-trabajo` (el nombre `hito-2` queda para el tag).
- **Costa del mapa:** no cambia el contrato del `Mapa`. La geometría de dibujo (`dibujoDelMapa`) es una función pura del mapa y no se guarda.
- **La pantalla no reescribe reglas:** todo número sale del núcleo. `prever(vista, plan)` corre el mismo código de la ronda sobre un estado hipotético (medido: 0,026 ms en la PC). Verificado que la simulación del Hito 1 da idéntica después del cambio (7 variantes comparadas).
- **Capa de sesión** (`src/sesion`): la partida de una persona contra tres rivales, sin pantalla. Probado que, si la persona juega con la receta de la IA, da la misma partida que el simulador.
- **Sin pestaña de Tratos** hasta el Hito 3: no se dibuja nada que todavía no existe.
- **Identidad de los imperios provisoria** (Casa del Sol, del Ancla, del Olivo, de la Lira; colores y emblemas simples). La definitiva es del Hito 6 y los nombres se verifican contra fuentes en el Hito 7.
- **Partida corta de 12 rondas** como opción de la pantalla de inicio, para probar.

### Crítica cruzada del planteo de pantalla (agente Opus, antes de implementar)
| # | Hallazgo | Resolución |
|---|---|---|
| 1 | Bloqueante: habilitar botones con `validarOrden` mira el arranque de la ronda, pero el núcleo paga obras después de producir y del mercado | La disponibilidad sale de `prever(plan + acción)` |
| 2 | Bloqueante: el toque sobre una región era ambiguo (ficha, poblador o fundar) y el doble toque demoraba cada selección | Un toque abre la ficha; solo en el paso "pobladores" pone o saca gente; fundar va con botón; sin doble toque |
| 3 | No decía qué pasa al poner un poblador sin nadie libre | Mueve al último de la prioridad y lo dice |
| 4 | Guardar tarde permitía ver el resultado, recargar y repetir la ronda | Resolver y guardar son un solo paso, antes de mostrar nada; una sola clave |
| 5 | La obra en un paso y sus trabajadores en otro | Al cargar la obra se elige ahí cuánta gente trabaja; aviso de obra sin gente |
| 6 | `crecer` sin grano no avisaba | `prever` ya devuelve el rechazo; la ficha muestra costo y sobrante |
| 7 | Fundar le saca un colono a una ciudad que el jugador no eligió | La ficha de fundar dice de dónde sale y qué deja de trabajar |
| 8 | Escalar un SVG con CSS queda borroso al acercar; filtros y texto escalado | `will-change` solo en el gesto, re-dibujo al soltar, marcadores con escala inversa, sin filtros |
| 9 | Choque de gestos entre panel, mapa y navegador | El panel se arrastra solo por su manija; reglas de `touch-action` y de iOS |
| 10 | Selección y panel guardaban lo mismo | La selección se calcula a partir del panel |
| 11 | El orden de prioridad cambiaba con el clima | Se ordena por rinde base, sin clima |
| 12 | Barra de tiempo recargada; faltaba avisar el tope al comprar; un imperio era negro como la interfaz | Barra de una línea con detalle al tocar; aviso de tope; color cambiado |

### Pendiente antes del primer push (Hito 2)
- Resuelto el 2026-12-16: Felipe eligió firmar con su correo personal (el que usan sus otros juegos publicados). Se reescribió la autoría de los 18 commits locales y del tag `hito-1`; contenido, mensajes y fechas verificados idénticos. No hizo falta forzar nada porque no había nada subido.
- Resuelto el 2026-12-19: con su OK, se creó el repositorio público `FelipeVenancio93/emporio` desde su Chrome y se subieron `master`, `hito-2-trabajo`, `gh-pages` y el tag `hito-1`. Pages quedó activo desde `gh-pages`: https://felipevenancio93.github.io/emporio/

### Tutorial adelantado (2026-12-19)
- Felipe abrió la versión publicada en el celular y no entendió cómo jugar. Pidió un mini tutorial de reglas y un arranque guiado.
- Se adelanta al Hito 2 la "Primera partida guiada" del GDD §16, que el plan dejaba para el Hito 7.
- Aprobó el texto de seis tarjetas ("Cómo se juega") y la secuencia de la guía: pobladores → depósito → terminar ronda → resumen → vender → crecer → almacén con gente → fundar → "llevá una colonia a Ciudad".
- Decidido por el equipo: el consejero tiene voz neutra (su nombre y su cara son del Hito 6); sugiere y no traba; se puede saltear.
- Las tarjetas dicen en forma explícita que hoy el prestigio sale solo de las Ciudades, para que no parezca que falta algo.
