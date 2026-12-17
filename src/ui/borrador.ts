/**
 * EL PLAN EN BORRADOR: lógica pura, sin DOM (se prueba en Node).
 *
 * Todas las funciones devuelven un borrador NUEVO y no modifican el que reciben.
 * Ninguna regla del juego se reescribe acá: lo que se puede o no se puede sale de prever()
 * y de validarOrden() del núcleo. Lo único propio es el ORDEN de prioridad de las tareas
 * (contrato, CriterioPrioridad) y la forma de editar las asignaciones.
 */
import { BIENES, prever, rindeRegion } from '../nucleo/index.ts';
import type { Bien, Ciudad, CiudadId, Orden, Plan, Prevision, Rechazo, RegionId, Tarea, Vista } from '../nucleo/index.ts';
import type { AccionBorrador, Aviso, Borrador, Panel } from './contrato.ts';
import { nombreBien, nombreCiudad, nombreCiudadPorId, numero, plural, textoOrden } from './textos.ts';

// ---------- Básicos ----------

export function borradorVacio(ronda: number): Borrador {
  return { ronda, asignaciones: [], mercado: [], acciones: [] };
}

export function ciudadPropia(vista: Vista, ciudad: CiudadId): Ciudad | undefined {
  return vista.ciudades.find((c) => c.id === ciudad);
}

/** Rinde BASE de una región: calidad × rindeFactor, sin clima (para la prioridad). */
export function rindeBase(vista: Vista, region: RegionId): number {
  const r = vista.mapa.regiones[region];
  if (r === undefined) return 0;
  return r.calidad * vista.reglas.rindeFactor[r.bien];
}

/**
 * Ordena las tareas de una ciudad por prioridad (contrato, CriterioPrioridad):
 * 1. regiones de grano, 2. las demás regiones, 3. obra. Dentro de 1 y 2, de mayor a menor
 * rinde base; a igual rinde, menor id de región.
 */
export function ordenarTareas(vista: Vista, _ciudad: CiudadId, tareas: readonly Tarea[]): Tarea[] {
  const grupo = (t: Tarea): number => {
    if (t.tarea === 'obra') return 2;
    return vista.mapa.regiones[t.region]?.bien === 'grano' ? 0 : 1;
  };
  return tareas
    .map((t) => ({ ...t }))
    .sort((a, b) => {
      const ga = grupo(a);
      const gb = grupo(b);
      if (ga !== gb) return ga - gb;
      if (a.tarea === 'region' && b.tarea === 'region') {
        return rindeBase(vista, b.region) - rindeBase(vista, a.region) || a.region - b.region;
      }
      return 0;
    });
}

/** Las tareas que tendría la ciudad con este borrador (las del borrador, o las de la vista). */
export function tareasDe(vista: Vista, borrador: Borrador, ciudad: CiudadId): Tarea[] {
  const propia = borrador.asignaciones.find((a) => a.ciudad === ciudad);
  if (propia !== undefined) return propia.tareas.map((t) => ({ ...t }));
  return (ciudadPropia(vista, ciudad)?.tareas ?? []).map((t) => ({ ...t }));
}

function mismasTareas(a: readonly Tarea[], b: readonly Tarea[]): boolean {
  if (a.length !== b.length) return false;
  return a.every((t, i) => {
    const u = b[i]!;
    if (t.tarea !== u.tarea) return false;
    return t.tarea === 'obra' || (u.tarea === 'region' && t.region === u.region);
  });
}

/** Guarda la lista nueva (ya ordenada). Si quedó igual a la de la vista, la entrada se borra. */
function conTareas(vista: Vista, borrador: Borrador, ciudad: CiudadId, tareas: Tarea[]): Borrador {
  const ordenadas = ordenarTareas(vista, ciudad, tareas);
  const original = ciudadPropia(vista, ciudad)?.tareas ?? [];
  const resto = borrador.asignaciones.filter((a) => a.ciudad !== ciudad);
  const asignaciones = mismasTareas(ordenadas, original) ? resto : [...resto, { ciudad, tareas: ordenadas }];
  asignaciones.sort((a, b) => a.ciudad - b.ciudad);
  return { ...borrador, asignaciones };
}

// ---------- Editar asignaciones ----------

