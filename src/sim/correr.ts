/**
 * SIMULADOR DEL HITO 1. Corre todas las variantes y escribe salida/sim_hito1.json.
 *
 *   node src/sim/correr.ts [--partidas N] [--semilla S]      (o: npm run sim)
 *
 * --partidas N: partidas de las variantes grandes (por defecto 1000). meta_prueba juega
 *   round(0,3 · N) (300 por defecto).
 * --semilla S: primera semilla (por defecto 1). Todas las variantes usan las semillas
 *   S, S+1, ..., S+cantidad−1: la misma lista, para poder comparar.
 *
 * El JSON no lleva fecha ni tiempos (es determinista). El tiempo medido solo se imprime.
 * Forma del JSON: ver el comentario de cabecera de src/sim/metricas.ts.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { REGLAS } from '../datos/reglas.ts';
import { iaAutarquica } from '../ia/autarquica.ts';
import { iaBasica } from '../ia/basica.ts';
import { generarMapa } from '../mapa/generar.ts';
import type { OpcionesMapa } from '../mapa/generar.ts';
import { BIENES_BASICOS } from '../nucleo/index.ts';
import type { Decisor, Reglas } from '../nucleo/index.ts';
import { agregarVariante, COMO_LEER } from './metricas.ts';
import type { ArchivoSim, DatosPartida, ResultadoVariante, Serie, Verificaciones } from './metricas.ts';
import { jugarPartida } from './partida.ts';

// ---------------------------------------------------------------------------
// Variantes
// ---------------------------------------------------------------------------

interface Asiento {
  nombre: string;
  decisor: Decisor;
}

const BASICA: Asiento = { nombre: 'basica', decisor: iaBasica };
const AUTARQUICA: Asiento = { nombre: 'autarquica', decisor: iaAutarquica };

/** Las 6 formas de sentar 2 basicas y 2 autarquicas en 4 asientos. */
const MEZCLAS: Asiento[][] = [
  [BASICA, BASICA, AUTARQUICA, AUTARQUICA],
  [BASICA, AUTARQUICA, BASICA, AUTARQUICA],
  [BASICA, AUTARQUICA, AUTARQUICA, BASICA],
  [AUTARQUICA, BASICA, BASICA, AUTARQUICA],
  [AUTARQUICA, BASICA, AUTARQUICA, BASICA],
  [AUTARQUICA, AUTARQUICA, BASICA, BASICA],
];

interface Variante {
  nombre: string;
  descripcion: string;
  reglas: Reglas;
  /** Opciones del generador de mapas ({} = las de siempre). */
  opcionesMapa: OpcionesMapa;
  partidas: number;
  asientos: string;
  sentar: (semilla: number) => Asiento[];
}

function copiaReglas(cambio: (r: Reglas) => void): Reglas {
  const r = structuredClone(REGLAS);
  cambio(r);
  return r;
}

/** Mapa como antes de acotar el grano inicial (mismo mapa que el generador viejo). */
const GRANO_DESPAREJO: OpcionesMapa = { granoInicial: { min: 1, max: 99 } };

function sinColono(r: Reglas): void {
  r.fundar.poblacionMinima = 0;
  r.fundar.colonos = 0;
}

