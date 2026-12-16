/**
 * UNA PARTIDA SIN PANTALLA.
 *
 *   jugarPartida({ semilla, reglas?, decisores, nombres?, opcionesMapa?, mapa?, guardarEventos? })
 *
 * 1. mapa = generarMapa(semilla, opcionesMapa) (o el que se pase, que tiene que ser ese mismo).
 * 2. estado = crearPartida({ semilla, mapa, reglas }).
 * 3. Cada ronda, a cada imperio i: plan = decisores[i](vista(estado, i), azar), con
 *      azar = new Azar(semillaDecisor(semilla, i, ronda)).
 *    Despues resolverRonda(estado, planes) y se miden la ronda y los invariantes.
 *
 * Formula del azar de los decisores (determinista, independiente del orden en que se
 * llamen y de lo que hagan los demas):
 *    h = semilla >>> 0
 *    h = imul(h ^ (h >>> 16), 0x85ebca6b) ^ imul(imperio + 1, 0x9e3779b1)
 *    h = imul(h ^ (h >>> 13), 0xc2b2ae35) ^ imul(ronda, 0x27d4eb2f)
 *    h = (h ^ (h >>> 16)) >>> 0
 * (imul = Math.imul, multiplicacion entera de 32 bits.)
 */
import { REGLAS } from '../datos/reglas.ts';
import { generarMapa } from '../mapa/generar.ts';
import { Azar, BIENES, crearPartida, resolverRonda, vista } from '../nucleo/index.ts';
import type { Decisor, Estado, Evento, Mapa, Plan, Reglas } from '../nucleo/index.ts';
import { medirRonda } from './metricas.ts';
import type { MetricasPartida, MetricasRonda } from './metricas.ts';
import type { OpcionesMapa } from '../mapa/generar.ts';

export function semillaDecisor(semilla: number, imperio: number, ronda: number): number {
  let h = semilla >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b) ^ Math.imul(imperio + 1, 0x9e3779b1);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35) ^ Math.imul(ronda, 0x27d4eb2f);
  return (h ^ (h >>> 16)) >>> 0;
}

export interface OpcionesPartida {
  semilla: number;
  /** Por defecto, REGLAS. */
  reglas?: Reglas;
  /** Un decisor por asiento (imperio 0, 1, 2, 3). */
  decisores: readonly Decisor[];
  /** Nombre de cada decisor, para las metricas (por defecto "ia0", "ia1"...). */
  nombres?: readonly string[];
  /** Opciones del generador de mapas (por ejemplo granoInicial). Por defecto, las del generador. */
  opcionesMapa?: OpcionesMapa;
  /** Mapa ya generado con generarMapa(semilla, opcionesMapa), para no regenerarlo. */
  mapa?: Mapa;
  /** Guarda los eventos y planes de cada ronda (para pruebas; ocupa memoria). */
  guardarEventos?: boolean;
}

export interface ResultadoPartida {
  estado: Estado;
  rondas: MetricasRonda[];
  partida: MetricasPartida;
  /** Problemas de invariantes encontrados, uno por renglon: "ronda N: ...". */
  invariantes: { ronda: number; problema: string }[];
  eventos?: Evento[][];
  planes?: Plan[][];
}

/** Moneda y depositos enteros y no negativos; precios enteros dentro de sus limites. */
export function revisarInvariantes(e: Estado): string[] {
  const problemas: string[] = [];
  const R = e.reglas;
  for (const imp of e.imperios) {
    if (!Number.isInteger(imp.moneda) || imp.moneda < 0) problemas.push(`imperio ${imp.id}: moneda ${imp.moneda}`);
    for (const b of BIENES) {
      const d = imp.deposito[b];
      if (!Number.isInteger(d) || d < 0) problemas.push(`imperio ${imp.id}: deposito de ${b} = ${d}`);
    }
  }
  for (const b of BIENES) {
    const p = e.mercado.precio[b];
    const base = R.precioBase[b];
    const piso = Math.ceil((base * R.mercado.pisoPct) / 100);
    const techo = Math.floor((base * R.mercado.techoPct) / 100);
    if (!Number.isInteger(p) || p < piso || p > techo) problemas.push(`precio de ${b} = ${p} fuera de [${piso}, ${techo}]`);
  }
  return problemas;
}

