/**
 * Consultas que sirven tanto sobre un Estado como sobre una Vista:
 * tope de deposito, cupo de mercado, precio de ejecucion y prestigio.
 */
import { divPiso, divTecho, limitar, redondear } from './aritmetica.ts';
import type { Bien, Ciudad, CiudadId, ClimaId, DesglosePrestigio, Estado, ImperioId, Region, RegionId, Reglas, Vista } from './tipos.ts';

export function esVista(fuente: Estado | Vista): fuente is Vista {
  return 'yo' in fuente;
}

/** Ciudades completas del imperio. Con una Vista, solo se puede pedir por vista.yo. */
export function ciudadesPropias(fuente: Estado | Vista, imperio: ImperioId): Ciudad[] {
  if (esVista(fuente)) {
    if (imperio !== fuente.yo) {
      throw new Error(`Con una Vista solo se puede consultar el imperio propio (${fuente.yo}), no el ${imperio}`);
    }
    return fuente.ciudades;
  }
  return fuente.ciudades.filter((c) => c.imperio === imperio);
}

export function topeDeposito(fuente: Estado | Vista, imperio: ImperioId): number {
  const R = fuente.reglas;
  let almacenes = 0;
  for (const c of ciudadesPropias(fuente, imperio)) {
    for (const e of c.edificios) if (e === 'almacen') almacenes++;
  }
  return R.deposito.topeBase + R.deposito.topePorAlmacen * almacenes;
}

export function cupoMercado(fuente: Estado | Vista, imperio: ImperioId): number {
  const R = fuente.reglas;
  let mercados = 0;
  for (const c of ciudadesPropias(fuente, imperio)) {
    for (const e of c.edificios) if (e === 'mercado') mercados++;
  }
  return Math.min(R.mercado.cupoMax, R.mercado.cupoBase + R.mercado.cupoPorMercado * mercados);
}

/** Paso 3b: precio de apertura corrido la mitad del impacto del neto. */
export function calcularEjecucion(reglas: Reglas, precio: number, neto: number): number {
  const sens = reglas.mercado.sensibilidadPorMil;
  return Math.max(1, redondear(precio * (2000 + sens * neto), 2000));
}

/** Paso 3e: precio nuevo con el neto real, reversion hacia la base y limites. */
export function calcularPrecioNuevo(reglas: Reglas, bien: Bien, precio: number, neto: number): number {
  const m = reglas.mercado;
  const base = reglas.precioBase[bien];
  const rev = m.reversionPct;
  const num = precio * (1000 + m.sensibilidadPorMil * neto) * (100 - rev) + base * 1000 * rev;
  const nuevo = redondear(num, 100000);
  return limitar(nuevo, divTecho(base * m.pisoPct, 100), divPiso(base * m.techoPct, 100));
}

export function precioEjecucion(fuente: Estado | Vista, bien: Bien, netoEstimado: number): number {
  return calcularEjecucion(fuente.reglas, fuente.mercado.precio[bien], netoEstimado);
}

/** Rinde de una region trabajada con ese clima: max(0, calidad × factor + efecto). */
export function rindeConClima(reglas: Reglas, region: Region, clima: ClimaId): number {
  const efecto = reglas.climas.find((k) => k.id === clima)?.efecto[region.bien] ?? 0;
  return Math.max(0, region.calidad * reglas.rindeFactor[region.bien] + efecto);
}

/** Lo que rinde esa region si se la trabaja en la ronda actual. */
export function rindeRegion(fuente: Estado | Vista, region: RegionId): number {
  const reg = fuente.mapa.regiones[region];
  if (reg === undefined) throw new Error(`Region inexistente: ${region}`);
  const clima = esVista(fuente) ? fuente.climaActual : fuente.clima.secuencia[fuente.ronda - 1];
  if (clima === undefined) throw new Error(`No hay clima para la ronda ${fuente.ronda}`);
  return rindeConClima(fuente.reglas, reg, clima);
}

/** Grano que cuesta crecer esa ciudad ahora: factorGranoCrecer × poblacion. */
export function costoCrecer(fuente: Estado | Vista, ciudad: CiudadId): number {
  const c = esVista(fuente)
    ? (fuente.ciudades.find((x) => x.id === ciudad) ?? fuente.ciudadesRivales.find((x) => x.id === ciudad))
    : fuente.ciudades[ciudad];
  if (c === undefined) throw new Error(`Ciudad inexistente: ${ciudad}`);
  return fuente.reglas.factorGranoCrecer * c.poblacion;
}

export function prestigioDeCiudades(reglas: Reglas, ciudades: readonly { imperio: ImperioId; nivel: Ciudad['nivel'] }[], imperio: ImperioId): DesglosePrestigio {
  let puntos = 0;
  for (const c of ciudades) {
    if (c.imperio === imperio) puntos += reglas.prestigioPorNivel[c.nivel];
  }
  return { total: puntos, ciudades: puntos };
}

export function prestigio(estado: Estado, imperio: ImperioId): DesglosePrestigio {
  return prestigioDeCiudades(estado.reglas, estado.ciudades, imperio);
}

/** Moneda menos deuda. En el Hito 1 no hay deuda. */
export function monedaNeta(estado: Estado, imperio: ImperioId): number {
  const imp = estado.imperios[imperio];
  if (imp === undefined) throw new Error(`Imperio inexistente: ${imperio}`);
  return imp.moneda;
}
