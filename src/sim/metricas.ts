/**
 * METRICAS DEL SIMULADOR: recoleccion por ronda, resumen por partida y agregacion por variante.
 *
 * FORMA DE salida/sim_hito1.json (la definen los tipos exportados de este archivo):
 *
 *   ArchivoSim
 *   ├── formato, descripcion, comoLeer     textos para el que arma el reporte
 *   ├── semillaInicial, tiempo: no (el archivo no lleva fecha ni tiempos: es determinista)
 *   ├── verificaciones: Verificaciones     partidas sin error, determinismo, invariantes
 *   └── variantes: Record<nombre, ResultadoVariante>
 *
 *   ResultadoVariante
 *   ├── nombre, descripcion, partidas, semillas {desde, hasta}, asientos (como se reparten las IA)
 *   ├── reglas: Reglas                      las reglas EXACTAS con que se jugo
 *   ├── porRonda: SeriesPorRonda            cada serie es un arreglo con un Resumen por ronda
 *   │                                       (indice 0 = ronda 1). Se agrega sobre las partidas
 *   │                                       que llegaron a esa ronda (ver partidasEnRonda).
 *   ├── porPartida: ResumenPartidas         resultados de fin de partida
 *   ├── calidadIa: CalidadIa                ordenes rechazadas y pobladores ociosos
 *   └── errores: ErrorPartida[]             partidas que tiraron excepcion (semilla y mensaje)
 *
 * Resumen = { n, media, p10, mediana, p50 = mediana, p90, min, max }. Percentiles por rango
 * mas cercano sobre los valores ordenados: pk = valor en la posicion ceil(k/100 · n) − 1.
 * La media se redondea a 3 decimales. Con n = 0 todos los campos valen null.
 *
 * Metricas agregadas en la segunda pasada (todas por variante):
 *   - porPartida.porCalidadGranoInicial: tasa de victoria y prestigio medio por suma de
 *     calidad de grano del territorio inicial (LA metrica para juzgar el arreglo del grano).
 *   - porPartida.primeraFundacion.histograma / primeraCiudad.histograma: imperios por ronda
 *     del logro, mas la clave "nunca".
 *   - porRonda.fundaciones y porRonda.rechazosRegionOcupada: por ronda, una muestra por
 *     partida (suma de los 4 imperios). Miden la carrera por la tierra.
 *   - porPartida.almacenesFinal / mercadosFinal: por imperio al final.
 *   - porPartida.territorioColonias (+ Histograma): regiones del territorio de cada colonia.
 *     calidadIa.proporcionOciososEnColonias: que parte de los ociosos estaba en colonias.
 *   - porPartida.brechaPrestigio (primero menos ultimo) y brechaMonedaGanadorSobreMediana
 *     (moneda del ganador / mediana de los 4), una muestra por partida.
 *   - Hambre pudiendo comprar: ronda-imperio con hambre en la que al empezar la ronda tenia
 *     moneda >= precio de ejecucion de 1 grano (neto 1) y opero en el mercado menos unidades
 *     que su cupo. calidadIa.rondasConHambre / rondasConHambrePudiendoComprar (total y por
 *     tipo de IA) y porRonda.hambrePudiendoComprar.
 *
 * Unidades: bienes en unidades del juego; moneda en la escala del nucleo (grano base = 30).
 * "precio" es el precio de CIERRE de la ronda (= apertura de la siguiente).
 */
import { BIENES_BASICOS, cupoMercado, precioEjecucion, validarOrden } from '../nucleo/index.ts';
import type { BienBasico, CodigoRechazo, Estado, ImperioId, Plan, Reglas, ResultadoRonda, Tarea } from '../nucleo/index.ts';

// ---------------------------------------------------------------------------
// Datos crudos de una partida
// ---------------------------------------------------------------------------

export type PorBien = Record<BienBasico, number>;

export function porBienCero(): PorBien {
  return { grano: 0, madera: 0, piedra: 0, cobre: 0, lino: 0 };
}

export interface MetricasImperioRonda {
  moneda: number;
  poblacion: number;
  ciudades: number;
  ciudadesNivel2: number;
  prestigio: number;
  /** Pobladores hambrientos de este imperio al cierre de la ronda. */
  hambrientos: number;
}

