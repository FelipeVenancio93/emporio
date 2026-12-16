/**
 * Consultas para la interfaz (Hito 2): prever un plan y listar dónde se puede fundar.
 *
 * prever() NO reimplementa reglas: arma un Estado hipotético a partir de la Vista y corre el
 * mismo resolverRonda del núcleo. Así es imposible que la previsión se desvíe de las reglas.
 * Ver "QUÉ PASARÍA SI (prever, opcionesFundar…)" en index.ts.
 */
import { cupoMercado } from './consultas.ts';
import { depositoDesde } from './crear.ts';
import { resolverRondaDetallada } from './ronda.ts';
import type { Ciudad, Estado, Evento, Imperio, OpcionFundar, Plan, Prevision, Vista } from './tipos.ts';
import { estudiarFundacion, territorioNuevo } from './validar.ts';

/** Eventos que no son "míos" aunque los vea: se excluyen de la previsión. */
const NO_PROPIOS: ReadonlySet<Evento['tipo']> = new Set(['clima', 'precio', 'fin']);

/**
 * Estado hipotético armado solo con lo que muestra la Vista:
 * - mi imperio y mis ciudades, completos;
 * - rivales con su moneda visible y depósito vacío; sus ciudades sin tareas, sin obra y sin
 *   hambrientos (con plan vacío no producen, no operan y no fundan: no me afectan);
 * - el clima de esta ronda es vista.climaActual; el azar es fijo (0). El único sorteo de la
 *   ronda es el orden de las obras entre imperios, que no cambia nada si solo yo tengo órdenes.
 * No copia: resolverRonda copia lo que cambia y no modifica su entrada.
 */
function estadoHipotetico(v: Vista): Estado {
  const cantidad = v.rivales.length + 1;
  const imperios: Imperio[] = [];
  for (let id = 0; id < cantidad; id++) {
    if (id === v.yo) {
      imperios.push(v.imperio);
      continue;
    }
    const r = v.rivales.find((x) => x.id === id);
    if (r === undefined) throw new Error(`La vista no tiene al imperio ${id}`);
    imperios.push({ id, nombre: r.nombre, moneda: r.moneda, deposito: depositoDesde({}), era: r.era });
  }
  const ciudades: Ciudad[] = [];
  for (const c of v.ciudades) ciudades[c.id] = c;
  for (const c of v.ciudadesRivales) {
    ciudades[c.id] = {
      id: c.id,
      imperio: c.imperio,
      region: c.region,
      nivel: c.nivel,
      poblacion: c.poblacion,
      hambrientos: 0,
      territorio: c.territorio,
      tareas: [],
      edificios: c.edificios,
      obra: null,
    };
  }
  for (let i = 0; i < ciudades.length; i++) {
    if (ciudades[i] === undefined) throw new Error(`La vista no tiene a la ciudad ${i}`);
  }
  const climas = new Array<string>(v.reglas.rondasMax).fill(v.climaActual);
  return {
    version: 1,
    semilla: 0,
    reglas: v.reglas,
    ronda: v.ronda,
    azar: 0,
    mapa: v.mapa,
    clima: { secuencia: climas, pronostico1: climas, pronostico2: climas },
    imperios,
    ciudades,
    mercado: v.mercado,
    terminado: false,
    ganador: null,
  };
}

export function prever(v: Vista, plan: Plan): Prevision {
  const cupoTotal = cupoMercado(v, v.yo);
  if (v.terminado) {
    return {
      imperio: structuredClone(v.imperio),
      ciudades: structuredClone(v.ciudades),
      eventos: [],
      rechazos: plan.ordenes.map(() => null),
      cupoUsado: 0,
      cupoTotal,
    };
  }
  const hipotetico = estadoHipotetico(v);
  const planes: Plan[] = hipotetico.imperios.map((imp) => (imp.id === v.yo ? plan : { ordenes: [] }));
  const r = resolverRondaDetallada(hipotetico, planes);
  // resolverRonda devuelve imperios, ciudades y eventos nuevos: no comparten nada con la vista.
  return {
    imperio: r.estado.imperios[v.yo]!,
    ciudades: r.estado.ciudades.filter((c) => c.imperio === v.yo),
    eventos: r.eventos.filter((e) => !NO_PROPIOS.has(e.tipo) && 'imperio' in e && e.imperio === v.yo),
    rechazos: r.resultados[v.yo]!,
    cupoUsado: r.cupoUsado[v.yo]!,
    cupoTotal,
  };
}

export function opcionesFundar(v: Vista): OpcionFundar[] {
  const opciones: OpcionFundar[] = [];
  for (const region of v.mapa.regiones) {
    const e = estudiarFundacion(v, v.yo, region.id);
    if (e.alcance !== 'si') continue;
    opciones.push({
      region: region.id,
      origen: e.origen,
      porMar: e.porMar,
      moneda: e.moneda,
      territorio: territorioNuevo(v, region.id),
      rechazo: e.rechazo,
    });
  }
  return opciones;
}
