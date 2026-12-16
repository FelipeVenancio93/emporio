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

## Números iniciales que el GDD no fijaba

Todos en `src/datos/reglas.ts`. Son valores de diseño, a reemplazar por medidos en el Hito 5: moneda y depósito de arranque, costos de fundar, construir y mejorar, precios base, sensibilidad y reversión del mercado, mazo de climas.

## Pendientes

- Decidir con Felipe dónde alojar el juego para abrirlo desde el celular (Hito 2).
- Formato del reporte de cierre del Hito 1 (HTML propio o formato Claude): preguntarle a Felipe.
- El prestigio del Hito 1 solo cuenta Ciudades: las partidas simuladas van a terminar por ronda 24, no por meta. El ritmo real se mide desde el Hito 4.

## Aprendizajes

(vacío)