export function jugarPartida(opciones: OpcionesPartida): ResultadoPartida {
  const { semilla, decisores } = opciones;
  const reglas = opciones.reglas ?? REGLAS;
  const mapa = opciones.mapa ?? generarMapa(semilla, opciones.opcionesMapa);
  if (decisores.length !== mapa.inicios.length) {
    throw new Error(`Hacen falta ${mapa.inicios.length} decisores y hay ${decisores.length}`);
  }
  const nombres = opciones.nombres?.slice() ?? decisores.map((_, i) => `ia${i}`);
  let estado = crearPartida({ semilla, mapa, reglas });
  const n = estado.imperios.length;

  const territorioInicial = estado.ciudades.map((c) => c.territorio.length);
  const calidadGranoInicial = estado.ciudades.map((c) =>
    c.territorio.reduce((s, r) => {
      const reg = mapa.regiones[r]!;
      return s + (reg.bien === 'grano' ? reg.calidad : 0);
    }, 0),
  );
  const primeraFundacion: (number | null)[] = new Array<number | null>(n).fill(null);
  const primeraCiudad: (number | null)[] = new Array<number | null>(n).fill(null);

  const rondas: MetricasRonda[] = [];
  const invariantes: { ronda: number; problema: string }[] = [];
  const eventos: Evento[][] = [];
  const planesGuardados: Plan[][] = [];

  for (const p of revisarInvariantes(estado)) invariantes.push({ ronda: 0, problema: p });

  while (!estado.terminado) {
    const ronda = estado.ronda;
    const planes: Plan[] = [];
    for (let i = 0; i < n; i++) {
      const decisor = decisores[i]!;
      planes.push(decisor(vista(estado, i), new Azar(semillaDecisor(semilla, i, ronda))));
    }
    const resultado = resolverRonda(estado, planes);
    rondas.push(medirRonda(estado, planes, resultado));
    for (const e of resultado.eventos) {
      if (e.tipo === 'fundacion' && primeraFundacion[e.imperio] === null) primeraFundacion[e.imperio] = ronda;
      if (e.tipo === 'obraTerminada' && e.obra.tipo === 'mejora' && primeraCiudad[e.imperio] === null) primeraCiudad[e.imperio] = ronda;
    }
    for (const p of revisarInvariantes(resultado.estado)) invariantes.push({ ronda, problema: p });
    if (opciones.guardarEventos === true) {
      eventos.push(resultado.eventos);
      planesGuardados.push(planes);
    }
    estado = resultado.estado;
  }

  const R = estado.reglas;
  const propias = (i: number) => estado.ciudades.filter((c) => c.imperio === i);
  const prestigioFinal = estado.imperios.map((imp) => propias(imp.id).reduce((s, c) => s + R.prestigioPorNivel[c.nivel], 0));
  const partida: MetricasPartida = {
    semilla,
    decisores: nombres,
    rondaFinal: estado.ronda,
    motivo: prestigioFinal.some((p) => p >= R.prestigioMeta) ? 'meta' : 'ultima_ronda',
    ganador: estado.ganador ?? 0,
    prestigioFinal,
    monedaFinal: estado.imperios.map((i) => i.moneda),
    ciudadesFinal: estado.imperios.map((i) => propias(i.id).length),
    nivel2Final: estado.imperios.map((i) => propias(i.id).filter((c) => c.nivel >= 2).length),
    poblacionFinal: estado.imperios.map((i) => propias(i.id).reduce((s, c) => s + c.poblacion, 0)),
    almacenesFinal: estado.imperios.map((i) => propias(i.id).reduce((s, c) => s + c.edificios.filter((e) => e === 'almacen').length, 0)),
    mercadosFinal: estado.imperios.map((i) => propias(i.id).reduce((s, c) => s + c.edificios.filter((e) => e === 'mercado').length, 0)),
    // Las capitales son las ciudades 0..n-1; el resto son colonias fundadas.
    territorioColonias: estado.ciudades.slice(n).map((c) => c.territorio.length),
    primeraFundacion,
    primeraCiudad,
    territorioInicial,
    calidadGranoInicial,
  };

  const salida: ResultadoPartida = { estado, rondas, partida, invariantes };
  if (opciones.guardarEventos === true) {
    salida.eventos = eventos;
    salida.planes = planesGuardados;
  }
  return salida;
}