export interface ResultadoEdicion {
  borrador: Borrador;
  /** Qué pasó, para que la ficha lo diga. */
  cambio: 'puesto' | 'sacado' | 'movido' | 'sin_cambio';
  /** Si para poner a alguien hubo que sacarlo de otra tarea: cuál era. */
  movido: Tarea | null;
  /** Si no hubo cambio: por qué, en palabras. */
  motivo: string | null;
}

const sinCambio = (borrador: Borrador, motivo: string): ResultadoEdicion => ({ borrador, cambio: 'sin_cambio', movido: null, motivo });

/**
 * Pone o saca un poblador de una región del territorio de la ciudad.
 * Sacar: el poblador queda sin tarea. Poner: usa uno sin tarea; si no hay, mueve al último
 * de la prioridad (primero uno de obra, después el de la región de menor rinde) y lo informa.
 */
export function alternarRegion(vista: Vista, borrador: Borrador, ciudad: CiudadId, region: RegionId): ResultadoEdicion {
  const c = ciudadPropia(vista, ciudad);
  if (c === undefined) return sinCambio(borrador, 'Esa ciudad no es tuya.');
  if (!c.territorio.includes(region)) return sinCambio(borrador, 'Esa región no es del territorio de la ciudad.');
  const tareas = ordenarTareas(vista, ciudad, tareasDe(vista, borrador, ciudad));
  const i = tareas.findIndex((t) => t.tarea === 'region' && t.region === region);
  if (i >= 0) {
    tareas.splice(i, 1);
    return { borrador: conTareas(vista, borrador, ciudad, tareas), cambio: 'sacado', movido: null, motivo: null };
  }
  if (c.poblacion <= 0) return sinCambio(borrador, 'La ciudad no tiene pobladores.');
  const nueva: Tarea = { tarea: 'region', region };
  if (tareas.length < c.poblacion) {
    return { borrador: conTareas(vista, borrador, ciudad, [...tareas, nueva]), cambio: 'puesto', movido: null, motivo: null };
  }
  // No hay nadie sin tarea: se mueve al último de la prioridad.
  const movido = tareas.pop()!;
  return { borrador: conTareas(vista, borrador, ciudad, [...tareas, nueva]), cambio: 'movido', movido, motivo: null };
}

/**
 * Suma (delta > 0) o saca (delta < 0) pobladores de la obra, de a uno por unidad de delta.
 * Sumar usa a alguien sin tarea; si no hay, saca al de la región de menor prioridad.
 * Sacar deja al poblador sin tarea.
 */
export function cambiarObra(vista: Vista, borrador: Borrador, ciudad: CiudadId, delta: number): ResultadoEdicion {
  const c = ciudadPropia(vista, ciudad);
  if (c === undefined) return sinCambio(borrador, 'Esa ciudad no es tuya.');
  let tareas = ordenarTareas(vista, ciudad, tareasDe(vista, borrador, ciudad));
  let movido: Tarea | null = null;
  let cambio: ResultadoEdicion['cambio'] = 'sin_cambio';
  let motivo: string | null = null;
  for (let k = 0; k < Math.abs(Math.trunc(delta)); k++) {
    if (delta > 0) {
      if (tareas.length < c.poblacion) {
        tareas = [...tareas, { tarea: 'obra' }];
        if (cambio === 'sin_cambio') cambio = 'puesto';
        continue;
      }
      // Sacar al último que trabaja una región (los de obra ya están en la obra).
      let j = -1;
      for (let x = tareas.length - 1; x >= 0; x--) {
        if (tareas[x]!.tarea === 'region') {
          j = x;
          break;
        }
      }
      if (j < 0) {
        motivo = 'Ya están todos en la obra.';
        break;
      }
      movido = tareas[j]!;
      tareas = [...tareas.slice(0, j), ...tareas.slice(j + 1), { tarea: 'obra' }];
      cambio = 'movido';
    } else {
      const j = tareas.findIndex((t) => t.tarea === 'obra');
      if (j < 0) {
        motivo = 'No hay nadie en la obra.';
        break;
      }
      tareas = [...tareas.slice(0, j), ...tareas.slice(j + 1)];
      if (cambio === 'sin_cambio') cambio = 'sacado';
    }
  }
  if (cambio === 'sin_cambio') return sinCambio(borrador, motivo ?? 'Sin cambios.');
  return { borrador: conTareas(vista, borrador, ciudad, tareas), cambio, movido, motivo: null };
}

