/** Ruido de valor suave con semilla (sin Math.random). */
import type { Azar } from '../nucleo/azar.ts';

/**
 * Crea una funcion de ruido sobre [0,1]x[0,1] que devuelve valores en [-1, 1].
 * La grilla tiene `nx` x `ny` celdas; los valores de los nodos salen del Azar.
 */
export function crearRuido(azar: Azar, nx: number, ny: number): (u: number, v: number) => number {
  const valores: number[] = [];
  for (let i = 0; i < (nx + 1) * (ny + 1); i++) valores.push(azar.sig() * 2 - 1);
  const nodo = (i: number, j: number): number => valores[j * (nx + 1) + i] as number;
  const suave = (t: number): number => t * t * (3 - 2 * t);
  return (u, v) => {
    const x = Math.min(Math.max(u, 0), 1) * nx;
    const y = Math.min(Math.max(v, 0), 1) * ny;
    const i = Math.min(Math.floor(x), nx - 1);
    const j = Math.min(Math.floor(y), ny - 1);
    const tx = suave(x - i);
    const ty = suave(y - j);
    const a = nodo(i, j) + (nodo(i + 1, j) - nodo(i, j)) * tx;
    const b = nodo(i, j + 1) + (nodo(i + 1, j + 1) - nodo(i, j + 1)) * tx;
    return a + (b - a) * ty;
  };
}

/** Dos octavas de ruido sumadas (grueso + fino), en [-1, 1] aproximadamente. */
export function crearRuidoFractal(azar: Azar): (u: number, v: number) => number {
  const grueso = crearRuido(azar, 4, 5);
  const fino = crearRuido(azar, 9, 11);
  return (u, v) => (grueso(u, v) * 2 + fino(u, v)) / 3;
}
