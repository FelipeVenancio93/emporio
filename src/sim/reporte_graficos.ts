/**
 * Piezas de dibujo del reporte del Hito 1: formato de numeros en castellano, gráficos SVG
 * (barras horizontales agrupadas y lineas) y tablas. Todo devuelve texto HTML/SVG.
 *
 * Los colores de las series salen de la guía de visualización (slots 1 y 2 de la paleta
 * categórica, validados con validate_palette.js). La paleta decorativa del juego no se usa
 * en los gráficos.
 */

// ---------------------------------------------------------------------------
// Colores (guía de visualización, modo claro, superficie blanca)
// ---------------------------------------------------------------------------

export const COLOR = {
  serie1: '#257de0',
  serie2: '#f47230',
  tinta: '#191919',
  secundario: '#666666',
  grilla: '#e7e7e7',
  eje: '#c2c2c2',
  superficie: '#ffffff',
} as const;

// ---------------------------------------------------------------------------
// Formato
// ---------------------------------------------------------------------------

export function esc(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/** Numero con miles en punto y decimales en coma (6.300 · 48,5). */
export function num(x: number | null | undefined, dec = 0): string {
  if (x === null || x === undefined || !Number.isFinite(x)) return '—';
  const p = Math.pow(10, dec);
  const redondo = Math.round(Math.abs(x) * p + 1e-7) / p;
  const [ent, frac] = redondo.toFixed(dec).split('.');
  const miles = (ent ?? '0').replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  const signo = x < 0 && redondo !== 0 ? '−' : '';
  return signo + miles + (frac !== undefined ? ',' + frac : '');
}

/** Proporcion (0 a 1) como porcentaje. */
export function pct(x: number | null | undefined, dec = 1): string {
  if (x === null || x === undefined || !Number.isFinite(x)) return '—';
  return num(x * 100, dec) + '%';
}

/** Elige un paso "lindo" (1, 2 o 5 por una potencia de 10) y devuelve la marca maxima y las marcas. */
export function marcasLindas(max: number, maxMarcas = 5): { tope: number; marcas: number[] } {
  const m = max > 0 ? max : 1;
  for (let k = -4; k <= 6; k++) {
    for (const f of [1, 2, 5]) {
      const paso = f * Math.pow(10, k);
      if (m / paso <= maxMarcas + 1e-9) {
        const n = Math.ceil(m / paso - 1e-9);
        const marcas: number[] = [];
        for (let i = 0; i <= n; i++) marcas.push(Math.round(i * paso * 1e6) / 1e6);
        return { tope: marcas[marcas.length - 1] ?? paso, marcas };
      }
    }
  }
  return { tope: m, marcas: [0, m] };
}

const f1 = (x: number): string => (Math.round(x * 10) / 10).toString();

// ---------------------------------------------------------------------------
// Barras horizontales agrupadas
// ---------------------------------------------------------------------------

export interface BarraDato {
  /** null = no hay dato (no se dibuja barra). */
  valor: number | null;
  /** Numero que va al final de la barra (uno solo). */
  etiqueta: string;
  /** Texto secundario junto a la etiqueta (por ejemplo la cantidad de imperios). */
  detalle?: string;
  /** Linea de la ventanita (hover o toque). */
  tip: string;
  /** Barra pálida: dato poco confiable. */
  tenue?: boolean;
  /** Color propio de esta barra (si no, el de la serie). */
  color?: string;
}

export interface FilaBarras {
  rotulo: string;
  tipTitulo: string;
  barras: BarraDato[];
}

export interface OpcionesBarras {
  nombre: string;
  descripcion: string;
  /** Colores por posicion de barra dentro de la fila. */
  colores: string[];
  filas: FilaBarras[];
  max: number;
  marcas: number[];
  fmtMarca: (n: number) => string;
  referencia?: { valor: number; texto: string };
  anchoRotulo?: number;
  anchoEtiqueta?: number;
  encabezado?: string;
  sinEjes?: boolean;
}

const W_BARRAS = 340;
const GROSOR = 11;

/** Barra con el extremo de datos redondeado (4 px) y el arranque recto. */
function trazoBarra(x: number, y: number, w: number, h: number): string {
  const r = Math.min(4, w / 2, h / 2);
  if (w <= 0) return '';
  return (
    `M${f1(x)},${f1(y)}h${f1(w - r)}a${r},${r} 0 0 1 ${r},${r}v${f1(h - 2 * r)}a${r},${r} 0 0 1 ${-r},${r}h${f1(-(w - r))}z`
  );
}

export function barrasAgrupadas(o: OpcionesBarras): string {
  const izq = o.anchoRotulo ?? 56;
  const der = o.anchoEtiqueta ?? 84;
  const ancho = W_BARRAS - izq - der;
  const nSeries = Math.max(1, ...o.filas.map((f) => f.barras.length));
  const altoFila = nSeries * (GROSOR + 4) + 10;
  const arriba = (o.encabezado !== undefined ? 18 : 4) + (o.referencia !== undefined ? 14 : 0);
  const abajo = o.sinEjes === true ? 4 : 22;
  const alto = arriba + o.filas.length * altoFila + abajo;
  const x = (v: number): number => izq + (v / o.max) * ancho;
  const out: string[] = [];
  out.push(
    `<svg class="vis" viewBox="0 0 ${W_BARRAS} ${alto}" role="group" aria-label="${esc(o.nombre)}. ${esc(o.descripcion)}" style="width:100%;max-width:${W_BARRAS * 1.5}px">`,
  );
  out.push(`<title>${esc(o.nombre)}</title><desc>${esc(o.descripcion)}</desc>`);
  if (o.encabezado !== undefined) {
    out.push(`<text x="0" y="12" font-size="12" font-weight="700" fill="${COLOR.tinta}">${esc(o.encabezado)}</text>`);
  }
  if (o.sinEjes !== true) {
    for (const m of o.marcas) {
      const xm = x(m);
      out.push(
        `<line x1="${f1(xm)}" x2="${f1(xm)}" y1="${arriba}" y2="${arriba + o.filas.length * altoFila}" stroke="${m === 0 ? COLOR.eje : COLOR.grilla}" stroke-width="1"/>`,
      );
      out.push(
        `<text x="${f1(xm)}" y="${arriba + o.filas.length * altoFila + 14}" font-size="10.5" text-anchor="middle" fill="${COLOR.secundario}" style="font-variant-numeric:tabular-nums">${esc(o.fmtMarca(m))}</text>`,
      );
    }
  } else {
    out.push(`<line x1="${izq}" x2="${izq}" y1="${arriba}" y2="${arriba + o.filas.length * altoFila}" stroke="${COLOR.eje}" stroke-width="1"/>`);
  }
  o.filas.forEach((fila, i) => {
    const y0 = arriba + i * altoFila;
    const tip = [fila.tipTitulo, ...fila.barras.map((b) => b.tip)].join('\n');
    out.push(`<g class="fila" data-tip="${esc(tip)}" tabindex="0" aria-label="${esc(tip.replace(/\n/g, '. '))}">`);
    out.push(`<rect x="0" y="${y0}" width="${W_BARRAS}" height="${altoFila}" fill="transparent"/>`);
    out.push(
      `<text x="0" y="${f1(y0 + altoFila / 2 + 4)}" font-size="11.5" font-weight="600" fill="${COLOR.tinta}">${esc(fila.rotulo)}</text>`,
    );
    fila.barras.forEach((b, k) => {
      const yb = y0 + 5 + k * (GROSOR + 4);
      if (b.valor === null) return;
      const w = Math.max(0, x(Math.min(b.valor, o.max)) - izq);
      const color = b.color ?? o.colores[k] ?? COLOR.serie1;
      if (w > 0) {
        out.push(`<path class="m" d="${trazoBarra(izq, yb, w, GROSOR)}" fill="${color}"${b.tenue === true ? ' fill-opacity="0.45"' : ''}/>`);
      }
      const xt = izq + w + 4;
      out.push(
        `<text x="${f1(xt)}" y="${f1(yb + GROSOR - 1.5)}" font-size="11" fill="${COLOR.tinta}" stroke="${COLOR.superficie}" stroke-width="3" paint-order="stroke" stroke-linejoin="round"><tspan font-weight="700">${esc(b.etiqueta)}</tspan>${
          b.detalle !== undefined ? `<tspan fill="${COLOR.secundario}" font-size="10"> ${esc(b.detalle)}</tspan>` : ''
        }</text>`,
      );
    });
    out.push('</g>');
  });
  if (o.referencia !== undefined) {
    const xr = x(o.referencia.valor);
    out.push(
      `<line x1="${f1(xr)}" x2="${f1(xr)}" y1="${arriba - 4}" y2="${arriba + o.filas.length * altoFila}" stroke="${COLOR.secundario}" stroke-width="1.5" stroke-dasharray="6 4"/>`,
    );
    out.push(
      `<text x="${f1(Math.min(xr, W_BARRAS - 4))}" y="${arriba - 8}" font-size="10.5" text-anchor="middle" fill="${COLOR.secundario}">${esc(o.referencia.texto)}</text>`,
    );
  }
  out.push('</svg>');
  return out.join('');
}

// ---------------------------------------------------------------------------
// Lineas
// ---------------------------------------------------------------------------

export interface SerieLinea {
  nombre: string;
  color: string;
  valores: number[];
  /** Valor del final de la linea, ya formateado (si va). */
  etiquetaFin?: string;
}

export interface OpcionesLineas {
  nombre: string;
  descripcion: string;
  /** Valores del eje horizontal (rondas). */
  xs: number[];
  series: SerieLinea[];
  max: number;
  marcasY: number[];
  fmtY: (n: number) => string;
  marcasX: number[];
  tituloX: string;
  /** Titulo de la ventanita para cada posicion. */
  tipTitulo: (x: number) => string;
  /** Linea de la ventanita para una serie en una posicion. */
  tipValor: (s: SerieLinea, i: number) => string;
  referencia?: { valor: number; texto: string };
  ancho?: number;
  alto?: number;
  izq?: number;
  der?: number;
  encabezado?: string;
  subencabezado?: string;
  tamano?: number;
  maxAncho?: number | null;
}

export function lineas(o: OpcionesLineas): string {
  const W = o.ancho ?? 340;
  const H = o.alto ?? 210;
  const izq = o.izq ?? 34;
  const der = o.der ?? 40;
  const arriba = o.encabezado !== undefined ? 24 : 10;
  const abajo = 32;
  const tam = o.tamano ?? 11;
  const aw = W - izq - der;
  const ah = H - arriba - abajo;
  const n = o.xs.length;
  const xMin = o.xs[0] ?? 0;
  const xMax = o.xs[n - 1] ?? 1;
  const px = (xv: number): number => izq + ((xv - xMin) / Math.max(1, xMax - xMin)) * aw;
  const py = (v: number): number => arriba + ah - (v / o.max) * ah;
  const out: string[] = [];
  const maxAncho = o.maxAncho === null ? '' : `;max-width:${(o.maxAncho ?? W * 1.5)}px`;
  out.push(
    `<svg class="vis" viewBox="0 0 ${W} ${H}" role="group" aria-label="${esc(o.nombre)}. ${esc(o.descripcion)}" style="width:100%${maxAncho}">`,
  );
  out.push(`<title>${esc(o.nombre)}</title><desc>${esc(o.descripcion)}</desc>`);
  if (o.encabezado !== undefined) {
    out.push(
      `<text x="0" y="12" font-size="12" font-weight="700" fill="${COLOR.tinta}">${esc(o.encabezado)}${
        o.subencabezado !== undefined ? `<tspan font-weight="400" fill="${COLOR.secundario}" font-size="10.5">  ${esc(o.subencabezado)}</tspan>` : ''
      }</text>`,
    );
  }
  for (const m of o.marcasY) {
    out.push(`<line x1="${izq}" x2="${izq + aw}" y1="${f1(py(m))}" y2="${f1(py(m))}" stroke="${m === 0 ? COLOR.eje : COLOR.grilla}" stroke-width="1"/>`);
    out.push(
      `<text x="${izq - 5}" y="${f1(py(m) + 3.5)}" font-size="${tam - 0.5}" text-anchor="end" fill="${COLOR.secundario}" style="font-variant-numeric:tabular-nums">${esc(o.fmtY(m))}</text>`,
    );
  }
  for (const m of o.marcasX) {
    out.push(
      `<text x="${f1(px(m))}" y="${f1(arriba + ah + 14)}" font-size="${tam - 0.5}" text-anchor="middle" fill="${COLOR.secundario}">${m}</text>`,
    );
  }
  out.push(
    `<text x="${f1(izq + aw / 2)}" y="${f1(arriba + ah + 28)}" font-size="${tam - 0.5}" text-anchor="middle" fill="${COLOR.secundario}">${esc(o.tituloX)}</text>`,
  );
  if (o.referencia !== undefined) {
    const yr = py(o.referencia.valor);
    out.push(
      `<line x1="${izq}" x2="${izq + aw}" y1="${f1(yr)}" y2="${f1(yr)}" stroke="${COLOR.secundario}" stroke-width="1.5" stroke-dasharray="6 4"/>`,
    );
    out.push(
      `<text x="${izq + aw}" y="${f1(yr - 4)}" font-size="${tam - 1}" text-anchor="end" fill="${COLOR.secundario}">${esc(o.referencia.texto)}</text>`,
    );
  }
  for (const s of o.series) {
    const pts = s.valores.map((v, i) => `${f1(px(o.xs[i] ?? 0))},${f1(py(v))}`).join(' ');
    out.push(`<polyline points="${pts}" fill="none" stroke="${s.color}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>`);
    const ult = s.valores.length - 1;
    const vf = s.valores[ult];
    if (vf !== undefined) {
      const xf = px(o.xs[ult] ?? 0);
      out.push(`<circle cx="${f1(xf)}" cy="${f1(py(vf))}" r="4" fill="${s.color}" stroke="${COLOR.superficie}" stroke-width="2"/>`);
      if (s.etiquetaFin !== undefined) {
        out.push(
          `<text x="${f1(xf + 8)}" y="${f1(py(vf) + 3.5)}" font-size="${tam}" font-weight="700" fill="${COLOR.tinta}">${esc(s.etiquetaFin)}</text>`,
        );
      }
    }
  }
  out.push(`<line class="cruz" x1="0" x2="0" y1="${arriba}" y2="${arriba + ah}" stroke="${COLOR.secundario}" stroke-width="1" visibility="hidden"/>`);
  // Capas de contacto: una por posicion, pegadas entre si, que cubren todo el alto.
  const paso = aw / Math.max(1, n - 1);
  o.xs.forEach((xv, i) => {
    const xc = px(xv);
    const tip = [o.tipTitulo(xv), ...o.series.map((s) => o.tipValor(s, i))].join('\n');
    out.push(
      `<rect x="${f1(xc - paso / 2)}" y="${arriba}" width="${f1(paso)}" height="${ah}" fill="transparent" data-tip="${esc(tip)}" data-x="${f1(xc)}"/>`,
    );
  });
  out.push('</svg>');
  return out.join('');
}

// ---------------------------------------------------------------------------
// Tablas y leyendas
// ---------------------------------------------------------------------------

export interface OpcionesTabla {
  caption: string;
  cabecera: string[];
  filas: string[][];
  /** Cabecera de la primera columna como encabezado de fila fijo. */
  primeraFija?: boolean;
}

export function tabla(o: OpcionesTabla): string {
  const cab = o.cabecera.map((c) => `<th scope="col">${esc(c)}</th>`).join('');
  const cuerpo = o.filas
    .map((f) => {
      const [p, ...resto] = f;
      return `<tr><th scope="row">${esc(p ?? '')}</th>${resto.map((c) => `<td>${esc(c)}</td>`).join('')}</tr>`;
    })
    .join('');
  return `<div class="tabla-wrap" tabindex="0" role="region" aria-label="${esc(o.caption)}"><table${
    o.primeraFija === true ? ' class="fija"' : ''
  }><caption>${esc(o.caption)}</caption><thead><tr>${cab}</tr></thead><tbody>${cuerpo}</tbody></table></div>`;
}

export function leyenda(items: { nombre: string; color: string }[]): string {
  return `<ul class="leyenda">${items
    .map((i) => `<li><span class="muestra" style="background:${i.color}"></span>${esc(i.nombre)}</li>`)
    .join('')}</ul>`;
}

export function plegable(titulo: string, contenido: string): string {
  return `<details><summary>${esc(titulo)}</summary>${contenido}</details>`;
}
