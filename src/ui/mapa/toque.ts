/**
 * QUÉ SE TOCÓ EN EL MAPA (contrato §6, "toque en regiones chicas").
 * Se resuelve en JavaScript sobre el dibujo (el SVG no recibe eventos): región que contiene
 * el punto; si cae en el mar o a pocos píxeles de una frontera, gana la región cuya ancla
 * esté más cerca, dentro de 22 px.
 */
import type { DibujoMapa } from '../../mapa/dibujo.ts';
import type { Punto, RegionId } from '../../nucleo/index.ts';

/** Píxeles de pantalla alrededor de una frontera en los que el toque es dudoso. */
const CERCA_FRONTERA_PX = 6;
const RADIO_ANCLA_PX = 22;
/** Radio del marcador de ciudad para decidir si el toque fue sobre la ciudad. */
export const RADIO_CIUDAD_PX = 24;

interface Caja {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

export interface IndiceToque {
  dibujo: DibujoMapa;
  cajas: Caja[];
}

export function indiceToque(dibujo: DibujoMapa): IndiceToque {
  const cajas = dibujo.regiones.map((pts) => {
    let x0 = Infinity;
    let y0 = Infinity;
    let x1 = -Infinity;
    let y1 = -Infinity;
    for (const p of pts) {
      x0 = Math.min(x0, p.x);
      y0 = Math.min(y0, p.y);
      x1 = Math.max(x1, p.x);
      y1 = Math.max(y1, p.y);
    }
    return { x0, y0, x1, y1 };
  });
  return { dibujo, cajas };
}

function adentro(p: Punto, poli: readonly Punto[]): boolean {
  let dentro = false;
  for (let i = 0, j = poli.length - 1; i < poli.length; j = i++) {
    const a = poli[i]!;
    const b = poli[j]!;
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) dentro = !dentro;
  }
  return dentro;
}

function distanciaBorde(p: Punto, poli: readonly Punto[]): number {
  let d = Infinity;
  for (let i = 0, j = poli.length - 1; i < poli.length; j = i++) {
    const a = poli[j]!;
    const b = poli[i]!;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const l2 = dx * dx + dy * dy;
    const t = l2 > 0 ? Math.min(1, Math.max(0, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2)) : 0;
    d = Math.min(d, Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy)));
  }
  return d;
}

/**
 * Región tocada (o null si fue el mar). `p` en unidades del mapa; `escala` en píxeles por
 * unidad, para medir las tolerancias en pantalla.
 */
export function regionTocada(ind: IndiceToque, p: Punto, escala: number): RegionId | null {
  const { dibujo, cajas } = ind;
  let contiene: RegionId | null = null;
  for (let i = 0; i < cajas.length; i++) {
    const c = cajas[i]!;
    if (p.x < c.x0 || p.x > c.x1 || p.y < c.y0 || p.y > c.y1) continue;
    if (adentro(p, dibujo.regiones[i]!)) {
      contiene = i;
      break;
    }
  }
  if (contiene !== null && distanciaBorde(p, dibujo.regiones[contiene]!) * escala >= CERCA_FRONTERA_PX) return contiene;
  // En el mar o pegado a una frontera: el ancla más cercana, dentro de 22 px.
  let mejor: RegionId | null = null;
  let mejorD = RADIO_ANCLA_PX;
  dibujo.anclas.forEach((a, i) => {
    const d = Math.hypot(a.x - p.x, a.y - p.y) * escala;
    if (d <= mejorD) {
      mejor = i;
      mejorD = d;
    }
  });
  return mejor ?? contiene;
}
