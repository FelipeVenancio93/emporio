/**
 * Pruebas de la geometria de dibujo del mapa (src/mapa/dibujo.ts).
 * Los controles geometricos se implementan aca, sin reutilizar los de dibujo.ts.
 */
import { describe, expect, it } from 'vitest';
import { dibujoDelMapa } from '../src/mapa/dibujo.ts';
import type { DibujoMapa } from '../src/mapa/dibujo.ts';
import { generarMapa } from '../src/mapa/generar.ts';
import type { Mapa, Punto } from '../src/nucleo/tipos.ts';

const MUESTRAS: [number, number][] = [
  [44, 150],
  [30, 40],
  [38, 40],
  [50, 40],
];
/** Cambio de area admitido entre la region dibujada y su poligono original. */
const CAMBIO_AREA_MAX = 0.1;
/** Margen minimo admitido entre el ancla y el borde dibujado, en unidades del mapa. */
const MARGEN_ANCLA_MIN = 25;
/** Tope de puntos de todo el dibujo de un mapa. */
const PUNTOS_MAX = 4000;

const k = (p: Punto): string => `${p.x},${p.y}`;
const iguales = (a: Punto, b: Punto): boolean => a.x === b.x && a.y === b.y;

function area(p: readonly Punto[]): number {
  let s = 0;
  for (let i = 0; i < p.length; i++) {
    const a = p[i]!;
    const b = p[(i + 1) % p.length]!;
    s += a.x * b.y - b.x * a.y;
  }
  return s / 2;
}

function dentro(q: Punto, p: readonly Punto[]): boolean {
  let r = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const a = p[i]!;
    const b = p[j]!;
    if (a.y > q.y !== b.y > q.y && q.x < ((b.x - a.x) * (q.y - a.y)) / (b.y - a.y) + a.x) r = !r;
  }
  return r;
}

function distSeg(p: Punto, a: Punto, b: Punto): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const l = dx * dx + dy * dy;
  const t = l > 0 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l)) : 0;
  return Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy);
}

