/**
 * LOS NÚMEROS DEL JUEGO, en un solo lugar.
 *
 * Son VALORES INICIALES DE DISEÑO, no resultados de pruebas (ver GDD).
 * El balance se ajusta acá, sin tocar las reglas. Cada cambio se anota en REGISTRO.md
 * con el reporte de simulación que lo justifica.
 *
 * Escala de la moneda: todo es entero. El precio base del grano es 30 (no 3) para que el
 * diferencial del 10% y los movimientos de precio no se pierdan en el redondeo.
 */
import type { Reglas } from '../nucleo/tipos.ts';

export const IMPERIOS = 4;

export const REGLAS: Reglas = {
  rondasMax: 24,
  prestigioMeta: 10,

  inicio: {
    moneda: 200,
    deposito: { grano: 6, madera: 4, piedra: 2 },
    /** Población de la capital al empezar (nivel Colonia). */
    poblacion: 2,
  },

  topePoblacion: { 1: 3, 2: 6, 3: 9 },
  espaciosEdificios: { 1: 2, 2: 4, 3: 6 },

  /**
   * El grano rinde doble. Motivo: con rinde = calidad y 1 de grano por poblador, una región
   * de grano de calidad 1 alimenta solo a quien la trabaja y el arranque queda trabado
   * (ver REGISTRO.md, crítica del contrato). PROPUESTO: pendiente de aprobación de Felipe
   * con los datos de simulación.
   */
  rindeFactor: { grano: 2, madera: 1, piedra: 1, cobre: 1, lino: 1 },
  granoPorPoblador: 1,
  factorGranoCrecer: 2,

  fundar: {
    costo: { madera: 4, grano: 2 },
    moneda: 100,
    distanciaTierra: 2,
    distanciaMar: 450,
    recargoPorMar: 50,
    poblacionInicial: 1,
    /**
     * Fundar cuesta un colono: sale de una ciudad propia con 3 o más pobladores.
     * Motivo: con las reglas anteriores la primera fundación caía en la ronda 1 (mediana,
     * 1.000 partidas) y la tierra libre se repartía por sorteo antes de que nadie decidiera
     * nada. PROPUESTO: pendiente de aprobación de Felipe con los datos de simulación.
     */
    poblacionMinima: 3,
    colonos: 1,
  },

  edificios: {
    almacen: { costo: { madera: 3, piedra: 1 }, trabajo: 2 },
    mercado: { costo: { madera: 3, piedra: 2 }, trabajo: 3 },
  },

  /** La Metrópoli (nivel 3) se habilita en el Hito 3: pide elaborados. */
  mejora: {
    2: { costo: { piedra: 4, madera: 4 }, trabajo: 4, poblacionMinima: 3 },
  },

  deposito: { topeBase: 8, topePorAlmacen: 4 },

  precioBase: {
    grano: 30,
    madera: 30,
    piedra: 40,
    cobre: 50,
    lino: 30,
    bronce: 120,
    purpura: 100,
    estatuas: 140,
  },

  mercado: {
    diferencialPct: 10,
    sensibilidadPorMil: 40,
    reversionPct: 10,
    pisoPct: 40,
    techoPct: 300,
    cupoBase: 4,
    cupoPorMercado: 2,
    cupoMax: 10,
  },

  climas: [
    { id: 'calma', nombre: 'Calma', efecto: {}, peso: 8 },
    { id: 'buena_cosecha', nombre: 'Buena cosecha', efecto: { grano: 1 }, peso: 3 },
    { id: 'sequia', nombre: 'Sequía', efecto: { grano: -1 }, peso: 3 },
    { id: 'lluvias', nombre: 'Lluvias', efecto: { madera: 1, lino: 1 }, peso: 2 },
    { id: 'plaga', nombre: 'Plaga', efecto: { lino: -1 }, peso: 2 },
    { id: 'veta_rica', nombre: 'Veta rica', efecto: { cobre: 1 }, peso: 2 },
    { id: 'derrumbe', nombre: 'Derrumbe', efecto: { piedra: -1 }, peso: 2 },
  ],

  pronostico: { aciertoPct1: 70, aciertoPct2: 50 },

  prestigioPorNivel: { 1: 0, 2: 1, 3: 2 },
};

/** Parámetros del generador de mapas (no viajan en el estado: el mapa se genera antes). */
export const MAPA = {
  /** Regiones de tierra buscadas. Sujeto a la prueba de legibilidad del Hito 2. */
  regionesObjetivo: 44,
  /** Proporción ancho:alto del mundo. */
  ancho: 1000,
  alto: 1250,
  /** Cuántas regiones mínimas de cada bien tiene que haber en el mapa. */
  minimoPorBien: 6,
  /**
   * Suma de calidad de las regiones de grano en el territorio de cada inicio.
   * Motivo: con "al menos una región de grano" el 32% de los imperios arrancaba con un solo
   * grano de calidad 1 y ganaba el 6,7% de las veces; los que sumaban 8 ganaban el 75%
   * (1.000 partidas). PROPUESTO: pendiente de aprobación de Felipe.
   */
  granoInicial: { min: 2, max: 4 },
} as const;
