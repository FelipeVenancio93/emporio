/**
 * PARAMETROS DEL GENERADOR DE MAPAS.
 *
 * Son numeros tecnicos del generador (geometria, forma de la costa, reparto de bienes).
 * Los numeros de diseño del juego (tamaño del mundo, regiones, minimo por bien) viven en
 * src/datos/reglas.ts (constante MAPA) y se leen de ahi.
 */
import { MAPA } from '../datos/reglas.ts';

export const PARAMETROS_MAPA = {
  // ---------- Geografia ----------
  /** Fraccion de las celdas de Voronoi que son tierra. El resto es mar (no se devuelve). */
  fraccionTierra: 0.65,
  /** Pasadas de relajacion de Lloyd sobre todos los puntos (tierra y mar). */
  iteracionesLloyd: 12,
  /** Largo minimo (en unidades del mapa) de un borde compartido para considerar vecinas dos celdas. */
  bordeMinimo: 6,
  /** Area minima de una region de tierra, como fraccion del area promedio de celda. */
  areaMinimaRelativa: 0.4,
  /** Compacidad minima (4*pi*area / perimetro^2; un circulo da 1, un cuadrado 0.785). */
  compacidadMinima: 0.5,

  /** Radios del mar interior, como fraccion del ancho y del alto del mundo. */
  radioMarX: 0.36,
  radioMarY: 0.36,
  /** Corrimiento maximo del centro del mar, como fraccion del ancho y del alto. */
  corrimientoMar: 0.05,
  /** Amplitud del ruido que vuelve irregular la costa. */
  amplitudRuido: 0.2,
  /** Penínsulas que entran en el mar: cantidad minima y maxima. */
  peninsulas: [1, 3] as const,
  /** Probabilidad de un estrecho que abre el mar interior hacia el borde del mundo. */
  probabilidadEstrecho: 0.5,

  /** Islas: el mapa final tiene entre islasMin e islasMax masas de tierra aparte de la principal. */
  islasMin: 2,
  islasMax: 5,
  /** La masa de tierra mas grande tiene al menos esta fraccion de las regiones de tierra. */
  tierraFirmeMinima: 0.7,
  /** Islas que se siembran a proposito (la geografia puede sumar alguna mas). */
  islasSembradas: [2, 4] as const,
  /** Celdas por isla sembrada. */
  tamanoIsla: [1, 3] as const,

  /** Reintentos de geografia antes de rendirse (cada uno deriva del mismo Azar). */
  maxIntentos: 200,

  // ---------- Bienes y calidad ----------
  /** Regiones de tierra por foco de bien (44 regiones dan 10 focos: dos por bien). */
  regionesPorFoco: 4.4,
  /** Probabilidad de calidad 1, 2 y 3. */
  probabilidadCalidad: [0.4, 0.4, 0.2] as const,

  // ---------- Inicios ----------
  inicios: 4,
  /**
   * Regiones del territorio inicial (la region y sus vecinas): 5 o 6, asi difieren en 1 como
   * maximo. En mapas chicos se baja a 4 o 5: ver tamanoTerritorio().
   */
  territorioMin: 5,
  territorioMax: 6,
  /** Desde esta cantidad de regiones rige territorioMin..territorioMax; debajo, uno menos. */
  regionesTerritorioCompleto: 38,
  /**
   * Distancia minima por tierra, en saltos, entre dos inicios de la misma masa de tierra.
   * Con 4 saltos los territorios (radio 1) no comparten regiones ni son adyacentes entre si.
   */
  distanciaMinima: 4,
  /** Distancia minima en linea recta entre los centros de dos inicios (alcance de fundar por mar). */
  separacionMinima: 450,
  /** Un bien es "abundante" en un territorio si la suma de sus calidades llega a esto. */
  umbralAbundancia: 3,
  /** Bienes abundantes por territorio (exactamente). */
  abundantes: 2,
  /** Bienes que tienen que faltar por completo en el territorio (como minimo). */
  faltantesMin: 2,
  /** Diferencia maxima entre la suma de calidades del mejor y del peor territorio. */
  diferenciaJusticia: 2,
} as const;

/**
 * Tamaño admitido del territorio inicial para un mapa de `regiones` regiones: [minimo, maximo].
 * Con 38 regiones o mas: [5, 6]. Con menos: [4, 5].
 * Por que: cuatro territorios de 5 que no se tocan entre si necesitan 20 regiones mas una
 * franja de separacion entre cada par, y ademas hay 2 o mas islas. Con 30 regiones casi no
 * queda margen; medido: con [5, 6] fallaban 60 de 100 semillas (200 intentos cada una),
 * con [4, 5] ninguna. La diferencia entre imperios sigue siendo de 1 region como maximo.
 */
export function tamanoTerritorio(regiones: number): readonly [number, number] {
  return regiones >= PARAMETROS_MAPA.regionesTerritorioCompleto
    ? [PARAMETROS_MAPA.territorioMin, PARAMETROS_MAPA.territorioMax]
    : [PARAMETROS_MAPA.territorioMin - 1, PARAMETROS_MAPA.territorioMax - 1];
}

/**
 * Minimo de regiones por bien para un mapa de `regiones` regiones.
 * MAPA.minimoPorBien esta pensado para MAPA.regionesObjetivo. En mapas mas chicos baja en
 * proporcion (redondeando hacia abajo, nunca menos de 1); en mapas mas grandes se mantiene.
 * Ejemplos: 44 → 6, 30 → 4, 50 → 6.
 */
export function minimoPorBien(regiones: number): number {
  const proporcional = Math.floor((MAPA.minimoPorBien * regiones) / MAPA.regionesObjetivo);
  return Math.max(1, Math.min(MAPA.minimoPorBien, proporcional));
}

/**
 * PARAMETROS DEL DIBUJO DEL MAPA (src/mapa/dibujo.ts). No cambian el Mapa ni las reglas:
 * solo la geometria con la que se dibuja.
 */
export const PARAMETROS_DIBUJO = {
  /** Desplazamiento del punto medio de cada arista de costa, como fraccion de su largo. */
  desplazamiento: 0.13,
  /** Aristas de costa mas largas que esto se parten en 2; mas largas que el doble, en 4. */
  largoParaPartir: 30,
  /** Pasadas de suavizado de Chaikin sobre cada tramo de costa. */
  pasadasSuavizado: 2,
  /** La costa deformada conserva al menos esta fraccion de la holgura que tenia la costa recta. */
  holguraMinima: 0.5,
  /** Cambio de area maximo que un tramo de costa puede causar, como fraccion del area de su region. */
  cambioAreaTramo: 0.06,
  /** Veces que se reduce a la mitad la deformacion de un tramo que no pasa los controles. */
  reintentos: 4,
  /** Precision (unidades del mapa) de la busqueda del ancla. */
  precisionAncla: 1,
} as const;
