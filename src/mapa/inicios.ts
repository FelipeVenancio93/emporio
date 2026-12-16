/**
 * POSICIONES INICIALES: elige 4 regiones costeras con territorio de 4 a 7 regiones,
 * lo mas separadas posible entre si.
 */
import type { Punto, RegionId } from '../nucleo/tipos.ts';
import { PARAMETROS_MAPA as P } from './parametros.ts';

/** Saltos por tierra entre todas las regiones (Infinity si estan en masas de tierra distintas). */
export function saltosTierra(vecinos: readonly (readonly number[])[]): number[][] {
  return vecinos.map((_, origen) => {
    const d = vecinos.map(() => Infinity);
    d[origen] = 0;
    const cola = [origen];
    for (let k = 0; k < cola.length; k++) {
      const a = cola[k] as number;
      for (const b of vecinos[a]!) {
        if (d[b] === Infinity) {
          d[b] = d[a]! + 1;
          cola.push(b);
        }
      }
    }
    return d;
  });
}

/** Territorio de un inicio: la region y sus vecinas por tierra, ordenado. */
export function territorio(vecinos: readonly (readonly number[])[], r: RegionId): RegionId[] {
  return [r, ...vecinos[r]!].sort((a, b) => a - b);
}

/**
 * Busca la cuaterna que maximiza la menor distancia en linea recta entre inicios
 * (desempate: mayor suma de distancias; despues, la primera en orden de ids).
 * Solo considera regiones costeras con territorio entre `tamanoMin` y `tamanoMax`.
 * Compatibles: a P.distanciaMinima saltos o mas (o en otra masa de tierra) y a
 * P.separacionMinima o mas en linea recta.
 * Devuelve null si no hay cuatro inicios compatibles.
 */
export function elegirInicios(
  vecinos: readonly (readonly number[])[],
  costera: readonly boolean[],
  centros: readonly Punto[],
  tamanoMin: number,
  tamanoMax: number,
): RegionId[] | null {
  const n = vecinos.length;
  const cand: number[] = [];
  for (let r = 0; r < n; r++) {
    const t = 1 + vecinos[r]!.length;
    if (costera[r] && t >= tamanoMin && t <= tamanoMax) cand.push(r);
  }
  const saltos = saltosTierra(vecinos);
  const m = cand.length;
  const dist: number[][] = [];
  const compatible: boolean[][] = [];
  for (let i = 0; i < m; i++) {
    dist.push([]);
    compatible.push([]);
    for (let j = 0; j < m; j++) {
      const a = centros[cand[i]!]!;
      const b = centros[cand[j]!]!;
      dist[i]!.push(Math.hypot(a.x - b.x, a.y - b.y));
      compatible[i]!.push(
        saltos[cand[i]!]![cand[j]!]! >= P.distanciaMinima && dist[i]![j]! >= P.separacionMinima,
      );
    }
  }

  let mejor: number[] | null = null;
  let mejorMin = -1;
  let mejorSuma = -1;
  const elegidos: number[] = [];
  const buscar = (desde: number, minimo: number, suma: number): void => {
    if (elegidos.length === P.inicios) {
      if (minimo > mejorMin || (minimo === mejorMin && suma > mejorSuma)) {
        mejor = elegidos.slice();
        mejorMin = minimo;
        mejorSuma = suma;
      }
      return;
    }
    for (let k = desde; k < m; k++) {
      let nuevoMin = minimo;
      let nuevaSuma = suma;
      let ok = true;
      for (const e of elegidos) {
        if (!compatible[e]![k]) {
          ok = false;
          break;
        }
        const d = dist[e]![k]!;
        if (d < nuevoMin) nuevoMin = d;
        nuevaSuma += d;
      }
      // Poda: si la menor distancia ya no puede superar a la mejor, no sigue.
      if (!ok || nuevoMin < mejorMin) continue;
      elegidos.push(k);
      buscar(k + 1, nuevoMin, nuevaSuma);
      elegidos.pop();
    }
  };
  buscar(0, Infinity, 0);
  if (mejor === null) return null;
  return (mejor as number[]).map((k) => cand[k]!);
}