/** Cuántos pobladores de la ciudad quedan sin tarea con este borrador (sin contar la obra). */
export function sinTarea(vista: Vista, borrador: Borrador, ciudad: CiudadId): number {
  const c = ciudadPropia(vista, ciudad);
  if (c === undefined) return 0;
  return Math.max(0, c.poblacion - tareasDe(vista, borrador, ciudad).length);
}

/** Deshace los cambios de pobladores de una ciudad: vuelve a como estaba al empezar la ronda. */
export function descartarAsignacion(borrador: Borrador, ciudad: CiudadId): Borrador {
  return { ...borrador, asignaciones: borrador.asignaciones.filter((a) => a.ciudad !== ciudad) };
}

// ---------- Acciones y mercado ----------

export function agregarAccion(borrador: Borrador, accion: AccionBorrador): Borrador {
  return { ...borrador, acciones: [...borrador.acciones, { ...accion }] };
}

/**
 * Quita la acción número `indice`. Si era una obra nueva y la ciudad se queda sin obra,
 * los pobladores puestos en 'obra' vuelven a quedar sin tarea (ya no tendrían qué hacer).
 */
export function quitarAccion(vista: Vista, borrador: Borrador, indice: number): Borrador {
  const accion = borrador.acciones[indice];
  if (accion === undefined) return borrador;
  let nuevo: Borrador = { ...borrador, acciones: borrador.acciones.filter((_, i) => i !== indice) };
  if (accion.tipo === 'construir' || accion.tipo === 'mejorar') {
    const ciudad = accion.ciudad;
    const c = ciudadPropia(vista, ciudad);
    const otraObra = nuevo.acciones.some((a) => (a.tipo === 'construir' || a.tipo === 'mejorar') && a.ciudad === ciudad);
    if (c !== undefined && c.obra === null && !otraObra) {
      const tareas = tareasDe(vista, nuevo, ciudad).filter((t) => t.tarea !== 'obra');
      nuevo = conTareas(vista, nuevo, ciudad, tareas);
    }
  }
  return nuevo;
}

/** Fija la orden de mercado de un bien: cantidad > 0 compra, < 0 vende, 0 la quita. */
export function fijarMercado(borrador: Borrador, bien: Bien, cantidad: number): Borrador {
  const n = Math.trunc(cantidad);
  const resto = borrador.mercado.filter((m) => m.bien !== bien);
  const mercado = n === 0 ? resto : [...resto, { bien, cantidad: n }];
  mercado.sort((a, b) => BIENES.indexOf(a.bien) - BIENES.indexOf(b.bien));
  return { ...borrador, mercado };
}

export function cantidadMercado(borrador: Borrador, bien: Bien): number {
  return borrador.mercado.find((m) => m.bien === bien)?.cantidad ?? 0;
}

// ---------- Plan ----------

/**
 * El Plan que se manda al núcleo, en este orden: asignaciones (por id de ciudad), mercado
 * (primero las ventas, después las compras) y acciones (en el orden en que se cargaron).
 */
export function planDeBorrador(vista: Vista, borrador: Borrador): Plan {
  const ordenes: Orden[] = [];
  const asignaciones = [...borrador.asignaciones].sort((a, b) => a.ciudad - b.ciudad);
  for (const a of asignaciones) {
    ordenes.push({ tipo: 'asignar', ciudad: a.ciudad, tareas: ordenarTareas(vista, a.ciudad, a.tareas) });
  }
  const orden = (b: Bien): number => BIENES.indexOf(b);
  const ventas = borrador.mercado.filter((m) => m.cantidad < 0).sort((a, b) => orden(a.bien) - orden(b.bien));
  const compras = borrador.mercado.filter((m) => m.cantidad > 0).sort((a, b) => orden(a.bien) - orden(b.bien));
  for (const m of [...ventas, ...compras]) ordenes.push({ tipo: 'mercado', bien: m.bien, cantidad: m.cantidad });
  for (const a of borrador.acciones) ordenes.push({ ...a });
  return { ordenes };
}

/** Posición en el plan de la acción número `indice` del borrador. */
export function indiceDeAccion(borrador: Borrador, indice: number): number {
  return borrador.asignaciones.length + borrador.mercado.length + indice;
}

