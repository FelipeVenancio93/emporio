import { describe, expect, it } from 'vitest';
import { REGLAS } from '../src/datos/reglas.ts';
import { BIENES, BIENES_BASICOS, crearPartida, eventosPara, resolverRonda, vista } from '../src/nucleo/index.ts';
import type { BienBasico, Estado, Evento, Plan } from '../src/nucleo/tipos.ts';
import { partidaDoce, partidaDos, partidaUno } from './ayuda/escenarios.ts';
import { mapaDoce } from './ayuda/mapas.ts';
import { azarDecisor, ciudad, congelarProfundo, decisorAzar, OBRA, planes, planesVacios, region } from './ayuda/util.ts';

/** Juega una partida completa con el decisor al azar. Devuelve los estados y eventos de cada ronda. */
function jugar(semilla: number, alRonda?: (e: Estado, eventos: Evento[], planes: Plan[]) => void): { final: Estado; eventos: Evento[][] } {
  let e = crearPartida({ semilla, mapa: mapaDoce(), reglas: REGLAS });
  const todos: Evento[][] = [];
  let guarda = 0;
  while (!e.terminado) {
    if (++guarda > REGLAS.rondasMax + 1) throw new Error('la partida no termina');
    const ps = e.imperios.map((imp) => decisorAzar(vista(e, imp.id), azarDecisor(semilla, imp.id, e.ronda)));
    const r = resolverRonda(e, ps);
    alRonda?.(r.estado, r.eventos, ps);
    todos.push(r.eventos);
    e = r.estado;
  }
  return { final: e, eventos: todos };
}

describe('pureza', () => {
  it('resolverRonda no modifica el estado ni los planes congelados', () => {
    // Un estado con de todo: obras, hambre, mercado, fundacion.
    const e = partidaDos();
    ciudad(e, 0).poblacion = 3; // puede mandar colonos
    ciudad(e, 0).tareas = [region(0), OBRA, region(1)];
    ciudad(e, 1).hambrientos = 1;
    e.imperios[1]!.deposito.grano = 0;
    const ps: Plan[] = planes(2, {
      0: [
        { tipo: 'asignar', ciudad: 0, tareas: [OBRA, region(0)] },
        { tipo: 'construir', ciudad: 0, edificio: 'almacen' },
        { tipo: 'mercado', bien: 'madera', cantidad: 3 },
        { tipo: 'fundar', region: 2 },
        { tipo: 'crecer', ciudad: 0 },
      ],
      1: [{ tipo: 'mercado', bien: 'piedra', cantidad: -2 }, { tipo: 'crecer', ciudad: 1 }],
    });
    const antesE = JSON.stringify(e);
    const antesP = JSON.stringify(ps);
    congelarProfundo(e);
    congelarProfundo(ps);
    const r = resolverRonda(e, ps);
    expect(JSON.stringify(e)).toBe(antesE);
    expect(JSON.stringify(ps)).toBe(antesP);
    expect(r.estado).not.toBe(e);
    expect(r.estado.imperios).not.toBe(e.imperios);
    expect(r.estado.ciudades[0]).not.toBe(e.ciudades[0]);
    expect(r.estado.mercado).not.toBe(e.mercado);
    // Los eventos de rechazo no comparten la orden del plan.
    for (const ev of r.eventos) if (ev.tipo === 'rechazo') expect(ps.some((p) => p.ordenes.includes(ev.orden))).toBe(false);
    // Y una partida entera con entradas congeladas tampoco tira.
    let s = congelarProfundo(partidaDoce(5));
    while (!s.terminado) {
      const pl = congelarProfundo(s.imperios.map((i) => decisorAzar(vista(s, i.id), azarDecisor(5, i.id, s.ronda))));
      s = congelarProfundo(resolverRonda(s, pl).estado);
    }
  });
});

describe('determinismo', () => {
  it('la misma semilla y los mismos planes dan el mismo estado y los mismos eventos', () => {
    for (const semilla of [1, 7, 12345]) {
      const a = jugar(semilla);
      const b = jugar(semilla);
      expect(JSON.stringify(b.final)).toBe(JSON.stringify(a.final));
      expect(JSON.stringify(b.eventos)).toBe(JSON.stringify(a.eventos));
    }
    expect(JSON.stringify(jugar(1).final)).not.toBe(JSON.stringify(jugar(2).final));
  });
});

