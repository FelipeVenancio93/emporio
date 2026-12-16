/**
 * Aritmetica entera del nucleo. Moneda y precios son siempre enteros:
 * toda division pasa por estas funciones.
 */

/** Division entera al mas cercano, con las mitades hacia arriba: floor((2·num + den) / (2·den)). den > 0. */
export function redondear(num: number, den: number): number {
  return Math.floor((2 * num + den) / (2 * den));
}

/** floor(num / den), den > 0. */
export function divPiso(num: number, den: number): number {
  return Math.floor(num / den);
}

/** ceil(num / den), den > 0. */
export function divTecho(num: number, den: number): number {
  return Math.ceil(num / den);
}

export function limitar(valor: number, minimo: number, maximo: number): number {
  return Math.min(maximo, Math.max(minimo, valor));
}
