/**
 * Pruebas del generador de mapas. Los invariantes se comprueban aca de forma independiente
 * (no se reutiliza src/mapa/verificar.ts), para que un error del verificador no los tape.
 */
import { describe, expect, it } from 'vitest';
import { generarMapa, generarMapaConDetalle } from '../src/mapa/generar.ts';
import { minimoPorBien } from '../src/mapa/parametros.ts';
import { MAPA } from '../src/datos/reglas.ts';
import { BIENES_BASICOS } from '../src/nucleo/tipos.ts';
import type { BienBasico, Mapa, Punto } from '../src/nucleo/tipos.ts';

function areaConSigno(p: readonly Punto[]): number {
  let s = 0;
  for (let i = 0; i < p.length; i++) {
    const a = p[i]!;
    const b = p[(i + 1) % p.length]!;
    s += a.x * b.y - b.x * a.y;
  }
  return s / 2;
}

function saltos(m: Mapa, desde: number): number[] {
  const d = m.regiones.map(() => Infinity);
  d[desde] = 0;
  const cola = [desde];
  for (let k = 0; k < cola.length; k++) {
    const a = cola[k]!;
    for (const b of m.regiones[a]!.vecinos) {
      if (d[b] === Infinity) {
        d[b] = d[a]! + 1;
        cola.push(b);
      }
    }
  }
  return d;
}

function masasDeTierra(m: Mapa): number {
  const visto = m.regiones.map(() => false);
  let masas = 0;
  for (let i = 0; i < m.regiones.length; i++) {
    if (visto[i]) continue;
    masas++;
    const d = saltos(m, i);
    for (let r = 0; r < m.regiones.length; r++) if (d[r]! < Infinity) visto[r] = true;
  }
  return masas;
}

/** Devuelve la lista de invariantes que no se cumplen (vacia si el mapa esta bien). */
function fallas(m: Mapa, n: number, grano: { min: number; max: number } = MAPA.granoInicial): string[] {
  const f: string[] = [];
  const R = m.regiones;
  if (m.ancho !== MAPA.ancho || m.alto !== MAPA.alto) f.push('tamaño del mundo');
  if (R.length !== n) f.push(`cantidad de regiones ${R.length}`);
  R.forEach((r, i) => {
    if (r.id !== i) f.push(`id ${r.id} en indice ${i}`);
    if (![1, 2, 3].includes(r.calidad)) f.push(`calidad ${r.calidad}`);
    if (!BIENES_BASICOS.includes(r.bien)) f.push(`bien ${r.bien}`);
    if (r.poligono.length < 3) f.push(`poligono ${i} con ${r.poligono.length} puntos`);
    if (!(areaConSigno(r.poligono) > 0)) f.push(`poligono ${i} sin area positiva`);
    if (r.poligono.some((p) => p.x < 0 || p.y < 0 || p.x > m.ancho || p.y > m.alto)) f.push(`poligono ${i} fuera del mundo`);
    if (r.centro.x < 0 || r.centro.y < 0 || r.centro.x > m.ancho || r.centro.y > m.alto) f.push(`centro ${i} fuera`);
    if (r.vecinos.includes(i)) f.push(`region ${i} vecina de si misma`);
    if (new Set(r.vecinos).size !== r.vecinos.length) f.push(`vecinos repetidos en ${i}`);
    for (const v of r.vecinos) if (!R[v]?.vecinos.includes(i)) f.push(`vecindad ${i}-${v} no simetrica`);
  });

  const islas = masasDeTierra(m) - 1;
  if (islas < 2 || islas > 5) f.push(`${islas} islas`);

  const min = minimoPorBien(n);
  for (const b of BIENES_BASICOS) {
    const c = R.filter((r) => r.bien === b).length;
    if (c < min) f.push(`${b}: ${c} < ${min}`);
  }

  if (m.inicios.length !== 4) f.push(`${m.inicios.length} inicios`);
  const totales: number[] = [];
  for (const [k, ini] of m.inicios.entries()) {
    const r = R[ini];
    if (!r) {
      f.push(`inicio ${k} inexistente`);
      continue;
    }
    if (!r.costera) f.push(`inicio ${k} no costero`);
    const terr = [ini, ...r.vecinos];
    // 5 o 6 regiones. En mapas de menos de 38 regiones, 4 o 5 (documentado en parametros.ts:
    // con 30 regiones, 5-6 fallaba en 60 de 100 semillas).
    const [tMin, tMax] = n >= 38 ? [5, 6] : [4, 5];
    if (terr.length < tMin || terr.length > tMax) f.push(`inicio ${k}: territorio de ${terr.length}`);
    const suma: Partial<Record<BienBasico, number>> = {};
    for (const t of terr) suma[R[t]!.bien] = (suma[R[t]!.bien] ?? 0) + R[t]!.calidad;
    if (!suma.grano) f.push(`inicio ${k} sin grano`);
    const g = suma.grano ?? 0;
    if (g < grano.min || g > grano.max) f.push(`inicio ${k}: grano suma ${g} (rango ${grano.min}..${grano.max})`);
    const abundantes = BIENES_BASICOS.filter((b) => (suma[b] ?? 0) >= 3).length;
    if (abundantes < 2) f.push(`inicio ${k}: ${abundantes} abundantes`);
    const faltan = BIENES_BASICOS.filter((b) => !suma[b]).length;
    if (faltan < 2) f.push(`inicio ${k}: faltan ${faltan}`);
    totales.push(terr.reduce((a, t) => a + R[t]!.calidad, 0));
    const d = saltos(m, ini);
    for (const [j, otro] of m.inicios.entries()) {
      if (j <= k) continue;
      if (d[otro]! < 3) f.push(`inicios ${k} y ${j} a ${d[otro]} saltos`);
      const o = R[otro]!;
      const sep = Math.hypot(r.centro.x - o.centro.x, r.centro.y - o.centro.y);
      if (sep < 450) f.push(`inicios ${k} y ${j} a ${sep.toFixed(0)} en linea recta`);
      // Territorios sin regiones en comun y sin ninguna vecindad entre ellos.
      const terrB = [otro, ...o.vecinos];
      if (terr.some((x) => terrB.includes(x))) f.push(`territorios ${k} y ${j} comparten regiones`);
      if (terr.some((x) => R[x]!.vecinos.some((v) => terrB.includes(v)))) f.push(`territorios ${k} y ${j} son adyacentes`);
    }
  }
  if (Math.max(...totales) - Math.min(...totales) > 2) f.push(`calidades despareja ${totales.join('/')}`);
  return f;
}

