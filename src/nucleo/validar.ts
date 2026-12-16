/**
 * Validacion de ordenes contra un Estado o una Vista, tal cual estan.
 * Ver "CUANDO UNA ORDEN ES VALIDA" en index.ts.
 */
import { ciudadesPropias, esVista } from './consultas.ts';
import { BIENES } from './tipos.ts';
import type {
  Bien,
  Canasta,
  Ciudad,
  CiudadId,
  CodigoRechazo,
  Estado,
  ImperioId,
  Mapa,
  Orden,
  Rechazo,
  RegionId,
  Vista,
} from './tipos.ts';

const MOTIVOS: Record<CodigoRechazo, string> = {
  ciudad_inexistente: 'Esa ciudad no existe.',
  ciudad_ajena: 'Esa ciudad no es tuya.',
  asignacion_invalida: 'La asignación no es válida.',
  obra_en_curso: 'La ciudad ya tiene una obra en curso.',
  edificio_repetido: 'La ciudad ya tiene ese edificio.',
  sin_espacio: 'No hay espacio para otro edificio.',
  mejora_no_disponible: 'Esa mejora no está disponible.',
  poblacion_insuficiente: 'Falta población para mejorar.',
  faltan_bienes: 'No alcanzan los bienes del depósito.',
  falta_moneda: 'No alcanza la moneda.',
  tope_poblacion: 'La ciudad ya está en su tope de población.',
  crecer_repetido: 'Ya pediste crecer esa ciudad en esta ronda.',
  region_ocupada: 'Esa región ya es territorio de una ciudad.',
  region_lejana: 'Esa región está fuera de alcance.',
  sin_colonos: 'Ninguna ciudad al alcance tiene pobladores para mandar colonos.',
  sin_cupo: 'No queda cupo de mercado en esta ronda.',
  cantidad_invalida: 'La cantidad tiene que ser un entero distinto de cero.',
};

export function rechazo(codigo: CodigoRechazo): Rechazo {
  return { codigo, motivo: MOTIVOS[codigo] };
}

/** Lo minimo que se necesita saber de cualquier ciudad (propia o rival). */
interface CiudadMinima {
  id: CiudadId;
  imperio: ImperioId;
  region: RegionId;
  territorio: RegionId[];
}

function buscarCiudad(fuente: Estado | Vista, id: CiudadId): CiudadMinima | undefined {
  if (!Number.isInteger(id) || id < 0) return undefined;
  if (esVista(fuente)) {
    return fuente.ciudades.find((c) => c.id === id) ?? fuente.ciudadesRivales.find((c) => c.id === id);
  }
  return fuente.ciudades[id];
}

function todasLasCiudades(fuente: Estado | Vista): readonly CiudadMinima[] {
  if (esVista(fuente)) return [...fuente.ciudades, ...fuente.ciudadesRivales];
  return fuente.ciudades;
}

function depositoYMoneda(fuente: Estado | Vista, imperio: ImperioId): { deposito: Record<Bien, number>; moneda: number } {
  if (esVista(fuente)) {
    if (imperio !== fuente.yo) {
      throw new Error(`Con una Vista solo se validan ordenes del imperio propio (${fuente.yo}), no del ${imperio}`);
    }
    return fuente.imperio;
  }
  const i = fuente.imperios[imperio];
  if (i === undefined) throw new Error(`Imperio inexistente: ${imperio}`);
  return i;
}

export function cubreCosto(deposito: Record<Bien, number>, costo: Canasta): boolean {
  for (const b of BIENES) {
    if ((costo[b] ?? 0) > deposito[b]) return false;
  }
  return true;
}

