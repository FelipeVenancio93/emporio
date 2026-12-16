/**
 * API PÚBLICA DEL NÚCLEO — Hito 1 (v2, corregida después de la crítica cruzada)
 *
 * Lo único que mapa, ia, sim y ui pueden importar del núcleo es este archivo,
 * tipos.ts y azar.ts. La implementación va en archivos aparte dentro de src/nucleo/
 * y se reexporta desde acá. El núcleo lee los números de `estado.reglas` (abreviado R),
 * nunca de src/datos.
 *
 * Aritmética: moneda y precios son enteros. "redondear(num, den)" es la división entera
 * al más cercano con las mitades hacia arriba: floor((2·num + den) / (2·den)).
 * No se usa toFixed ni Math.round sobre fracciones decimales.
 *
 * =====================================================================
 * CÓMO SE CREA UNA PARTIDA (crearPartida)
 * =====================================================================
 * - reglas = opciones.reglas ?? REGLAS (el que llama pasa las reglas; ver firma).
 * - Un imperio por cada entrada de mapa.inicios, con id = índice, moneda y depósito de
 *   R.inicio (los bienes que no figuran valen 0), era 1, nombre "Imperio N".
 * - Una capital por imperio en mapa.inicios[i]: nivel 1, población R.inicio.poblacion,
 *   sin tareas, sin edificios, sin obra, hambrientos 0. id de ciudad = índice.
 *   Territorio: su región más las vecinas que no estén ya en el territorio de otra capital.
 *   Se reclaman en orden de id de imperio.
 * - Mercado: precio y precioAnterior = R.precioBase.
 * - Azar: a = new Azar(semilla). El clima usa un generador derivado: c = a.derivar(1).
 *   Para cada ronda i = 0 .. rondasMax − 1, EN ESTE ORDEN de sorteos sobre c:
 *     1. real = c.elegirPonderado(climas por peso)            → secuencia[i]
 *     2. si c.entero(1, 100) <= aciertoPct1: pronostico1[i] = real;
 *        si no: pronostico1[i] = c.elegirPonderado(climas SIN el real, por peso)
 *     3. lo mismo con aciertoPct2                              → pronostico2[i]
 *   Así el acierto efectivo es exactamente el porcentaje de las reglas.
 * - estado.azar = a.estado() (después de derivar). ronda = 1. terminado = false.
 *
 * =====================================================================
 * CÓMO SE RESUELVE UNA RONDA (resolverRonda)
 * =====================================================================
 * Entrada: el Estado de la ronda N y un Plan por imperio (planes[i] es el del imperio i;
 * tiene que haber exactamente uno por imperio). Salida: el Estado siguiente y TODOS los
 * eventos. No modifica la entrada. Si estado.terminado es true, lanza un error.
 * El azar de la ronda: a = new Azar(estado.azar); al final, estado.azar = a.estado().
 *
 * Paso 0 — Clima. Evento 'clima' con secuencia[N − 1].
 *
 * Paso 1 — Asignaciones. Por imperio en orden de id, sus órdenes 'asignar' en el orden del
 *   plan: se valida y, si vale, reemplaza `tareas` de la ciudad; si no, evento 'rechazo'.
 *   Las órdenes 'mercado' se anotan para el paso 3; 'construir', 'mejorar' y 'fundar' para
 *   el paso 4; 'crecer' para el paso 6.
 *
 * Paso 2 — Producción. Por cada ciudad se ejecutan solo las primeras
 *   (poblacion − hambrientos) tareas de su lista. Cada tarea 'region' ejecutada rinde
 *   max(0, calidad × R.rindeFactor[bien] + efecto del clima sobre ese bien) al depósito del
 *   imperio. Un evento 'produccion' por imperio y bien (solo si la cantidad es mayor que 0).
 *   Se recuerda, por ciudad, cuántas tareas 'obra' quedaron entre las ejecutadas (paso 4).
 *
 * Paso 3 — Mercado.
 *   a) Recorte por cupo y existencias. Por imperio en orden de id, sus órdenes 'mercado' en
 *      el orden del plan. Las inválidas (cantidad no entera o 0) dan 'rechazo'. Cada orden
 *      se recorta al cupo que le queda al imperio (cupoMercado; cada unidad comprada o
 *      vendida consume 1). Una venta se recorta además a lo que haya en depósito de ese
 *      bien DESCONTANDO lo ya comprometido en ventas anteriores del mismo plan.
 *      Después, las compras del imperio se recortan a un presupuesto tentativo, para que
 *      nadie infle el precio con compras que no puede pagar: presupuesto = moneda +
 *      suma, sobre sus ventas ya recortadas, de floor(n × precio × (100 − diferencialPct) / 100);
 *      recorriendo sus compras en el orden del plan, cada una se recorta a
 *      floor(presupuesto restante / precio) y descuenta n × precio del presupuesto
 *      (precio = el de apertura). Lo que queda en 0 se descarta sin evento.
 *   b) Precio de ejecución, por bien. T = neto tentativo entre todos (compras − ventas,
 *      tal como quedaron en a). ejec = max(1, redondear(precio × (2000 + sens × T), 2000)),
 *      con sens = R.mercado.sensibilidadPorMil. Es el precio de apertura corrido la MITAD
 *      del impacto de las órdenes de la ronda: el que mueve el precio lo paga.
 *   c) Ventas. Por imperio en orden de id, en el orden del plan: saca los bienes y cobra
 *      floor(n × ejec × (100 − diferencialPct) / 100). Evento 'mercado'.
 *   d) Compras. Por imperio en orden de id, en el orden del plan: se recorta a lo que
 *      alcanza a pagar, floor(moneda / ejec); paga n × ejec; suma los bienes. Evento
 *      'mercado' (si quedó en 0, sin evento). La plata de sus ventas de (c) ya cuenta.
 *   e) Precio nuevo, por bien, con M = neto REAL (después de todos los recortes), base =
 *      R.precioBase[bien], rev = reversionPct:
 *        num   = precio × (1000 + sens × M) × (100 − rev) + base × 1000 × rev
 *        nuevo = redondear(num, 100000)
 *        nuevo = limitar(nuevo, ceil(base × pisoPct / 100), floor(base × techoPct / 100))
 *      precioAnterior = precio de apertura de N. Evento 'precio' si cambió.
 *
 * Paso 4 — Obras y fundaciones.
 *   a) Orden de los imperios: a.mezclar([ids]). Se sortea SIEMPRE, haya órdenes o no.
 *   b) Por imperio en ese orden, sus órdenes 'construir', 'mejorar' y 'fundar' en el orden
 *      del plan. Cada una se valida contra el estado de ese momento (el depósito ya tiene
 *      la producción y el mercado de esta ronda). Si vale, se aplica y se paga; si no,
 *      evento 'rechazo'.
 *      - construir / mejorar: descuenta el costo, crea la obra con hecho = 0. 'obraIniciada'.
 *      - fundar: descuenta costo y moneda (más el recargo si es por mar). Crea la ciudad con
 *        id = ciudades.length, nivel 1, población R.fundar.poblacionInicial, hambrientos 0,
 *        y una tarea por defecto: trabajar su propia región. Territorio: su región más las
 *        vecinas que no estén en el territorio de ninguna ciudad.
 *        La ciudad de origen (ver validarOrden) pierde R.fundar.colonos pobladores; si le
 *        quedan más tareas que pobladores, se recorta el final de su lista de tareas, y
 *        hambrientos = min(hambrientos, población). Evento 'fundacion' con `origen`.
 *   c) Avance. Por cada ciudad con obra, en orden de id: hecho += tareas 'obra' ejecutadas
 *      en el paso 2 (las ciudades fundadas en esta ronda aportan 0). Una obra creada en (b)
 *      avanza en esta misma ronda. Si hecho >= total: se suma el edificio o sube el nivel,
 *      obra = null, se quitan de `tareas` todas las entradas 'obra' y evento 'obraTerminada'.
 *   Una tarea 'obra' en una ciudad sin obra no hace nada (el poblador queda de hecho ocioso).
 *
 * Paso 5 — Alimentación. Por imperio en orden de id: necesita población total ×
 *   R.granoPorPoblador (incluye las colonias fundadas en esta ronda). Come lo que haya.
 *   Evento 'consumo'. Si falta, los pobladores sin comer se reparten de a uno entre sus
 *   ciudades, empezando por la de mayor población (desempate: menor id) y dando vueltas,
 *   sin pasar la población de cada una. Eso define `hambrientos` de cada ciudad para la
 *   ronda siguiente (evento 'hambre' por ciudad afectada). Si no falta, hambrientos = 0.
 *
 * Paso 6 — Crecimiento. Por imperio en orden de id, sus órdenes 'crecer' en el orden del
 *   plan. Rechazo si la ciudad no es suya, si ya está en su tope, o si es la segunda orden
 *   sobre la misma ciudad en esta ronda ('crecer_repetido'). Las demás se cumplen solo si
 *   el imperio no tuvo hambre en esta ronda y el depósito tiene el grano que cuesta
 *   (R.factorGranoCrecer × población actual de la ciudad): descuenta, población += 1 (queda
 *   ocioso), evento 'crecimiento'. Si no alcanza el grano o hubo hambre, se ignora sin evento.
 *
 * Paso 7 — Depósito. Por imperio y bien: lo que supere topeDeposito se pierde. 'desperdicio'.
 *
 * Paso 8 — Cierre. Si algún imperio llegó a R.prestigioMeta, o N === R.rondasMax: terminado.
 *   Gana el de mayor prestigio; desempata la mayor monedaNeta; después, el menor id.
 *   Evento 'fin'. Si no terminó: ronda = N + 1.
 *
 * =====================================================================
 * CUÁNDO UNA ORDEN ES VÁLIDA (validarOrden)
 * =====================================================================
 * Devuelve null si vale, o un Rechazo. Evalúa contra el estado (o la vista) recibido, tal
 * cual está: la interfaz y la IA lo usan para saber qué se puede pedir ahora.
 * Con una Vista solo se pueden validar órdenes del propio imperio (vista.yo).
 * - Común a las que nombran una ciudad: existe ('ciudad_inexistente') y es del imperio
 *   ('ciudad_ajena').
 * - asignar: tareas.length <= población; toda región está en el territorio de la ciudad;
 *   ninguna región repetida. Si no: 'asignacion_invalida'. Se permiten tareas 'obra'
 *   aunque no haya obra.
 * - construir: no hay obra ('obra_en_curso'); no tiene ya ese edificio ('edificio_repetido');
 *   edificios < espacios del nivel ('sin_espacio'); el depósito cubre el costo ('faltan_bienes').
 * - mejorar: no hay obra; existe R.mejora[nivel + 1] ('mejora_no_disponible');
 *   población >= mínima ('poblacion_insuficiente'); el depósito cubre el costo.
 * - crecer: población < tope del nivel ('tope_poblacion'). El grano se mira en el paso 6.
 * - fundar: la región no está en el territorio de ninguna ciudad ('region_ocupada').
 *   Alcance ('region_lejana' si no se cumple ninguna):
 *     por tierra: distancia en saltos por `vecinos` <= R.fundar.distanciaTierra desde la
 *       región de alguna ciudad propia;
 *     por mar: la región es costera y alguna ciudad propia está en una región costera cuyo
 *       centro está a distancia en línea recta <= R.fundar.distanciaMar.
 *   Ciudad de origen: entre las ciudades propias que ALCANZAN la región (por tierra o por
 *   mar, según las dos reglas de arriba, medido desde esa ciudad) y tienen población >=
 *   max(R.fundar.poblacionMinima, R.fundar.colonos + 1), se elige: primero las que llegan
 *   por tierra; después la de mayor población; después la de menor id. Si alguna ciudad
 *   alcanza la región pero ninguna tiene la población: 'sin_colonos'.
 *   Si el origen llega por tierra no hay recargo; si llega por mar, la moneda necesaria es
 *   R.fundar.moneda + R.fundar.recargoPorMar. Depósito cubre el costo ('faltan_bienes') y
 *   la moneda alcanza ('falta_moneda').
 *   (Con poblacionMinima = 0 y colonos = 0 la regla equivale a la anterior: cualquier
 *   ciudad que alcance sirve de origen y nadie pierde pobladores.)
 * - mercado: cantidad entera y distinta de 0 ('cantidad_invalida'). Los recortes son del paso 3.
 *
 * =====================================================================
 * QUÉ VE CADA UNO (vista, eventosPara)
 * =====================================================================
 * vista(): se arma copiando campo por campo según los tipos Vista, ImperioVisible y
 *   CiudadVisible. Nunca se devuelve una referencia a un objeto del Estado.
 *   pronostico = [pronostico1[N], pronostico2[N + 1]] (índices de arreglo; null si se pasan
 *   del final). climaActual = secuencia[N − 1].
 * eventosPara(): de los eventos de una ronda, un imperio ve:
 *   - siempre: 'clima', 'precio', 'obraTerminada', 'fundacion', 'crecimiento', 'fin';
 *   - solo los propios: 'rechazo', 'produccion', 'mercado', 'obraIniciada', 'consumo',
 *     'hambre', 'desperdicio'.
 *
 * =====================================================================
 * QUÉ PASARÍA SI (prever, opcionesFundar, rindeRegion, costoCrecer) — Hito 2
 * =====================================================================
 * Consultas para la interfaz, que arma un Plan borrador sobre la Vista. Usan el código de
 * las reglas (no copias), así la pantalla nunca se desvía del núcleo.
 * prever(vista, plan): qué pasaría con MI imperio si la ronda se resolviera ahora con ese
 *   plan y los rivales no hicieran nada. Arma un Estado hipotético con lo que muestra la
 *   Vista (rivales con su moneda visible, depósito vacío y ciudades sin tareas ni obra;
 *   clima de la ronda = vista.climaActual; azar fijo) y corre resolverRonda con plan vacío
 *   para los rivales.
 *   - Producción, consumo, hambre, obras, crecimiento y desperdicio son EXACTOS (el clima de
 *     la ronda ya se conoce y nada de eso depende de los rivales).
 *   - El mercado es una ESTIMACIÓN: supone que nadie más opera. Si los rivales compran o
 *     venden el mismo bien, el precio de ejecución real cambia. Una fundación también
 *     puede fallar si un rival funda antes en la misma región.
 *   - rechazos[i] (uno por orden, en el orden del plan): null si se cumpliría (una orden de
 *     mercado recortada en parte cuenta como cumplida; la cantidad real está en el evento
 *     'mercado'), o el rechazo. Incluye las que resolverRonda descarta sin evento:
 *       mercado recortada a 0 por cupo           → 'sin_cupo'
 *       venta recortada a 0 por existencias      → 'faltan_bienes'
 *       compra recortada a 0 por presupuesto o al
 *         precio de ejecución (pasos 3a y 3d)     → 'falta_moneda'
 *       crecer sin grano después de comer o con hambre → 'faltan_bienes' (motivo propio)
 *   - eventos: mis eventos de la ronda (los de eventosPara con imperio === yo), sin 'clima',
 *     'precio' ni 'fin'.
 *   - cupoUsado: cupo consumido en el paso 3a (después de recortar por cupo y existencias;
 *     una compra que después se recorta por presupuesto no devuelve cupo, como en el paso
 *     3a). cupoTotal = cupoMercado(vista, yo).
 *   - Si vista.terminado: devuelve mi imperio y mis ciudades tal cual, sin eventos, con
 *     rechazos todos null y cupoUsado 0.
 *   - Pura y determinista: no modifica la vista ni el plan, y no comparte objetos con ellos.
 * opcionesFundar(vista): una entrada por cada región LIBRE y AL ALCANCE (por tierra o por
 *   mar, desde alguna ciudad propia), por id de región. origen/porMar/moneda según la regla
 *   de fundar (ver validarOrden); si no hay origen con población, origen = null, porMar =
 *   true solo si ninguna ciudad llega por tierra, y la moneda se calcula con ese porMar.
 *   territorio = la región más sus vecinas que no estén en el territorio de ninguna ciudad.
 *   rechazo = null si hoy se puede, o 'sin_colonos', 'faltan_bienes' o 'falta_moneda'
 *   (el primero que falle, en ese orden).
 * rindeRegion(fuente, region): max(0, calidad × R.rindeFactor[bien] + efecto del clima de la
 *   ronda en curso). Con una Vista, vista.climaActual; con un Estado, secuencia[N − 1].
 * costoCrecer(fuente, ciudad): R.factorGranoCrecer × población actual de la ciudad.
 */
