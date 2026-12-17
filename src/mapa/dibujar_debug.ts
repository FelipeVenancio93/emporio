/**
 * Herramienta de inspeccion del mapa (no es parte del juego).
 *
 *   node src/mapa/dibujar_debug.ts <semilla> [regiones] [--viejo] [--png]
 *
 * Escribe salida/mapa_<semilla>.svg (o mapa_<semilla>_<regiones>.svg si se pasan regiones).
 * Por defecto dibuja con la geometria de dibujo (src/mapa/dibujo.ts): costa suavizada, colores
 * provisorios por bien, la calidad en el ancla, y los cuatro inicios con el limite de su
 * territorio armado con fronteras + costa + borde del mapa (como lo va a hacer la interfaz).
 * --viejo: los poligonos de Voronoi tal cual, con ids y nombres de bien (para depurar).
 * --png: ademas lo pasa a PNG con el Puppeteer compartido (Claude\_compartido\render).
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { BienBasico, Mapa, Punto } from '../nucleo/tipos.ts';
import { dibujoDelMapa } from './dibujo.ts';
import { generarMapaConDetalle } from './generar.ts';
import { territorio } from './inicios.ts';

/** Colores provisorios (Hito 2, estetica "fresco egeo"). */
const COLOR_DIBUJO: Record<BienBasico, string> = {
  grano: '#E8C98A',
  madera: '#6E8B4E',
  piedra: '#B9AE9B',
  cobre: '#C7774A',
  lino: '#D9A45B',
};
const COLOR_MAR = '#2B6C8A';
const COLOR_COSTA = '#F4ECD8';

const camino = (pts: readonly Punto[], cerrar: boolean): string =>
  'M' + pts.map((p) => `${p.x},${p.y}`).join('L') + (cerrar ? 'Z' : '');