/** Lo medido en UNA ronda de UNA partida (todos los imperios). */
export interface MetricasRonda {
  ronda: number;
  clima: string;
  /** Precio de cierre de cada basico. */
  precio: PorBien;
  produccion: PorBien;
  consumoGrano: number;
  /** Grano que hacia falta para que todos comieran (poblacion total). */
  granoNecesario: number;
  /** Pobladores sin comer al cierre (no trabajan la ronda siguiente). */
  hambrientos: number;
  imperiosConHambre: number;
  desperdicio: PorBien;
  /** Unidades efectivamente compradas y vendidas en el mercado (despues de los recortes). */
  comprado: PorBien;
  vendido: PorBien;
  porImperio: MetricasImperioRonda[];
  /** Poblacion total al empezar la ronda (la que planifico). */
  poblacion: number;
  /** Pobladores sin tarea util despues del paso 1 (sin tarea, o en 'obra' sin obra). */
  ociosos: number;
  /** Ociosos que tenian una region libre del territorio de su ciudad para trabajar. */
  ociososEvitables: number;
  ordenes: number;
  rechazos: Partial<Record<CodigoRechazo, number>>;
  /** Por imperio: ordenes mandadas y rechazadas (para separar por tipo de IA). */
  ordenesPorImperio: number[];
  rechazosPorImperio: number[];
  ordenesMercadoPorImperio: number[];
  ociososPorImperio: number[];
  poblacionPorImperio: number[];
  /** Ociosos en colonias (ciudades fundadas, no capitales). */
  ociososColonias: number;
  /** Fundaciones que se concretaron en la ronda (todos los imperios). */
  fundaciones: number;
  /** 1 si el imperio tuvo hambre en la ronda (algun evento 'hambre'), si no 0. */
  hambrePorImperio: number[];
  /**
   * 1 si el imperio tuvo hambre en la ronda Y podia comprar grano: al empezar la ronda tenia
   * moneda >= precioEjecucion(grano, neto 1) y opero en el mercado menos unidades que su cupo.
   */
  hambrePudiendoComprarPorImperio: number[];
}

export type MotivoFin = 'meta' | 'ultima_ronda';

/** Resumen de una partida terminada. */
export interface MetricasPartida {
  semilla: number;
  /** Nombre del decisor de cada asiento. */
  decisores: string[];
  rondaFinal: number;
  motivo: MotivoFin;
  ganador: ImperioId;
  prestigioFinal: number[];
  monedaFinal: number[];
  ciudadesFinal: number[];
  nivel2Final: number[];
  poblacionFinal: number[];
  /** Ronda de la primera fundacion de cada imperio (null si nunca fundo). */
  primeraFundacion: (number | null)[];
  /** Ronda en que termino su primera mejora a Ciudad (null si nunca). */
  primeraCiudad: (number | null)[];
  /** Regiones del territorio inicial de la capital. */
  territorioInicial: number[];
  /** Suma de la calidad de las regiones de grano del territorio inicial. */
  calidadGranoInicial: number[];
  almacenesFinal: number[];
  mercadosFinal: number[];
  /** Regiones del territorio de cada colonia fundada en la partida (fijo desde la fundacion). */
  territorioColonias: number[];
}

// ---------------------------------------------------------------------------
// Medicion de una ronda
// ---------------------------------------------------------------------------

function tareasDespuesDelPaso1(antes: Estado, planes: readonly Plan[]): Map<number, Tarea[]> {
  const tareas = new Map<number, Tarea[]>();
  for (const c of antes.ciudades) tareas.set(c.id, c.tareas);
  for (const imp of antes.imperios) {
    const plan = planes[imp.id];
    if (plan === undefined) continue;
    for (const o of plan.ordenes) {
      if (o.tipo !== 'asignar') continue;
      // La validez de una asignacion no cambia durante el paso 1 (no cambia poblacion ni territorio).
      if (validarOrden(antes, imp.id, o) === null) tareas.set(o.ciudad, o.tareas);
    }
  }
  return tareas;
}