/** Distancia en saltos por tierra desde un conjunto de regiones, hasta `maximo` (BFS). */
function alcanzaPorTierra(mapa: Mapa, origenes: readonly RegionId[], destino: RegionId, maximo: number): boolean {
  const dist = new Array<number>(mapa.regiones.length).fill(-1);
  let frente: RegionId[] = [];
  for (const o of origenes) {
    if (dist[o] === -1) {
      dist[o] = 0;
      frente.push(o);
    }
  }
  for (let d = 0; d <= maximo; d++) {
    if (frente.includes(destino)) return true;
    const siguiente: RegionId[] = [];
    for (const r of frente) {
      const region = mapa.regiones[r];
      if (region === undefined) continue;
      for (const v of region.vecinos) {
        if (dist[v] === -1) {
          dist[v] = d + 1;
          siguiente.push(v);
        }
      }
    }
    frente = siguiente;
  }
  return false;
}

function alcanzaPorMar(mapa: Mapa, origenes: readonly RegionId[], destino: RegionId, maximo: number): boolean {
  const dest = mapa.regiones[destino];
  if (dest === undefined || !dest.costera) return false;
  for (const o of origenes) {
    const reg = mapa.regiones[o];
    if (reg === undefined || !reg.costera) continue;
    const dx = reg.centro.x - dest.centro.x;
    const dy = reg.centro.y - dest.centro.y;
    if (dx * dx + dy * dy <= maximo * maximo) return true;
  }
  return false;
}

/**
 * Resultado del analisis de una fundacion: rechazo, o la moneda total que cuesta, si es por
 * mar y la ciudad de origen de los colonos.
 */
export function analizarFundacion(
  fuente: Estado | Vista,
  imperio: ImperioId,
  region: RegionId,
): { rechazo: Rechazo } | { moneda: number; porMar: boolean; origen: CiudadId } {
  const e = estudiarFundacion(fuente, imperio, region);
  if (e.alcance !== 'si') return { rechazo: rechazo(e.alcance === 'ocupada' ? 'region_ocupada' : 'region_lejana') };
  if (e.rechazo !== null || e.origen === null) return { rechazo: e.rechazo ?? rechazo('sin_colonos') };
  return { moneda: e.moneda, porMar: e.porMar, origen: e.origen };
}

/** Estudio completo de una fundacion (lo usan analizarFundacion y opcionesFundar). */
export type EstudioFundacion =
  | { alcance: 'ocupada' | 'lejana' }
  | {
      alcance: 'si';
      /** null si ninguna ciudad que alcanza tiene poblacion para mandar colonos. */
      origen: CiudadId | null;
      /** Con origen: como llega el origen. Sin origen: true si ninguna ciudad llega por tierra. */
      porMar: boolean;
      moneda: number;
      rechazo: Rechazo | null;
    };

/** Territorio que tendria una colonia en `region`: la region mas las vecinas libres. */
export function territorioNuevo(fuente: Estado | Vista, region: RegionId): RegionId[] {
  const ciudades = todasLasCiudades(fuente);
  const territorio: RegionId[] = [region];
  for (const v of fuente.mapa.regiones[region]?.vecinos ?? []) {
    if (!ciudades.some((c) => c.territorio.includes(v)) && !territorio.includes(v)) territorio.push(v);
  }
  return territorio;
}

export function estudiarFundacion(fuente: Estado | Vista, imperio: ImperioId, region: RegionId): EstudioFundacion {
  const R = fuente.reglas;
  const mapa = fuente.mapa;
  const existe = Number.isInteger(region) && region >= 0 && region < mapa.regiones.length;
  if (!existe) return { alcance: 'lejana' };
  for (const c of todasLasCiudades(fuente)) {
    if (c.territorio.includes(region)) return { alcance: 'ocupada' };
  }
  const { deposito, moneda } = depositoYMoneda(fuente, imperio);

  // Alcance medido desde cada ciudad propia.
  const alcanzan: { ciudad: Ciudad; porMar: boolean }[] = [];
  for (const c of ciudadesPropias(fuente, imperio)) {
    if (alcanzaPorTierra(mapa, [c.region], region, R.fundar.distanciaTierra)) alcanzan.push({ ciudad: c, porMar: false });
    else if (alcanzaPorMar(mapa, [c.region], region, R.fundar.distanciaMar)) alcanzan.push({ ciudad: c, porMar: true });
  }
  if (alcanzan.length === 0) return { alcance: 'lejana' };

  // Origen: poblacion suficiente; primero por tierra, despues mayor poblacion, despues menor id.
  const minima = Math.max(R.fundar.poblacionMinima, R.fundar.colonos + 1);
  const candidatos = alcanzan
    .filter((a) => a.ciudad.poblacion >= minima)
    .sort((x, y) => Number(x.porMar) - Number(y.porMar) || y.ciudad.poblacion - x.ciudad.poblacion || x.ciudad.id - y.ciudad.id);
  const elegido = candidatos[0];
  const porMar = elegido !== undefined ? elegido.porMar : alcanzan.every((a) => a.porMar);
  const necesaria = R.fundar.moneda + (porMar ? R.fundar.recargoPorMar : 0);
  const base = { alcance: 'si' as const, origen: elegido?.ciudad.id ?? null, porMar, moneda: necesaria };
  if (elegido === undefined) return { ...base, rechazo: rechazo('sin_colonos') };
  if (!cubreCosto(deposito, R.fundar.costo)) return { ...base, rechazo: rechazo('faltan_bienes') };
  if (moneda < necesaria) return { ...base, rechazo: rechazo('falta_moneda') };
  return { ...base, rechazo: null };
}

