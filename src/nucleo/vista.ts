/**
 * Lo que ve cada imperio. Se copia campo por campo: nunca se devuelve una referencia
 * a un objeto del Estado ni un campo que no figure en los tipos de la Vista.
 */
import { prestigio, prestigioDeCiudades } from './consultas.ts';
import { copiarPrecios } from './crear.ts';
import { BIENES } from './tipos.ts';
import type {
  Bien,
  Ciudad,
  CiudadVisible,
  Clima,
  Estado,
  Evento,
  ImperioId,
  ImperioVisible,
  Mapa,
  Obra,
  Reglas,
  Tarea,
  Vista,
} from './tipos.ts';

function copiarCanastaCompleta(d: Record<Bien, number>): Record<Bien, number> {
  const r = {} as Record<Bien, number>;
  for (const b of BIENES) r[b] = d[b];
  return r;
}

function copiarTarea(t: Tarea): Tarea {
  return t.tarea === 'region' ? { tarea: 'region', region: t.region } : { tarea: 'obra' };
}

function copiarObra(o: Obra): Obra {
  return o.tipo === 'edificio'
    ? { tipo: 'edificio', edificio: o.edificio, hecho: o.hecho, total: o.total }
    : { tipo: 'mejora', hecho: o.hecho, total: o.total };
}

function copiarCiudad(c: Ciudad): Ciudad {
  return {
    id: c.id,
    imperio: c.imperio,
    region: c.region,
    nivel: c.nivel,
    poblacion: c.poblacion,
    hambrientos: c.hambrientos,
    territorio: c.territorio.slice(),
    tareas: c.tareas.map(copiarTarea),
    edificios: c.edificios.slice(),
    obra: c.obra === null ? null : copiarObra(c.obra),
  };
}

function ciudadVisible(c: Ciudad): CiudadVisible {
  return {
    id: c.id,
    imperio: c.imperio,
    region: c.region,
    nivel: c.nivel,
    poblacion: c.poblacion,
    territorio: c.territorio.slice(),
    edificios: c.edificios.slice(),
  };
}

function copiarMapa(m: Mapa): Mapa {
  return {
    ancho: m.ancho,
    alto: m.alto,
    regiones: m.regiones.map((r) => ({
      id: r.id,
      bien: r.bien,
      calidad: r.calidad,
      vecinos: r.vecinos.slice(),
      costera: r.costera,
      centro: { x: r.centro.x, y: r.centro.y },
      poligono: r.poligono.map((p) => ({ x: p.x, y: p.y })),
    })),
    inicios: m.inicios.slice(),
  };
}

function copiarClima(k: Clima): Clima {
  return { id: k.id, nombre: k.nombre, efecto: { ...k.efecto }, peso: k.peso };
}

/** Copia profunda de las reglas, campo por campo. */
function copiarReglas(R: Reglas): Reglas {
  const mejora: Reglas['mejora'] = {};
  for (const nivel of [1, 2, 3] as const) {
    const m = R.mejora[nivel];
    if (m !== undefined) mejora[nivel] = { costo: { ...m.costo }, trabajo: m.trabajo, poblacionMinima: m.poblacionMinima };
  }
  return {
    rondasMax: R.rondasMax,
    prestigioMeta: R.prestigioMeta,
    inicio: { moneda: R.inicio.moneda, deposito: { ...R.inicio.deposito }, poblacion: R.inicio.poblacion },
    topePoblacion: { 1: R.topePoblacion[1], 2: R.topePoblacion[2], 3: R.topePoblacion[3] },
    espaciosEdificios: { 1: R.espaciosEdificios[1], 2: R.espaciosEdificios[2], 3: R.espaciosEdificios[3] },
    rindeFactor: { ...R.rindeFactor },
    granoPorPoblador: R.granoPorPoblador,
    factorGranoCrecer: R.factorGranoCrecer,
    fundar: {
      costo: { ...R.fundar.costo },
      moneda: R.fundar.moneda,
      distanciaTierra: R.fundar.distanciaTierra,
      distanciaMar: R.fundar.distanciaMar,
      recargoPorMar: R.fundar.recargoPorMar,
      poblacionInicial: R.fundar.poblacionInicial,
      poblacionMinima: R.fundar.poblacionMinima,
      colonos: R.fundar.colonos,
    },
    edificios: {
      almacen: { costo: { ...R.edificios.almacen.costo }, trabajo: R.edificios.almacen.trabajo },
      mercado: { costo: { ...R.edificios.mercado.costo }, trabajo: R.edificios.mercado.trabajo },
    },
    mejora,
    deposito: { topeBase: R.deposito.topeBase, topePorAlmacen: R.deposito.topePorAlmacen },
    precioBase: copiarCanastaCompleta(R.precioBase),
    mercado: { ...R.mercado },
    climas: R.climas.map(copiarClima),
    pronostico: { aciertoPct1: R.pronostico.aciertoPct1, aciertoPct2: R.pronostico.aciertoPct2 },
    prestigioPorNivel: { 1: R.prestigioPorNivel[1], 2: R.prestigioPorNivel[2], 3: R.prestigioPorNivel[3] },
  };
}

export function vista(estado: Estado, imperio: ImperioId): Vista {
  const imp = estado.imperios[imperio];
  if (imp === undefined) throw new Error(`Imperio inexistente: ${imperio}`);
  const N = estado.ronda;
  const climaActual = estado.clima.secuencia[N - 1];
  if (climaActual === undefined) throw new Error(`No hay clima para la ronda ${N}`);
  const rivales: ImperioVisible[] = estado.imperios
    .filter((i) => i.id !== imperio)
    .map((i) => ({
      id: i.id,
      nombre: i.nombre,
      era: i.era,
      moneda: i.moneda,
      prestigio: prestigioDeCiudades(estado.reglas, estado.ciudades, i.id).total,
    }));
  const desglose = prestigio(estado, imperio);
  return {
    yo: imperio,
    ronda: N,
    reglas: copiarReglas(estado.reglas),
    mapa: copiarMapa(estado.mapa),
    climaActual,
    pronostico: [estado.clima.pronostico1[N] ?? null, estado.clima.pronostico2[N + 1] ?? null],
    imperio: { id: imp.id, nombre: imp.nombre, moneda: imp.moneda, deposito: copiarCanastaCompleta(imp.deposito), era: imp.era },
    ciudades: estado.ciudades.filter((c) => c.imperio === imperio).map(copiarCiudad),
    miPrestigio: { total: desglose.total, ciudades: desglose.ciudades },
    rivales,
    ciudadesRivales: estado.ciudades.filter((c) => c.imperio !== imperio).map(ciudadVisible),
    mercado: { precio: copiarPrecios(estado.mercado.precio), precioAnterior: copiarPrecios(estado.mercado.precioAnterior) },
    terminado: estado.terminado,
    ganador: estado.ganador,
  };
}

const SIEMPRE: ReadonlySet<Evento['tipo']> = new Set(['clima', 'precio', 'obraTerminada', 'fundacion', 'crecimiento', 'fin']);

export function eventosPara(eventos: readonly Evento[], imperio: ImperioId): Evento[] {
  return eventos
    .filter((e) => SIEMPRE.has(e.tipo) || ('imperio' in e && e.imperio === imperio))
    .map((e) => structuredClone(e));
}