export function medirRonda(antes: Estado, planes: readonly Plan[], resultado: ResultadoRonda): MetricasRonda {
  const despues = resultado.estado;
  const nImp = antes.imperios.length;
  const produccion = porBienCero();
  const desperdicio = porBienCero();
  const comprado = porBienCero();
  const vendido = porBienCero();
  const rechazos: Partial<Record<CodigoRechazo, number>> = {};
  const rechazosPorImperio = new Array<number>(nImp).fill(0);
  const conHambre = new Set<ImperioId>();
  const obraIniciadaEn = new Set<number>();
  let consumoGrano = 0;
  let fundaciones = 0;
  let clima = '';
  const esBasico = (b: string): b is BienBasico => (BIENES_BASICOS as readonly string[]).includes(b);

  for (const e of resultado.eventos) {
    switch (e.tipo) {
      case 'clima':
        clima = e.clima;
        break;
      case 'produccion':
        produccion[e.bien] += e.cantidad;
        break;
      case 'desperdicio':
        if (esBasico(e.bien)) desperdicio[e.bien] += e.cantidad;
        break;
      case 'mercado':
        if (esBasico(e.bien)) {
          if (e.cantidad > 0) comprado[e.bien] += e.cantidad;
          else vendido[e.bien] -= e.cantidad;
        }
        break;
      case 'consumo':
        consumoGrano += e.grano;
        break;
      case 'hambre':
        conHambre.add(e.imperio);
        break;
      case 'rechazo':
        rechazos[e.rechazo.codigo] = (rechazos[e.rechazo.codigo] ?? 0) + 1;
        rechazosPorImperio[e.imperio]! += 1;
        break;
      case 'obraIniciada':
        obraIniciadaEn.add(e.ciudad);
        break;
      case 'fundacion':
        fundaciones++;
        break;
      default:
        break;
    }
  }

  // Ociosos, con las tareas tal como quedan despues del paso 1.
  const tareas = tareasDespuesDelPaso1(antes, planes);
  let ociosos = 0;
  let evitables = 0;
  let poblacion = 0;
  let ociososColonias = 0;
  const ociososPorImperio = new Array<number>(nImp).fill(0);
  const poblacionPorImperio = new Array<number>(nImp).fill(0);
  for (const c of antes.ciudades) {
    const t = tareas.get(c.id) ?? [];
    const hayObra = c.obra !== null || obraIniciadaEn.has(c.id);
    const utiles = t.filter((x) => x.tarea === 'region' || hayObra).length;
    const o = Math.max(0, c.poblacion - utiles);
    const trabajadas = new Set(t.flatMap((x) => (x.tarea === 'region' ? [x.region] : [])));
    const libres = c.territorio.filter((r) => !trabajadas.has(r)).length;
    ociosos += o;
    evitables += Math.min(o, libres);
    poblacion += c.poblacion;
    ociososPorImperio[c.imperio]! += o;
    if (c.id >= nImp) ociososColonias += o;
    poblacionPorImperio[c.imperio]! += c.poblacion;
  }

  const ordenesPorImperio = antes.imperios.map((i) => planes[i.id]?.ordenes.length ?? 0);
  const ordenesMercadoPorImperio = antes.imperios.map(
    (i) => planes[i.id]?.ordenes.filter((o) => o.tipo === 'mercado').length ?? 0,
  );

  const R = despues.reglas;
  const porImperio: MetricasImperioRonda[] = despues.imperios.map((imp) => {
    const propias = despues.ciudades.filter((c) => c.imperio === imp.id);
    return {
      moneda: imp.moneda,
      poblacion: propias.reduce((s, c) => s + c.poblacion, 0),
      ciudades: propias.length,
      ciudadesNivel2: propias.filter((c) => c.nivel >= 2).length,
      prestigio: propias.reduce((s, c) => s + R.prestigioPorNivel[c.nivel], 0),
      hambrientos: propias.reduce((s, c) => s + c.hambrientos, 0),
    };
  });

  const precio = porBienCero();
  for (const b of BIENES_BASICOS) precio[b] = despues.mercado.precio[b];

  // Hambre pudiendo comprar grano.
  const operado = new Array<number>(nImp).fill(0);
  for (const e of resultado.eventos) if (e.tipo === 'mercado') operado[e.imperio]! += Math.abs(e.cantidad);
  const precioGrano = precioEjecucion(antes, 'grano', 1);
  const hambrePorImperio = antes.imperios.map((i) => (conHambre.has(i.id) ? 1 : 0));
  const hambrePudiendoComprarPorImperio = antes.imperios.map((i) =>
    conHambre.has(i.id) && i.moneda >= precioGrano && operado[i.id]! < cupoMercado(antes, i.id) ? 1 : 0,
  );

  return {
    ronda: antes.ronda,
    clima,
    precio,
    produccion,
    consumoGrano,
    // Poblacion al comer (paso 5): la final menos los que nacieron en el paso 6.
    granoNecesario:
      (despues.ciudades.reduce((s, c) => s + c.poblacion, 0) - resultado.eventos.filter((e) => e.tipo === 'crecimiento').length) *
      R.granoPorPoblador,
    hambrientos: despues.ciudades.reduce((s, c) => s + c.hambrientos, 0),
    imperiosConHambre: conHambre.size,
    desperdicio,
    comprado,
    vendido,
    porImperio,
    poblacion,
    ociosos,
    ociososEvitables: evitables,
    ordenes: ordenesPorImperio.reduce((s, n) => s + n, 0),
    rechazos,
    ordenesPorImperio,
    rechazosPorImperio,
    ordenesMercadoPorImperio,
    ociososPorImperio,
    poblacionPorImperio,
    ociososColonias,
    fundaciones,
    hambrePorImperio,
    hambrePudiendoComprarPorImperio,
  };
}

// ---------------------------------------------------------------------------
// Estadistica
// ---------------------------------------------------------------------------

export interface Resumen {
  n: number;
  media: number | null;
  p10: number | null;
  mediana: number | null;
  p90: number | null;
  min: number | null;
  max: number | null;
}

function percentil(ordenados: readonly number[], k: number): number {
  const i = Math.max(0, Math.ceil((k / 100) * ordenados.length) - 1);
  return ordenados[i]!;
}

