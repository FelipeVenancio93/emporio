/**
 * CONTRATO DEL NÚCLEO — Hito 1 (v2, corregido después de la crítica cruzada)
 *
 * Estos tipos son la frontera entre nucleo, mapa, ia, sim y (después) ui.
 * Cambiar algo de acá es un cambio estructural: lo decide el orquestador.
 *
 * Reglas generales:
 * - El Estado es un objeto plano serializable a JSON (sin clases, sin Map, sin Date).
 * - Las funciones del núcleo son puras: no modifican el Estado que reciben.
 * - Todo el azar sale de `Estado.azar` a través de la clase Azar.
 * - Los números del juego viajan DENTRO del estado (`Estado.reglas`). El núcleo nunca
 *   importa constantes de reglas: así una partida guardada no cambia si después se
 *   rebalancea, y el simulador puede comparar variantes.
 * - Moneda y precios son siempre ENTEROS. No hay decimales en ninguna cuenta de plata.
 */
import type { Azar } from './azar.ts';

// ---------- Bienes ----------

export const BIENES_BASICOS = ['grano', 'madera', 'piedra', 'cobre', 'lino'] as const;
export const BIENES_ELABORADOS = ['bronce', 'purpura', 'estatuas'] as const;
export const BIENES = [...BIENES_BASICOS, ...BIENES_ELABORADOS] as const;

export type BienBasico = (typeof BIENES_BASICOS)[number];
export type BienElaborado = (typeof BIENES_ELABORADOS)[number];
export type Bien = (typeof BIENES)[number];

/** Cantidades por bien. Los ausentes valen 0. */
export type Canasta = Partial<Record<Bien, number>>;

// ---------- Mapa ----------

export type RegionId = number;
export type ImperioId = number;
export type CiudadId = number;

export interface Punto {
  x: number;
  y: number;
}

/** Una provincia de tierra. El mar no es región: es el fondo del mapa. */
export interface Region {
  /** Igual a su índice en Mapa.regiones. */
  id: RegionId;
  bien: BienBasico;
  calidad: 1 | 2 | 3;
  /** Regiones adyacentes por tierra (comparten borde). Simétrico. */
  vecinos: RegionId[];
  /** Toca el mar. */
  costera: boolean;
  /** Centro, en unidades del mapa (0..ancho, 0..alto). */
  centro: Punto;
  /** Contorno para dibujar, en unidades del mapa, en orden. */
  poligono: Punto[];
}

export interface Mapa {
  ancho: number;
  alto: number;
  regiones: Region[];
  /** Región inicial de cada imperio; inicios[i] es la del imperio i. */
  inicios: RegionId[];
}

// ---------- Reglas (los números del juego) ----------

/** 1 = Colonia, 2 = Ciudad, 3 = Metrópoli. */
export type NivelCiudad = 1 | 2 | 3;

/** Edificios del Hito 1 (Era I, sin el Campamento, que llega con los mercenarios). */
export type Edificio = 'almacen' | 'mercado';

export type ClimaId = string;

export interface Clima {
  id: ClimaId;
  nombre: string;
  /** Se suma al rinde de cada región trabajada de ese bien (el rinde no baja de 0). */
  efecto: Partial<Record<BienBasico, number>>;
  /** Peso en el sorteo. */
  peso: number;
}

export interface CostoObra {
  costo: Canasta;
  /** Puntos de trabajo: cada poblador en obra aporta 1 por ronda. */
  trabajo: number;
}

