/**
 * GEOMETRIA DE DIBUJO DEL MAPA.
 *
 *   dibujoDelMapa(mapa) → DibujoMapa
 *
 * Funcion pura y determinista del Mapa: no usa Azar, ni Math.random, ni la hora. La
 * irregularidad de la costa sale de un hash de las coordenadas de cada arista, asi el mismo
 * mapa da siempre el mismo dibujo y no hace falta guardarlo.
 *
 * Como se arma:
 * 1. Cada arista de cada poligono se clasifica: compartida con otra region (la misma arista
 *    aparece invertida en la vecina), borde del rectangulo del mundo, o costa (lo demas).
 * 2. Las aristas de costa seguidas de una region forman un "tramo". Sus extremos (las
 *    esquinas donde se juntan dos regiones y el mar, o la costa y el borde del mundo) quedan
 *    fijos. Una isla de una sola region es un tramo cerrado.
 * 3. Cada tramo se deforma: desplazamiento del punto medio de cada arista (uno o dos niveles,
 *    segun el largo) y suavizado de Chaikin. Despues se controla que no salga del mundo, no se
 *    cruce a si mismo, no cruce ni toque nada y conserve holgura frente a lo que tiene cerca.
 *    Si falla, se reintenta con la mitad de deformacion; en el peor caso queda recto.
 * 4. Las fronteras entre regiones quedan rectas y son la misma arista para las dos vecinas,
 *    asi no hay huecos ni solapes.
 */
import type { Mapa, Punto, RegionId } from '../nucleo/tipos.ts';
import { PARAMETROS_DIBUJO as D } from './parametros.ts';
import { area, areaConSigno, centroide, puntoEnPoligono } from './geometria.ts';

export interface DibujoMapa {
  /** Contorno de cada region para dibujar y para detectar el toque. regiones[i] es la region i. Cerrado, sin repetir el primer punto. */
  regiones: Punto[][];
  /**
   * Tramos de costa (borde tierra–mar), uno o mas por region costera. No incluyen el borde
   * del rectangulo del mapa. Si el tramo da la vuelta completa (isla de una sola region),
   * el ultimo punto repite el primero.
   */
  costa: { region: RegionId; puntos: Punto[] }[];
  /** Tramos donde una region toca el borde del rectangulo del mapa (rectos). */
  bordeMapa: { region: RegionId; puntos: Punto[] }[];
  /**
   * Un tramo por cada par de regiones que comparten borde: el borde que comparten. a < b.
   * Incluye todos los pares de `vecinos` y, ademas, los pocos pares que se tocan en un borde
   * mas corto que PARAMETROS_MAPA.bordeMinimo (no son vecinos para las reglas, pero el borde
   * existe en el dibujo y hace falta para cerrar los contornos).
   */
  fronteras: { a: RegionId; b: RegionId; puntos: Punto[] }[];
  /** Donde poner el marcador de la region: un punto bien adentro del contorno dibujado. */
  anclas: Punto[];
}

type TipoArista = { tipo: 'costa' } | { tipo: 'borde' } | { tipo: 'compartida'; otra: number };

interface Tramo {
  region: number;
  /** Indice de la primera arista del tramo en el poligono de la region. */
  desde: number;
  aristas: number;
  cerrado: boolean;
  /** Vertices originales (abierto: aristas + 1 puntos; cerrado: aristas puntos). */
  original: Punto[];
  /** Puntos deformados (abierto: con los dos extremos; cerrado: sin repetir el primero). */
  puntos: Punto[];
}

interface Segmento {
  a: Punto;
  b: Punto;
  /** Tramo al que pertenece, o -1 si es una arista fija (frontera o borde del mundo). */
  tramo: number;
}

const clave = (p: Punto): string => `${p.x},${p.y}`;

// ---------- Hash de coordenadas ----------