export function resumir(valores: readonly number[]): Resumen {
  const n = valores.length;
  if (n === 0) return { n: 0, media: null, p10: null, mediana: null, p90: null, min: null, max: null };
  const o = valores.slice().sort((a, b) => a - b);
  const suma = o.reduce((s, x) => s + x, 0);
  return {
    n,
    media: Math.round((suma / n) * 1000) / 1000,
    p10: percentil(o, 10),
    mediana: percentil(o, 50),
    p90: percentil(o, 90),
    min: o[0]!,
    max: o[n - 1]!,
  };
}

function histograma(valores: readonly number[]): Record<string, number> {
  const h: Record<string, number> = {};
  const o = valores.slice().sort((a, b) => a - b);
  for (const v of o) h[String(v)] = (h[String(v)] ?? 0) + 1;
  return h;
}

const r4 = (x: number): number => Math.round(x * 10000) / 10000;

// ---------------------------------------------------------------------------
// Agregacion por variante (forma del JSON)
// ---------------------------------------------------------------------------

/** Una serie: un Resumen por ronda (indice 0 = ronda 1). */
export type Serie = Resumen[];
export type SeriePorBien = Record<BienBasico, Serie>;

export interface SeriesPorRonda {
  /** Numero de ronda de cada posicion de las series (1..rondasMax). */
  ronda: number[];
  /** Partidas que jugaron esa ronda (las que terminan por meta dejan de contar). */
  partidasEnRonda: number[];
  /** Precio de cierre por bien (una muestra por partida). */
  precio: SeriePorBien;
  /** Produccion total de los 4 imperios, por bien (una muestra por partida). */
  produccion: SeriePorBien;
  consumoGrano: Serie;
  granoNecesario: Serie;
  /** Pobladores hambrientos al cierre, sumando los 4 imperios. */
  hambrientos: Serie;
  /** Proporcion de imperios con hambre en la ronda (0 a 1), una muestra por partida. */
  proporcionImperiosConHambre: Serie;
  desperdicio: SeriePorBien;
  comprado: SeriePorBien;
  vendido: SeriePorBien;
  /** Por imperio: una muestra por imperio y partida (4 por partida). */
  imperio: {
    moneda: Serie;
    poblacion: Serie;
    ciudades: Serie;
    ciudadesNivel2: Serie;
    prestigio: Serie;
  };
  /** Pobladores ociosos (suma de los 4 imperios) y su proporcion sobre la poblacion. */
  ociosos: Serie;
  ociososEvitables: Serie;
  proporcionOciosos: Serie;
  /** Fundaciones concretadas en la ronda (suma de los 4 imperios; una muestra por partida). */
  fundaciones: Serie;
  /** Rechazos 'region_ocupada' en la ronda (suma de los 4 imperios; una muestra por partida). */
  rechazosRegionOcupada: Serie;
  /** Imperios con hambre pudiendo comprar grano en la ronda (una muestra por partida). */
  hambrePudiendoComprar: Serie;
  /** Ordenes mandadas y rechazadas, SUMADAS sobre todas las partidas (no son resumenes). */
  ordenesTotal: number[];
  rechazosTotal: number[];
  rechazosPorCodigo: Partial<Record<CodigoRechazo, number[]>>;
}

export interface GrupoInicio {
  imperios: number;
  prestigioMedio: number;
  tasaVictoria: number;
}

export interface ResumenTipoIa {
  /** Asientos ocupados por este tipo, sumando todas las partidas. */
  asientos: number;
  victorias: number;
  /** victorias / asientos. Con 2 asientos de 4, el azar puro daria 0,25. */
  tasaVictoriaPorAsiento: number;
  /** Proporcion de partidas que gano este tipo (con 2 asientos, el azar puro daria 0,5). */
  proporcionPartidasGanadas: number;
  prestigioFinal: Resumen;
  monedaFinal: Resumen;
  ciudadesFinal: Resumen;
  nivel2Final: Resumen;
  poblacionFinal: Resumen;
}

export interface Hito {
  /** Ronda del logro, entre los imperios que lo lograron. */
  ronda: Resumen;
  /** Proporcion de imperios (de todas las partidas) que nunca lo lograron. */
  proporcionNunca: number;
  /** Imperios por ronda del logro (clave = ronda) y "nunca". */
  histograma: Record<string, number>;
}

