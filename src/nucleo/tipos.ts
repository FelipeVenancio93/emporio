/**
 * CONTRATO DEL NÚCLEO — Hito 1
 *
 * Estos tipos son la frontera entre nucleo, mapa, ia, sim y (después) ui.
 * Cambiar algo de acá es un cambio estructural: lo decide el orquestador.
 *
 * Reglas generales:
 * - El Estado es un objeto plano serializable a JSON (sin clases, sin Map, sin Date).
 * - Las funciones del núcleo son puras: no modifican el Estado que reciben.
 * - Todo el azar sale de `Estado.azar` a través de la clase Azar.
 * - Los números del juego viven en src/datos/reglas.ts, nunca escritos en las reglas.
 */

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

// ---------- Clima ----------

export type ClimaId = string;

export interface Clima {
  id: ClimaId;
  nombre: string;
  /** Se suma al rinde de cada región trabajada de ese bien (el rinde no baja de 0). */
  efecto: Partial<Record<BienBasico, number>>;
}

/**
 * Los tres arreglos tienen una entrada por ronda (índice = ronda - 1).
 * - secuencia: el clima real de cada ronda. OCULTO para los jugadores, salvo la ronda actual.
 * - pronostico1[i]: lo que se anuncia UNA ronda antes sobre la ronda i+1.
 * - pronostico2[i]: lo que se anuncia DOS rondas antes sobre la ronda i+1.
 * Se generan completos al crear la partida, así el pronóstico no cambia al recargar.
 */
export interface EstadoClima {
  secuencia: ClimaId[];
  pronostico1: ClimaId[];
  pronostico2: ClimaId[];
}

// ---------- Ciudades ----------

/** 1 = Colonia, 2 = Ciudad, 3 = Metrópoli. */
export type NivelCiudad = 1 | 2 | 3;

/** Edificios disponibles en el Hito 1 (Era I, sin el Campamento, que llega con los mercenarios). */
export type Edificio = 'almacen' | 'mercado';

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
  /** Regiones trabajadas ahora, un poblador por región. Subconjunto de territorio, sin repetir. */
  trabajo: RegionId[];
  /** Pobladores asignados a la obra en curso. */
  enObra: number;
  edificios: Edificio[];
  obra: Obra | null;
}
// Invariante: trabajo.length + enObra <= poblacion. El resto son pobladores ociosos.

// ---------- Imperios y mercado ----------

export interface Imperio {
  id: ImperioId;
  nombre: string;
  moneda: number;
  /** Todos los bienes presentes (los que no hay valen 0). El depósito es del imperio, no de la ciudad. */
  deposito: Record<Bien, number>;
  era: 1 | 2 | 3;
}

export interface Mercado {
  /** Precio de apertura de la ronda actual. */
  precio: Record<Bien, number>;
  /** Precio de apertura de la ronda anterior (para mostrar la tendencia). */
  precioAnterior: Record<Bien, number>;
}

// ---------- Estado ----------

export interface Estado {
  /** Versión del formato, para el guardado. */
  version: 1;
  semilla: number;
  /** Ronda en curso, de 1 a RONDAS_MAX. */
  ronda: number;
  /** Estado del generador de azar. */
  azar: number;
  mapa: Mapa;
  clima: EstadoClima;
  imperios: Imperio[];
  ciudades: Ciudad[];
  mercado: Mercado;
  terminado: boolean;
  ganador: ImperioId | null;
}

// ---------- Órdenes ----------

/**
 * Lo que un imperio decide en la fase de planificación.
 * Las órdenes de un plan se aplican en el orden en que vienen.
 */
export type Orden =
  /** Reemplaza la asignación completa de pobladores de una ciudad. */
  | { tipo: 'asignar'; ciudad: CiudadId; trabajo: RegionId[]; enObra: number }
  /** Empieza un edificio. Paga el costo al momento. Una obra por ciudad a la vez. */
  | { tipo: 'construir'; ciudad: CiudadId; edificio: Edificio }
  /** Empieza la mejora de nivel de la ciudad. Paga el costo al momento. */
  | { tipo: 'mejorar'; ciudad: CiudadId }
  /** Pide sumar un poblador al cierre de la ronda, si sobra grano después de comer. */
  | { tipo: 'crecer'; ciudad: CiudadId }
  /** Funda una colonia en una región libre. Paga el costo al momento. */
  | { tipo: 'fundar'; region: RegionId }
  /** Orden de mercado: cantidad > 0 compra, cantidad < 0 vende. */
  | { tipo: 'mercado'; bien: Bien; cantidad: number };

export type Plan = Orden[];

// ---------- Eventos ----------

/** Lo que pasó en la ronda: alimenta la tarjeta de resumen y las métricas del simulador. */
export type Evento =
  | { tipo: 'clima'; clima: ClimaId }
  | { tipo: 'rechazo'; imperio: ImperioId; orden: Orden; motivo: string }
  | { tipo: 'produccion'; imperio: ImperioId; bien: BienBasico; cantidad: number }
  | { tipo: 'mercado'; imperio: ImperioId; bien: Bien; cantidad: number; moneda: number }
  | { tipo: 'precio'; bien: Bien; antes: number; despues: number }
  | { tipo: 'obraTerminada'; imperio: ImperioId; ciudad: CiudadId; obra: Obra }
  | { tipo: 'fundacion'; imperio: ImperioId; ciudad: CiudadId; region: RegionId }
  | { tipo: 'consumo'; imperio: ImperioId; grano: number }
  | { tipo: 'hambre'; imperio: ImperioId; ciudad: CiudadId; pobladores: number }
  | { tipo: 'crecimiento'; imperio: ImperioId; ciudad: CiudadId }
  | { tipo: 'desperdicio'; imperio: ImperioId; bien: Bien; cantidad: number }
  | { tipo: 'fin'; ganador: ImperioId };

export interface ResultadoRonda {
  estado: Estado;
  eventos: Evento[];
}

// ---------- Prestigio ----------

export interface DesglosePrestigio {
  total: number;
  /** Puntos por ciudades de nivel 2 y 3. */
  ciudades: number;
}

// ---------- Vista ----------

/**
 * Lo que un imperio puede ver. Es lo ÚNICO que recibe la IA (y después la interfaz):
 * así ninguna IA puede hacer trampa leyendo información oculta.
 * En el Hito 1 lo único oculto es el clima futuro.
 */
export interface Vista {
  yo: ImperioId;
  ronda: number;
  mapa: Mapa;
  climaActual: ClimaId;
  /** Pronóstico para la ronda siguiente y la subsiguiente (null si ya no hay más rondas). */
  pronostico: [ClimaId | null, ClimaId | null];
  imperios: Imperio[];
  ciudades: Ciudad[];
  mercado: Mercado;
  terminado: boolean;
  ganador: ImperioId | null;
}