export function validarOrden(fuente: Estado | Vista, imperio: ImperioId, orden: Orden): Rechazo | null {
  const R = fuente.reglas;
  // Con una Vista, solo el imperio propio (tira error si no).
  const { deposito } = depositoYMoneda(fuente, imperio);

  if (orden.tipo === 'mercado') {
    if (!Number.isInteger(orden.cantidad) || orden.cantidad === 0 || !(BIENES as readonly string[]).includes(orden.bien)) {
      return rechazo('cantidad_invalida');
    }
    return null;
  }
  if (orden.tipo === 'fundar') {
    const r = analizarFundacion(fuente, imperio, orden.region);
    return 'rechazo' in r ? r.rechazo : null;
  }

  // Ordenes que nombran una ciudad.
  const minima = buscarCiudad(fuente, orden.ciudad);
  if (minima === undefined) return rechazo('ciudad_inexistente');
  if (minima.imperio !== imperio) return rechazo('ciudad_ajena');
  // Es propia: en un Estado es la Ciudad completa; en una Vista esta en vista.ciudades.
  const ciudad = minima as Ciudad;

  switch (orden.tipo) {
    case 'asignar': {
      const tareas = orden.tareas;
      if (!Array.isArray(tareas) || tareas.length > ciudad.poblacion) return rechazo('asignacion_invalida');
      const vistas: RegionId[] = [];
      for (const t of tareas) {
        if (t.tarea === 'obra') continue;
        if (t.tarea !== 'region') return rechazo('asignacion_invalida');
        if (!ciudad.territorio.includes(t.region) || vistas.includes(t.region)) return rechazo('asignacion_invalida');
        vistas.push(t.region);
      }
      return null;
    }
    case 'construir': {
      if (ciudad.obra !== null) return rechazo('obra_en_curso');
      if (ciudad.edificios.includes(orden.edificio)) return rechazo('edificio_repetido');
      if (ciudad.edificios.length >= R.espaciosEdificios[ciudad.nivel]) return rechazo('sin_espacio');
      const costo = R.edificios[orden.edificio];
      if (costo === undefined) return rechazo('mejora_no_disponible');
      if (!cubreCosto(deposito, costo.costo)) return rechazo('faltan_bienes');
      return null;
    }
    case 'mejorar': {
      if (ciudad.obra !== null) return rechazo('obra_en_curso');
      const mejora = R.mejora[(ciudad.nivel + 1) as 1 | 2 | 3];
      if (mejora === undefined) return rechazo('mejora_no_disponible');
      if (ciudad.poblacion < mejora.poblacionMinima) return rechazo('poblacion_insuficiente');
      if (!cubreCosto(deposito, mejora.costo)) return rechazo('faltan_bienes');
      return null;
    }
    case 'crecer': {
      if (ciudad.poblacion >= R.topePoblacion[ciudad.nivel]) return rechazo('tope_poblacion');
      return null;
    }
  }
}