function variantes(n: number): Variante[] {
  const cuatroBasicas = (): Asiento[] => [BASICA, BASICA, BASICA, BASICA];
  const base = (nombre: string, descripcion: string, cambio: (r: Reglas) => void, opcionesMapa: OpcionesMapa = {}): Variante => ({
    nombre,
    descripcion,
    reglas: copiaReglas(cambio),
    opcionesMapa,
    partidas: n,
    asientos: '4 x basica',
    sentar: cuatroBasicas,
  });
  return [
    base('propuesta', 'REGLAS y mapa por defecto: fundar cuesta un colono, grano inicial acotado (suma 2 a 4), grano rinde doble. 4 IA basicas.', () => {}),
    base('sin_colono', 'Como propuesta pero fundar.poblacionMinima = 0 y fundar.colonos = 0 (fundar no cuesta pobladores).', sinColono),
    base('grano_desparejo', 'Como propuesta pero mapa con granoInicial = {min: 1, max: 99} (el grano inicial de antes).', () => {}, GRANO_DESPAREJO),
    base('anterior', 'Las dos reglas viejas a la vez: sin colono y grano desparejo (comparable con la propuesta de la primera corrida).', sinColono, GRANO_DESPAREJO),
    base('grano_simple', 'Como propuesta pero rindeFactor.grano = 1 (regla literal del GDD).', (r) => {
      r.rindeFactor.grano = 1;
    }),
    {
      ...base('meta_prueba', 'Como propuesta pero prestigioMeta = 3, para ejercitar el final por meta.', (r) => {
        r.prestigioMeta = 3;
      }),
      partidas: Math.max(1, Math.round(n * 0.3)),
    },
    {
      ...base('con_autarquicos', '2 IA basicas y 2 autarquicas (nunca usan el mercado), con REGLAS y mapa por defecto.', () => {}),
      asientos:
        'Mezcla k = semilla mod 6 de: [B,B,A,A] [B,A,B,A] [B,A,A,B] [A,B,B,A] [A,B,A,B] [A,A,B,B] (B = basica, A = autarquica). Cada asiento es basica en 3 de las 6 mezclas.',
      sentar: (semilla) => MEZCLAS[((semilla % 6) + 6) % 6]!,
    },
  ];
}

// ---------------------------------------------------------------------------
// Corrida
// ---------------------------------------------------------------------------

function leerArgumentos(argv: readonly string[]): { partidas: number; semilla: number } {
  let partidas = 1000;
  let semilla = 1;
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const sig = argv[i + 1];
    if (a === '--partidas' && sig !== undefined) {
      partidas = Number.parseInt(sig, 10);
      i++;
    } else if (a === '--semilla' && sig !== undefined) {
      semilla = Number.parseInt(sig, 10);
      i++;
    }
  }
  if (!Number.isInteger(partidas) || partidas < 1) throw new Error('--partidas tiene que ser un entero positivo');
  if (!Number.isInteger(semilla)) throw new Error('--semilla tiene que ser un entero');
  return { partidas, semilla };
}

const SEMILLAS_DETERMINISMO = 20;
const MAX_EJEMPLOS = 20;