export interface ResumenPartidas {
  porMotivo: Record<MotivoFin, number>;
  rondaFinal: Resumen;
  prestigioGanador: Resumen;
  prestigioGanadorHistograma: Record<string, number>;
  prestigioTodos: Resumen;
  prestigioTodosHistograma: Record<string, number>;
  monedaFinalTodos: Resumen;
  ciudadesFinalTodos: Resumen;
  nivel2FinalTodos: Resumen;
  primeraFundacion: Hito;
  primeraCiudad: Hito;
  /** victorias[i] = partidas ganadas por el asiento (imperio) i; tasa = victorias / partidas. */
  victoriasPorAsiento: { victorias: number[]; tasa: number[] };
  /** Prestigio final medio segun las regiones del territorio inicial (clave = cantidad). */
  porTerritorioInicial: Record<string, GrupoInicio>;
  /**
   * LA METRICA PARA JUZGAR EL GRANO INICIAL: por cada valor de la suma de calidad de grano
   * del territorio inicial (clave), cuantos imperios, su prestigio final medio y su tasa de
   * victoria (con 4 imperios parejos, 0,25).
   */
  porCalidadGranoInicial: Record<string, GrupoInicio>;
  /** Almacenes y mercados por imperio al final. */
  almacenesFinal: Resumen;
  mercadosFinal: Resumen;
  /** Regiones del territorio de las colonias fundadas: resumen e histograma (clave = regiones). */
  territorioColonias: Resumen;
  territorioColoniasHistograma: Record<string, number>;
  /** Por partida: prestigio del primero menos el del ultimo. */
  brechaPrestigio: Resumen;
  /** Por partida: moneda del ganador / mediana de la moneda de los 4 (null si la mediana es 0, y se omite). */
  brechaMonedaGanadorSobreMediana: Resumen;
  /** Por tipo de IA (nombre del decisor). */
  porTipoIa: Record<string, ResumenTipoIa>;
}

export interface CalidadIa {
  ordenes: number;
  rechazadas: number;
  /** rechazadas / ordenes. */
  tasaRechazo: number;
  rechazosPorCodigo: Partial<Record<CodigoRechazo, number>>;
  /** Pobladores-ronda ociosos sobre pobladores-ronda totales. */
  tasaOciosos: number;
  /** Idem, solo los que tenian una region libre en su territorio. */
  tasaOciososEvitables: number;
  /** Proporcion de los ociosos que estaban en colonias (no capitales). */
  proporcionOciososEnColonias: number;
  /** Rondas-imperio con hambre, y cuantas de esas podia comprar grano (ver MetricasRonda). */
  rondasConHambre: number;
  rondasConHambrePudiendoComprar: number;
  porTipoIa: Record<
    string,
    {
      ordenes: number;
      rechazadas: number;
      tasaRechazo: number;
      ordenesMercado: number;
      tasaOciosos: number;
      rondasConHambre: number;
      rondasConHambrePudiendoComprar: number;
    }
  >;
}

export interface ErrorPartida {
  semilla: number;
  mensaje: string;
}

export interface ResultadoVariante {
  nombre: string;
  descripcion: string;
  partidas: number;
  /** Partidas que terminaron sin excepcion (las que se agregan). */
  partidasSinError: number;
  semillas: { desde: number; hasta: number };
  /** Como se reparten los decisores por asiento. */
  asientos: string;
  reglas: Reglas;
  /** Opciones del generador de mapas con que se jugo ({} = las por defecto del generador). */
  opcionesMapa: { regiones?: number; granoInicial?: { min: number; max: number } };
  porRonda: SeriesPorRonda;
  porPartida: ResumenPartidas;
  calidadIa: CalidadIa;
  errores: ErrorPartida[];
}

/** Partida jugada, tal como la necesita el agregador. */
export interface DatosPartida {
  rondas: MetricasRonda[];
  partida: MetricasPartida;
}

export function agregarVariante(
  base: Omit<ResultadoVariante, 'porRonda' | 'porPartida' | 'calidadIa' | 'partidasSinError'>,
  datos: readonly DatosPartida[],
): ResultadoVariante {
  const rondasMax = base.reglas.rondasMax;
  return {
    ...base,
    partidasSinError: datos.length,
    porRonda: agregarRondas(datos, rondasMax),
    porPartida: agregarPartidas(datos),
    calidadIa: agregarCalidad(datos),
  };
}