describe('vista y eventosPara', () => {
  it('la vista no muestra la secuencia del clima ni el deposito ni las tareas de los rivales', () => {
    const { final } = jugar(3);
    const e = structuredClone(final);
    e.terminado = false;
    e.ronda = 5;
    const v = vista(e, 0);
    const json = JSON.stringify(v);
    expect(json).not.toContain('secuencia');
    expect(json).not.toContain('pronostico1');
    for (const r of v.rivales) expect(Object.keys(r).sort()).toEqual(['era', 'id', 'moneda', 'nombre', 'prestigio']);
    for (const c of v.ciudadesRivales) expect(Object.keys(c).sort()).toEqual(['edificios', 'id', 'imperio', 'nivel', 'poblacion', 'region', 'territorio']);
    expect(v.rivales.map((r) => r.id)).toEqual([1, 2, 3]);
    expect(v.ciudades.every((c) => c.imperio === 0)).toBe(true);
    expect(v.ciudadesRivales.every((c) => c.imperio !== 0)).toBe(true);
    expect(Object.keys(v).sort()).toEqual(
      ['ciudades', 'ciudadesRivales', 'climaActual', 'ganador', 'imperio', 'mapa', 'mercado', 'miPrestigio', 'pronostico', 'reglas', 'rivales', 'ronda', 'terminado', 'yo'].sort(),
    );
    expect(Object.keys(v.imperio).sort()).toEqual(['deposito', 'era', 'id', 'moneda', 'nombre']);
    expect(v.climaActual).toBe(e.clima.secuencia[4]);
    expect(v.pronostico).toEqual([e.clima.pronostico1[5], e.clima.pronostico2[6]]);
    expect(v.reglas).toEqual(e.reglas);
    expect(v.mapa).toEqual(e.mapa);
  });

  it('la vista no comparte referencias con el estado', () => {
    const e = partidaDos();
    ciudad(e, 0).tareas = [region(0)];
    const antes = JSON.stringify(e);
    const v = vista(e, 0);
    v.imperio.deposito.grano = 999;
    v.ciudades[0]!.tareas.push(region(1));
    v.ciudades[0]!.territorio.push(99);
    v.ciudadesRivales[0]!.edificios.push('almacen');
    v.mercado.precio.grano = 1;
    v.reglas.precioBase.grano = 1;
    v.reglas.mercado.cupoMax = 1;
    v.reglas.climas[0]!.efecto.grano = 9;
    v.mapa.regiones[0]!.vecinos.push(9);
    v.mapa.regiones[0]!.centro.x = -1;
    v.mapa.inicios.push(3);
    expect(JSON.stringify(e)).toBe(antes);
  });

  it('el pronostico es null cuando se pasa del final', () => {
    const e = partidaDos();
    e.ronda = REGLAS.rondasMax - 1;
    expect(vista(e, 0).pronostico).toEqual([e.clima.pronostico1[REGLAS.rondasMax - 1], null]);
    e.ronda = REGLAS.rondasMax;
    expect(vista(e, 0).pronostico).toEqual([null, null]);
  });

  it('eventosPara deja los publicos y solo los propios de los privados', () => {
    const eventos: Evento[] = [
      { tipo: 'clima', clima: 'calma' },
      { tipo: 'rechazo', imperio: 1, orden: { tipo: 'crecer', ciudad: 0 }, rechazo: { codigo: 'ciudad_ajena', motivo: 'x' } },
      { tipo: 'rechazo', imperio: 0, orden: { tipo: 'crecer', ciudad: 1 }, rechazo: { codigo: 'ciudad_ajena', motivo: 'x' } },
      { tipo: 'produccion', imperio: 1, bien: 'grano', cantidad: 2 },
      { tipo: 'mercado', imperio: 1, bien: 'grano', cantidad: 2, moneda: -60 },
      { tipo: 'precio', bien: 'grano', antes: 30, despues: 32 },
      { tipo: 'obraIniciada', imperio: 1, ciudad: 1, obra: { tipo: 'mejora', hecho: 0, total: 4 } },
      { tipo: 'obraTerminada', imperio: 1, ciudad: 1, obra: { tipo: 'mejora', hecho: 4, total: 4 } },
      { tipo: 'fundacion', imperio: 1, ciudad: 2, region: 2, origen: 1 },
      { tipo: 'consumo', imperio: 1, grano: 2 },
      { tipo: 'consumo', imperio: 0, grano: 2 },
      { tipo: 'hambre', imperio: 1, ciudad: 1, pobladores: 1 },
      { tipo: 'crecimiento', imperio: 1, ciudad: 1 },
      { tipo: 'desperdicio', imperio: 1, bien: 'grano', cantidad: 1 },
      { tipo: 'fin', ganador: 1 },
    ];
    const vistos = eventosPara(eventos, 0);
    expect(vistos.map((e) => e.tipo)).toEqual(['clima', 'rechazo', 'precio', 'obraTerminada', 'fundacion', 'consumo', 'crecimiento', 'fin']);
    expect(vistos.filter((e) => 'imperio' in e && e.imperio !== 0).map((e) => e.tipo)).toEqual(['obraTerminada', 'fundacion', 'crecimiento']);
    expect(eventosPara(eventos, 1)).toHaveLength(eventos.length - 2);
    expect(vistos[0]).not.toBe(eventos[0]);
  });
});

