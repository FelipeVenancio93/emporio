import { describe, expect, it } from 'vitest';
import { REGLAS } from '../src/datos/reglas.ts';
import { iaAutarquica } from '../src/ia/autarquica.ts';
import { iaBasica } from '../src/ia/basica.ts';
import { generarMapa } from '../src/mapa/generar.ts';
import { Azar, crearPartida, resolverRonda, vista } from '../src/nucleo/index.ts';
import type { Decisor, Estado, Plan } from '../src/nucleo/index.ts';
import { jugarPartida } from '../src/sim/partida.ts';

/**
 * Umbral de ordenes rechazadas. Medido el 2026-12-16 con 100 partidas por variante:
 * 0,19% a 0,58% con las reglas viejas y 0,02% a 0,28% con el colono, todas 'region_ocupada'
 * (dos imperios fundan en la misma region, o en una que el otro acaba de reclamar, en la
 * misma ronda: con turnos simultaneos no se puede evitar del todo). Se fija el 2%.
 */
const UMBRAL_RECHAZO = 0.02;
/** Rechazos que NO son choques de fundacion: tienen que ser practicamente nulos. */
const UMBRAL_OTROS = 0.001;

describe('iaBasica', () => {
  it('juega 50 partidas completas sin tirar y con pocos rechazos', () => {
    let ordenes = 0;
    let rechazos = 0;
    let otros = 0;
    let sinColonos = 0;
    for (let s = 1; s <= 50; s++) {
      const r = jugarPartida({ semilla: s, decisores: [iaBasica, iaBasica, iaBasica, iaBasica] });
      expect(r.estado.terminado).toBe(true);
      expect(r.invariantes).toEqual([]);
      for (const m of r.rondas) {
        ordenes += m.ordenes;
        for (const [codigo, n] of Object.entries(m.rechazos)) {
          rechazos += n ?? 0;
          if (codigo !== 'region_ocupada') otros += n ?? 0;
          if (codigo === 'sin_colonos') sinColonos += n ?? 0;
        }
      }
    }
    expect(ordenes).toBeGreaterThan(0);
    expect(rechazos / ordenes).toBeLessThan(UMBRAL_RECHAZO);
    expect(otros / ordenes).toBeLessThan(UMBRAL_OTROS);
    // Con el colono, nunca manda una fundacion sin ciudad de origen posible.
    expect(sinColonos).toBe(0);
  });

  it('con fundar sin colono (reglas viejas) tambien juega sin rechazos raros', () => {
    const reglas = structuredClone(REGLAS);
    reglas.fundar.poblacionMinima = 0;
    reglas.fundar.colonos = 0;
    for (let s = 1; s <= 10; s++) {
      const r = jugarPartida({ semilla: s, reglas, decisores: [iaBasica, iaAutarquica, iaBasica, iaAutarquica] });
      for (const m of r.rondas) for (const c of Object.keys(m.rechazos)) expect(c).toBe('region_ocupada');
    }
  });

  it('no deja ociosos evitables (pobladores sin tarea habiendo region libre en su territorio)', () => {
    for (let s = 1; s <= 10; s++) {
      const r = jugarPartida({ semilla: s, decisores: [iaBasica, iaBasica, iaBasica, iaBasica] });
      for (const m of r.rondas) expect(m.ociososEvitables).toBe(0);
    }
  });

  it('mismo (vista, semilla de azar) da el mismo plan, y no modifica la vista', () => {
    let e: Estado = crearPartida({ semilla: 7, mapa: generarMapa(7), reglas: REGLAS });
    // Avanza unas rondas para tener ciudades, obras y mercado en juego.
    for (let k = 0; k < 6; k++) {
      const planes = e.imperios.map((i) => iaBasica(vista(e, i.id), new Azar(1000 + i.id)));
      e = resolverRonda(e, planes).estado;
    }
    for (const imp of e.imperios) {
      const v = vista(e, imp.id);
      const copia = structuredClone(v);
      const a = iaBasica(v, new Azar(42));
      const b = iaBasica(structuredClone(v), new Azar(42));
      expect(a).toEqual(b);
      expect(v).toEqual(copia);
    }
  });
});

describe('iaAutarquica', () => {
  it('nunca manda ordenes de mercado ni construye mercados', () => {
    const espiados: Plan[] = [];
    const espia: Decisor = (v, a) => {
      const p = iaAutarquica(v, a);
      espiados.push(p);
      return p;
    };
    for (let s = 1; s <= 20; s++) {
      const r = jugarPartida({ semilla: s, decisores: [espia, iaBasica, espia, iaBasica] });
      expect(r.estado.terminado).toBe(true);
    }
    expect(espiados.length).toBeGreaterThan(0);
    for (const p of espiados) {
      for (const o of p.ordenes) {
        expect(o.tipo).not.toBe('mercado');
        if (o.tipo === 'construir') expect(o.edificio).not.toBe('mercado');
      }
    }
  });

  it('mismo (vista, semilla de azar) da el mismo plan', () => {
    const e = crearPartida({ semilla: 3, mapa: generarMapa(3), reglas: REGLAS });
    const v = vista(e, 2);
    expect(iaAutarquica(v, new Azar(9))).toEqual(iaAutarquica(structuredClone(v), new Azar(9)));
  });
});
