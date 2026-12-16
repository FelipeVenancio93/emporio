/**
 * Mapas chicos hechos a mano para las pruebas del nucleo (no dependen de src/mapa).
 * Grilla de celdas cuadradas de 200 unidades: region id = fila * columnas + columna,
 * centro en (100 + 200·col, 100 + 200·fila), vecinos por los cuatro lados.
 */
import type { BienBasico, Mapa, Region, RegionId } from '../../src/nucleo/tipos.ts';

export interface OpcionesGrilla {
  filas: number;
  columnas: number;
  inicios: RegionId[];
  /** Bien y calidad de cada region (por id). Por defecto: grano calidad 1. */
  bien?: (id: RegionId) => BienBasico;
  calidad?: (id: RegionId) => 1 | 2 | 3;
  /** Por defecto: toda region del borde de la grilla es costera. */
  costera?: (id: RegionId) => boolean;
}

export function mapaGrilla(op: OpcionesGrilla): Mapa {
  const { filas, columnas } = op;
  const regiones: Region[] = [];
  for (let f = 0; f < filas; f++) {
    for (let c = 0; c < columnas; c++) {
      const id = f * columnas + c;
      const vecinos: RegionId[] = [];
      if (f > 0) vecinos.push(id - columnas);
      if (c > 0) vecinos.push(id - 1);
      if (c < columnas - 1) vecinos.push(id + 1);
      if (f < filas - 1) vecinos.push(id + columnas);
      const borde = f === 0 || c === 0 || f === filas - 1 || c === columnas - 1;
      const x0 = 200 * c;
      const y0 = 200 * f;
      regiones.push({
        id,
        bien: op.bien?.(id) ?? 'grano',
        calidad: op.calidad?.(id) ?? 1,
        vecinos,
        costera: op.costera?.(id) ?? borde,
        centro: { x: x0 + 100, y: y0 + 100 },
        poligono: [
          { x: x0, y: y0 },
          { x: x0 + 200, y: y0 },
          { x: x0 + 200, y: y0 + 200 },
          { x: x0, y: y0 + 200 },
        ],
      });
    }
  }
  return { ancho: 200 * columnas, alto: 200 * filas, regiones, inicios: op.inicios.slice() };
}

const BIENES_CICLO: BienBasico[] = ['grano', 'madera', 'piedra', 'cobre', 'lino'];

/**
 * 12 regiones (3 filas × 4 columnas), 4 inicios costeros en las esquinas (0, 3, 8, 11).
 *   0  1  2  3
 *   4  5  6  7
 *   8  9 10 11
 * Las esquinas son grano de calidad 2; el resto va rotando los bienes. 5 y 6 son interiores.
 */
export function mapaDoce(): Mapa {
  const esquinas = [0, 3, 8, 11];
  return mapaGrilla({
    filas: 3,
    columnas: 4,
    inicios: esquinas,
    bien: (id) => (esquinas.includes(id) ? 'grano' : (BIENES_CICLO[id % 5] as BienBasico)),
    calidad: (id) => (esquinas.includes(id) ? 2 : (((id % 3) + 1) as 1 | 2 | 3)),
  });
}

/**
 * 10 regiones (2 filas × 5 columnas), 2 imperios con inicio en 0 y 4.
 *   0  1  2  3  4
 *   5  6  7  8  9
 * Bienes: 0 y 4 grano (calidad 2), 1 madera, 2 piedra, 3 madera, 5 lino, 6 cobre,
 * 7 piedra, 8 cobre, 9 lino. Todas costeras (estan en el borde).
 * Desde la capital 0: territorio {0, 1, 5}; region 2 a 2 saltos por tierra; region 7 solo
 * por mar (3 saltos, centro a 447 unidades); region 8 fuera de alcance.
 */
export function mapaDos(): Mapa {
  const bienes: BienBasico[] = ['grano', 'madera', 'piedra', 'madera', 'grano', 'lino', 'cobre', 'piedra', 'cobre', 'lino'];
  return mapaGrilla({
    filas: 2,
    columnas: 5,
    inicios: [0, 4],
    bien: (id) => bienes[id] as BienBasico,
    calidad: (id) => (id === 0 || id === 4 ? 2 : 1),
  });
}

/** Un solo imperio en una grilla 2×3 (para la prueba anti-exploit). */
export function mapaUno(): Mapa {
  return mapaGrilla({ filas: 2, columnas: 3, inicios: [0] });
}
