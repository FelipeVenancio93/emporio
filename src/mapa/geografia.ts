/**
 * GEOGRAFIA: celdas de Voronoi relajadas (Lloyd) y reparto entre tierra y mar.
 *
 * Idea: se siembran T puntos en todo el mundo (tierra y mar juntos) y se relajan con Lloyd,
 * asi todas las celdas quedan de tamaño parejo. Despues un "campo de altura" decide que celdas
 * son tierra: las N de mayor valor (N = regiones pedidas), salvo las islas, que se eligen
 * a proposito dentro del mar. Asi la cantidad de regiones de tierra es exacta por construccion.
 */
import { Delaunay } from 'd3-delaunay';
import type { Azar } from '../nucleo/azar.ts';
import type { Punto } from '../nucleo/tipos.ts';
import { MAPA } from '../datos/reglas.ts';
import { PARAMETROS_MAPA as P } from './parametros.ts';
import { area, bordeCompartido, centroide, compacidad } from './geometria.ts';
import { crearRuidoFractal } from './ruido.ts';

export interface Celda {
  poligono: Punto[];
  centro: Punto;
  area: number;
  /** Algun vertice esta sobre el limite del mundo. */
  tocaBorde: boolean;
}

export interface Geografia {
  /** Todas las celdas, tierra y mar. */
  celdas: Celda[];
  /** Adyacencia por borde compartido (>= bordeMinimo), listas ordenadas. Incluye tierra y mar. */
  ady: number[][];
  tierra: boolean[];
}

const W = MAPA.ancho;
const H = MAPA.alto;

/** Poligono de una celda sin repetir el primer punto al final. */
function poligonoCelda(vor: ReturnType<Delaunay<number[]>['voronoi']>, i: number): Punto[] {
  const anillo = vor.cellPolygon(i);
  if (!anillo) return [];
  const p: Punto[] = [];
  for (let k = 0; k < anillo.length - 1; k++) {
    const q = anillo[k] as [number, number];
    p.push({ x: q[0], y: q[1] });
  }
  return p;
}

/** Siembra T puntos y los relaja con Lloyd. Devuelve celdas y adyacencia. */
export function celdasRelajadas(azar: Azar, total: number): { celdas: Celda[]; ady: number[][] } {
  const pts = new Float64Array(total * 2);
  for (let i = 0; i < total; i++) {
    pts[2 * i] = azar.sig() * W;
    pts[2 * i + 1] = azar.sig() * H;
  }
  let delaunay = new Delaunay(pts);
  let vor = delaunay.voronoi([0, 0, W, H]);
  for (let it = 0; it < P.iteracionesLloyd; it++) {
    for (let i = 0; i < total; i++) {
      const p = poligonoCelda(vor, i);
      if (p.length < 3) continue;
      const c = centroide(p);
      pts[2 * i] = c.x;
      pts[2 * i + 1] = c.y;
    }
    delaunay = new Delaunay(pts);
    vor = delaunay.voronoi([0, 0, W, H]);
  }

  const celdas: Celda[] = [];
  for (let i = 0; i < total; i++) {
    const p = poligonoCelda(vor, i);
    celdas.push({
      poligono: p,
      centro: p.length >= 3 ? centroide(p) : { x: pts[2 * i] as number, y: pts[2 * i + 1] as number },
      area: p.length >= 3 ? area(p) : 0,
      tocaBorde: p.some((q) => q.x <= 1e-9 || q.y <= 1e-9 || q.x >= W - 1e-9 || q.y >= H - 1e-9),
    });
  }

  const ady: number[][] = celdas.map(() => []);
  for (let i = 0; i < total; i++) {
    for (const j of delaunay.neighbors(i)) {
      if (j <= i) continue;
      const largo = bordeCompartido(celdas[i]!.poligono, celdas[j]!.poligono);
      if (largo >= P.bordeMinimo) {
        ady[i]!.push(j);
        ady[j]!.push(i);
      }
    }
  }
  for (const l of ady) l.sort((a, b) => a - b);
  return { celdas, ady };
}