/**
 * ¿Se puede cargar esta acción? Se prueba contra el plan entero (el núcleo paga obras y
 * fundaciones después de producir y de operar en el mercado): null si se cumpliría.
 */
export function probarAccion(vista: Vista, borrador: Borrador, accion: AccionBorrador): Rechazo | null {
  const plan = planDeBorrador(vista, agregarAccion(borrador, accion));
  const p = prever(vista, plan);
  return p.rechazos[p.rechazos.length - 1] ?? null;
}

/** La previsión del plan entero con esta acción agregada al final. */
export function preverCon(vista: Vista, borrador: Borrador, accion: AccionBorrador): Prevision {
  return prever(vista, planDeBorrador(vista, agregarAccion(borrador, accion)));
}

/** Posición en el plan de la orden de mercado de ese bien (null si no hay). */
export function indiceDeMercado(borrador: Borrador, bien: Bien): number | null {
  const orden = (b: Bien): number => BIENES.indexOf(b);
  const ventas = borrador.mercado.filter((m) => m.cantidad < 0).sort((a, b) => orden(a.bien) - orden(b.bien));
  const compras = borrador.mercado.filter((m) => m.cantidad > 0).sort((a, b) => orden(a.bien) - orden(b.bien));
  const i = [...ventas, ...compras].findIndex((m) => m.bien === bien);
  return i < 0 ? null : borrador.asignaciones.length + i;
}

/** Índice (en borrador.acciones) de la acción igual a esta, o -1. */
export function indiceDeAccionIgual(borrador: Borrador, accion: AccionBorrador): number {
  return borrador.acciones.findIndex((a) => JSON.stringify(a) === JSON.stringify(accion));
}

/** Quita todo lo cargado en la ronda. */
export function deshacerTodo(borrador: Borrador): Borrador {
  return borradorVacio(borrador.ronda);
}

/**
 * En cuántas rondas termina una obra, contando la actual como la 1, si se mantiene la misma
 * gente. `alCierre` es la obra según prever() (null si prever dice que termina esta ronda).
 * Devuelve null si nadie trabaja en ella (no avanza).
 * Supuesto: cada poblador en obra aporta 1 de trabajo por ronda (Reglas.CostoObra.trabajo).
 */
export function rondasParaTerminar(alCierre: { hecho: number; total: number } | null, obreros: number): number | null {
  if (alCierre === null) return 1;
  if (obreros <= 0) return null;
  return 1 + Math.ceil((alCierre.total - alCierre.hecho) / obreros);
}

/** Obreros que trabajan de verdad esta ronda en la obra de la ciudad (los hambrientos no). */
export function obrerosEfectivos(vista: Vista, borrador: Borrador, ciudad: CiudadId): number {
  const c = ciudadPropia(vista, ciudad);
  if (!c) return 0;
  const habiles = Math.max(0, c.poblacion - c.hambrientos);
  return ordenarTareas(vista, ciudad, tareasDe(vista, borrador, ciudad))
    .slice(0, habiles)
    .filter((t) => t.tarea === 'obra').length;
}

/**
 * Lo que produce cada región trabajada esta ronda (para la animación de cierre).
 * Usa rindeRegion() del núcleo; las tareas que no se ejecutan por hambre no cuentan.
 */
export function produccionPorRegion(vista: Vista, borrador: Borrador): { region: RegionId; cantidad: number }[] {
  const out: { region: RegionId; cantidad: number }[] = [];
  for (const c of vista.ciudades) {
    const habiles = Math.max(0, c.poblacion - c.hambrientos);
    for (const t of ordenarTareas(vista, c.id, tareasDe(vista, borrador, c.id)).slice(0, habiles)) {
      if (t.tarea !== 'region') continue;
      const n = rindeRegion(vista, t.region);
      if (n > 0) out.push({ region: t.region, cantidad: n });
    }
  }
  return out;
}

export interface Colono {
  origen: CiudadId;
  /** Población de la ciudad de origen al cierre sin y con la fundación. */
  antes: number;
  despues: number;
  /** Tareas que se dejan de hacer desde la ronda siguiente. */
  dejaDe: Tarea[];
}

/**
 * De dónde sale el colono si se funda en esa región, y qué cambia en su ciudad.
 * Compara prever() del plan sin la fundación y con ella (no reimplementa la regla del origen).
 */
