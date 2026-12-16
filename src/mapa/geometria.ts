/** Utilidades geometricas sobre poligonos (lista de puntos en orden, sin repetir el primero). */
import type { Punto } from '../nucleo/tipos.ts';

/** Area con signo (formula del cordon). Positiva si los puntos van en sentido antihorario en ejes x→, y↑. */
export function areaConSigno(p: readonly Punto[]): number {
  let s = 0;
  for (let i = 0; i < p.length; i++) {
    const a = p[i] as Punto;
    const b = p[(i + 1) % p.length] as Punto;
    s += a.x * b.y - b.x * a.y;
  }
  return s / 2;
}

export function area(p: readonly Punto[]): number {
  return Math.abs(areaConSigno(p));
}

export function perimetro(p: readonly Punto[]): number {
  let s = 0;
  for (let i = 0; i < p.length; i++) {
    const a = p[i] as Punto;
    const b = p[(i + 1) % p.length] as Punto;
    s += Math.hypot(b.x - a.x, b.y - a.y);
  }
  return s;
}

/** 4*pi*area / perimetro^2: 1 para un circulo, cerca de 0 para una astilla. */
export function compacidad(p: readonly Punto[]): number {
  const per = perimetro(p);
  return per > 0 ? (4 * Math.PI * area(p)) / (per * per) : 0;
}

/** Centroide del poligono (no el promedio de vertices). */
export function centroide(p: readonly Punto[]): Punto {
  let a = 0;
  let cx = 0;
  let cy = 0;
  for (let i = 0; i < p.length; i++) {
    const u = p[i] as Punto;
    const v = p[(i + 1) % p.length] as Punto;
    const cruz = u.x * v.y - v.x * u.y;
    a += cruz;
    cx += (u.x + v.x) * cruz;
    cy += (u.y + v.y) * cruz;
  }
  if (a === 0) {
    // Poligono degenerado: promedio de vertices.
    let sx = 0;
    let sy = 0;
    for (const q of p) {
      sx += q.x;
      sy += q.y;
    }
    return { x: sx / p.length, y: sy / p.length };
  }
  return { x: cx / (3 * a), y: cy / (3 * a) };
}

/** Punto dentro del poligono (regla par-impar). */
export function puntoEnPoligono(q: Punto, p: readonly Punto[]): boolean {
  let dentro = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const a = p[i] as Punto;
    const b = p[j] as Punto;
    if (a.y > q.y !== b.y > q.y && q.x < ((b.x - a.x) * (q.y - a.y)) / (b.y - a.y) + a.x) dentro = !dentro;
  }
  return dentro;
}

function iguales(a: Punto, b: Punto, eps: number): boolean {
  return Math.abs(a.x - b.x) <= eps && Math.abs(a.y - b.y) <= eps;
}

/**
 * Largo total de los bordes que comparten dos poligonos (aristas con los mismos extremos,
 * en cualquier sentido). Si solo comparten un vertice, da 0.
 */
export function bordeCompartido(p: readonly Punto[], q: readonly Punto[], eps = 1e-6): number {
  let total = 0;
  for (let i = 0; i < p.length; i++) {
    const a = p[i] as Punto;
    const b = p[(i + 1) % p.length] as Punto;
    for (let j = 0; j < q.length; j++) {
      const c = q[j] as Punto;
      const d = q[(j + 1) % q.length] as Punto;
      if ((iguales(a, d, eps) && iguales(b, c, eps)) || (iguales(a, c, eps) && iguales(b, d, eps))) {
        total += Math.hypot(b.x - a.x, b.y - a.y);
        break;
      }
    }
  }
  return total;
}
