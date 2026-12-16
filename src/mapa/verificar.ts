/**
 * Verificacion de todos los invariantes de un Mapa. La usa el generador para decidir si
 * reintenta, y sirve para diagnosticar. Devuelve la lista de problemas (vacia si esta bien).
 */
import { BIENES_BASICOS } from '../nucleo/tipos.ts';
import type { BienBasico, Mapa } from '../nucleo/tipos.ts';
import { area, areaConSigno } from './geometria.ts';
import { componentes } from './geografia.ts';
import { saltosTierra, territorio } from './inicios.ts';
import { PARAMETROS_MAPA as P, minimoPorBien, tamanoTerritorio } from './parametros.ts';

/** Rango de grano inicial: si se omite, no se controla (solo que haya grano). */
export function problemasDelMapa(m: Mapa, regionesPedidas: number, grano?: { min: number; max: number }): string[] {
  const out: string[] = [];
  const R = m.regiones;
  if (R.length !== regionesPedidas) out.push(`hay ${R.length} regiones y se pidieron ${regionesPedidas}`);

  R.forEach((r, i) => {
    if (r.id !== i) out.push(`region ${i}: id ${r.id}`);
    if (r.calidad !== 1 && r.calidad !== 2 && r.calidad !== 3) out.push(`region ${i}: calidad ${r.calidad}`);
    if (!BIENES_BASICOS.includes(r.bien)) out.push(`region ${i}: bien ${r.bien}`);
    if (r.poligono.length < 3) out.push(`region ${i}: poligono con menos de 3 puntos`);
    if (!(areaConSigno(r.poligono) > 0)) out.push(`region ${i}: area no positiva`);
    for (const q of r.poligono) {
      if (q.x < 0 || q.y < 0 || q.x > m.ancho || q.y > m.alto) out.push(`region ${i}: punto fuera del mundo`);
    }
    if (new Set(r.vecinos).size !== r.vecinos.length) out.push(`region ${i}: vecinos repetidos`);
    for (const v of r.vecinos) {
      if (v === i) out.push(`region ${i}: es vecina de si misma`);
      const o = R[v];
      if (!o) out.push(`region ${i}: vecina ${v} no existe`);
      else if (!o.vecinos.includes(i)) out.push(`region ${i}: vecindad no simetrica con ${v}`);
    }
  });

  // Islas.
  const vecinos = R.map((r) => r.vecinos);
  const { tamanos } = componentes(
    vecinos,
    R.map(() => true),
  );
  const islas = tamanos.length - 1;
  if (islas < P.islasMin || islas > P.islasMax) out.push(`hay ${islas} islas`);

  // Minimos por bien.
  const minimo = minimoPorBien(regionesPedidas);
  for (const b of BIENES_BASICOS) {
    const c = R.filter((r) => r.bien === b).length;
    if (c < minimo) out.push(`${b}: ${c} regiones (minimo ${minimo})`);
  }

  // Inicios.
  if (m.inicios.length !== P.inicios) out.push(`hay ${m.inicios.length} inicios`);
  const saltos = saltosTierra(vecinos);
  const [tamMin, tamMax] = tamanoTerritorio(regionesPedidas);
  const totales: number[] = [];
  m.inicios.forEach((ini, k) => {
    const r = R[ini];
    if (!r) {
      out.push(`inicio ${k}: region ${ini} no existe`);
      return;
    }
    if (!r.costera) out.push(`inicio ${k}: no es costero`);
    const t = territorio(vecinos, ini);
    if (t.length < tamMin || t.length > tamMax) out.push(`inicio ${k}: territorio de ${t.length}`);
    const suma: Record<BienBasico, number> = { grano: 0, madera: 0, piedra: 0, cobre: 0, lino: 0 };
    const hay = new Set<BienBasico>();
    let total = 0;
    for (const x of t) {
      const rx = R[x]!;
      suma[rx.bien] += rx.calidad;
      hay.add(rx.bien);
      total += rx.calidad;
    }
    totales.push(total);
    if (!hay.has('grano')) out.push(`inicio ${k}: sin grano`);
    if (grano && (suma.grano < grano.min || suma.grano > grano.max)) out.push(`inicio ${k}: grano suma ${suma.grano}`);
    const abundantes = BIENES_BASICOS.filter((b) => suma[b] >= P.umbralAbundancia).length;
    if (abundantes !== P.abundantes) out.push(`inicio ${k}: ${abundantes} bienes abundantes`);
    const faltan = BIENES_BASICOS.length - hay.size;
    if (faltan < P.faltantesMin) out.push(`inicio ${k}: solo faltan ${faltan} bienes`);
    m.inicios.forEach((otro, j) => {
      if (j <= k) return;
      if (otro === ini) out.push(`inicios ${k} y ${j} repetidos`);
      else if (saltos[ini]![otro]! < P.distanciaMinima) out.push(`inicios ${k} y ${j} a ${saltos[ini]![otro]} saltos`);
      const o = R[otro];
      if (o) {
        const d = Math.hypot(r.centro.x - o.centro.x, r.centro.y - o.centro.y);
        if (d < P.separacionMinima) out.push(`inicios ${k} y ${j} a ${d.toFixed(0)} en linea recta`);
        const tb = territorio(vecinos, otro);
        const pegados = t.some((x) => tb.includes(x) || vecinos[x]!.some((v) => tb.includes(v)));
        if (pegados) out.push(`territorios ${k} y ${j} se tocan`);
      }
    });
  });
  if (totales.length > 0 && Math.max(...totales) - Math.min(...totales) > P.diferenciaJusticia) {
    out.push(`calidad de los territorios despareja: ${totales.join(', ')}`);
  }
  // Area total (control grueso de solapamientos: las regiones no pueden sumar mas que el mundo).
  const suma = R.reduce((a, r) => a + area(r.poligono), 0);
  if (suma > m.ancho * m.alto + 1) out.push('las regiones suman mas area que el mundo');
  return out;
}