export function colonoDeFundar(vista: Vista, borrador: Borrador, region: RegionId): Colono | null {
  const sin: Borrador = { ...borrador, acciones: borrador.acciones.filter((a) => !(a.tipo === 'fundar' && a.region === region)) };
  const p0 = prever(vista, planDeBorrador(vista, sin));
  const p1 = preverCon(vista, sin, { tipo: 'fundar', region });
  if (p1.rechazos[p1.rechazos.length - 1] !== null) return null;
  for (const c1 of p1.ciudades) {
    const c0 = p0.ciudades.find((x) => x.id === c1.id);
    if (!c0 || c0.poblacion === c1.poblacion) continue;
    const quedan = [...c1.tareas];
    const dejaDe: Tarea[] = [];
    for (const t of c0.tareas) {
      const j = quedan.findIndex((u) => u.tarea === t.tarea && (t.tarea === 'obra' || (u.tarea === 'region' && u.region === t.region)));
      if (j >= 0) quedan.splice(j, 1);
      else dejaDe.push(t);
    }
    return { origen: c1.id, antes: c0.poblacion, despues: c1.poblacion, dejaDe };
  }
  return null;
}

// ---------- Limpiar un borrador cargado ----------

function esObjeto(x: unknown): x is Record<string, unknown> {
  return typeof x === 'object' && x !== null;
}

/**
 * Descarta lo que ya no valga: otra ronda, ciudades que no existen o no son mías, regiones
 * fuera del territorio o repetidas, más tareas que pobladores, órdenes mal formadas.
 * Acepta cualquier dato (lo que venga del almacenamiento) y devuelve un borrador sano.
 */
export function limpiarBorrador(vista: Vista, borrador: unknown): Borrador {
  if (!esObjeto(borrador) || borrador['ronda'] !== vista.ronda) return borradorVacio(vista.ronda);
  let limpio = borradorVacio(vista.ronda);

  const asignaciones = Array.isArray(borrador['asignaciones']) ? borrador['asignaciones'] : [];
  const vistas = new Set<number>();
  for (const a of asignaciones) {
    if (!esObjeto(a) || typeof a['ciudad'] !== 'number' || !Array.isArray(a['tareas'])) continue;
    const c = ciudadPropia(vista, a['ciudad']);
    if (c === undefined || vistas.has(c.id)) continue;
    vistas.add(c.id);
    const tareas: Tarea[] = [];
    const usadas = new Set<number>();
    for (const t of a['tareas'] as unknown[]) {
      if (!esObjeto(t)) continue;
      if (t['tarea'] === 'obra') tareas.push({ tarea: 'obra' });
      else if (t['tarea'] === 'region' && typeof t['region'] === 'number') {
        const r = t['region'];
        if (!c.territorio.includes(r) || usadas.has(r)) continue;
        usadas.add(r);
        tareas.push({ tarea: 'region', region: r });
      }
    }
    const ordenadas = ordenarTareas(vista, c.id, tareas).slice(0, c.poblacion);
    limpio = conTareas(vista, limpio, c.id, ordenadas);
  }

  const mercado = Array.isArray(borrador['mercado']) ? borrador['mercado'] : [];
  for (const m of mercado) {
    if (!esObjeto(m)) continue;
    const bien = m['bien'];
    const cantidad = m['cantidad'];
    if (typeof bien !== 'string' || !(BIENES as readonly string[]).includes(bien)) continue;
    if (typeof cantidad !== 'number' || !Number.isInteger(cantidad) || cantidad === 0) continue;
    if (limpio.mercado.some((x) => x.bien === bien)) continue;
    limpio = fijarMercado(limpio, bien as Bien, cantidad);
  }

  const acciones = Array.isArray(borrador['acciones']) ? borrador['acciones'] : [];
  for (const a of acciones) {
    if (!esObjeto(a)) continue;
    const tipo = a['tipo'];
    if (tipo === 'fundar') {
      const r = a['region'];
      if (typeof r === 'number' && vista.mapa.regiones[r] !== undefined) limpio = agregarAccion(limpio, { tipo: 'fundar', region: r });
      continue;
    }
    const ciudad = a['ciudad'];
    if (typeof ciudad !== 'number' || ciudadPropia(vista, ciudad) === undefined) continue;
    if (tipo === 'mejorar' || tipo === 'crecer') limpio = agregarAccion(limpio, { tipo, ciudad });
    else if (tipo === 'construir' && (a['edificio'] === 'almacen' || a['edificio'] === 'mercado')) {
      limpio = agregarAccion(limpio, { tipo: 'construir', ciudad, edificio: a['edificio'] });
    }
  }
  return limpio;
}