import type {
  Bien,
  DesglosePrestigio,
  Estado,
  Evento,
  ImperioId,
  CiudadId,
  Mapa,
  OpcionFundar,
  Orden,
  Plan,
  Prevision,
  Rechazo,
  RegionId,
  Reglas,
  ResultadoRonda,
  Vista,
} from './tipos.ts';
import { crearPartida as crearPartidaImpl } from './crear.ts';
import { validarOrden as validarOrdenImpl } from './validar.ts';
import { resolverRonda as resolverRondaImpl } from './ronda.ts';
import {
  costoCrecer as costoCrecerImpl,
  cupoMercado as cupoMercadoImpl,
  rindeRegion as rindeRegionImpl,
  monedaNeta as monedaNetaImpl,
  precioEjecucion as precioEjecucionImpl,
  prestigio as prestigioImpl,
  topeDeposito as topeDepositoImpl,
} from './consultas.ts';
import { eventosPara as eventosParaImpl, vista as vistaImpl } from './vista.ts';
import { opcionesFundar as opcionesFundarImpl, prever as preverImpl } from './prever.ts';

export type * from './tipos.ts';
export { BIENES, BIENES_BASICOS, BIENES_ELABORADOS } from './tipos.ts';
export { Azar } from './azar.ts';

export function crearPartida(opciones: { semilla: number; mapa: Mapa; reglas: Reglas }): Estado {
  return crearPartidaImpl(opciones);
}

