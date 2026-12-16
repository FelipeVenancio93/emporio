/**
 * LOS NÚMEROS DEL JUEGO, en un solo lugar.
 *
 * Son VALORES INICIALES DE DISEÑO, no resultados de pruebas (ver GDD).
 * El balance se ajusta acá, sin tocar las reglas. Cada cambio se anota en REGISTRO.md
 * con el reporte de simulación que lo justifica.
 */
import type { Bien, Canasta, Clima, Edificio, NivelCiudad } from '../nucleo/tipos.ts';

// ---------- Partida ----------

export const IMPERIOS = 4;
export const RONDAS_MAX = 24;
export const PRESTIGIO_META = 10;

export const INICIO = {
  moneda: 20,
  deposito: { grano: 6, madera: 4, piedra: 2 } as Canasta,
  /** Población de la capital al empezar (nivel Colonia). */
  poblacion: 2,
} as const;

// ---------- Ciudades ----------

/** Índice = nivel de ciudad (el 0 no se usa). */
export const TOPE_POBLACION: Record<NivelCiudad, number> = { 1: 3, 2: 6, 3: 9 };
export const ESPACIOS_EDIFICIOS: Record<NivelCiudad, number> = { 1: 2, 2: 4, 3: 6 };

/** Cada poblador come esto por ronda. */
export const GRANO_POR_POBLADOR = 1;
/** Crecer cuesta este factor por la población actual de la ciudad, en grano. */
export const FACTOR_GRANO_CRECER = 2;

export const FUNDAR = {
  costo: { madera: 4, grano: 2 } as Canasta,
  moneda: 10,
  /** Distancia máxima por tierra (en saltos entre regiones) desde una ciudad propia. */
  distanciaTierra: 2,
  /** Si el imperio tiene una ciudad costera, puede fundar en cualquier región costera libre pagando este recargo. */
  recargoPorMar: 5,
  poblacionInicial: 1,
} as const;

export interface CostoObra {
  costo: Canasta;
  /** Puntos de trabajo: cada poblador en obra aporta 1 por ronda. */
  trabajo: number;
}

export const EDIFICIOS: Record<Edificio, CostoObra> = {
  almacen: { costo: { madera: 3, piedra: 1 }, trabajo: 2 },
  mercado: { costo: { madera: 3, piedra: 2 }, trabajo: 3 },
};

/** Mejora HACIA ese nivel. La Metrópoli (nivel 3) se habilita en el Hito 3: pide elaborados. */
export const MEJORA: Partial<Record<NivelCiudad, CostoObra & { poblacionMinima: number }>> = {
  2: { costo: { piedra: 4, madera: 4 }, trabajo: 4, poblacionMinima: 3 },
};

// ---------- Depósito ----------

export const DEPOSITO = {
  topeBase: 8,
  topePorAlmacen: 4,
} as const;

// ---------- Mercado ----------

export const PRECIO_BASE: Record<Bien, number> = {
  grano: 3,
  madera: 3,
  piedra: 4,
  cobre: 5,
  lino: 3,
  bronce: 12,
  purpura: 10,
  estatuas: 14,
};

export const MERCADO = {
  /** El que vende cobra precio × (1 − diferencial). El que compra paga el precio lleno. */
  diferencial: 0.1,
  /** Por cada unidad neta comprada entre todos, el precio sube esta fracción (y baja si el neto es venta). */
  sensibilidad: 0.04,
  /** Cada ronda el precio recorre esta fracción de la distancia hacia su precio base. */
  reversion: 0.1,
  /** Límites del precio, como múltiplos del precio base. */
  pisoFactor: 0.4,
  techoFactor: 3,
  /** Unidades que un imperio puede operar por ronda (compras + ventas, todos los bienes). */
  cupoBase: 4,
  cupoPorMercado: 2,
} as const;

// ---------- Clima ----------

export const CLIMAS: readonly (Clima & { peso: number })[] = [
  { id: 'calma', nombre: 'Calma', efecto: {}, peso: 8 },
  { id: 'buena_cosecha', nombre: 'Buena cosecha', efecto: { grano: 1 }, peso: 3 },
  { id: 'sequia', nombre: 'Sequía', efecto: { grano: -1 }, peso: 3 },
  { id: 'lluvias', nombre: 'Lluvias', efecto: { madera: 1, lino: 1 }, peso: 2 },
  { id: 'plaga', nombre: 'Plaga', efecto: { lino: -1 }, peso: 2 },
  { id: 'veta_rica', nombre: 'Veta rica', efecto: { cobre: 1 }, peso: 2 },
  { id: 'derrumbe', nombre: 'Derrumbe', efecto: { piedra: -1 }, peso: 2 },
];

export const PRONOSTICO = {
  /** Probabilidad de que el pronóstico a una ronda sea el clima real. */
  acierto1: 0.7,
  /** Ídem, a dos rondas. */
  acierto2: 0.5,
} as const;

// ---------- Prestigio ----------

export const PRESTIGIO = {
  /** Puntos por ciudad según su nivel. La Colonia no da. */
  porNivel: { 1: 0, 2: 1, 3: 2 } as Record<NivelCiudad, number>,
} as const;

// ---------- Mapa ----------

export const MAPA = {
  /** Regiones de tierra buscadas. Sujeto a la prueba de legibilidad del Hito 2. */
  regionesObjetivo: 44,
  /** Proporción ancho:alto del mundo. */
  ancho: 1000,
  alto: 1250,
  /** Cuántas regiones mínimas de cada bien tiene que haber en el mapa. */
  minimoPorBien: 6,
} as const;
