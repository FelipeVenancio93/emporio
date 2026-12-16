/** Utilidades para las pruebas del nucleo. */
import { Azar } from '../../src/nucleo/azar.ts';
import { BIENES } from '../../src/nucleo/tipos.ts';
import type { Ciudad, Edificio, Estado, Orden, Plan, Tarea, Vista } from '../../src/nucleo/tipos.ts';

/** Object.freeze recursivo. Devuelve el mismo objeto. */
export function congelarProfundo<T>(obj: T): T {
  if (obj !== null && typeof obj === 'object' && !Object.isFrozen(obj)) {
    Object.freeze(obj);
    for (const v of Object.values(obj as object)) congelarProfundo(v);
  }
  return obj;
}

export function planesVacios(n: number): Plan[] {
  return Array.from({ length: n }, () => ({ ordenes: [] }));
}

/** Planes con ordenes solo para algunos imperios. */
export function planes(n: number, porImperio: Record<number, Orden[]>): Plan[] {
  return Array.from({ length: n }, (_, i) => ({ ordenes: porImperio[i] ?? [] }));
}

/** Copia editable de un estado, para armar escenarios a mano. */
export function editable(e: Estado): Estado {
  return structuredClone(e);
}

export function ciudad(e: Estado, id: number): Ciudad {
  const c = e.ciudades[id];
  if (c === undefined) throw new Error(`no existe la ciudad ${id}`);
  return c;
}

export function region(r: number): Tarea {
  return { tarea: 'region', region: r };
}
export const OBRA: Tarea = { tarea: 'obra' };

/**
 * Decisor de prueba: arma planes al azar, mezclando ordenes razonables con ordenes
 * invalidas (ciudades inexistentes o ajenas, asignaciones imposibles, cantidades raras).
 */
export function decisorAzar(v: Vista, az: Azar): Plan {
  const ordenes: Orden[] = [];
  const total = v.ciudades.length + v.ciudadesRivales.length;
  const ciudadAlAzar = (): number => {
    const r = az.entero(0, 9);
    if (r === 0) return az.entero(-2, total + 3); // posiblemente inexistente
    if (r === 1 && v.ciudadesRivales.length > 0) return az.elegir(v.ciudadesRivales).id;
    return v.ciudades.length > 0 ? az.elegir(v.ciudades).id : 0;
  };

  for (const c of v.ciudades) {
    if (az.chance(0.7)) {
      const tareas: Tarea[] = [];
      const libres = az.mezclar(c.territorio);
      const cuantas = az.entero(0, c.poblacion + (az.chance(0.1) ? 2 : 0));
      for (let i = 0; i < cuantas; i++) {
        const x = az.entero(0, 9);
        if (x < 2) tareas.push({ tarea: 'obra' });
        else if (x === 9) tareas.push({ tarea: 'region', region: az.entero(-1, v.mapa.regiones.length + 1) });
        else tareas.push({ tarea: 'region', region: libres.pop() ?? (c.territorio[0] as number) });
      }
      ordenes.push({ tipo: 'asignar', ciudad: c.id, tareas });
    }
  }
  const extras = az.entero(0, 8);
  for (let i = 0; i < extras; i++) {
    const t = az.entero(0, 5);
    if (t === 0) {
      const ed: Edificio = az.chance(0.5) ? 'almacen' : 'mercado';
      ordenes.push({ tipo: 'construir', ciudad: ciudadAlAzar(), edificio: ed });
    } else if (t === 1) {
      ordenes.push({ tipo: 'mejorar', ciudad: ciudadAlAzar() });
    } else if (t === 2) {
      ordenes.push({ tipo: 'crecer', ciudad: ciudadAlAzar() });
    } else if (t === 3) {
      ordenes.push({ tipo: 'fundar', region: az.entero(-1, v.mapa.regiones.length) });
    } else {
      const raro = az.entero(0, 9);
      const cantidad = raro === 0 ? 0 : raro === 1 ? 1.5 : az.entero(-12, 12);
      ordenes.push({ tipo: 'mercado', bien: az.elegir(BIENES), cantidad });
    }
  }
  return { ordenes };
}

/** Azar del decisor, derivado de la semilla, el imperio y la ronda. */
export function azarDecisor(semilla: number, imperio: number, ronda: number): Azar {
  return new Azar((semilla * 1000003 + imperio * 7919 + ronda * 104729) >>> 0);
}
