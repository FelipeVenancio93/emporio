/**
 * BIENES Y CALIDAD.
 *
 * 1) Reparto inicial por focos: cada bien tiene 2 o 3 focos repartidos por el mapa y cada
 *    region toma el bien del foco mas cercano (con pesos al azar, para que las zonas no sean
 *    circulos perfectos). Asi los bienes quedan agrupados, no salpicados.
 * 2) Retoque de los territorios iniciales para que cumplan las condiciones del GDD.
 * 3) Reparacion de los minimos globales, tocando solo regiones fuera de los territorios.
 */
import type { Azar } from '../nucleo/azar.ts';
import { BIENES_BASICOS } from '../nucleo/tipos.ts';
import type { BienBasico, Punto, RegionId } from '../nucleo/tipos.ts';
import { PARAMETROS_MAPA as P } from './parametros.ts';

export type Calidad = 1 | 2 | 3;

const indiceBien = (b: BienBasico): number => BIENES_BASICOS.indexOf(b);

export function asignarBienes(azar: Azar, centros: readonly Punto[]): { bien: BienBasico[]; calidad: Calidad[] } {
  const n = centros.length;
  const nFocos = Math.max(BIENES_BASICOS.length, Math.round(n / P.regionesPorFoco));

  // Focos: muestreo "lejano" al azar (peso = distancia al cuadrado al foco mas cercano).
  const focos: number[] = [azar.entero(0, n - 1)];
  while (focos.length < nFocos) {
    const opciones: { valor: number; peso: number }[] = [];
    for (let r = 0; r < n; r++) {
      if (focos.includes(r)) continue;
      let d = Infinity;
      for (const f of focos) d = Math.min(d, Math.hypot(centros[r]!.x - centros[f]!.x, centros[r]!.y - centros[f]!.y));
      opciones.push({ valor: r, peso: d * d });
    }
    focos.push(azar.elegirPonderado(opciones));
  }

  // Bienes de los focos: uno de cada uno, y el resto en ronda empezando por el grano.
  const bienesFocos: BienBasico[] = [];
  const ronda: BienBasico[] = ['grano', ...azar.mezclar(BIENES_BASICOS.filter((b) => b !== 'grano'))];
  for (let k = 0; k < nFocos; k++) bienesFocos.push(ronda[k % ronda.length]!);
  const mezclados = azar.mezclar(bienesFocos);
  const pesos = focos.map(() => azar.sig() * 70);

  const bien: BienBasico[] = [];
  for (let r = 0; r < n; r++) {
    let mejor = 0;
    let mejorD = Infinity;
    for (let k = 0; k < focos.length; k++) {
      const f = centros[focos[k]!]!;
      const d = Math.hypot(centros[r]!.x - f.x, centros[r]!.y - f.y) - pesos[k]!;
      if (d < mejorD) {
        mejorD = d;
        mejor = k;
      }
    }
    bien.push(mezclados[mejor]!);
  }

  const [p1, p2] = P.probabilidadCalidad;
  const calidad: Calidad[] = [];
  for (let r = 0; r < n; r++) {
    const x = azar.sig();
    calidad.push(x < p1 ? 1 : x < p1 + p2 ? 2 : 3);
  }
  return { bien, calidad };
}

function sumas(t: readonly RegionId[], bien: readonly BienBasico[], calidad: readonly Calidad[]): Record<BienBasico, number> {
  const s: Record<BienBasico, number> = { grano: 0, madera: 0, piedra: 0, cobre: 0, lino: 0 };
  for (const r of t) s[bien[r]!] += calidad[r]!;
  return s;
}

function cuentas(t: readonly RegionId[], bien: readonly BienBasico[]): Record<BienBasico, number> {
  const s: Record<BienBasico, number> = { grano: 0, madera: 0, piedra: 0, cobre: 0, lino: 0 };
  for (const r of t) s[bien[r]!] += 1;
  return s;
}

/** Ordena bienes por un valor descendente; desempata el orden de BIENES_BASICOS. */
function porValor(lista: readonly BienBasico[], v: Record<BienBasico, number>): BienBasico[] {
  return lista.slice().sort((a, b) => v[b] - v[a] || indiceBien(a) - indiceBien(b));
}