/** Abundantes exactamente 2 (lectura estricta del GDD). Se mide aparte para informarlo. */
function abundantesExactos(m: Mapa): boolean {
  return m.inicios.every((ini) => {
    const terr = [ini, ...m.regiones[ini]!.vecinos];
    const suma: Partial<Record<BienBasico, number>> = {};
    for (const t of terr) suma[m.regiones[t]!.bien] = (suma[m.regiones[t]!.bien] ?? 0) + m.regiones[t]!.calidad;
    return BIENES_BASICOS.filter((b) => (suma[b] ?? 0) >= 3).length === 2;
  });
}

describe('generarMapa: determinismo', () => {
  it('la misma semilla da el mismo mapa (igualdad profunda)', () => {
    for (const s of [1, 7, 12345, 0xffffffff]) {
      expect(generarMapa(s)).toEqual(generarMapa(s));
      expect(JSON.stringify(generarMapa(s, { regiones: 30 }))).toBe(JSON.stringify(generarMapa(s, { regiones: 30 })));
    }
  });

  it('semillas distintas dan mapas distintos', () => {
    const vistos = new Set<string>();
    for (let s = 1; s <= 30; s++) vistos.add(JSON.stringify(generarMapa(s)));
    expect(vistos.size).toBe(30);
  });
});

