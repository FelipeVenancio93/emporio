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

### Para aprobar con Felipe al cierre del Hito 1
1. El grano rinde doble.
2. El precio de ejecución incluye la mitad del movimiento de la ronda (no se sabe el precio exacto al ordenar; se muestra un estimado).
3. Escala de moneda ×10.
4. Reglas de fundar: hasta 2 regiones de distancia por tierra, o por mar entre costas cercanas con recargo.
5. Qué se ve de los rivales: moneda, prestigio, ciudades y edificios sí; depósito y tareas no.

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