export function correrTodo(partidas: number, semillaInicial: number): { archivo: ArchivoSim; jugadas: number } {
  const verif: Verificaciones = {
    partidasJugadas: 0,
    partidasSinError: 0,
    errores: [],
    determinismo: { semillasPorVariante: {}, comparadas: 0, iguales: 0, distintas: [] },
    invariantes: { rondasRevisadas: 0, violaciones: 0, ejemplos: [] },
  };
  const resultados: Record<string, ResultadoVariante> = {};
  // Cache de mapas por (opciones, semilla): varias variantes juegan el mismo mapa.
  const mapas = new Map<string, ReturnType<typeof generarMapa>>();
  const mapaDe = (s: number, opciones: OpcionesMapa): ReturnType<typeof generarMapa> => {
    const clave = `${JSON.stringify(opciones)}|${s}`;
    let m = mapas.get(clave);
    if (m === undefined) {
      m = generarMapa(s, opciones);
      mapas.set(clave, m);
    }
    return m;
  };

  for (const v of variantes(partidas)) {
    const datos: DatosPartida[] = [];
    const errores: { semilla: number; mensaje: string }[] = [];
    const finales = new Map<number, string>();
    const hasta = semillaInicial + v.partidas - 1;
    for (let s = semillaInicial; s <= hasta; s++) {
      verif.partidasJugadas++;
      const asientos = v.sentar(s);
      try {
        const r = jugarPartida({
          semilla: s,
          reglas: v.reglas,
          decisores: asientos.map((a) => a.decisor),
          nombres: asientos.map((a) => a.nombre),
          opcionesMapa: v.opcionesMapa,
          mapa: mapaDe(s, v.opcionesMapa),
        });
        datos.push({ rondas: r.rondas, partida: r.partida });
        verif.partidasSinError++;
        verif.invariantes.rondasRevisadas += r.rondas.length;
        verif.invariantes.violaciones += r.invariantes.length;
        for (const inv of r.invariantes) {
          if (verif.invariantes.ejemplos.length < MAX_EJEMPLOS) {
            verif.invariantes.ejemplos.push({ variante: v.nombre, semilla: s, ronda: inv.ronda, problema: inv.problema });
          }
        }
        if (s - semillaInicial < SEMILLAS_DETERMINISMO) finales.set(s, JSON.stringify([r.estado, r.rondas]));
      } catch (e) {
        const mensaje = e instanceof Error ? e.message : String(e);
        errores.push({ semilla: s, mensaje });
        verif.errores.push({ variante: v.nombre, semilla: s, mensaje });
      }
    }

    // Determinismo: se vuelven a jugar las primeras semillas (con un mapa regenerado).
    const revisadas: number[] = [];
    for (const [s, antes] of finales) {
      const asientos = v.sentar(s);
      const r = jugarPartida({
        semilla: s,
        reglas: v.reglas,
        decisores: asientos.map((a) => a.decisor),
        nombres: asientos.map((a) => a.nombre),
        opcionesMapa: v.opcionesMapa,
      });
      revisadas.push(s);
      verif.determinismo.comparadas++;
      if (JSON.stringify([r.estado, r.rondas]) === antes) verif.determinismo.iguales++;
      else verif.determinismo.distintas.push({ variante: v.nombre, semilla: s });
    }
    verif.determinismo.semillasPorVariante[v.nombre] = revisadas;

    resultados[v.nombre] = agregarVariante(
      {
        nombre: v.nombre,
        descripcion: v.descripcion,
        partidas: v.partidas,
        semillas: { desde: semillaInicial, hasta },
        asientos: v.asientos,
        reglas: v.reglas,
        opcionesMapa: v.opcionesMapa,
        errores,
      },
      datos,
    );
  }

  const archivo: ArchivoSim = {
    formato: 'emporio-sim-hito1/1',
    descripcion:
      'Simulacion del Hito 1 de Emporio (segunda pasada): partidas IA contra IA sin pantalla. Variantes: propuesta, sin_colono, grano_desparejo, anterior, grano_simple, meta_prueba, con_autarquicos.',
    comoLeer: COMO_LEER,
    verificaciones: verif,
    variantes: resultados,
  };
  return { archivo, jugadas: verif.partidasJugadas + verif.determinismo.comparadas };
}

// ---------------------------------------------------------------------------
// Resumen por consola
// ---------------------------------------------------------------------------

const RONDAS_CLAVE = [1, 4, 8, 12, 16, 20, 24];

function fmt(x: number | null | undefined, dec = 2): string {
  if (x === null || x === undefined) return '-';
  return Number.isInteger(x) ? String(x) : x.toFixed(dec);
}

function fila(titulo: string, serie: Serie, campo: 'media' | 'mediana'): string {
  return titulo.padEnd(26) + RONDAS_CLAVE.map((r) => fmt(serie[r - 1]?.[campo]).padStart(8)).join('');
}