function agregarRondas(datos: readonly DatosPartida[], rondasMax: number): SeriesPorRonda {
  const enRonda = (r: number): MetricasRonda[] =>
    datos.flatMap((d) => {
      const m = d.rondas[r - 1];
      return m === undefined ? [] : [m];
    });
  const rondas = Array.from({ length: rondasMax }, (_, i) => i + 1);
  const muestras = rondas.map(enRonda);
  const serie = (f: (m: MetricasRonda) => number): Serie => muestras.map((ms) => resumir(ms.map(f)));
  const seriePorBien = (f: (m: MetricasRonda) => PorBien): SeriePorBien => {
    const s = {} as SeriePorBien;
    for (const b of BIENES_BASICOS) s[b] = serie((m) => f(m)[b]);
    return s;
  };
  const serieImperio = (f: (x: MetricasImperioRonda) => number): Serie =>
    muestras.map((ms) => resumir(ms.flatMap((m) => m.porImperio.map(f))));

  const codigos = new Set<CodigoRechazo>();
  for (const d of datos) for (const m of d.rondas) for (const c of Object.keys(m.rechazos)) codigos.add(c as CodigoRechazo);
  const rechazosPorCodigo: Partial<Record<CodigoRechazo, number[]>> = {};
  for (const c of [...codigos].sort()) {
    rechazosPorCodigo[c] = muestras.map((ms) => ms.reduce((s, m) => s + (m.rechazos[c] ?? 0), 0));
  }

  return {
    ronda: rondas,
    partidasEnRonda: muestras.map((ms) => ms.length),
    precio: seriePorBien((m) => m.precio),
    produccion: seriePorBien((m) => m.produccion),
    consumoGrano: serie((m) => m.consumoGrano),
    granoNecesario: serie((m) => m.granoNecesario),
    hambrientos: serie((m) => m.hambrientos),
    proporcionImperiosConHambre: serie((m) => m.imperiosConHambre / m.porImperio.length),
    desperdicio: seriePorBien((m) => m.desperdicio),
    comprado: seriePorBien((m) => m.comprado),
    vendido: seriePorBien((m) => m.vendido),
    imperio: {
      moneda: serieImperio((x) => x.moneda),
      poblacion: serieImperio((x) => x.poblacion),
      ciudades: serieImperio((x) => x.ciudades),
      ciudadesNivel2: serieImperio((x) => x.ciudadesNivel2),
      prestigio: serieImperio((x) => x.prestigio),
    },
    ociosos: serie((m) => m.ociosos),
    ociososEvitables: serie((m) => m.ociososEvitables),
    proporcionOciosos: serie((m) => (m.poblacion === 0 ? 0 : m.ociosos / m.poblacion)),
    fundaciones: serie((m) => m.fundaciones),
    rechazosRegionOcupada: serie((m) => m.rechazos.region_ocupada ?? 0),
    hambrePudiendoComprar: serie((m) => m.hambrePudiendoComprarPorImperio.reduce((s, x) => s + x, 0)),
    ordenesTotal: muestras.map((ms) => ms.reduce((s, m) => s + m.ordenes, 0)),
    rechazosTotal: muestras.map((ms) => ms.reduce((s, m) => s + Object.values(m.rechazos).reduce((a, b) => a + (b ?? 0), 0), 0)),
    rechazosPorCodigo,
  };
}

function agruparPorInicio(datos: readonly DatosPartida[], clave: (p: MetricasPartida, i: number) => number): Record<string, GrupoInicio> {
  const grupos = new Map<number, { prestigio: number[]; victorias: number }>();
  for (const { partida: p } of datos) {
    for (let i = 0; i < p.prestigioFinal.length; i++) {
      const k = clave(p, i);
      const g = grupos.get(k) ?? { prestigio: [], victorias: 0 };
      g.prestigio.push(p.prestigioFinal[i]!);
      if (p.ganador === i) g.victorias++;
      grupos.set(k, g);
    }
  }
  const salida: Record<string, GrupoInicio> = {};
  for (const k of [...grupos.keys()].sort((a, b) => a - b)) {
    const g = grupos.get(k)!;
    salida[String(k)] = {
      imperios: g.prestigio.length,
      prestigioMedio: r4(g.prestigio.reduce((s, x) => s + x, 0) / g.prestigio.length),
      tasaVictoria: r4(g.victorias / g.prestigio.length),
    };
  }
  return salida;
}

function hito(datos: readonly DatosPartida[], f: (p: MetricasPartida) => (number | null)[]): Hito {
  const logrados: number[] = [];
  let total = 0;
  let nunca = 0;
  for (const { partida } of datos) {
    for (const r of f(partida)) {
      total++;
      if (r === null) nunca++;
      else logrados.push(r);
    }
  }
  const h = histograma(logrados);
  h['nunca'] = nunca;
  return { ronda: resumir(logrados), proporcionNunca: total === 0 ? 0 : r4(nunca / total), histograma: h };
}

