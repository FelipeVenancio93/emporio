/**
 * Creacion de una partida. Ver "COMO SE CREA UNA PARTIDA" en index.ts.
 */
import { Azar } from './azar.ts';
import { BIENES } from './tipos.ts';
import type { Bien, Canasta, Ciudad, ClimaId, Estado, EstadoClima, Imperio, Mapa, Reglas, RegionId } from './tipos.ts';

export function depositoDesde(canasta: Canasta): Record<Bien, number> {
  const d = {} as Record<Bien, number>;
  for (const b of BIENES) d[b] = canasta[b] ?? 0;
  return d;
}

export function copiarPrecios(p: Record<Bien, number>): Record<Bien, number> {
  const d = {} as Record<Bien, number>;
  for (const b of BIENES) d[b] = p[b];
  return d;
}

/** Sortea el clima real y los dos pronosticos de cada ronda, en el orden de la especificacion. */
export function generarClima(reglas: Reglas, c: Azar): EstadoClima {
  const secuencia: ClimaId[] = [];
  const pronostico1: ClimaId[] = [];
  const pronostico2: ClimaId[] = [];
  const todos = reglas.climas.map((k) => ({ valor: k.id, peso: k.peso }));
  const pronosticar = (real: ClimaId, acierto: number): ClimaId => {
    if (c.entero(1, 100) <= acierto) return real;
    const otros = todos.filter((o) => o.valor !== real);
    // Caso degenerado (un solo clima o el resto con peso 0): no hay otro que anunciar.
    if (otros.reduce((a, o) => a + o.peso, 0) <= 0) return real;
    return c.elegirPonderado(otros);
  };
  for (let i = 0; i < reglas.rondasMax; i++) {
    const real = c.elegirPonderado(todos);
    secuencia.push(real);
    pronostico1.push(pronosticar(real, reglas.pronostico.aciertoPct1));
    pronostico2.push(pronosticar(real, reglas.pronostico.aciertoPct2));
  }
  return { secuencia, pronostico1, pronostico2 };
}

export function crearPartida(opciones: { semilla: number; mapa: Mapa; reglas: Reglas }): Estado {
  const { semilla, mapa, reglas: R } = opciones;
  const a = new Azar(semilla);
  const c = a.derivar(1);
  const clima = generarClima(R, c);

  const imperios: Imperio[] = mapa.inicios.map((_, i) => ({
    id: i,
    nombre: `Imperio ${i + 1}`,
    moneda: R.inicio.moneda,
    deposito: depositoDesde(R.inicio.deposito),
    era: 1,
  }));

  // Territorios de las capitales, reclamados en orden de id de imperio. Una region que es
  // el inicio de otra capital no se reclama nunca (evita superposicion si dos inicios son vecinos).
  const reclamadas = new Set<RegionId>(mapa.inicios);
  const ciudades: Ciudad[] = mapa.inicios.map((region, i) => {
    const territorio: RegionId[] = [region];
    const reg = mapa.regiones[region];
    if (reg === undefined) throw new Error(`Inicio fuera del mapa: ${region}`);
    for (const v of reg.vecinos) {
      if (!reclamadas.has(v)) {
        reclamadas.add(v);
        territorio.push(v);
      }
    }
    return {
      id: i,
      imperio: i,
      region,
      nivel: 1,
      poblacion: R.inicio.poblacion,
      hambrientos: 0,
      territorio,
      tareas: [],
      edificios: [],
      obra: null,
    };
  });

  return {
    version: 1,
    semilla,
    reglas: R,
    ronda: 1,
    azar: a.estado(),
    mapa,
    clima,
    imperios,
    ciudades,
    mercado: { precio: copiarPrecios(R.precioBase), precioAnterior: copiarPrecios(R.precioBase) },
    terminado: false,
    ganador: null,
  };
}
