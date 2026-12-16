/**
 * GENERADOR DE MAPAS.
 *
 *   generarMapa(semilla, { regiones? }) → Mapa
 *
 * Determinista: todo el azar sale de un Azar creado con la semilla. Si un intento de
 * geografia no cumple los invariantes, se reintenta con un Azar derivado del mismo
 * generador (intento 1, 2, 3...), asi la misma semilla siempre da el mismo mapa.
 */
import { Azar } from '../nucleo/azar.ts';
import type { Mapa, Punto, Region } from '../nucleo/tipos.ts';
import { MAPA } from '../datos/reglas.ts';
import { ajustarInicios, asignarBienes } from './bienes.ts';
import type { RangoGrano } from './bienes.ts';
import { generarGeografia } from './geografia.ts';
import type { Geografia } from './geografia.ts';
import { area, areaConSigno, centroide } from './geometria.ts';
import { elegirInicios, territorio } from './inicios.ts';
import { PARAMETROS_MAPA as P, minimoPorBien, tamanoTerritorio } from './parametros.ts';
import { problemasDelMapa } from './verificar.ts';

export interface DetalleGeneracion {
  mapa: Mapa;
  /** Intentos usados (1 = salio a la primera). */
  intentos: number;
  /** Motivo de descarte de cada intento fallido, en orden. */
  descartes: string[];
}

const redondear = (v: number): number => Math.round(v * 100) / 100;

interface Tierra {
  /** Celda de cada region (region k = celda deTierra[k]). */
  deTierra: number[];
  vecinos: number[][];
  costera: boolean[];
  poligonos: Punto[][];
  centros: Punto[];
}

/** Un intento completo. Devuelve el mapa o el motivo por el que no sirve. */
function intentarMapa(azar: Azar, n: number, grano: RangoGrano): Mapa | string {
  const geo = generarGeografia(azar.derivar(10), n);
  if (typeof geo === 'string') return geo;

  // Inicios: entre las regiones costeras cuyo territorio ya tiene un tamaño valido.
  // (Se probo retocar la costa para agrandar territorios chicos: bajaba los intentos
  // promedio de 3,05 a 3,00 con 44 regiones, asi que no se dejo.)
  const [tamMin, tamMax] = tamanoTerritorio(n);
  const { vecinos, costera, poligonos, centros, deTierra } = armarTierra(geo);
  const inicios = elegirInicios(vecinos, costera, centros, tamMin, tamMax);
  if (inicios === null) return 'no hay cuatro inicios compatibles';

  const { bien, calidad } = asignarBienes(azar.derivar(20), centros);
  const territorios = inicios.map((r) => territorio(vecinos, r));
  const fallo = ajustarInicios(azar.derivar(30), territorios, bien, calidad, vecinos, minimoPorBien(n), grano);
  if (fallo !== null) return fallo;

  // Imperios en orden de reloj alrededor del centro del mundo, empezando por el norte.
  const angulo = (r: number): number => {
    const c = centros[r]!;
    const a = Math.atan2(c.x - MAPA.ancho / 2, -(c.y - MAPA.alto / 2));
    return a < 0 ? a + 2 * Math.PI : a;
  };
  const iniciosOrdenados = inicios.slice().sort((a, b) => angulo(a) - angulo(b) || a - b);

  const regiones: Region[] = deTierra.map((_, k) => ({
    id: k,
    bien: bien[k]!,
    calidad: calidad[k]!,
    vecinos: vecinos[k]!,
    costera: costera[k]!,
    centro: { x: redondear(centros[k]!.x), y: redondear(centros[k]!.y) },
    poligono: poligonos[k]!,
  }));
  const mapa: Mapa = { ancho: MAPA.ancho, alto: MAPA.alto, regiones, inicios: iniciosOrdenados };

  const problemas = problemasDelMapa(mapa, n, grano);
  if (problemas.length > 0) return `verificacion: ${problemas[0]}`;
  // Control extra: el redondeo no puede haber achicado ninguna region a nada.
  if (regiones.some((r) => area(r.poligono) <= 0)) return 'poligono degenerado tras redondear';
  return mapa;
}

/** Numera las regiones de tierra en orden de lectura y arma sus datos a partir de las celdas. */
function armarTierra(geo: Geografia): Tierra {
  const { celdas, ady, tierra } = geo;
  // De arriba abajo, de izquierda a derecha.
  const deTierra = celdas
    .map((_, i) => i)
    .filter((i) => tierra[i])
    .sort((a, b) => celdas[a]!.centro.y - celdas[b]!.centro.y || celdas[a]!.centro.x - celdas[b]!.centro.x || a - b);
  const idDe = new Map<number, number>();
  deTierra.forEach((c, k) => idDe.set(c, k));

  const vecinos: number[][] = [];
  const costera: boolean[] = [];
  const poligonos: Punto[][] = [];
  const centros: Punto[] = [];
  for (const c of deTierra) {
    const ad = ady[c]!;
    vecinos.push(ad.filter((j) => tierra[j]).map((j) => idDe.get(j)!).sort((a, b) => a - b));
    costera.push(ad.some((j) => !tierra[j]));
    let pol = celdas[c]!.poligono.map((q) => ({ x: redondear(q.x), y: redondear(q.y) }));
    if (areaConSigno(pol) < 0) pol = pol.reverse();
    poligonos.push(pol);
    centros.push(centroide(pol));
  }
  return { deTierra, vecinos, costera, poligonos, centros };
}

export interface OpcionesMapa {
  /** Regiones de tierra. Por defecto MAPA.regionesObjetivo. */
  regiones?: number;
  /**
   * Suma de calidad de grano admitida en el territorio de cada inicio, ambos incluidos.
   * Por defecto MAPA.granoInicial. Con { min: 1, max: 99 } el resultado es identico al del
   * generador anterior a esta condicion (misma semilla, mismo mapa).
   */
  granoInicial?: RangoGrano;
}

/** Igual que generarMapa, pero informa cuantos intentos hicieron falta y por que se descartaron. */
export function generarMapaConDetalle(semilla: number, opciones?: OpcionesMapa): DetalleGeneracion {
  const n = opciones?.regiones ?? MAPA.regionesObjetivo;
  if (!Number.isInteger(n) || n < 20 || n > 80) {
    throw new Error(`generarMapa: cantidad de regiones fuera de rango (${n}); se admite de 20 a 80`);
  }
  const g = opciones?.granoInicial ?? MAPA.granoInicial;
  const grano: RangoGrano = { min: g.min, max: g.max };
  // El grano siempre esta presente (suma 1 o mas) y un territorio de 6 regiones suma 18 como mucho.
  if (!Number.isInteger(grano.min) || !Number.isInteger(grano.max) || grano.min < 1 || grano.max < grano.min || grano.min > 18) {
    throw new Error(`generarMapa: granoInicial invalido (${grano.min}..${grano.max})`);
  }
  const raiz = new Azar(semilla);
  const descartes: string[] = [];
  for (let intento = 1; intento <= P.maxIntentos; intento++) {
    const r = intentarMapa(raiz.derivar(intento), n, grano);
    if (typeof r !== 'string') return { mapa: r, intentos: intento, descartes };
    descartes.push(r);
  }
  throw new Error(
    `generarMapa: no se logro un mapa valido en ${P.maxIntentos} intentos (semilla ${semilla}, ${n} regiones, grano ${grano.min}..${grano.max})`,
  );
}

export function generarMapa(semilla: number, opciones?: OpcionesMapa): Mapa {
  return generarMapaConDetalle(semilla, opciones).mapa;
}