// ---------- Avisos antes de terminar la ronda ----------

/** La ciudad va a tener obra esta ronda: la que ya tiene o una nueva que se cumpliría. */
function tendraObra(vista: Vista, borrador: Borrador, prevision: Prevision, ciudad: CiudadId): boolean {
  if (ciudadPropia(vista, ciudad)?.obra) return true;
  return borrador.acciones.some(
    (a, i) => (a.tipo === 'construir' || a.tipo === 'mejorar') && a.ciudad === ciudad && prevision.rechazos[indiceDeAccion(borrador, i)] === null,
  );
}

/** Adónde lleva tocar un aviso sobre una orden. */
function panelDeOrden(vista: Vista, o: Orden): Panel {
  switch (o.tipo) {
    case 'mercado':
      return { tipo: 'mercado' };
    case 'fundar':
      return { tipo: 'region', region: o.region };
    case 'asignar':
      return { tipo: 'ciudad', ciudad: o.ciudad, paso: 'pobladores' };
    case 'crecer':
      return { tipo: 'ciudad', ciudad: o.ciudad, paso: 'resumen' };
    default:
      return ciudadPropia(vista, o.ciudad) ? { tipo: 'ciudad', ciudad: o.ciudad, paso: 'construir' } : { tipo: 'imperio' };
  }
}

/**
 * Lo evidente que conviene revisar antes de cerrar: pobladores sin tarea (un poblador en
 * 'obra' en una ciudad sin obra cuenta como sin tarea), obras sin nadie, hambre y en qué
 * ciudades, bienes que se pierden por el tope y órdenes que no se van a cumplir.
 */
export function avisosDelPlan(vista: Vista, borrador: Borrador, prevision: Prevision): Aviso[] {
  if (vista.terminado) return [];
  const avisos: Aviso[] = [];
  const plan = planDeBorrador(vista, borrador);

  for (const c of vista.ciudades) {
    const habiles = Math.max(0, c.poblacion - c.hambrientos);
    const ejecutadas = ordenarTareas(vista, c.id, tareasDe(vista, borrador, c.id)).slice(0, habiles);
    const conObra = tendraObra(vista, borrador, prevision, c.id);
    const utiles = ejecutadas.filter((t) => t.tarea === 'region' || conObra).length;
    const ociosos = habiles - utiles;
    if (ociosos > 0) {
      avisos.push({
        tipo: 'ociosos',
        texto: `${plural(ociosos, 'poblador sin tarea', 'pobladores sin tarea')} en ${nombreCiudad(c)}`,
        ir: { tipo: 'ciudad', ciudad: c.id, paso: 'pobladores' },
      });
    }
    if (conObra && !ejecutadas.some((t) => t.tarea === 'obra')) {
      avisos.push({
        tipo: 'obra_sin_gente',
        texto: `La obra de ${nombreCiudad(c)} no tiene a nadie trabajando: no avanza`,
        ir: { tipo: 'ciudad', ciudad: c.id, paso: 'pobladores' },
      });
    }
  }

  for (const e of prevision.eventos) {
    if (e.tipo === 'hambre') {
      avisos.push({
        tipo: 'hambre',
        texto: `Van a pasar hambre ${numero(e.pobladores)} en ${nombreCiudadPorId(vista, e.ciudad)}`,
        ir: { tipo: 'ciudad', ciudad: e.ciudad, paso: 'pobladores' },
      });
    } else if (e.tipo === 'desperdicio') {
      avisos.push({
        tipo: 'desperdicio',
        texto: `Se pierden ${numero(e.cantidad)} de ${nombreBien(e.bien).toLowerCase()} por el tope del depósito`,
        ir: { tipo: 'mercado' },
      });
    }
  }

  prevision.rechazos.forEach((r, i) => {
    const o = plan.ordenes[i];
    if (r === null || o === undefined) return;
    avisos.push({ tipo: 'orden_rechazada', texto: `${textoOrden(vista, o)}: ${r.motivo}`, ir: panelDeOrden(vista, o) });
  });

  return avisos;
}
