import { describe, expect, it } from 'vitest';
import { REGLAS } from '../src/datos/reglas.ts';
import { Azar, BIENES, crearPartida } from '../src/nucleo/index.ts';
import { mapaDoce, mapaGrilla } from './ayuda/mapas.ts';

describe('crearPartida', () => {
  const mapa = mapaDoce();
  const e = crearPartida({ semilla: 42, mapa, reglas: REGLAS });

  it('arma el estado inicial segun las reglas', () => {
    expect(e.version).toBe(1);
    expect(e.semilla).toBe(42);
    expect(e.ronda).toBe(1);
    expect(e.terminado).toBe(false);
    expect(e.ganador).toBeNull();
    expect(e.reglas).toEqual(REGLAS);
    expect(e.imperios).toHaveLength(4);
    e.imperios.forEach((imp, i) => {
      expect(imp.id).toBe(i);
      expect(imp.nombre).toBe(`Imperio ${i + 1}`);
      expect(imp.moneda).toBe(REGLAS.inicio.moneda);
      expect(imp.era).toBe(1);
      for (const b of BIENES) expect(imp.deposito[b]).toBe(REGLAS.inicio.deposito[b] ?? 0);
    });
    expect(e.ciudades).toHaveLength(4);
    e.ciudades.forEach((c, i) => {
      expect(c).toMatchObject({ id: i, imperio: i, region: mapa.inicios[i], nivel: 1, poblacion: REGLAS.inicio.poblacion, hambrientos: 0, tareas: [], edificios: [], obra: null });
      expect(c.territorio[0]).toBe(c.region);
    });
    expect(e.mercado.precio).toEqual(REGLAS.precioBase);
    expect(e.mercado.precioAnterior).toEqual(REGLAS.precioBase);
    expect(e.mercado.precio).not.toBe(REGLAS.precioBase);
    expect(e.clima.secuencia).toHaveLength(REGLAS.rondasMax);
    expect(e.clima.pronostico1).toHaveLength(REGLAS.rondasMax);
    expect(e.clima.pronostico2).toHaveLength(REGLAS.rondasMax);
  });

  it('reclama los territorios en orden de imperio y sin superposicion', () => {
    expect(e.ciudades.map((c) => c.territorio)).toEqual([[0, 1, 4], [3, 2, 7], [8, 9], [11, 10]]);
    const todas = e.ciudades.flatMap((c) => c.territorio);
    expect(new Set(todas).size).toBe(todas.length);
  });

  it('no superpone territorios aunque dos inicios sean vecinos', () => {
    const m = mapaGrilla({ filas: 1, columnas: 4, inicios: [1, 2] });
    const p = crearPartida({ semilla: 1, mapa: m, reglas: REGLAS });
    expect(p.ciudades[0]!.territorio).toEqual([1, 0]);
    expect(p.ciudades[1]!.territorio).toEqual([2, 3]);
  });

  it('sortea el clima en el orden de la especificacion', () => {
    const a = new Azar(42);
    const c = a.derivar(1);
    const climas = REGLAS.climas.map((k) => ({ valor: k.id, peso: k.peso }));
    for (let i = 0; i < REGLAS.rondasMax; i++) {
      const real = c.elegirPonderado(climas);
      expect(e.clima.secuencia[i]).toBe(real);
      const p1 = c.entero(1, 100) <= REGLAS.pronostico.aciertoPct1 ? real : c.elegirPonderado(climas.filter((o) => o.valor !== real));
      expect(e.clima.pronostico1[i]).toBe(p1);
      const p2 = c.entero(1, 100) <= REGLAS.pronostico.aciertoPct2 ? real : c.elegirPonderado(climas.filter((o) => o.valor !== real));
      expect(e.clima.pronostico2[i]).toBe(p2);
    }
    expect(e.azar).toBe(a.estado());
  });

  it('el pronostico acierta en la proporcion de las reglas (medido sobre 2000 semillas)', () => {
    let total = 0;
    let acierto1 = 0;
    let acierto2 = 0;
    for (let s = 1; s <= 2000; s++) {
      const p = crearPartida({ semilla: s, mapa, reglas: REGLAS });
      for (let i = 0; i < REGLAS.rondasMax; i++) {
        total++;
        if (p.clima.pronostico1[i] === p.clima.secuencia[i]) acierto1++;
        if (p.clima.pronostico2[i] === p.clima.secuencia[i]) acierto2++;
      }
    }
    const pct1 = (100 * acierto1) / total;
    const pct2 = (100 * acierto2) / total;
    console.log(`Pronostico: ${total} rondas; acierto a 1 ronda ${pct1.toFixed(2)}% (reglas ${REGLAS.pronostico.aciertoPct1}%), a 2 rondas ${pct2.toFixed(2)}% (reglas ${REGLAS.pronostico.aciertoPct2}%)`);
    expect(Math.abs(pct1 - REGLAS.pronostico.aciertoPct1)).toBeLessThan(1.5);
    expect(Math.abs(pct2 - REGLAS.pronostico.aciertoPct2)).toBeLessThan(1.5);
  });

  it('la misma semilla da la misma partida y otra semilla otro clima', () => {
    expect(crearPartida({ semilla: 42, mapa, reglas: REGLAS })).toEqual(e);
    expect(crearPartida({ semilla: 43, mapa, reglas: REGLAS }).clima).not.toEqual(e.clima);
  });
});