interface Roles {
  abundantes: BienBasico[];
  debil: BienBasico | null;
}

/**
 * Deja un territorio con: grano presente, a lo sumo 3 bienes (faltan 2 o mas),
 * exactamente 2 bienes con suma de calidad >= 3 y el resto con suma <= 2.
 * Modifica bien y calidad en el lugar. Devuelve que bien cumple cada rol.
 */
function ajustarTerritorio(
  t: readonly RegionId[],
  bien: BienBasico[],
  calidad: Calidad[],
  vecinos: readonly (readonly number[])[],
): Roles {
  const umbral = P.umbralAbundancia;

  // 1) Grano presente.
  if (!t.some((r) => bien[r] === 'grano')) {
    const c = cuentas(t, bien);
    // La region del bien mas repetido (y de menor calidad): asi se pierde lo menos posible.
    const r = t.slice().sort((a, b) => c[bien[b]!] - c[bien[a]!] || calidad[a]! - calidad[b]! || a - b)[0]!;
    bien[r] = 'grano';
    calidad[r] = 1;
  }

  // 2) A lo sumo 3 bienes: el grano y los dos con mayor suma.
  let s = sumas(t, bien, calidad);
  const otros = porValor(
    BIENES_BASICOS.filter((b) => b !== 'grano' && s[b] > 0),
    s,
  );
  const permitidos: BienBasico[] = ['grano', ...otros.slice(0, 2)];
  if (permitidos.length === 1) {
    // Todo es grano: una region pasa al bien mas comun alrededor del territorio.
    const alrededor: Record<BienBasico, number> = { grano: 0, madera: 0, piedra: 0, cobre: 0, lino: 0 };
    for (const r of t) for (const v of vecinos[r]!) if (!t.includes(v)) alrededor[bien[v]!] += 1;
    const nuevo = porValor(
      BIENES_BASICOS.filter((b) => b !== 'grano'),
      alrededor,
    )[0]!;
    const r = t.slice().sort((a, b) => calidad[b]! - calidad[a]! || a - b)[0]!;
    bien[r] = nuevo;
    permitidos.push(nuevo);
  }
  const destino = porValor(
    permitidos.filter((b) => b !== 'grano'),
    s,
  )[0]!;
  for (const r of t) if (!permitidos.includes(bien[r]!)) bien[r] = destino;

  // 3) Roles: los dos de mayor suma son los abundantes; el tercero (si hay) es el debil.
  s = sumas(t, bien, calidad);
  const presentes = porValor(
    permitidos.filter((b) => s[b] > 0),
    s,
  );
  const abundantes = presentes.slice(0, 2);
  let debil: BienBasico | null = presentes[2] ?? null;

  // 4) El debil no puede llegar al umbral.
  while (debil !== null && sumas(t, bien, calidad)[debil] >= umbral) {
    const suyas = t.filter((r) => bien[r] === debil).sort((a, b) => calidad[b]! - calidad[a]! || a - b);
    const r = suyas[0]!;
    if (calidad[r]! > 1) {
      calidad[r] = (calidad[r]! - 1) as Calidad;
    } else {
      // Todas en calidad 1 y son 3 o mas: una pasa al abundante mas flojo.
      const sa = sumas(t, bien, calidad);
      bien[r] = porValor(abundantes, sa)[abundantes.length - 1]!;
    }
  }
  if (debil !== null && !t.some((r) => bien[r] === debil)) debil = null;

  // 5) Cada abundante llega al umbral subiendo calidades.
  for (const a of abundantes) {
    while (sumas(t, bien, calidad)[a] < umbral) {
      const suyas = t.filter((r) => bien[r] === a && calidad[r]! < 3).sort((x, y) => calidad[x]! - calidad[y]! || x - y);
      const r = suyas[0]!;
      calidad[r] = (calidad[r]! + 1) as Calidad;
    }
  }
  return { abundantes, debil };
}

