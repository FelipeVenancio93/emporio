/**
 * Herramienta de inspeccion del generador (no es parte del juego).
 *
 *   node src/mapa/dibujar_debug.ts <semilla> [regiones]
 *
 * Escribe salida/mapa_<semilla>.svg (o mapa_<semilla>_<regiones>.svg si se pasan regiones):
 * mar de fondo, regiones pintadas segun su bien, la calidad como numero, bordes, y los
 * cuatro inicios marcados con su territorio resaltado.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { BienBasico, Mapa } from '../nucleo/tipos.ts';
import { generarMapaConDetalle } from './generar.ts';
import { territorio } from './inicios.ts';

const COLOR_BIEN: Record<BienBasico, string> = {
  grano: '#e8c95a',
  madera: '#5d9a4a',
  piedra: '#a9a49a',
  cobre: '#c8743a',
  lino: '#b9a7d8',
};
const COLOR_IMPERIO = ['#c0392b', '#1f5fbf', '#8e44ad', '#111111'];

export function mapaASvg(m: Mapa): string {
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
  const semilla = Number(process.argv[2]);
  const regiones = process.argv[3] !== undefined ? Number(process.argv[3]) : undefined;
  if (!Number.isFinite(semilla)) {
    console.error('Uso: node src/mapa/dibujar_debug.ts <semilla> [regiones]');
    process.exit(1);
  }
  const t0 = performance.now();
  const d = generarMapaConDetalle(semilla, regiones !== undefined ? { regiones } : {});
  const ms = performance.now() - t0;
  const carpeta = fileURLToPath(new URL('../../salida/', import.meta.url));
  mkdirSync(carpeta, { recursive: true });
  const nombre = regiones !== undefined ? `mapa_${semilla}_${regiones}.svg` : `mapa_${semilla}.svg`;
  const ruta = carpeta + nombre;
  writeFileSync(ruta, mapaASvg(d.mapa), 'utf8');
  console.log(`${ruta}  (${d.mapa.regiones.length} regiones, ${d.intentos} intento/s, ${ms.toFixed(1)} ms)`);
}