describe('anti-exploit del mercado', () => {
  /** Imperio solo, con cupo maximo, mucho deposito y mucha moneda; precios base. */
  function preparado(bien: BienBasico, existencias: number): Estado {
    const e = partidaUno();
    e.imperios[0]!.moneda = 10000;
    e.imperios[0]!.deposito[bien] = existencias;
    if (bien !== 'grano') e.imperios[0]!.deposito.grano = 8;
    // 2 almacenes (tope 16) y 3 mercados (cupo 10): imposible por reglas, pero aisla el mercado.
    ciudad(e, 0).edificios = ['almacen', 'almacen', 'mercado', 'mercado', 'mercado'];
    return e;
  }
  const filas: string[] = [];

  it('comprar n y vender las n en la ronda siguiente siempre pierde plata', () => {
    for (const bien of BIENES_BASICOS) {
      for (let n = 1; n <= REGLAS.mercado.cupoMax; n++) {
        const e = preparado(bien, bien === 'grano' ? 2 : 0);
        const r1 = resolverRonda(e, [{ ordenes: [{ tipo: 'mercado', bien, cantidad: n }] }]);
        const compra = r1.eventos.find((x) => x.tipo === 'mercado');
        expect(compra).toMatchObject({ cantidad: n });
        const r2 = resolverRonda(r1.estado, [{ ordenes: [{ tipo: 'mercado', bien, cantidad: -n }] }]);
        const venta = r2.eventos.find((x) => x.tipo === 'mercado');
        expect(venta).toMatchObject({ cantidad: -n });
        const final = r2.estado.imperios[0]!.moneda;
        filas.push(`${bien} n=${n}: pago ${compra?.tipo === 'mercado' ? -compra.moneda : 0}, cobro ${venta?.tipo === 'mercado' ? venta.moneda : 0}, resultado ${final - 10000}`);
        expect(final).toBeLessThan(10000);
      }
    }
    console.log('Comprar y revender:\n' + filas.join('\n'));
  });

  it('vender n y recomprar las n en la ronda siguiente siempre pierde plata', () => {
    const filas2: string[] = [];
    for (const bien of BIENES_BASICOS) {
      for (let n = 1; n <= REGLAS.mercado.cupoMax; n++) {
        const e = preparado(bien, n + (bien === 'grano' ? 2 : 0));
        const r1 = resolverRonda(e, [{ ordenes: [{ tipo: 'mercado', bien, cantidad: -n }] }]);
        const r2 = resolverRonda(r1.estado, [{ ordenes: [{ tipo: 'mercado', bien, cantidad: n }] }]);
        const venta = r1.eventos.find((x) => x.tipo === 'mercado');
        const compra = r2.eventos.find((x) => x.tipo === 'mercado');
        expect(venta).toMatchObject({ cantidad: -n });
        expect(compra).toMatchObject({ cantidad: n });
        const final = r2.estado.imperios[0]!.moneda;
        filas2.push(`${bien} n=${n}: resultado ${final - 10000}`);
        expect(final).toBeLessThan(10000);
      }
    }
    console.log('Vender y recomprar:\n' + filas2.join('\n'));
  });
});