function imprimir(archivo: ArchivoSim): void {
  const v = archivo.verificaciones;
  console.log(`\nVerificaciones: ${v.partidasSinError}/${v.partidasJugadas} partidas sin error; determinismo ${v.determinismo.iguales}/${v.determinismo.comparadas} iguales; invariantes: ${v.invariantes.violaciones} violaciones en ${v.invariantes.rondasRevisadas} rondas.`);
  for (const e of v.errores.slice(0, 5)) console.log(`  ERROR ${e.variante} semilla ${e.semilla}: ${e.mensaje}`);
  for (const e of v.invariantes.ejemplos.slice(0, 5)) console.log(`  INVARIANTE ${e.variante} semilla ${e.semilla} ronda ${e.ronda}: ${e.problema}`);

  for (const res of Object.values(archivo.variantes)) {
    const pr = res.porRonda;
    const pp = res.porPartida;
    console.log(`\n=== ${res.nombre} (${res.partidasSinError}/${res.partidas} partidas, semillas ${res.semillas.desde}-${res.semillas.hasta}) ===`);
    console.log('ronda'.padEnd(26) + RONDAS_CLAVE.map((r) => String(r).padStart(8)).join(''));
    console.log(fila('hambrientos (media)', pr.hambrientos, 'media'));
    console.log(fila('imperios con hambre (prop)', pr.proporcionImperiosConHambre, 'media'));
    for (const b of BIENES_BASICOS) console.log(fila(`precio ${b} (mediana)`, pr.precio[b], 'mediana'));
    console.log(fila('ciudades por imperio', pr.imperio.ciudades, 'media'));
    console.log(fila('prestigio por imperio', pr.imperio.prestigio, 'media'));
    console.log(fila('moneda por imperio', pr.imperio.moneda, 'media'));
    console.log(`fin: ${JSON.stringify(pp.porMotivo)}, ronda final media ${fmt(pp.rondaFinal.media)}`);
    console.log(`prestigio ganador: media ${fmt(pp.prestigioGanador.media)} [p10 ${fmt(pp.prestigioGanador.p10)}, p90 ${fmt(pp.prestigioGanador.p90)}]; todos: media ${fmt(pp.prestigioTodos.media)}`);
    console.log(`primera fundacion: ronda mediana ${fmt(pp.primeraFundacion.ronda.mediana)}, nunca ${fmt(pp.primeraFundacion.proporcionNunca, 3)}; primera Ciudad: ronda mediana ${fmt(pp.primeraCiudad.ronda.mediana)}, nunca ${fmt(pp.primeraCiudad.proporcionNunca, 3)}`);
    console.log(`victoria por asiento: ${pp.victoriasPorAsiento.tasa.map((t) => fmt(t, 3)).join(' / ')}`);
    for (const [t, d] of Object.entries(pp.porTipoIa)) {
      console.log(`  ${t}: victoria por asiento ${fmt(d.tasaVictoriaPorAsiento, 3)}, prestigio medio ${fmt(d.prestigioFinal.media)}, moneda media ${fmt(d.monedaFinal.media, 0)}, ciudades ${fmt(d.ciudadesFinal.media)}`);
    }
    const c = res.calidadIa;
    console.log(`IA: ${c.rechazadas}/${c.ordenes} ordenes rechazadas (${fmt(c.tasaRechazo * 100, 3)}%) ${JSON.stringify(c.rechazosPorCodigo)}; ociosos ${fmt(c.tasaOciosos * 100)}% (evitables ${fmt(c.tasaOciososEvitables * 100)}%)`);
  }
}

// ---------------------------------------------------------------------------
// Entrada
// ---------------------------------------------------------------------------

function principal(): void {
  const { partidas, semilla } = leerArgumentos(process.argv.slice(2));
  const t0 = performance.now();
  const { archivo, jugadas } = correrTodo(partidas, semilla);
  const segundos = (performance.now() - t0) / 1000;
  const raiz = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
  const ruta = resolve(raiz, 'salida', 'sim_hito1.json');
  mkdirSync(dirname(ruta), { recursive: true });
  writeFileSync(ruta, JSON.stringify(archivo, null, 1) + '\n', 'utf8');
  imprimir(archivo);
  console.log(`\nEscrito ${ruta}`);
  console.log(`Tiempo total: ${segundos.toFixed(1)} s para ${jugadas} partidas (incluye las repetidas del determinismo): ${(jugadas / segundos).toFixed(1)} partidas/s.`);
}

const esPrincipal = process.argv[1] !== undefined && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (esPrincipal) principal();