describe('generarMapa: invariantes', () => {
  it('300 semillas con 44 regiones cumplen todo', () => {
    const malos: string[] = [];
    for (let s = 1; s <= 300; s++) {
      const m = generarMapa(s);
      const f = fallas(m, MAPA.regionesObjetivo);
      if (f.length > 0) malos.push(`semilla ${s}: ${f.join('; ')}`);
      if (!abundantesExactos(m)) malos.push(`semilla ${s}: abundancia distinta de 2`);
    }
    expect(malos).toEqual([]);
  });

  for (const n of [30, 50]) {
    it(`60 semillas con ${n} regiones cumplen todo`, () => {
      const malos: string[] = [];
      for (let s = 1; s <= 60; s++) {
        const m = generarMapa(s, { regiones: n });
        const f = fallas(m, n);
        if (f.length > 0) malos.push(`semilla ${s}: ${f.join('; ')}`);
      }
      expect(malos).toEqual([]);
    });
  }

  it('las regiones de tierra tienen tamaño parejo (area minima respecto del promedio)', () => {
    let peor = Infinity;
    for (let s = 1; s <= 100; s++) {
      const m = generarMapa(s);
      const areas = m.regiones.map((r) => areaConSigno(r.poligono));
      const prom = areas.reduce((a, b) => a + b, 0) / areas.length;
      peor = Math.min(peor, Math.min(...areas) / prom);
    }
    // La celda mas chica no baja de un tercio del promedio de las de tierra.
    expect(peor).toBeGreaterThan(0.33);
  });

  it('los bienes estan agrupados: la mayoria de las regiones tiene alguna vecina del mismo bien', () => {
    let conPar = 0;
    let total = 0;
    for (let s = 1; s <= 100; s++) {
      const m = generarMapa(s);
      for (const r of m.regiones) {
        if (r.vecinos.length === 0) continue;
        total++;
        if (r.vecinos.some((v) => m.regiones[v]!.bien === r.bien)) conPar++;
      }
    }
    // Al azar puro (5 bienes) seria cerca del 70%; agrupado tiene que ser bastante mas.
    expect(conPar / total).toBeGreaterThan(0.85);
  });

  it('la calidad se reparte cerca de 40/40/20', () => {
    const c = [0, 0, 0, 0];
    for (let s = 1; s <= 200; s++) for (const r of generarMapa(s).regiones) c[r.calidad]!++;
    const tot = c[1]! + c[2]! + c[3]!;
    expect(c[1]! / tot).toBeGreaterThan(0.3);
    expect(c[2]! / tot).toBeGreaterThan(0.3);
    expect(c[3]! / tot).toBeLessThan(0.3);
  });

  it('rechaza cantidades de regiones fuera de rango', () => {
    expect(() => generarMapa(1, { regiones: 5 })).toThrow();
  });

  it('casi siempre sale en pocos intentos', () => {
    let max = 0;
    for (let s = 1; s <= 100; s++) max = Math.max(max, generarMapaConDetalle(s).intentos);
    expect(max).toBeLessThan(50);
  });
});

/** Hash FNV-1a de 32 bits de un texto. */
function fnv(texto: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < texto.length; i++) {
    h ^= texto.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return '0x' + h.toString(16).padStart(8, '0');
}

function sumaGranoInicial(m: Mapa, ini: number): number {
  let g = 0;
  for (const t of [ini, ...m.regiones[ini]!.vecinos]) if (m.regiones[t]!.bien === 'grano') g += m.regiones[t]!.calidad;
  return g;
}

describe('generarMapa: grano inicial', () => {
  it('por defecto usa MAPA.granoInicial', () => {
    for (let s = 1; s <= 50; s++) {
      const m = generarMapa(s);
      for (const ini of m.inicios) {
        const g = sumaGranoInicial(m, ini);
        expect(g).toBeGreaterThanOrEqual(MAPA.granoInicial.min);
        expect(g).toBeLessThanOrEqual(MAPA.granoInicial.max);
      }
    }
  });

  it('respeta otro rango pasado por parametro (3 a 3) sin romper los demas invariantes', () => {
    const malos: string[] = [];
    for (let s = 1; s <= 100; s++) {
      const m = generarMapa(s, { granoInicial: { min: 3, max: 3 } });
      const f = fallas(m, MAPA.regionesObjetivo, { min: 3, max: 3 });
      if (f.length > 0) malos.push(`semilla ${s}: ${f.join('; ')}`);
    }
    for (let s = 1; s <= 20; s++) {
      const m = generarMapa(s, { regiones: 30, granoInicial: { min: 3, max: 3 } });
      const f = fallas(m, 30, { min: 3, max: 3 });
      if (f.length > 0) malos.push(`30 regiones, semilla ${s}: ${f.join('; ')}`);
    }
    expect(malos).toEqual([]);
  });

  it('con { min: 1, max: 99 } da exactamente los mapas del generador anterior', () => {
    // Hashes de JSON.stringify(generarMapa(s, { regiones: 44 })) para s = 1..10, tomados del
    // generador ANTES de agregar el grano acotado (version del commit "segunda pasada").
    const anteriores = [
      '0xb3da90de', '0xc1dd7af1', '0xf787fc03', '0x1fc3d7fd', '0x1fabe7c4',
      '0x556f8b49', '0x65813ee1', '0x8e2e22c5', '0xd7cb98e9', '0xa7d44995',
    ];
    const ahora = anteriores.map((_, i) =>
      fnv(JSON.stringify(generarMapa(i + 1, { regiones: 44, granoInicial: { min: 1, max: 99 } }))),
    );
    expect(ahora).toEqual(anteriores);
  });

  it('rechaza rangos de grano invalidos', () => {
    expect(() => generarMapa(1, { granoInicial: { min: 0, max: 4 } })).toThrow();
    expect(() => generarMapa(1, { granoInicial: { min: 4, max: 2 } })).toThrow();
  });
});