export function validarOrden(estado: Estado | Vista, imperio: ImperioId, orden: Orden): Rechazo | null {
  return validarOrdenImpl(estado, imperio, orden);
}

export function resolverRonda(estado: Estado, planes: readonly Plan[]): ResultadoRonda {
  return resolverRondaImpl(estado, planes);
}

export function prestigio(estado: Estado, imperio: ImperioId): DesglosePrestigio {
  return prestigioImpl(estado, imperio);
}

/** Moneda menos deuda. En el Hito 1 no hay deuda: devuelve la moneda. */
export function monedaNeta(estado: Estado, imperio: ImperioId): number {
  return monedaNetaImpl(estado, imperio);
}

/** Lo que el imperio puede ver. Es lo único que reciben la IA y la interfaz. */
export function vista(estado: Estado, imperio: ImperioId): Vista {
  return vistaImpl(estado, imperio);
}

/** Los eventos de la ronda que ese imperio tiene derecho a ver. */
export function eventosPara(eventos: readonly Evento[], imperio: ImperioId): Evento[] {
  return eventosParaImpl(eventos, imperio);
}

/** Tope de depósito por bien del imperio (base + almacenes de todas sus ciudades). Con una Vista, solo para vista.yo. */
export function topeDeposito(estado: Estado | Vista, imperio: ImperioId): number {
  return topeDepositoImpl(estado, imperio);
}