function agregarPartidas(datos: readonly DatosPartida[]): ResumenPartidas {
  const ps = datos.map((d) => d.partida);
  const porMotivo: Record<MotivoFin, number> = { meta: 0, ultima_ronda: 0 };
  for (const p of ps) porMotivo[p.motivo]++;
  const asientos = ps[0]?.prestigioFinal.length ?? 4;
  const victorias = new Array<number>(asientos).fill(0);
  for (const p of ps) victorias[p.ganador]! += 1;
  const todos = (f: (p: MetricasPartida) => number[]): number[] => ps.flatMap(f);
  const ganador = ps.map((p) => p.prestigioFinal[p.ganador]!);

  const tipos = new Set<string>();
  for (const p of ps) for (const d of p.decisores) tipos.add(d);
  const porTipoIa: Record<string, ResumenTipoIa> = {};
  for (const t of [...tipos].sort()) {
    const sel = (f: (p: MetricasPartida) => number[]): number[] =>
      ps.flatMap((p) => f(p).filter((_, i) => p.decisores[i] === t));
    const asientosT = ps.reduce((s, p) => s + p.decisores.filter((d) => d === t).length, 0);
    const victoriasT = ps.filter((p) => p.decisores[p.ganador] === t).length;
    porTipoIa[t] = {
      asientos: asientosT,
      victorias: victoriasT,
      tasaVictoriaPorAsiento: asientosT === 0 ? 0 : r4(victoriasT / asientosT),
      proporcionPartidasGanadas: ps.length === 0 ? 0 : r4(victoriasT / ps.length),
      prestigioFinal: resumir(sel((p) => p.prestigioFinal)),
      monedaFinal: resumir(sel((p) => p.monedaFinal)),
      ciudadesFinal: resumir(sel((p) => p.ciudadesFinal)),
      nivel2Final: resumir(sel((p) => p.nivel2Final)),
      poblacionFinal: resumir(sel((p) => p.poblacionFinal)),
    };
  }

  return {
    porMotivo,
    rondaFinal: resumir(ps.map((p) => p.rondaFinal)),
    prestigioGanador: resumir(ganador),
    prestigioGanadorHistograma: histograma(ganador),
    prestigioTodos: resumir(todos((p) => p.prestigioFinal)),
    prestigioTodosHistograma: histograma(todos((p) => p.prestigioFinal)),
    monedaFinalTodos: resumir(todos((p) => p.monedaFinal)),
    ciudadesFinalTodos: resumir(todos((p) => p.ciudadesFinal)),
    nivel2FinalTodos: resumir(todos((p) => p.nivel2Final)),
    primeraFundacion: hito(datos, (p) => p.primeraFundacion),
    primeraCiudad: hito(datos, (p) => p.primeraCiudad),
    victoriasPorAsiento: { victorias, tasa: victorias.map((v) => (ps.length === 0 ? 0 : r4(v / ps.length))) },
    porTerritorioInicial: agruparPorInicio(datos, (p, i) => p.territorioInicial[i]!),
    porCalidadGranoInicial: agruparPorInicio(datos, (p, i) => p.calidadGranoInicial[i]!),
    almacenesFinal: resumir(todos((p) => p.almacenesFinal)),
    mercadosFinal: resumir(todos((p) => p.mercadosFinal)),
    territorioColonias: resumir(todos((p) => p.territorioColonias)),
    territorioColoniasHistograma: histograma(todos((p) => p.territorioColonias)),
    brechaPrestigio: resumir(ps.map((p) => Math.max(...p.prestigioFinal) - Math.min(...p.prestigioFinal))),
    brechaMonedaGanadorSobreMediana: resumir(
      ps.flatMap((p) => {
        const o = p.monedaFinal.slice().sort((a, b) => a - b);
        const k = Math.floor(o.length / 2);
        const mediana = o.length % 2 === 0 ? (o[k - 1]! + o[k]!) / 2 : o[k]!;
        return mediana > 0 ? [r4(p.monedaFinal[p.ganador]! / mediana)] : [];
      }),
    ),
    porTipoIa,
  };
}

function agregarCalidad(datos: readonly DatosPartida[]): CalidadIa {
  let ordenes = 0;
  let rechazadas = 0;
  let ociosos = 0;
  let evitables = 0;
  let poblacion = 0;
  let ociososColonias = 0;
  let hambre = 0;
  let hambreComprable = 0;
  const porCodigo: Partial<Record<CodigoRechazo, number>> = {};
  const porTipo = new Map<
    string,
    { ordenes: number; rechazadas: number; ordenesMercado: number; ociosos: number; poblacion: number; hambre: number; comprable: number }
  >();
  for (const { rondas, partida } of datos) {
    for (const m of rondas) {
      ordenes += m.ordenes;
      ociosos += m.ociosos;
      evitables += m.ociososEvitables;
      poblacion += m.poblacion;
      ociososColonias += m.ociososColonias;
      for (const [c, n] of Object.entries(m.rechazos)) {
        porCodigo[c as CodigoRechazo] = (porCodigo[c as CodigoRechazo] ?? 0) + (n ?? 0);
        rechazadas += n ?? 0;
      }
      partida.decisores.forEach((t, i) => {
        const g = porTipo.get(t) ?? { ordenes: 0, rechazadas: 0, ordenesMercado: 0, ociosos: 0, poblacion: 0, hambre: 0, comprable: 0 };
        g.hambre += m.hambrePorImperio[i] ?? 0;
        g.comprable += m.hambrePudiendoComprarPorImperio[i] ?? 0;
        hambre += m.hambrePorImperio[i] ?? 0;
        hambreComprable += m.hambrePudiendoComprarPorImperio[i] ?? 0;
        g.ordenes += m.ordenesPorImperio[i] ?? 0;
        g.rechazadas += m.rechazosPorImperio[i] ?? 0;
        g.ordenesMercado += m.ordenesMercadoPorImperio[i] ?? 0;
        g.ociosos += m.ociososPorImperio[i] ?? 0;
        g.poblacion += m.poblacionPorImperio[i] ?? 0;
        porTipo.set(t, g);
      });
    }
  }
  const porTipoIa: CalidadIa['porTipoIa'] = {};
  for (const t of [...porTipo.keys()].sort()) {
    const g = porTipo.get(t)!;
    porTipoIa[t] = {
      ordenes: g.ordenes,
      rechazadas: g.rechazadas,
      tasaRechazo: g.ordenes === 0 ? 0 : r4(g.rechazadas / g.ordenes),
      ordenesMercado: g.ordenesMercado,
      tasaOciosos: g.poblacion === 0 ? 0 : r4(g.ociosos / g.poblacion),
      rondasConHambre: g.hambre,
      rondasConHambrePudiendoComprar: g.comprable,
    };
  }
  const codigosOrdenados: Partial<Record<CodigoRechazo, number>> = {};
  for (const c of Object.keys(porCodigo).sort()) codigosOrdenados[c as CodigoRechazo] = porCodigo[c as CodigoRechazo]!;
  return {
    ordenes,
    rechazadas,
    tasaRechazo: ordenes === 0 ? 0 : r4(rechazadas / ordenes),
    rechazosPorCodigo: codigosOrdenados,
    tasaOciosos: poblacion === 0 ? 0 : r4(ociosos / poblacion),
    tasaOciososEvitables: poblacion === 0 ? 0 : r4(evitables / poblacion),
    proporcionOciososEnColonias: ociosos === 0 ? 0 : r4(ociososColonias / ociosos),
    rondasConHambre: hambre,
    rondasConHambrePudiendoComprar: hambreComprable,
    porTipoIa,
  };
}