/** Todos los números del juego. El valor por defecto es REGLAS, en src/datos/reglas.ts. */
export interface Reglas {
  rondasMax: number;
  prestigioMeta: number;
  inicio: { moneda: number; deposito: Canasta; poblacion: number };
  topePoblacion: Record<NivelCiudad, number>;
  espaciosEdificios: Record<NivelCiudad, number>;
  /** Rinde de una región trabajada = max(0, calidad × factor del bien + efecto del clima). */
  rindeFactor: Record<BienBasico, number>;
  granoPorPoblador: number;
  /** Crecer cuesta este factor × la población actual de la ciudad, en grano. */
  factorGranoCrecer: number;
  fundar: {
    costo: Canasta;
    moneda: number;
    /** Distancia máxima por tierra, en saltos, desde la región de una ciudad propia. */
    distanciaTierra: number;
    /** Distancia máxima en línea recta (unidades del mapa) entre centros, para fundar por mar. */
    distanciaMar: number;
    /** Moneda extra si la fundación solo es posible por mar. */
    recargoPorMar: number;
    poblacionInicial: number;
    /** Población mínima que tiene que tener la ciudad de origen (0 = sin requisito). */
    poblacionMinima: number;
    /** Pobladores que la ciudad de origen pierde al fundar: los colonos (0 = ninguno). */
    colonos: number;
  };
  edificios: Record<Edificio, CostoObra>;
  /** Mejora HACIA ese nivel. Si falta, esa mejora no está disponible todavía. */
  mejora: Partial<Record<NivelCiudad, CostoObra & { poblacionMinima: number }>>;
  deposito: { topeBase: number; topePorAlmacen: number };
  precioBase: Record<Bien, number>;
  mercado: {
    /** El que vende cobra (100 − esto)% del precio de ejecución. */
    diferencialPct: number;
    /** Por cada unidad neta comprada entre todos, el precio sube esta cantidad de milésimas. */
    sensibilidadPorMil: number;
    /** Cada ronda el precio recorre este % de la distancia hacia su precio base. */
    reversionPct: number;
    /** Límites del precio, como % del precio base. */
    pisoPct: number;
    techoPct: number;
    /** Unidades que un imperio puede operar por ronda (compras + ventas, todos los bienes). */
    cupoBase: number;
    cupoPorMercado: number;
    cupoMax: number;
  };
  climas: Clima[];
  pronostico: { aciertoPct1: number; aciertoPct2: number };
  /** Puntos de prestigio por ciudad según su nivel. */
  prestigioPorNivel: Record<NivelCiudad, number>;
}

// ---------- Clima ----------

/**
 * Los tres arreglos tienen una entrada por ronda (índice = ronda − 1).
 * - secuencia: el clima real de cada ronda. OCULTO para los jugadores, salvo la ronda actual.
 * - pronostico1[i]: lo que se anuncia UNA ronda antes sobre la ronda i+1.
 * - pronostico2[i]: lo que se anuncia DOS rondas antes sobre la ronda i+1.
 * Se generan completos al crear la partida (ver index.ts), así no cambian al recargar.
 */
export interface EstadoClima {
  secuencia: ClimaId[];
  pronostico1: ClimaId[];
  pronostico2: ClimaId[];
}

// ---------- Ciudades ----------

/**
 * Qué hace un poblador. Lista con discriminante para poder sumar tareas en hitos
 * siguientes (taller, navegante, soldado) sin romper el formato.
 */
export type Tarea = { tarea: 'region'; region: RegionId } | { tarea: 'obra' };

export type Obra =
  | { tipo: 'edificio'; edificio: Edificio; hecho: number; total: number }
  | { tipo: 'mejora'; hecho: number; total: number };

export interface Ciudad {
  id: CiudadId;
  imperio: ImperioId;
  /** Región donde está asentada. */
  region: RegionId;
  nivel: NivelCiudad;
  poblacion: number;
  /** Pobladores que no comieron al cierre de la ronda anterior: esta ronda no trabajan. */
  hambrientos: number;
  /** Regiones que puede trabajar: la propia y las adyacentes reclamadas al fundar. Fijo. */
  territorio: RegionId[];
  /**
   * Una entrada por poblador ocupado, EN ORDEN DE PRIORIDAD. Los pobladores sin entrada
   * están ociosos. Si hay hambrientos, solo se ejecutan las primeras
   * (poblacion − hambrientos) tareas: los ociosos absorben el hambre primero y después
   * se cae lo último de la lista. Por eso conviene poner el grano adelante.
   * Invariantes: tareas.length <= poblacion; ninguna región repetida; toda región está
   * en `territorio`.
   */
  tareas: Tarea[];
  edificios: Edificio[];
  obra: Obra | null;
}

// ---------- Imperios y mercado ----------