/** Distancia de un punto a un segmento. */
function distSegmento(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
  const dx = bx - ax;
  const dy = by - ay;
  const l2 = dx * dx + dy * dy;
  const t = l2 > 0 ? Math.min(1, Math.max(0, ((px - ax) * dx + (py - ay) * dy) / l2)) : 0;
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

/**
 * Campo de "altura": alto lejos del centro (tierra), bajo en el mar interior.
 * Lleva armonicos (golfos), ruido (costa irregular), lobulos (peninsulas) y, a veces,
 * un estrecho que abre el mar hacia el borde del mundo.
 */
export function crearCampo(azar: Azar): (x: number, y: number) => number {
  const cx = W / 2 + (azar.sig() * 2 - 1) * P.corrimientoMar * W;
  const cy = H / 2 + (azar.sig() * 2 - 1) * P.corrimientoMar * H;
  const rx = P.radioMarX * W;
  const ry = P.radioMarY * H;

  const armonicos: { k: number; a: number; fase: number }[] = [];
  for (let k = 2; k <= 5; k++) {
    armonicos.push({ k, a: (azar.sig() * 0.16) / (k - 1), fase: azar.sig() * Math.PI * 2 });
  }
  const ruido = crearRuidoFractal(azar);

  const lobulos: { ax: number; ay: number; bx: number; by: number; ancho: number; alto: number }[] = [];
  const nPen = azar.entero(P.peninsulas[0], P.peninsulas[1]);
  const base = azar.sig() * Math.PI * 2;
  for (let i = 0; i < nPen; i++) {
    // Angulos repartidos para que no caigan todas juntas.
    const ang = base + (i * Math.PI * 2) / nPen + (azar.sig() - 0.5) * 0.8;
    const punta = 0.35 + azar.sig() * 0.25;
    lobulos.push({
      ax: Math.cos(ang) * 1.3,
      ay: Math.sin(ang) * 1.3,
      bx: Math.cos(ang) * punta,
      by: Math.sin(ang) * punta,
      ancho: 0.17 + azar.sig() * 0.06,
      alto: 0.75,
    });
  }
  if (azar.chance(P.probabilidadEstrecho)) {
    // Estrecho hacia un costado (izquierda o derecha), como Gibraltar o el Bosforo.
    const ang = (azar.chance(0.5) ? 0 : Math.PI) + (azar.sig() - 0.5) * 0.9;
    lobulos.push({
      ax: Math.cos(ang) * 0.6,
      ay: Math.sin(ang) * 0.6,
      bx: Math.cos(ang) * 4,
      by: Math.sin(ang) * 4,
      ancho: 0.12,
      alto: -1.2,
    });
  }

  return (x, y) => {
    const u = (x - cx) / rx;
    const v = (y - cy) / ry;
    const d = Math.hypot(u, v);
    const th = Math.atan2(v, u);
    let r = 1;
    for (const h of armonicos) r += h.a * Math.cos(h.k * th + h.fase);
    let f = d / r + P.amplitudRuido * ruido(x / W, y / H);
    for (const l of lobulos) {
      const ds = distSegmento(u, v, l.ax, l.ay, l.bx, l.by);
      f += l.alto * Math.exp(-((ds / l.ancho) ** 2));
    }
    return f;
  };
}

/** Componentes conexas de un subconjunto de nodos. Devuelve un id de componente por nodo (-1 si no esta). */
export function componentes(ady: readonly (readonly number[])[], incluido: readonly boolean[]): { comp: number[]; tamanos: number[] } {
  const comp = incluido.map(() => -1);
  const tamanos: number[] = [];
  for (let i = 0; i < incluido.length; i++) {
    if (!incluido[i] || comp[i]! >= 0) continue;
    const id = tamanos.length;
    let tam = 0;
    const pila = [i];
    comp[i] = id;
    while (pila.length > 0) {
      const a = pila.pop() as number;
      tam++;
      for (const b of ady[a]!) {
        if (incluido[b] && comp[b] === -1) {
          comp[b] = id;
          pila.push(b);
        }
      }
    }
    tamanos.push(tam);
  }
  return { comp, tamanos };
}

/** Saltos en el grafo completo (tierra y mar) desde `origen`. */
function saltosDesde(ady: readonly (readonly number[])[], origen: number): number[] {
  const d = ady.map(() => Infinity);
  d[origen] = 0;
  const cola = [origen];
  for (let k = 0; k < cola.length; k++) {
    const a = cola[k] as number;
    for (const b of ady[a]!) {
      if (d[b] === Infinity) {
        d[b] = d[a]! + 1;
        cola.push(b);
      }
    }
  }
  return d;
}

/**
 * Arma la geografia de un intento. Devuelve un texto con el motivo si el intento no sirve
 * (celdas muy chicas o finas, mar partido, islas fuera de rango).
 */
export function generarGeografia(azar: Azar, nTierra: number): Geografia | string {
  const total = Math.round(nTierra / P.fraccionTierra);
  const { celdas, ady } = celdasRelajadas(azar.derivar(1), total);
  const campo = crearCampo(azar.derivar(2));
  const az = azar.derivar(3);
  const valor = celdas.map((c) => campo(c.centro.x, c.centro.y));

  // Umbral provisorio: el valor de la N-esima celda mas alta.
  const orden = celdas.map((_, i) => i).sort((a, b) => valor[b]! - valor[a]! || a - b);
  const umbral = valor[orden[nTierra - 1]!]!;
  const marProvisorio = valor.map((v) => v < umbral);

  // Islas: celdas de mar que no tocan el borde del mundo y casi no tocan la tierra provisoria
  // (a lo sumo una vecina de tierra; esa vecina queda de mar, como franja que separa la isla).
  const candidatas = orden
    .filter((i) => marProvisorio[i] && !celdas[i]!.tocaBorde && ady[i]!.filter((j) => !marProvisorio[j]).length <= 1)
    .sort((a, b) => a - b);
  const nIslas = az.entero(P.islasSembradas[0], P.islasSembradas[1]);
  const semillas: number[] = [];
  for (const c of az.mezclar(candidatas)) {
    if (semillas.length >= nIslas) break;
    const d = saltosDesde(ady, c);
    if (semillas.every((s) => d[s]! >= 3)) semillas.push(c);
  }
  if (semillas.length < P.islasMin) return 'no hay lugar para las islas';

  const tierra = celdas.map(() => false);
  const reservada = celdas.map(() => false);
  let enIslas = 0;
  for (const s of semillas) {
    const isla = [s];
    const tam = az.entero(P.tamanoIsla[0], P.tamanoIsla[1]);
    while (isla.length < tam) {
      const opciones = isla
        .flatMap((c) => ady[c]!)
        .filter((j, k, arr) => arr.indexOf(j) === k && marProvisorio[j] && !isla.includes(j) && !celdas[j]!.tocaBorde)
        // No puede tocar otra isla ya marcada ni su franja de reserva.
        .filter((j) => !reservada[j] && !tierra[j])
        .sort((a, b) => a - b);
      if (opciones.length === 0) break;
      isla.push(az.elegir(opciones));
    }
    for (const c of isla) tierra[c] = true;
    for (const c of isla) for (const j of ady[c]!) if (!tierra[j]) reservada[j] = true;
    enIslas += isla.length;
  }

  // Tierra firme: las de mayor valor que no esten reservadas alrededor de las islas.
  let faltan = nTierra - enIslas;
  for (const i of orden) {
    if (faltan === 0) break;
    if (tierra[i] || reservada[i]) continue;
    tierra[i] = true;
    faltan--;
  }
  if (faltan > 0) return 'no alcanzan las celdas de tierra';

  const problema = controlarGeografia({ celdas, ady, tierra }, nTierra);
  return problema ?? { celdas, ady, tierra };
}

/**
 * Controles de una geografia ya armada: forma de las celdas de tierra, cantidad de islas,
 * tierra firme grande y mar de una sola pieza. Devuelve el motivo del problema, o null.
 */
export function controlarGeografia(geo: Geografia, nTierra: number): string | null {
  const { celdas, ady, tierra } = geo;
  const total = celdas.length;
  if (tierra.filter((t) => t).length !== nTierra) return 'cantidad de tierra incorrecta';
  const promedio = (MAPA.ancho * MAPA.alto) / total;
  for (let i = 0; i < total; i++) {
    if (!tierra[i]) continue;
    const c = celdas[i]!;
    if (c.poligono.length < 3) return 'celda degenerada';
    if (c.area < P.areaMinimaRelativa * promedio) return 'celda de tierra muy chica';
    if (compacidad(c.poligono) < P.compacidadMinima) return 'celda de tierra muy fina';
  }

  const tierraComp = componentes(ady, tierra);
  const islas = tierraComp.tamanos.length - 1;
  if (islas < P.islasMin || islas > P.islasMax) return `islas fuera de rango (${islas})`;
  // La tierra firme tiene que ser una masa grande, no un archipielago de pedazos.
  if (Math.max(...tierraComp.tamanos) < P.tierraFirmeMinima * nTierra) return 'tierra firme muy partida';
  const marComp = componentes(
    ady,
    tierra.map((t) => !t),
  );
  if (marComp.tamanos.length !== 1) return 'mar partido en varios';
  return null;
}