// ---------------------------------------------------------------------------
// Archivo completo
// ---------------------------------------------------------------------------

export interface Verificaciones {
  /** Partidas jugadas en total y cuantas terminaron sin excepcion. */
  partidasJugadas: number;
  partidasSinError: number;
  errores: { variante: string; semilla: number; mensaje: string }[];
  determinismo: {
    /** Semillas que se volvieron a jugar, por variante. */
    semillasPorVariante: Record<string, number[]>;
    comparadas: number;
    iguales: number;
    distintas: { variante: string; semilla: number }[];
  };
  invariantes: {
    /** Rondas revisadas (todas las rondas de todas las partidas sin error). */
    rondasRevisadas: number;
    violaciones: number;
    /** Hasta 20 ejemplos: variante, semilla, ronda y que fallo. */
    ejemplos: { variante: string; semilla: number; ronda: number; problema: string }[];
  };
}

export interface ArchivoSim {
  formato: 'emporio-sim-hito1/1';
  descripcion: string;
  comoLeer: Record<string, string>;
  verificaciones: Verificaciones;
  variantes: Record<string, ResultadoVariante>;
}

export const COMO_LEER: Record<string, string> = {
  series:
    'Cada campo de porRonda que es un arreglo de Resumen tiene una entrada por ronda (indice 0 = ronda 1). Resumen = {n, media, p10, mediana, p90, min, max}; percentiles por rango mas cercano.',
  muestras:
    'En porRonda, las metricas generales tienen una muestra por partida (suma de los 4 imperios); porRonda.imperio tiene una muestra por imperio y partida.',
  precio: 'Precio de cierre de la ronda (apertura de la siguiente), en la escala entera del nucleo (precio base del grano = 30).',
  hambre:
    'hambrientos = pobladores sin comer al cierre de la ronda (no trabajan la siguiente). proporcionImperiosConHambre = imperios con al menos un hambriento / 4.',
  ociosos:
    'Pobladores sin tarea util despues de asignar (sin tarea o en obra sin obra). Evitables = los que tenian una region libre del territorio de su propia ciudad.',
  rechazos: 'ordenesTotal, rechazosTotal y rechazosPorCodigo son SUMAS sobre todas las partidas, por ronda.',
  victoria:
    'victoriasPorAsiento.tasa = partidas ganadas por ese asiento / partidas. Con 4 asientos iguales, el azar puro da 0,25.',
  tiposIa:
    'porTipoIa separa por decisor ("basica", "autarquica"). tasaVictoriaPorAsiento = victorias / asientos ocupados por ese tipo.',
  granoInicial:
    'porPartida.porCalidadGranoInicial: una fila por suma de calidad de grano del territorio inicial, con imperios, prestigioMedio y tasaVictoria. Mapa por defecto: suma 2 a 4; grano_desparejo y anterior: sin acotar.',
  hambrePudiendoComprar:
    'Ronda-imperio con hambre en la que, al empezar la ronda, tenia moneda para 1 grano al precio de ejecucion (neto 1) y opero menos unidades que su cupo.',
  azar:
    'Azar de cada decisor: new Azar(semillaDecisor(semilla, imperio, ronda)), ver src/sim/partida.ts. Asientos de con_autarquicos: ver el campo asientos de la variante.',
};
