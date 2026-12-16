/**
 * MEDIDOR DE FLUIDEZ: tiempo entre cuadros mientras se mueve el mapa (contrato §6).
 * Mide, no supone: los números salen de requestAnimationFrame durante los gestos reales y
 * durante la prueba automática.
 */
import { signal } from '@preact/signals';

export interface Estadistica {
  cuadros: number;
  /** Cuadros por segundo promedio. */
  promedio: number;
  /** Cuadros por segundo del peor 1 % de los cuadros (el 1 % más lento). */
  peor1: number;
  /** Tiempo del cuadro más lento, en ms. */
  maximoMs: number;
}

export function estadistica(tiempos: readonly number[]): Estadistica | null {
  const t = tiempos.filter((x) => x > 0 && x < 1000);
  if (t.length < 5) return null;
  const total = t.reduce((a, b) => a + b, 0);
  const ordenados = [...t].sort((a, b) => b - a);
  const n = Math.max(1, Math.ceil(t.length / 100));
  const peores = ordenados.slice(0, n);
  const mediaPeores = peores.reduce((a, b) => a + b, 0) / n;
  return { cuadros: t.length, promedio: (1000 * t.length) / total, peor1: 1000 / mediaPeores, maximoMs: ordenados[0]! };
}

let actual: number[] = [];

/** Resultado del último gesto. */
export const ultimoGesto = signal<Estadistica | null>(null);
/** Resultado de la última prueba automática. */
export const ultimaPrueba = signal<Estadistica | null>(null);
export const probando = signal(false);

export function empezarMedicion(): void {
  actual = [];
}

export function registrarCuadro(ms: number): void {
  actual.push(ms);
}

export function terminarMedicion(): void {
  const e = estadistica(actual);
  if (e !== null) ultimoGesto.value = e;
  actual = [];
}
