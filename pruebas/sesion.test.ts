import { describe, expect, it } from 'vitest';
import { REGLAS } from '../src/datos/reglas.ts';
import { iaBasica } from '../src/ia/basica.ts';
import { semillaDecisor } from '../src/ia/semilla.ts';
import { Azar } from '../src/nucleo/index.ts';
import type { Plan } from '../src/nucleo/index.ts';
import { crearSesion, deserializarSesion, serializarSesion, terminarRonda, vistaDeSesion } from '../src/sesion/sesion.ts';
import type { Sesion } from '../src/sesion/sesion.ts';
import { jugarPartida } from '../src/sim/partida.ts';

/** El jugador juega con la misma receta que los rivales. */
function planDeIa(s: Sesion): Plan {
  const e = s.estado;
  return iaBasica(vistaDeSesion(s), new Azar(semillaDecisor(e.semilla, s.humano, e.ronda)));
}

function jugarHastaElFinal(s: Sesion, decidir: (s: Sesion) => Plan): Sesion {
  let actual = s;
  let guardia = 0;
  while (!actual.estado.terminado) {
    actual = terminarRonda(actual, decidir(actual));
    if (++guardia > 100) throw new Error('la partida no termina');
  }
  return actual;
}

describe('sesión de juego', () => {
  it('con el jugador usando la IA básica, da la misma partida que el simulador', () => {
    for (const semilla of [1, 7, 42]) {
      const final = jugarHastaElFinal(crearSesion({ semilla }), planDeIa);
      const sim = jugarPartida({ semilla, decisores: [iaBasica, iaBasica, iaBasica, iaBasica] });
      expect(final.estado).toEqual(sim.estado);
    }
  });

  it('con el plan vacío la partida igual avanza y termina en la última ronda', () => {
    const final = jugarHastaElFinal(crearSesion({ semilla: 3 }), () => ({ ordenes: [] }));
    expect(final.estado.terminado).toBe(true);
    expect(final.ultimaRonda?.ronda).toBe(REGLAS.rondasMax);
  });

  it('la partida corta termina en la ronda pedida', () => {
    const corta = crearSesion({ semilla: 5, reglas: { ...REGLAS, rondasMax: 12 } });
    const final = jugarHastaElFinal(corta, planDeIa);
    expect(final.ultimaRonda?.ronda).toBe(12);
    expect(final.estado.ganador).not.toBeNull();
  });

  it('terminarRonda no modifica la sesión que recibe y guarda el resumen', () => {
    const s0 = crearSesion({ semilla: 11 });
    const copia = JSON.parse(JSON.stringify(s0)) as Sesion;
    const plan = planDeIa(s0);
    const s1 = terminarRonda(s0, plan);
    expect(s0).toEqual(copia);
    expect(s1.estado.ronda).toBe(2);
    expect(s1.ultimaRonda?.ronda).toBe(1);
    expect(s1.ultimaRonda?.plan).toEqual(plan);
    expect(s1.ultimaRonda?.antes.moneda).toBe(REGLAS.inicio.moneda);
    expect(s1.ultimaRonda?.antes.prestigio).toHaveLength(4);
    expect(s1.ultimaRonda?.eventos.some((e) => e.tipo === 'clima')).toBe(true);
    // Solo eventos que el jugador puede ver: ningún depósito ni mercado ajeno.
    for (const e of s1.ultimaRonda?.eventos ?? []) {
      if (e.tipo === 'produccion' || e.tipo === 'mercado' || e.tipo === 'consumo') expect(e.imperio).toBe(s0.humano);
    }
  });

  it('guardar y volver a cargar a mitad de partida no cambia el resultado', () => {
    let a = crearSesion({ semilla: 21 });
    for (let i = 0; i < 6; i++) a = terminarRonda(a, planDeIa(a));
    const cargada = deserializarSesion(serializarSesion(a));
    expect(cargada).not.toBeNull();
    expect(cargada).toEqual(a);
    const finalA = jugarHastaElFinal(a, planDeIa);
    const finalB = jugarHastaElFinal(cargada!, planDeIa);
    expect(finalB.estado).toEqual(finalA.estado);
  });

  it('un guardado roto o de otra versión se descarta', () => {
    expect(deserializarSesion('no es json')).toBeNull();
    expect(deserializarSesion('null')).toBeNull();
    expect(deserializarSesion('{"version":99}')).toBeNull();
    expect(deserializarSesion(JSON.stringify({ version: 1, humano: 0, estado: { version: 1 } }))).toBeNull();
  });

  it('una partida terminada no acepta otra ronda', () => {
    const final = jugarHastaElFinal(crearSesion({ semilla: 2, reglas: { ...REGLAS, rondasMax: 3 } }), () => ({ ordenes: [] }));
    expect(() => terminarRonda(final, { ordenes: [] })).toThrow();
  });
});