/** Numero en [0, 1) que depende solo de los valores dados (redondeados al centesimo). */
function hash(...valores: number[]): number {
  let h = 0x811c9dc5;
  for (const v of valores) {
    h ^= Math.round(v * 100) | 0;
    h = Math.imul(h, 0x01000193);
    h ^= h >>> 15;
  }
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

// ---------- Geometria basica ----------

function distPuntoSegmento(p: Punto, a: Punto, b: Punto): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const l2 = dx * dx + dy * dy;
  const t = l2 > 0 ? Math.min(1, Math.max(0, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2)) : 0;
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

function orient(a: Punto, b: Punto, c: Punto): number {
  return (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
}

function enSegmento(a: Punto, b: Punto, p: Punto): boolean {
  return Math.min(a.x, b.x) <= p.x && p.x <= Math.max(a.x, b.x) && Math.min(a.y, b.y) <= p.y && p.y <= Math.max(a.y, b.y);
}

/** Los segmentos se cruzan o se tocan (incluye tocarse en un extremo). */
export function segmentosSeTocan(a: Punto, b: Punto, c: Punto, d: Punto): boolean {
  const o1 = orient(a, b, c);
  const o2 = orient(a, b, d);
  const o3 = orient(c, d, a);
  const o4 = orient(c, d, b);
  if (((o1 > 0 && o2 < 0) || (o1 < 0 && o2 > 0)) && ((o3 > 0 && o4 < 0) || (o3 < 0 && o4 > 0))) return true;
  if (o1 === 0 && enSegmento(a, b, c)) return true;
  if (o2 === 0 && enSegmento(a, b, d)) return true;
  if (o3 === 0 && enSegmento(c, d, a)) return true;
  if (o4 === 0 && enSegmento(c, d, b)) return true;
  return false;
}

/** Distancia con signo al contorno: positiva adentro. */
function distanciaConSigno(p: Punto, poli: readonly Punto[]): number {
  let d = Infinity;
  for (let i = 0; i < poli.length; i++) d = Math.min(d, distPuntoSegmento(p, poli[i]!, poli[(i + 1) % poli.length]!));
  return puntoEnPoligono(p, poli) ? d : -d;
}

// ---------- Deformacion de un tramo ----------

/**
 * Agrega a `out` los puntos interiores de la arista A–B, con desplazamiento del punto medio.
 * `primero` fija el desplazamiento del primer nivel (fraccion del largo, con signo); los
 * niveles siguientes salen del hash de sus extremos.
 */
function partir(a: Punto, b: Punto, niveles: number, amp: number, out: Punto[], primero?: number, ese?: number): void {
  if (niveles <= 0) return;
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const largo = Math.hypot(dx, dy);
  const f = primero ?? amp * (hash(a.x, a.y, b.x, b.y) * 2 - 1);
  const desp = f * largo;
  const m: Punto = { x: (a.x + b.x) / 2 - (dy / largo) * desp, y: (a.y + b.y) / 2 + (dx / largo) * desp };
  // `ese`: las dos mitades se desplazan en sentidos opuestos (curva en S, area neta casi nula).
  partir(a, m, niveles - 1, amp, out, ese);
  out.push(m);
  partir(m, b, niveles - 1, amp, out, ese === undefined ? undefined : -ese);
}

/**
 * Desplazamiento del primer nivel de cada arista de un tramo, con signos elegidos para que
 * lo que la costa gana al mar y lo que pierde se compensen (el area de la region casi no
 * cambia). La magnitud sale del hash de la arista; el signo, de un reparto goloso: las
 * aristas que mas area mueven eligen primero el signo que acerca el total a cero.
 */
function desplazamientosEquilibrados(aristas: readonly [Punto, Punto][], amp: number): number[] {
  const mag = aristas.map(([a, b]) => amp * (0.45 + 0.55 * hash(a.x, a.y, b.x, b.y, 7)));
  const peso = aristas.map(([a, b], i) => mag[i]! * ((b.x - a.x) ** 2 + (b.y - a.y) ** 2));
  const orden = aristas.map((_, i) => i).sort((i, j) => peso[j]! - peso[i]! || i - j);
  const signo = aristas.map(() => 1);
  let total = 0;
  for (const i of orden) {
    const [a, b] = aristas[i]!;
    const preferido = hash(a.x, a.y, b.x, b.y, 11) < 0.5 ? -1 : 1;
    const s = total === 0 ? preferido : total > 0 ? -1 : 1;
    signo[i] = s;
    total += s * peso[i]!;
  }
  return mag.map((m, i) => m * signo[i]!);
}

function chaikinAbierto(p: readonly Punto[]): Punto[] {
  if (p.length < 3) return p.slice();
  const out: Punto[] = [p[0]!];
  for (let i = 0; i < p.length - 1; i++) {
    const a = p[i]!;
    const b = p[i + 1]!;
    if (i > 0) out.push({ x: 0.75 * a.x + 0.25 * b.x, y: 0.75 * a.y + 0.25 * b.y });
    if (i < p.length - 2) out.push({ x: 0.25 * a.x + 0.75 * b.x, y: 0.25 * a.y + 0.75 * b.y });
  }
  out.push(p[p.length - 1]!);
  return out;
}

function chaikinCerrado(p: readonly Punto[]): Punto[] {
  const out: Punto[] = [];
  for (let i = 0; i < p.length; i++) {
    const a = p[i]!;
    const b = p[(i + 1) % p.length]!;
    out.push({ x: 0.75 * a.x + 0.25 * b.x, y: 0.75 * a.y + 0.25 * b.y });
    out.push({ x: 0.25 * a.x + 0.75 * b.x, y: 0.25 * a.y + 0.75 * b.y });
  }
  return out;
}

const redondear = (v: number): number => Math.round(v * 100) / 100;

function deformar(t: Tramo, amp: number, pasadas: number): Punto[] {
  const o = t.original;
  const n = t.cerrado ? o.length : o.length - 1;
  let pts: Punto[] = [o[0]!];
  const aristas: [Punto, Punto][] = [];
  for (let e = 0; e < n; e++) aristas.push([o[e]!, o[(e + 1) % o.length]!]);
  // Solo cuentan para el equilibrio las aristas que se parten.
  const partidas = aristas.filter(([a, b]) => Math.hypot(b.x - a.x, b.y - a.y) > D.largoParaPartir);
  // Con una sola arista partida no hay con que compensar: se dibuja en S.
  const enS = partidas.length === 1;
  const despl = enS ? [0] : desplazamientosEquilibrados(partidas, amp);
  let k = 0;
  for (let e = 0; e < n; e++) {
    const [a, b] = aristas[e]!;
    const largo = Math.hypot(b.x - a.x, b.y - a.y);
    let niveles = largo > 2 * D.largoParaPartir ? 2 : largo > D.largoParaPartir ? 1 : 0;
    if (enS && niveles > 0) {
      niveles = 2;
      const ese = 1.4 * amp * (hash(a.x, a.y, b.x, b.y, 5) < 0.5 ? -1 : 1);
      partir(a, b, niveles, amp, pts, despl[k++], ese);
    } else {
      partir(a, b, niveles, amp, pts, niveles > 0 ? despl[k++] : undefined);
    }
    if (!(t.cerrado && e === n - 1)) pts.push(b);
  }
  for (let k = 0; k < pasadas; k++) pts = t.cerrado ? chaikinCerrado(pts) : chaikinAbierto(pts);
  // Redondeo al centesimo (como el Mapa), conservando exactos los extremos fijos.
  const r = pts.map((p) => ({ x: redondear(p.x), y: redondear(p.y) }));
  if (!t.cerrado) {
    r[0] = o[0]!;
    r[r.length - 1] = o[o.length - 1]!;
  }
  // Sin puntos repetidos seguidos.
  return r.filter((p, i) => i === 0 || p.x !== r[i - 1]!.x || p.y !== r[i - 1]!.y);
}

function segmentosDe(pts: readonly Punto[], cerrado: boolean): [Punto, Punto][] {
  const s: [Punto, Punto][] = [];
  const n = cerrado ? pts.length : pts.length - 1;
  for (let i = 0; i < n; i++) s.push([pts[i]!, pts[(i + 1) % pts.length]!]);
  return s;
}

interface Caja {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

function caja(pts: readonly Punto[], margen: number): Caja {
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
  return { x0: x0 - margen, y0: y0 - margen, x1: x1 + margen, y1: y1 + margen };
}

function segEnCaja(s: Segmento, c: Caja): boolean {
  return !(
    Math.max(s.a.x, s.b.x) < c.x0 ||
    Math.min(s.a.x, s.b.x) > c.x1 ||
    Math.max(s.a.y, s.b.y) < c.y0 ||
    Math.min(s.a.y, s.b.y) > c.y1
  );
}

/** Holgura: menor distancia entre la polilinea y los obstaculos (en los dos sentidos). */
function holgura(segs: readonly [Punto, Punto][], obst: readonly Segmento[]): number {
  let d = Infinity;
  for (const o of obst) {
    for (const [a, b] of segs) {
      d = Math.min(d, distPuntoSegmento(a, o.a, o.b), distPuntoSegmento(b, o.a, o.b), distPuntoSegmento(o.a, a, b), distPuntoSegmento(o.b, a, b));
    }
  }
  return d;
}

/**
 * Controla un tramo candidato contra todo lo demas. `fijos` son los extremos del tramo:
 * los segmentos que los tocan ahi no cuentan como cruce.
 */
function tramoValido(
  t: Tramo,
  pts: readonly Punto[],
  todos: readonly Segmento[],
  indice: number,
  ancho: number,
  alto: number,
  areaRegion: number,
): boolean {
  if (pts.length < (t.cerrado ? 3 : 2)) return false;
  // La region no puede ganar ni perder mucha superficie por este tramo.
  const delta = t.cerrado
    ? areaConSigno(pts) - areaConSigno(t.original)
    : areaConSigno([...pts, ...t.original.slice(1, -1).reverse()]);
  if (Math.abs(delta) > D.cambioAreaTramo * areaRegion) return false;
  for (const p of pts) if (p.x < 0 || p.y < 0 || p.x > ancho || p.y > alto) return false;
  const segs = segmentosDe(pts, t.cerrado);

  // Sin cruces consigo mismo (segmentos no consecutivos).
  for (let i = 0; i < segs.length; i++) {
    for (let j = i + 1; j < segs.length; j++) {
      const consecutivos = j === i + 1 || (t.cerrado && i === 0 && j === segs.length - 1);
      if (consecutivos) continue;
      if (segmentosSeTocan(segs[i]![0], segs[i]![1], segs[j]![0], segs[j]![1])) return false;
    }
  }

  const extremos = t.cerrado ? [] : [t.original[0]!, t.original[t.original.length - 1]!];
  const esExtremo = (p: Punto): boolean => extremos.some((e) => e.x === p.x && e.y === p.y);
  const c = caja([...pts, ...t.original], 60);
  const cerca = todos.filter((s) => s.tramo !== indice && segEnCaja(s, c));
  const incidente = (s: Segmento): boolean => esExtremo(s.a) || esExtremo(s.b);

  // Sin cruces ni contactos con nada (salvo en los extremos fijos).
  for (const o of cerca) {
    for (const [a, b] of segs) {
      if (!segmentosSeTocan(a, b, o.a, o.b)) continue;
      // Tocarse justo en un extremo fijo es lo esperado (ahi empieza la frontera o la otra costa).
      const comun = [a, b].find((p) => esExtremo(p) && ((p.x === o.a.x && p.y === o.a.y) || (p.x === o.b.x && p.y === o.b.y)));
      if (comun !== undefined) {
        // Ademas no pueden superponerse: el otro extremo de cada uno no puede caer sobre el otro.
        const otroA = comun === a ? b : a;
        const otroO = comun.x === o.a.x && comun.y === o.a.y ? o.b : o.a;
        if (distPuntoSegmento(otroA, o.a, o.b) > 1e-9 && distPuntoSegmento(otroO, a, b) > 1e-9) continue;
      }
      return false;
    }
  }

  // Holgura frente a lo que no toca los extremos: no puede achicarse demasiado.
  const lejanos = cerca.filter((s) => !incidente(s));
  if (lejanos.length > 0) {
    const antes = holgura(segmentosDe(t.original, t.cerrado), lejanos);
    const despues = holgura(segs, lejanos);
    if (despues < D.holguraMinima * antes) return false;
  }
  return true;
}

// ---------- Ancla (polo de inaccesibilidad) ----------

interface CeldaAncla {
  x: number;
  y: number;
  h: number;
  d: number;
  max: number;
}

/** Punto interior lo mas lejos posible del borde (algoritmo tipo "polylabel"). */
export function poloInaccesibilidad(poli: readonly Punto[], precision: number = D.precisionAncla): Punto {
  const c = caja(poli, 0);
  const ancho = c.x1 - c.x0;
  const alto = c.y1 - c.y0;
  const lado = Math.min(ancho, alto);
  if (lado <= 0) return { x: c.x0, y: c.y0 };
  const celda = (x: number, y: number, h: number): CeldaAncla => {
    const d = distanciaConSigno({ x, y }, poli);
    return { x, y, h, d, max: d + h * Math.SQRT2 };
  };
  const cola: CeldaAncla[] = [];
  for (let x = c.x0; x < c.x1; x += lado) for (let y = c.y0; y < c.y1; y += lado) cola.push(celda(x + lado / 2, y + lado / 2, lado / 2));
  const cen = centroide(poli);
  let mejor = celda(cen.x, cen.y, 0);
  const medio = celda(c.x0 + ancho / 2, c.y0 + alto / 2, 0);
  if (medio.d > mejor.d) mejor = medio;
  while (cola.length > 0) {
    // Sacar la celda con mayor potencial (desempate por orden de llegada: determinista).
    let k = 0;
    for (let i = 1; i < cola.length; i++) if (cola[i]!.max > cola[k]!.max) k = i;
    const actual = cola.splice(k, 1)[0]!;
    if (actual.d > mejor.d) mejor = actual;
    if (actual.max - mejor.d <= precision) continue;
    const h = actual.h / 2;
    cola.push(celda(actual.x - h, actual.y - h, h), celda(actual.x + h, actual.y - h, h), celda(actual.x - h, actual.y + h, h), celda(actual.x + h, actual.y + h, h));
  }
  return { x: redondear(mejor.x), y: redondear(mejor.y) };
}

// ---------- Armado ----------

/** Poligono sin puntos repetidos seguidos (el redondeo del Mapa puede dejar aristas de largo 0). */
function limpiar(p: readonly Punto[]): Punto[] {
  const out = p.filter((q, i) => {
    const prev = p[(i - 1 + p.length) % p.length]!;
    return p.length === 1 || q.x !== prev.x || q.y !== prev.y;
  });
  return out;
}

export function dibujoDelMapa(mapa: Mapa): DibujoMapa {
  const W = mapa.ancho;
  const H = mapa.alto;
  const polis = mapa.regiones.map((r) => limpiar(r.poligono));

  // 1) Clasificar aristas.
  const duenio = new Map<string, number>();
  polis.forEach((p, i) => p.forEach((a, j) => duenio.set(clave(a) + '|' + clave(p[(j + 1) % p.length]!), i)));
  const enBorde = (a: Punto, b: Punto): boolean =>
    (a.x === 0 && b.x === 0) || (a.y === 0 && b.y === 0) || (a.x === W && b.x === W) || (a.y === H && b.y === H);
  const tipos: TipoArista[][] = polis.map((p) =>
    p.map((a, j) => {
      const b = p[(j + 1) % p.length]!;
      const otra = duenio.get(clave(b) + '|' + clave(a));
      if (otra !== undefined) return { tipo: 'compartida', otra };
      if (enBorde(a, b)) return { tipo: 'borde' };
      return { tipo: 'costa' };
    }),
  );

  // 2) Tramos de costa.
  const tramos: Tramo[] = [];
  const tramoQueEmpieza: Map<number, Tramo>[] = polis.map(() => new Map());
  polis.forEach((p, i) => {
    const n = p.length;
    const t = tipos[i]!;
    if (t.every((x) => x.tipo === 'costa')) {
      const tr: Tramo = { region: i, desde: 0, aristas: n, cerrado: true, original: p.slice(), puntos: p.slice() };
      tramos.push(tr);
      tramoQueEmpieza[i]!.set(0, tr);
      return;
    }
    const j0 = t.findIndex((x) => x.tipo !== 'costa');
    let k = 1;
    while (k <= n) {
      const j = (j0 + k) % n;
      if (t[j]!.tipo !== 'costa') {
        k++;
        continue;
      }
      let largo = 0;
      while (t[(j + largo) % n]!.tipo === 'costa') largo++;
      const original: Punto[] = [];
      for (let e = 0; e <= largo; e++) original.push(p[(j + e) % n]!);
      const tr: Tramo = { region: i, desde: j, aristas: largo, cerrado: false, original, puntos: original.slice() };
      tramos.push(tr);
      tramoQueEmpieza[i]!.set(j, tr);
      k += largo;
    }
  });

  // 3) Obstaculos: aristas fijas (fronteras una vez, borde del mundo) y los tramos.
  const fijos: Segmento[] = [];
  polis.forEach((p, i) =>
    p.forEach((a, j) => {
      const t = tipos[i]![j]!;
      const b = p[(j + 1) % p.length]!;
      if (t.tipo === 'borde' || (t.tipo === 'compartida' && i < t.otra)) fijos.push({ a, b, tramo: -1 });
    }),
  );
  const segmentosTramo = (k: number): Segmento[] =>
    segmentosDe(tramos[k]!.puntos, tramos[k]!.cerrado).map(([a, b]) => ({ a, b, tramo: k }));

  // 4) Deformar cada tramo, en orden, controlando contra el estado actual de todo lo demas.
  const porTramo: Segmento[][] = tramos.map((_, k) => segmentosTramo(k));
  tramos.forEach((t, k) => {
    const todos = fijos.concat(...porTramo);
    const intentos: [number, number][] = [];
    let amp = D.desplazamiento;
    for (let r = 0; r <= D.reintentos; r++) {
      intentos.push([amp, D.pasadasSuavizado]);
      amp /= 2;
    }
    intentos.push([0, D.pasadasSuavizado], [0, 1]);
    for (const [a, pasadas] of intentos) {
      const cand = deformar(t, a, pasadas);
      if (tramoValido(t, cand, todos, k, W, H, area(polis[t.region]!))) {
        t.puntos = cand;
        porTramo[k] = segmentosTramo(k);
        return;
      }
    }
    // Si nada pasa, queda la costa recta original (siempre valida).
  });

  // 5) Contornos de las regiones.
  const regiones: Punto[][] = polis.map((p, i) => {
    const t = tipos[i]!;
    const inicio = tramoQueEmpieza[i]!;
    const cerrado = inicio.get(0);
    if (cerrado?.cerrado) return cerrado.puntos.slice();
    const n = p.length;
    const j0 = t.findIndex((x) => x.tipo !== 'costa');
    const out: Punto[] = [];
    let k = 0;
    while (k < n) {
      const j = (j0 + k) % n;
      const tr = inicio.get(j);
      if (tr && !tr.cerrado) {
        out.push(...tr.puntos.slice(0, -1));
        k += tr.aristas;
      } else {
        out.push(p[j]!);
        k++;
      }
    }
    return out;
  });

  // 6) Costa por region, en el sentido del contorno.
  const costa: DibujoMapa['costa'] = tramos.map((t) => ({
    region: t.region,
    puntos: t.cerrado ? [...t.puntos, t.puntos[0]!] : t.puntos.slice(),
  }));

  // 7) Borde del mapa por region: aristas de borde seguidas.
  const bordeMapa: DibujoMapa['bordeMapa'] = [];
  polis.forEach((p, i) => {
    const t = tipos[i]!;
    const n = p.length;
    const j0 = t.findIndex((x) => x.tipo !== 'borde');
    if (j0 < 0) return; // imposible: una region no es todo el rectangulo
    let k = 1;
    while (k <= n) {
      const j = (j0 + k) % n;
      if (t[j]!.tipo !== 'borde') {
        k++;
        continue;
      }
      const puntos: Punto[] = [p[j]!];
      let largo = 0;
      while (t[(j + largo) % n]!.tipo === 'borde') {
        largo++;
        puntos.push(p[(j + largo) % n]!);
      }
      bordeMapa.push({ region: i, puntos });
      k += largo;
    }
  });

  // 8) Fronteras: un tramo por par de regiones que comparten borde.
  const fronteras: DibujoMapa['fronteras'] = [];
  polis.forEach((p, a) => {
    p.forEach((q, j) => {
      const t = tipos[a]![j]!;
      if (t.tipo === 'compartida' && a < t.otra) fronteras.push({ a, b: t.otra, puntos: [q, p[(j + 1) % p.length]!] });
    });
  });
  fronteras.sort((x, y) => x.a - y.a || x.b - y.b);

  // 9) Anclas.
  const anclas = regiones.map((r) => poloInaccesibilidad(r));

  return { regiones, costa, bordeMapa, fronteras, anclas };
}