describe('robustez: 200 partidas con planes al azar', () => {
  it('mantiene las invariantes en todas las rondas y todas las partidas terminan', () => {
    const R = REGLAS;
    const piso = (b: (typeof BIENES)[number]): number => Math.ceil((R.precioBase[b] * R.mercado.pisoPct) / 100);
    const techo = (b: (typeof BIENES)[number]): number => Math.floor((R.precioBase[b] * R.mercado.techoPct) / 100);
    const cuenta = { rondas: 0, rechazos: 0, fundaciones: 0, obras: 0, crecimientos: 0, hambre: 0, mercado: 0, ganadores: [0, 0, 0, 0] };
    for (let semilla = 1; semilla <= 200; semilla++) {
      const { final } = jugar(semilla, (e, eventos) => {
        cuenta.rondas++;
        for (const ev of eventos) {
          if (ev.tipo === 'rechazo') cuenta.rechazos++;
          if (ev.tipo === 'fundacion') cuenta.fundaciones++;
          if (ev.tipo === 'obraTerminada') cuenta.obras++;
          if (ev.tipo === 'crecimiento') cuenta.crecimientos++;
          if (ev.tipo === 'hambre') cuenta.hambre++;
          if (ev.tipo === 'mercado') cuenta.mercado++;
        }
        e.imperios.forEach((imp, i) => {
          expect(imp.id).toBe(i);
          expect(Number.isInteger(imp.moneda) && imp.moneda >= 0).toBe(true);
          for (const b of BIENES) expect(Number.isInteger(imp.deposito[b]) && imp.deposito[b] >= 0).toBe(true);
        });
        for (const b of BIENES) {
          const p = e.mercado.precio[b];
          expect(Number.isInteger(p)).toBe(true);
          expect(p).toBeGreaterThanOrEqual(piso(b));
          expect(p).toBeLessThanOrEqual(techo(b));
        }
        const territorios: number[] = [];
        e.ciudades.forEach((c, i) => {
          expect(c.id).toBe(i);
          expect(c.tareas.length).toBeLessThanOrEqual(c.poblacion);
          expect(c.poblacion).toBeLessThanOrEqual(R.topePoblacion[c.nivel]);
          expect(c.hambrientos).toBeGreaterThanOrEqual(0);
          expect(c.hambrientos).toBeLessThanOrEqual(c.poblacion);
          const regs = c.tareas.flatMap((t) => (t.tarea === 'region' ? [t.region] : []));
          expect(new Set(regs).size).toBe(regs.length);
          for (const r of regs) expect(c.territorio).toContain(r);
          expect(c.territorio).toContain(c.region);
          territorios.push(...c.territorio);
        });
        expect(new Set(territorios).size).toBe(territorios.length);
      });
      expect(final.terminado).toBe(true);
      expect(final.ganador).not.toBeNull();
      cuenta.ganadores[final.ganador!]!++;
    }
    console.log('Robustez:', JSON.stringify(cuenta));
    expect(cuenta.rondas).toBeGreaterThanOrEqual(200);
    expect(cuenta.fundaciones).toBeGreaterThan(0);
    expect(cuenta.obras).toBeGreaterThan(0);
    expect(cuenta.crecimientos).toBeGreaterThan(0);
    expect(cuenta.mercado).toBeGreaterThan(0);
  });

  it('con planes vacios la partida termina en la ronda maxima', () => {
    let e = partidaDoce(9);
    while (!e.terminado) e = resolverRonda(e, planesVacios(4)).estado;
    expect(e.ronda).toBe(REGLAS.rondasMax);
  });
});