export interface Imperio {
  id: ImperioId;
  nombre: string;
  moneda: number;
  /** Todos los bienes presentes (los que no hay valen 0). El depósito es del imperio. */
  deposito: Record<Bien, number>;
  era: 1 | 2 | 3;
}

export interface Mercado {
  /** Precio de apertura de la ronda actual. Entero. */
  precio: Record<Bien, number>;
  /** Precio de apertura de la ronda anterior (para mostrar la tendencia). */
  precioAnterior: Record<Bien, number>;
}

// ---------- Estado ----------

export interface Estado {
  /** Versión del formato, para el guardado. */
  version: 1;
  semilla: number;
  reglas: Reglas;
  /** Ronda en curso, de 1 a reglas.rondasMax. */
  ronda: number;
  /** Estado del generador de azar. */
  azar: number;
  mapa: Mapa;
  clima: EstadoClima;
  imperios: Imperio[];
  /** ciudades[i].id === i. Las ciudades nunca se borran. */
  ciudades: Ciudad[];
  mercado: Mercado;
  terminado: boolean;
  ganador: ImperioId | null;
}

// ---------- Órdenes ----------

export type Orden =
  /** Reemplaza la lista completa de tareas de una ciudad. */
  | { tipo: 'asignar'; ciudad: CiudadId; tareas: Tarea[] }
  /** Empieza un edificio. Una obra por ciudad a la vez. */
  | { tipo: 'construir'; ciudad: CiudadId; edificio: Edificio }
  /** Empieza la mejora de nivel de la ciudad. */
  | { tipo: 'mejorar'; ciudad: CiudadId }
  /** Pide sumar un poblador al cierre de la ronda, si sobra grano después de comer. */
  | { tipo: 'crecer'; ciudad: CiudadId }
  /** Funda una colonia en una región libre. */
  | { tipo: 'fundar'; region: RegionId }
  /** Orden de mercado: cantidad > 0 compra, cantidad < 0 vende. */
  | { tipo: 'mercado'; bien: Bien; cantidad: number };

/**
 * Lo que un imperio decide en la planificación. Es un objeto (y no una lista suelta)
 * para poder sumarle campos en hitos siguientes sin romper el formato.
 */
export interface Plan {
  ordenes: Orden[];
}

export type CodigoRechazo =
  | 'ciudad_inexistente'
  | 'ciudad_ajena'
  | 'asignacion_invalida'
  | 'obra_en_curso'
  | 'edificio_repetido'
  | 'sin_espacio'
  | 'mejora_no_disponible'
  | 'poblacion_insuficiente'
  | 'faltan_bienes'
  | 'falta_moneda'
  | 'tope_poblacion'
  | 'crecer_repetido'
  | 'region_ocupada'
  | 'region_lejana'
  | 'sin_colonos'
  /** Solo en prever(): una orden de mercado que quedó en 0 porque no quedaba cupo. */
  | 'sin_cupo'
  | 'cantidad_invalida';

export interface Rechazo {
  codigo: CodigoRechazo;
  /** Texto corto en castellano, listo para mostrar. */
  motivo: string;
}

// ---------- Eventos ----------

/** Lo que pasó en la ronda: alimenta la tarjeta de resumen y las métricas del simulador. */
export type Evento =
  | { tipo: 'clima'; clima: ClimaId }
  | { tipo: 'rechazo'; imperio: ImperioId; orden: Orden; rechazo: Rechazo }
  | { tipo: 'produccion'; imperio: ImperioId; bien: BienBasico; cantidad: number }
  /** cantidad con signo (+ compra, − venta); moneda con signo (− pagó, + cobró). */
  | { tipo: 'mercado'; imperio: ImperioId; bien: Bien; cantidad: number; moneda: number }
  | { tipo: 'precio'; bien: Bien; antes: number; despues: number }
  | { tipo: 'obraIniciada'; imperio: ImperioId; ciudad: CiudadId; obra: Obra }
  | { tipo: 'obraTerminada'; imperio: ImperioId; ciudad: CiudadId; obra: Obra }
  /** origen: la ciudad de la que salieron los colonos. */
  | { tipo: 'fundacion'; imperio: ImperioId; ciudad: CiudadId; region: RegionId; origen: CiudadId }
  | { tipo: 'consumo'; imperio: ImperioId; grano: number }
  | { tipo: 'hambre'; imperio: ImperioId; ciudad: CiudadId; pobladores: number }
  | { tipo: 'crecimiento'; imperio: ImperioId; ciudad: CiudadId }
  | { tipo: 'desperdicio'; imperio: ImperioId; bien: Bien; cantidad: number }
  | { tipo: 'fin'; ganador: ImperioId };