function orient(a: Punto, b: Punto, c: Punto): number {
  return (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
}

/** Se tocan o se cruzan (incluye contacto en un extremo). */
function seTocan(a: Punto, b: Punto, c: Punto, d: Punto): boolean {
  if (Math.max(a.x, b.x) < Math.min(c.x, d.x) || Math.max(c.x, d.x) < Math.min(a.x, b.x)) return false;
  if (Math.max(a.y, b.y) < Math.min(c.y, d.y) || Math.max(c.y, d.y) < Math.min(a.y, b.y)) return false;
  const o1 = orient(a, b, c);
  const o2 = orient(a, b, d);
  const o3 = orient(c, d, a);
  const o4 = orient(c, d, b);
  if (o1 * o2 < 0 && o3 * o4 < 0) return true;
  return distSeg(c, a, b) < 1e-9 || distSeg(d, a, b) < 1e-9 || distSeg(a, c, d) < 1e-9 || distSeg(b, c, d) < 1e-9;
}

/**
 * Conflicto entre dos segmentos de un dibujo plano: se cruzan o se tocan, salvo que solo
 * compartan exactamente un extremo sin superponerse.
 */
function conflicto(a: Punto, b: Punto, c: Punto, d: Punto): boolean {
  if (!seTocan(a, b, c, d)) return false;
  const comunes = [a, b].filter((p) => iguales(p, c) || iguales(p, d));
  if (comunes.length === 2) return true; // el mismo segmento dos veces
  if (comunes.length === 1) {
    const p = comunes[0]!;
    const otro1 = iguales(p, a) ? b : a;
    const otro2 = iguales(p, c) ? d : c;
    return distSeg(otro1, c, d) < 1e-9 || distSeg(otro2, a, b) < 1e-9;
  }
  return true;
}

type Seg = [Punto, Punto];

function segmentosAbiertos(p: readonly Punto[]): Seg[] {
  const s: Seg[] = [];
  for (let i = 0; i < p.length - 1; i++) s.push([p[i]!, p[i + 1]!]);
  return s;
}

/** Busca pares de segmentos en conflicto usando una grilla. Devuelve cuantos hay. */
function conflictos(segs: readonly Seg[]): number {
  const T = 50;
  const grilla = new Map<string, number[]>();
  segs.forEach(([a, b], i) => {
    for (let x = Math.floor(Math.min(a.x, b.x) / T); x <= Math.floor(Math.max(a.x, b.x) / T); x++) {
      for (let y = Math.floor(Math.min(a.y, b.y) / T); y <= Math.floor(Math.max(a.y, b.y) / T); y++) {
        const c = `${x},${y}`;
        const l = grilla.get(c);
        if (l) l.push(i);
        else grilla.set(c, [i]);
      }
    }
  });
  const vistos = new Set<string>();
  let n = 0;
  for (const l of grilla.values()) {
    for (let i = 0; i < l.length; i++) {
      for (let j = i + 1; j < l.length; j++) {
        const x = Math.min(l[i]!, l[j]!);
        const y = Math.max(l[i]!, l[j]!);
        const c = `${x}|${y}`;
        if (vistos.has(c)) continue;
        vistos.add(c);
        if (conflicto(segs[x]![0], segs[x]![1], segs[y]![0], segs[y]![1])) n++;
      }
    }
  }
  return n;
}

function contarPuntos(d: DibujoMapa): number {
  return (
    d.regiones.reduce((a, r) => a + r.length, 0) +
    d.costa.reduce((a, c) => a + c.puntos.length, 0) +
    d.bordeMapa.reduce((a, c) => a + c.puntos.length, 0) +
    d.fronteras.reduce((a, f) => a + f.puntos.length, 0) +
    d.anclas.length
  );
}

/** Todos los problemas de un dibujo (vacio si esta bien). */
function problemas(m: Mapa, d: DibujoMapa): string[] {
  const f: string[] = [];
  const R = m.regiones;
  if (d.regiones.length !== R.length || d.anclas.length !== R.length) f.push('cantidades');

  // Contornos: dentro del mundo, 3+ puntos, sin repetir el primero, sin cruces propios.
  d.regiones.forEach((c, i) => {
    if (c.length < 3) f.push(`region ${i}: ${c.length} puntos`);
    if (iguales(c[0]!, c[c.length - 1]!)) f.push(`region ${i}: repite el primer punto`);
    if (c.some((p) => p.x < 0 || p.y < 0 || p.x > m.ancho || p.y > m.alto)) f.push(`region ${i}: fuera del mundo`);
    const segs: Seg[] = c.map((p, j) => [p, c[(j + 1) % c.length]!]);
    for (let a = 0; a < segs.length; a++) {
      for (let b = a + 1; b < segs.length; b++) {
        if (b === a + 1 || (a === 0 && b === segs.length - 1)) continue;
        if (seTocan(segs[a]![0], segs[a]![1], segs[b]![0], segs[b]![1])) f.push(`region ${i}: contorno se cruza`);
      }
    }
    if (!dentro(R[i]!.centro, c)) f.push(`region ${i}: centro afuera del dibujo`);
    if (!dentro(d.anclas[i]!, c)) f.push(`region ${i}: ancla afuera`);
    const a0 = area(R[i]!.poligono);
    const a1 = area(c);
    if (!(a1 > 0)) f.push(`region ${i}: area dibujada no positiva`);
    if (Math.abs(a1 - a0) / a0 > CAMBIO_AREA_MAX) f.push(`region ${i}: area cambia ${(((a1 - a0) / a0) * 100).toFixed(1)}%`);
  });

  // Fronteras: una por par de vecinos; las demas, solo bordes cortos; puntos identicos en los dos contornos.
  const pares = new Set(d.fronteras.map((x) => `${x.a}-${x.b}`));
  if (pares.size !== d.fronteras.length) f.push('fronteras repetidas');
  R.forEach((r, a) => {
    for (const b of r.vecinos) if (a < b && !pares.has(`${a}-${b}`)) f.push(`falta frontera ${a}-${b}`);
  });
  const consecutivos = (c: readonly Punto[], pts: readonly Punto[]): boolean => {
    for (let s = 0; s < c.length; s++) {
      if (pts.every((p, j) => iguales(p, c[(s + j) % c.length]!))) return true;
    }
    return false;
  };
  for (const x of d.fronteras) {
    if (!(x.a < x.b)) f.push(`frontera ${x.a}-${x.b} mal ordenada`);
    if (!R[x.a]!.vecinos.includes(x.b)) {
      let largo = 0;
      for (let j = 0; j < x.puntos.length - 1; j++) largo += Math.hypot(x.puntos[j + 1]!.x - x.puntos[j]!.x, x.puntos[j + 1]!.y - x.puntos[j]!.y);
      if (largo >= 6) f.push(`frontera ${x.a}-${x.b} larga entre no vecinos`);
    }
    if (!consecutivos(d.regiones[x.a]!, x.puntos)) f.push(`frontera ${x.a}-${x.b} no esta en el contorno de ${x.a}`);
    if (!consecutivos(d.regiones[x.b]!, x.puntos.slice().reverse())) f.push(`frontera ${x.a}-${x.b} no esta invertida en ${x.b}`);
  }

  // Reconstruccion: fronteras + costa + borde del mapa de cada region = su contorno, segmento a segmento.
  const piezas: Map<string, number>[] = R.map(() => new Map());
  const sumar = (i: number, pts: readonly Punto[]): void => {
    for (const [a, b] of segmentosAbiertos(pts)) {
      const c = k(a) + '>' + k(b);
      piezas[i]!.set(c, (piezas[i]!.get(c) ?? 0) + 1);
    }
  };
  for (const x of d.fronteras) {
    sumar(x.a, x.puntos);
    sumar(x.b, x.puntos.slice().reverse());
  }
  for (const c of d.costa) sumar(c.region, c.puntos);
  for (const c of d.bordeMapa) sumar(c.region, c.puntos);
  d.regiones.forEach((c, i) => {
    const contorno = new Map<string, number>();
    c.forEach((p, j) => {
      const s = k(p) + '>' + k(c[(j + 1) % c.length]!);
      contorno.set(s, (contorno.get(s) ?? 0) + 1);
    });
    const a = [...contorno.entries()].sort().join(';');
    const b = [...piezas[i]!.entries()].sort().join(';');
    if (a !== b) f.push(`region ${i}: las piezas no reconstruyen el contorno`);
  });

  // Costa: no corre sobre el borde del rectangulo.
  for (const c of d.costa) {
    for (const [a, b] of segmentosAbiertos(c.puntos)) {
      const sobreBorde = (a.x === 0 && b.x === 0) || (a.y === 0 && b.y === 0) || (a.x === m.ancho && b.x === m.ancho) || (a.y === m.alto && b.y === m.alto);
      if (sobreBorde) f.push(`costa de ${c.region} sobre el borde del mapa`);
    }
  }
  // Borde del mapa: sobre el rectangulo.
  for (const c of d.bordeMapa) {
    for (const p of c.puntos) if (!(p.x === 0 || p.y === 0 || p.x === m.ancho || p.y === m.alto)) f.push(`bordeMapa de ${c.region} fuera del borde`);
  }

  // Dibujo plano: ningun par de segmentos (fronteras, costa, borde) se cruza ni se toca fuera de los extremos.
  const todos: Seg[] = [];
  for (const x of d.fronteras) todos.push(...segmentosAbiertos(x.puntos));
  for (const c of d.costa) todos.push(...segmentosAbiertos(c.puntos));
  for (const c of d.bordeMapa) todos.push(...segmentosAbiertos(c.puntos));
  const n = conflictos(todos);
  if (n > 0) f.push(`${n} pares de segmentos que se cruzan o se tocan`);

  if (contarPuntos(d) > PUNTOS_MAX) f.push(`${contarPuntos(d)} puntos`);
  return f;
}

function margenAncla(d: DibujoMapa, i: number): number {
  const c = d.regiones[i]!;
  let m = Infinity;
  for (let j = 0; j < c.length; j++) m = Math.min(m, distSeg(d.anclas[i]!, c[j]!, c[(j + 1) % c.length]!));
  return m;
}

describe('dibujoDelMapa', () => {
  it('es determinista', () => {
    for (const s of [1, 2, 99]) {
      const m = generarMapa(s);
      expect(dibujoDelMapa(m)).toEqual(dibujoDelMapa(m));
      expect(JSON.stringify(dibujoDelMapa(generarMapa(s)))).toBe(JSON.stringify(dibujoDelMapa(m)));
    }
  });

  it('no modifica el Mapa', () => {
    const m = generarMapa(5);
    const antes = JSON.stringify(m);
    dibujoDelMapa(m);
    expect(JSON.stringify(m)).toBe(antes);
  });

  for (const [n, semillas] of MUESTRAS) {
    it(`${semillas} semillas con ${n} regiones: sin huecos, sin cruces, piezas que cierran`, () => {
      const malos: string[] = [];
      let peorMargen = Infinity;
      for (let s = 1; s <= semillas; s++) {
        const m = generarMapa(s, { regiones: n });
        const d = dibujoDelMapa(m);
        const f = problemas(m, d);
        if (f.length > 0) malos.push(`semilla ${s}: ${f.slice(0, 3).join('; ')}`);
        for (let i = 0; i < m.regiones.length; i++) peorMargen = Math.min(peorMargen, margenAncla(d, i));
      }
      expect(malos).toEqual([]);
      expect(peorMargen).toBeGreaterThanOrEqual(MARGEN_ANCLA_MIN);
    });
  }

  it('los controles detectan dibujos rotos', () => {
    const m = generarMapa(3);
    const sano = dibujoDelMapa(m);
    expect(problemas(m, sano)).toEqual([]);
    const copia = (): DibujoMapa => JSON.parse(JSON.stringify(sano)) as DibujoMapa;
    // Un punto de frontera corrido en una sola de las dos regiones.
    const r1 = copia();
    const fr = r1.fronteras[0]!;
    const c = r1.regiones[fr.a]!;
    const j = c.findIndex((p) => iguales(p, fr.puntos[0]!));
    c[j] = { x: c[j]!.x + 3, y: c[j]!.y };
    expect(problemas(m, r1).length).toBeGreaterThan(0);
    // Un tramo de costa que se lleva hacia otra region (cruza).
    const r2 = copia();
    const tramo = r2.costa.find((t) => t.puntos.length > 6)!;
    const medio = tramo.puntos[3]!;
    medio.x = m.ancho / 2;
    medio.y = m.alto / 2;
    expect(problemas(m, r2).length).toBeGreaterThan(0);
    // Falta un tramo de borde del mapa.
    const r3 = copia();
    r3.bordeMapa.pop();
    expect(problemas(m, r3).length).toBeGreaterThan(0);
  });

  it('la costa esta deformada (no quedo el poligono recto)', () => {
    const m = generarMapa(1);
    const d = dibujoDelMapa(m);
    const originales = m.regiones.reduce((a, r) => a + r.poligono.length, 0);
    const dibujados = d.regiones.reduce((a, r) => a + r.length, 0);
    expect(dibujados).toBeGreaterThan(originales * 2);
  });
});