/** Modo nuevo: geometria de dibujo. */
export function mapaASvg(m: Mapa): string {
  const d = dibujoDelMapa(m);
  const out: string[] = [];
  out.push(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${m.ancho} ${m.alto}" width="${m.ancho / 2}" height="${m.alto / 2}">`);
  out.push(`<rect x="0" y="0" width="${m.ancho}" height="${m.alto}" fill="${COLOR_MAR}"/>`);
  out.push('<g id="regiones" stroke="none">');
  d.regiones.forEach((r, i) => {
    out.push(`<path data-id="${i}" d="${camino(r, true)}" fill="${COLOR_DIBUJO[m.regiones[i]!.bien]}"/>`);
  });
  out.push('</g>');
  out.push('<g id="fronteras" fill="none" stroke="#5a4630" stroke-opacity="0.45" stroke-width="1.6" stroke-linecap="round">');
  for (const f of d.fronteras) out.push(`<path d="${camino(f.puntos, false)}"/>`);
  out.push('</g>');
  out.push(`<g id="costa" fill="none" stroke="${COLOR_COSTA}" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round">`);
  for (const c of d.costa) out.push(`<path d="${camino(c.puntos, false)}"/>`);
  out.push('</g>');

  // Limite de cada territorio inicial: fronteras con regiones de afuera + costa + borde del mapa.
  const vecinos = m.regiones.map((r) => r.vecinos);
  out.push('<g id="territorios" fill="none" stroke-width="6" stroke-linejoin="round" stroke-linecap="round">');
  m.inicios.forEach((ini, k) => {
    const terr = new Set(territorio(vecinos, ini));
    const color = COLOR_IMPERIO[k];
    for (const f of d.fronteras) if (terr.has(f.a) !== terr.has(f.b)) out.push(`<path stroke="${color}" d="${camino(f.puntos, false)}"/>`);
    for (const c of d.costa) if (terr.has(c.region)) out.push(`<path stroke="${color}" d="${camino(c.puntos, false)}"/>`);
    for (const c of d.bordeMapa) if (terr.has(c.region)) out.push(`<path stroke="${color}" d="${camino(c.puntos, false)}"/>`);
  });
  out.push('</g>');

  out.push('<g id="anclas" font-family="sans-serif" text-anchor="middle" dominant-baseline="central">');
  d.anclas.forEach((a, i) => {
    out.push(`<circle cx="${a.x}" cy="${a.y}" r="15" fill="#ffffff" fill-opacity="0.55"/>`);
    out.push(`<text x="${a.x}" y="${a.y}" font-size="20" font-weight="bold" fill="#2b2118">${m.regiones[i]!.calidad}</text>`);
  });
  m.inicios.forEach((ini, k) => {
    const a = d.anclas[ini]!;
    out.push(`<circle cx="${a.x}" cy="${a.y}" r="19" fill="none" stroke="${COLOR_IMPERIO[k]}" stroke-width="5"/>`);
    out.push(`<text x="${a.x + 26}" y="${a.y - 22}" font-size="22" font-weight="bold" fill="${COLOR_IMPERIO[k]}" stroke="#fff" stroke-width="4" paint-order="stroke">${k}</text>`);
  });
  out.push('</g>');

  out.push('<g id="leyenda" font-family="sans-serif" font-size="20">');
  Object.entries(COLOR_DIBUJO).forEach(([b, color], i) => {
    out.push(`<rect x="${12 + i * 140}" y="12" width="22" height="22" fill="${color}" stroke="#000"/>`);
    out.push(`<text x="${40 + i * 140}" y="30" fill="#fff">${b}</text>`);
  });
  out.push('</g>');
  out.push('</svg>');
  return out.join('\n');
}

const COLOR_BIEN: Record<BienBasico, string> = {
  grano: '#e8c95a',
  madera: '#5d9a4a',
  piedra: '#a9a49a',
  cobre: '#c8743a',
  lino: '#b9a7d8',
};
const COLOR_IMPERIO = ['#c0392b', '#1f5fbf', '#8e44ad', '#111111'];

/** Modo viejo: los poligonos de Voronoi tal como vienen en el Mapa (lados rectos). */
export function mapaASvgViejo(m: Mapa): string {
  const out: string[] = [];
  out.push(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${m.ancho} ${m.alto}" width="${m.ancho / 2}" height="${m.alto / 2}">`);
  out.push(`<rect x="0" y="0" width="${m.ancho}" height="${m.alto}" fill="#2f6f9f"/>`);
  out.push('<g id="regiones" stroke="#3b3326" stroke-width="2" stroke-linejoin="round">');
  for (const r of m.regiones) {
    const pts = r.poligono.map((p) => `${p.x},${p.y}`).join(' ');
    out.push(`<polygon data-id="${r.id}" data-bien="${r.bien}" points="${pts}" fill="${COLOR_BIEN[r.bien]}"/>`);
  }
  out.push('</g>');

  const vecinos = m.regiones.map((r) => r.vecinos);
  out.push('<g id="territorios" fill="none" stroke-width="7" stroke-linejoin="round" opacity="0.85">');
  m.inicios.forEach((ini, k) => {
    for (const t of territorio(vecinos, ini)) {
      const pts = m.regiones[t]!.poligono.map((p) => `${p.x},${p.y}`).join(' ');
      out.push(`<polygon data-imperio="${k}" points="${pts}" stroke="${COLOR_IMPERIO[k]}" stroke-dasharray="${t === ini ? 'none' : '14 8'}"/>`);
    }
  });
  out.push('</g>');

  out.push('<g id="etiquetas" font-family="sans-serif" text-anchor="middle" dominant-baseline="central">');
  for (const r of m.regiones) {
    const costa = r.costera ? '' : '·';
    out.push(`<text x="${r.centro.x}" y="${r.centro.y}" font-size="30" font-weight="bold" fill="#1d1d1d">${r.calidad}${costa}</text>`);
    out.push(`<text x="${r.centro.x}" y="${r.centro.y + 26}" font-size="14" fill="#1d1d1d">${r.id} ${r.bien}</text>`);
  }
  m.inicios.forEach((ini, k) => {
    const c = m.regiones[ini]!.centro;
    out.push(`<circle cx="${c.x}" cy="${c.y - 34}" r="16" fill="${COLOR_IMPERIO[k]}" stroke="#fff" stroke-width="3"/>`);
    out.push(`<text x="${c.x}" y="${c.y - 34}" font-size="18" font-weight="bold" fill="#fff">${k}</text>`);
  });
  out.push('</g>');

  // Leyenda.
  out.push('<g id="leyenda" font-family="sans-serif" font-size="20">');
  Object.entries(COLOR_BIEN).forEach(([b, color], i) => {
    out.push(`<rect x="${12 + i * 140}" y="12" width="22" height="22" fill="${color}" stroke="#000"/>`);
    out.push(`<text x="${40 + i * 140}" y="30" fill="#fff">${b}</text>`);
  });
  out.push('</g>');
  out.push('</svg>');
  return out.join('\n');
}

const esPrincipal = process.argv[1] !== undefined && fileURLToPath(import.meta.url) === process.argv[1];
if (esPrincipal) {
  const args = process.argv.slice(2);
  const viejo = args.includes('--viejo');
  const png = args.includes('--png');
  const num = args.filter((a) => !a.startsWith('--'));
  const semilla = Number(num[0]);
  const regiones = num[1] !== undefined ? Number(num[1]) : undefined;
  if (!Number.isFinite(semilla)) {
    console.error('Uso: node src/mapa/dibujar_debug.ts <semilla> [regiones] [--viejo] [--png]');
    process.exit(1);
  }
  const t0 = performance.now();
  const d = generarMapaConDetalle(semilla, regiones !== undefined ? { regiones } : {});
  const ms = performance.now() - t0;
  const t1 = performance.now();
  const svg = viejo ? mapaASvgViejo(d.mapa) : mapaASvg(d.mapa);
  const msDibujo = performance.now() - t1;
  const carpeta = fileURLToPath(new URL('../../salida/', import.meta.url));
  mkdirSync(carpeta, { recursive: true });
  const base = (regiones !== undefined ? `mapa_${semilla}_${regiones}` : `mapa_${semilla}`) + (viejo ? '_viejo' : '');
  const ruta = carpeta + base + '.svg';
  writeFileSync(ruta, svg, 'utf8');
  console.log(`${ruta}  (${d.mapa.regiones.length} regiones, ${d.intentos} intento/s, mapa ${ms.toFixed(1)} ms, svg ${msDibujo.toFixed(1)} ms)`);
  if (png) {
    // El render compartido vive fuera del repo; se puede indicar con RENDER_PNG.
    const render = process.env['RENDER_PNG'] ?? fileURLToPath(new URL('../../../../_compartido/render/render_png.js', import.meta.url));
    execFileSync('node', [render, ruta, carpeta + base + '.png', String(d.mapa.ancho / 2), String(d.mapa.alto / 2)], { stdio: 'inherit' });
  }
}