/** Unidades de mercado que el imperio puede operar por ronda, con el tope cupoMax. Con una Vista, solo para vista.yo. */
export function cupoMercado(estado: Estado | Vista, imperio: ImperioId): number {
  return cupoMercadoImpl(estado, imperio);
}

/**
 * Precio de ejecución estimado si el neto de la ronda para ese bien fuera `netoEstimado`
 * (misma fórmula del paso 3b). La interfaz y la IA lo usan para mostrar cuánto va a costar.
 */
export function precioEjecucion(estado: Estado | Vista, bien: Bien, netoEstimado: number): number {
  return precioEjecucionImpl(estado, bien, netoEstimado);
}

/**
 * Qué pasaría con MI imperio si la ronda se resolviera ahora con ese plan y los rivales no
 * hicieran nada. Producción y consumo exactos; mercado estimado (supone que nadie más opera).
 */
export function prever(vista: Vista, plan: Plan): Prevision {
  return preverImpl(vista, plan);
}

/** Lo que rinde esa región si se la trabaja en la ronda actual (con el clima de la ronda). */
export function rindeRegion(fuente: Estado | Vista, region: RegionId): number {
  return rindeRegionImpl(fuente, region);
}

/** Dónde puedo fundar: cada región libre y al alcance, con origen, costo, territorio y rechazo. */
export function opcionesFundar(vista: Vista): OpcionFundar[] {
  return opcionesFundarImpl(vista);
}

/** Grano que cuesta crecer esa ciudad ahora. */
export function costoCrecer(fuente: Estado | Vista, ciudad: CiudadId): number {
  return costoCrecerImpl(fuente, ciudad);
}