export interface ResultadoRonda {
  estado: Estado;
  /** TODOS los eventos. Solo para el simulador y las pruebas: a un jugador se le pasa eventosPara(). */
  eventos: Evento[];
}

// ---------- Prestigio ----------

export interface DesglosePrestigio {
  total: number;
  /** Puntos por ciudades de nivel 2 y 3. */
  ciudades: number;
}

// ---------- Vista ----------

/** Lo que se ve de un imperio rival. Lista blanca: campo que no está acá, no se ve. */
export interface ImperioVisible {
  id: ImperioId;
  nombre: string;
  era: 1 | 2 | 3;
  moneda: number;
  prestigio: number;
}

/** Lo que se ve de una ciudad rival. Lista blanca. */
export interface CiudadVisible {
  id: CiudadId;
  imperio: ImperioId;
  region: RegionId;
  nivel: NivelCiudad;
  poblacion: number;
  territorio: RegionId[];
  edificios: Edificio[];
}

/**
 * Lo que un imperio puede ver. Es lo ÚNICO que reciben la IA y la interfaz.
 * Se arma copiando campo por campo: nunca se pasa un objeto del Estado entero.
 */
export interface Vista {
  yo: ImperioId;
  ronda: number;
  reglas: Reglas;
  mapa: Mapa;
  climaActual: ClimaId;
  /** Pronóstico para la ronda siguiente y la subsiguiente (null si ya no hay más rondas). */
  pronostico: [ClimaId | null, ClimaId | null];
  /** Mi imperio, completo. */
  imperio: Imperio;
  /** Mis ciudades, completas. */
  ciudades: Ciudad[];
  miPrestigio: DesglosePrestigio;
  rivales: ImperioVisible[];
  ciudadesRivales: CiudadVisible[];
  mercado: Mercado;
  terminado: boolean;
  ganador: ImperioId | null;
}

// ---------- Previsión (Hito 2: consultas para la interfaz) ----------

/** Qué pasaría con MI imperio si la ronda se resolviera ahora con un plan. Ver prever() en index.ts. */
export interface Prevision {
  /** Mi imperio como quedaría al cierre de la ronda (moneda y depósito estimados). */
  imperio: Imperio;
  /** Mis ciudades como quedarían al cierre (incluye las que se fundarían). */
  ciudades: Ciudad[];
  /** Mis eventos de la ronda, con el mismo formato que eventosPara(): producción, mercado,
   *  rechazos, obras, fundaciones, consumo, hambre, crecimiento, desperdicio. Sin 'clima',
   *  'precio' ni 'fin'. */
  eventos: Evento[];
  /** Por cada orden del plan, en el mismo orden: null si se cumpliría, o el rechazo. */
  rechazos: (Rechazo | null)[];
  /** Unidades de cupo de mercado usadas por el plan (después de recortes) y cupo total. */
  cupoUsado: number;
  cupoTotal: number;
}

export interface OpcionFundar {
  region: RegionId;
  /** Ciudad de la que saldrían los colonos; null si ninguna de las que alcanzan tiene población. */
  origen: CiudadId | null;
  porMar: boolean;
  /** Moneda que costaría (incluye el recargo por mar si corresponde). */
  moneda: number;
  /** Territorio que tendría la colonia si se fundara ahora (su región + vecinas libres). */
  territorio: RegionId[];
  /** null si hoy se puede; si no, por qué (sin_colonos, faltan_bienes, falta_moneda). */
  rechazo: Rechazo | null;
}

// ---------- IA ----------

/**
 * Firma de cualquier rival. Recibe solo la Vista y un Azar propio, que el que lo llama
 * deriva de la semilla, el imperio y la ronda. Prohibido Math.random y Date.
 */
export type Decisor = (vista: Vista, azar: Azar) => Plan;