/** Suma de calidades de un territorio. */
export function totalCalidad(t: readonly RegionId[], calidad: readonly Calidad[]): number {
  let s = 0;
  for (const r of t) s += calidad[r]!;
  return s;
}

/**
 * Ajusta los territorios iniciales (que no se pisan entre si) y despues los minimos globales.
 * Devuelve un motivo si no se pudo.
 */
export function ajustarInicios(
  azar: Azar,
  territorios: readonly (readonly RegionId[])[],
  bien: BienBasico[],
  calidad: Calidad[],
  vecinos: readonly (readonly number[])[],
  minimo: number,
): string | null {
  const roles = territorios.map((t) => ajustarTerritorio(t, bien, calidad, vecinos));

  // Justicia: acercar las sumas de calidad, sin romper los roles.
  for (let paso = 0; paso < 200; paso++) {
    const totales = territorios.map((t) => totalCalidad(t, calidad));
    const hi = Math.max(...totales);
    const lo = Math.min(...totales);
    if (hi - lo <= P.diferenciaJusticia) break;
    const media = totales.reduce((a, b) => a + b, 0) / totales.length;
    const iLo = totales.indexOf(lo);
    const iHi = totales.indexOf(hi);

    const subibles = (i: number): number[] => {
      const t = territorios[i]!;
      const s = sumas(t, bien, calidad);
      const rol = roles[i]!;
      return t.filter((r) => {
        if (calidad[r]! >= 3) return false;
        const b = bien[r]!;
        if (rol.abundantes.includes(b)) return true;
        return s[b] + 1 < P.umbralAbundancia;
      });
    };
    const bajables = (i: number): number[] => {
      const t = territorios[i]!;
      const s = sumas(t, bien, calidad);
      const rol = roles[i]!;
      return t.filter((r) => {
        if (calidad[r]! <= 1) return false;
        const b = bien[r]!;
        if (rol.abundantes.includes(b)) return s[b] - 1 >= P.umbralAbundancia;
        return true;
      });
    };

    const sub = subibles(iLo);
    const baj = bajables(iHi);
    const preferirBajar = hi - media > media - lo;
    if ((preferirBajar && baj.length > 0) || sub.length === 0) {
      if (baj.length === 0) return 'no se pudo emparejar la calidad de los inicios';
      const r = azar.elegir(baj);
      calidad[r] = (calidad[r]! - 1) as Calidad;
    } else {
      const r = azar.elegir(sub);
      calidad[r] = (calidad[r]! + 1) as Calidad;
    }
  }
  const totales = territorios.map((t) => totalCalidad(t, calidad));
  if (Math.max(...totales) - Math.min(...totales) > P.diferenciaJusticia) return 'no se pudo emparejar la calidad de los inicios';

  // Minimos globales: solo se tocan regiones fuera de los territorios.
  const enTerritorio = bien.map(() => false);
  for (const t of territorios) for (const r of t) enTerritorio[r] = true;
  const todas = bien.map((_, i) => i);
  for (let paso = 0; paso < bien.length * BIENES_BASICOS.length; paso++) {
    const c = cuentas(todas, bien);
    const falta = BIENES_BASICOS.find((b) => c[b] < minimo);
    if (falta === undefined) return null;
    let mejor = -1;
    let mejorPuntaje = -Infinity;
    for (let r = 0; r < bien.length; r++) {
      if (enTerritorio[r]) continue;
      const b = bien[r]!;
      if (b === falta || c[b] <= minimo) continue;
      // Preferir regiones pegadas a la zona del bien que falta (mantiene el agrupamiento)
      // y quitarle al bien que mas sobra.
      const pegada = vecinos[r]!.some((v) => bien[v] === falta) ? 1000 : 0;
      const puntaje = pegada + c[b];
      if (puntaje > mejorPuntaje) {
        mejorPuntaje = puntaje;
        mejor = r;
      }
    }
    if (mejor < 0) return `no se pudo cumplir el minimo de ${falta}`;
    bien[mejor] = falta;
  }
  return 'no se pudo cumplir el minimo por bien';
}
