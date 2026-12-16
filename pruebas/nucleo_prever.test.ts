import { describe, expect, it } from 'vitest';
import { REGLAS } from '../src/datos/reglas.ts';
import { iaBasica } from '../src/ia/basica.ts';
import {
  costoCrecer,
  crearPartida,
  cupoMercado,
  eventosPara,
  opcionesFundar,
  prever,
  resolverRonda,
  rindeRegion,
  validarOrden,
  vista,
} from '../src/nucleo/index.ts';
import type { Decisor, Estado, Evento, Orden, Plan } from '../src/nucleo/tipos.ts';
import { partidaDos } from './ayuda/escenarios.ts';
import { mapaDoce } from './ayuda/mapas.ts';
import { azarDecisor, ciudad, congelarProfundo, decisorAzar, OBRA, region } from './ayuda/util.ts';

/** Mis eventos tal como los devuelve prever: los de eventosPara con mi imperio, sin clima/precio/fin. */
function misEventos(eventos: readonly Evento[], yo: number): Evento[] {
  return eventosPara(eventos, yo).filter((e) => e.tipo !== 'clima' && e.tipo !== 'precio' && e.tipo !== 'fin' && 'imperio' in e && e.imperio === yo);
}

/**
 * Recorre partidas en mapaDoce. En cada ronda y para cada imperio i, llama a `revisar`
 * con el estado, i, el plan de i y los planes de todos.
 */
function recorrer(
  semillas: number,
  decisor: Decisor,
  revisar: (e: Estado, i: number, plan: Plan, todos: Plan[]) => void,
): void {
  for (let s = 1; s <= semillas; s++) {
    let e = crearPartida({ semilla: s, mapa: mapaDoce(), reglas: REGLAS });
    while (!e.terminado) {
      const ps = e.imperios.map((imp) => decisor(vista(e, imp.id), azarDecisor(s, imp.id, e.ronda)));
      for (const imp of e.imperios) revisar(e, imp.id, ps[imp.id]!, ps);
      e = resolverRonda(e, ps).estado;
    }
  }
}

describe('prever coincide con resolverRonda cuando los rivales no hacen nada', () => {
  const comparar = (e: Estado, i: number, plan: Plan): void => {
    const p = prever(vista(e, i), plan);
    const solos = e.imperios.map((imp) => (imp.id === i ? plan : { ordenes: [] }));
    const real = resolverRonda(e, solos);
    expect(p.imperio).toEqual(real.estado.imperios[i]);
    expect(p.ciudades).toEqual(real.estado.ciudades.filter((c) => c.imperio === i));
    expect(p.eventos).toEqual(misEventos(real.eventos, i));
    expect(p.rechazos).toHaveLength(plan.ordenes.length);
    expect(p.cupoTotal).toBe(cupoMercado(e, i));
    // Cada rechazo con evento aparece marcado en rechazos (mismos codigos, al menos).
    const conEvento = real.eventos.filter((x) => x.tipo === 'rechazo' && x.imperio === i).map((x) => (x.tipo === 'rechazo' ? x.rechazo.codigo : ''));
    const marcados = p.rechazos.flatMap((r) => (r === null ? [] : [r.codigo]));
    for (const c of new Set(conEvento)) expect(marcados.filter((m) => m === c).length).toBeGreaterThanOrEqual(conEvento.filter((x) => x === c).length);
  };

  it('con planes al azar (incluye ordenes invalidas), 40 partidas', () => {
    let n = 0;
    recorrer(40, decisorAzar, (e, i, plan) => {
      comparar(e, i, plan);
      n++;
    });
    expect(n).toBeGreaterThan(3000);
  });

  it('con los planes de la IA basica, 40 partidas', () => {
    let n = 0;
    let conOrdenes = 0;
    recorrer(40, iaBasica, (e, i, plan) => {
      comparar(e, i, plan);
      n++;
      if (plan.ordenes.some((o) => o.tipo !== 'asignar')) conOrdenes++;
    });
    expect(conOrdenes).toBeGreaterThan(n / 4);
  });

  it('con rivales activos la produccion coincide siempre, y el consumo cuando mi mercado y mis fundaciones coinciden', () => {
    let total = 0;
    let consumoComparable = 0;
    recorrer(30, iaBasica, (e, i, plan, todos) => {
      const p = prever(vista(e, i), plan);
      const real = misEventos(resolverRonda(e, todos).eventos, i);
      const de = (ev: Evento[], t: Evento['tipo']): Evento[] => ev.filter((x) => x.tipo === t);
      expect(de(p.eventos, 'produccion')).toEqual(de(real, 'produccion'));
      total++;
      // El precio puede cambiar por los rivales: alcanza con que se opere lo mismo (bien y cantidad).
      const operado = (ev: Evento[]): string => JSON.stringify(de(ev, 'mercado').map((x) => (x.tipo === 'mercado' ? [x.bien, x.cantidad] : [])));
      if (operado(p.eventos) === operado(real) && JSON.stringify(de(p.eventos, 'fundacion')) === JSON.stringify(de(real, 'fundacion'))) {
        consumoComparable++;
        expect(de(p.eventos, 'consumo')).toEqual(de(real, 'consumo'));
      }
    });
    console.log(`Rivales activos: ${total} previsiones; mercado y fundaciones iguales (consumo comparable) en ${consumoComparable}`);
    expect(consumoComparable).toBeGreaterThan(total / 2);
  });
});

describe('prever: rechazos', () => {
  const codigos = (e: Estado, ordenes: Orden[]): (string | null)[] => prever(vista(e, 0), { ordenes }).rechazos.map((r) => r?.codigo ?? null);

  it('marca las rechazadas con evento y deja null las que se cumplen', () => {
    const e = partidaDos();
    expect(codigos(e, [
      { tipo: 'asignar', ciudad: 0, tareas: [region(0)] },
      { tipo: 'asignar', ciudad: 1, tareas: [] },
      { tipo: 'construir', ciudad: 0, edificio: 'almacen' },
      { tipo: 'construir', ciudad: 0, edificio: 'mercado' },
      { tipo: 'fundar', region: 2 },
      { tipo: 'mercado', bien: 'grano', cantidad: 0 },
      { tipo: 'crecer', ciudad: 7 },
    ])).toEqual([null, 'ciudad_ajena', null, 'obra_en_curso', 'sin_colonos', 'cantidad_invalida', 'ciudad_inexistente']);
  });

  it('marca las que el nucleo descarta sin evento', () => {
    const e = partidaDos(); // cupo 4, moneda 200, piedra 2
    const p = prever(vista(e, 0), {
      ordenes: [
        { tipo: 'mercado', bien: 'piedra', cantidad: -2 },
        { tipo: 'mercado', bien: 'piedra', cantidad: -1 }, // sin existencias
        { tipo: 'mercado', bien: 'madera', cantidad: 5 }, // recortada en parte (cupo): se cumple
        { tipo: 'mercado', bien: 'cobre', cantidad: 1 }, // sin cupo
      ],
    });
    expect(p.rechazos.map((r) => r?.codigo ?? null)).toEqual([null, 'faltan_bienes', null, 'sin_cupo']);
    expect(p.cupoUsado).toBe(4);
    expect(p.cupoTotal).toBe(4);
    expect(p.eventos.filter((x) => x.tipo === 'mercado').map((x) => (x.tipo === 'mercado' ? x.cantidad : 0))).toEqual([-2, 2]);

    const pobre = partidaDos();
    pobre.imperios[0]!.moneda = 20;
    expect(codigos(pobre, [{ tipo: 'mercado', bien: 'madera', cantidad: 2 }])).toEqual(['falta_moneda']);
    pobre.imperios[0]!.moneda = 30; // presupuesto tentativo alcanza para 1, a precio de ejecucion (31) no
    expect(codigos(pobre, [{ tipo: 'mercado', bien: 'madera', cantidad: 1 }])).toEqual(['falta_moneda']);

    const sinGrano = partidaDos();
    sinGrano.imperios[0]!.deposito.grano = 5; // 5 − 2 que comen = 3 < 4
    expect(codigos(sinGrano, [{ tipo: 'crecer', ciudad: 0 }])).toEqual(['faltan_bienes']);
    sinGrano.imperios[0]!.deposito.grano = 1; // hambre
    expect(codigos(sinGrano, [{ tipo: 'crecer', ciudad: 0 }])).toEqual(['faltan_bienes']);
    sinGrano.imperios[0]!.deposito.grano = 6;
    expect(codigos(sinGrano, [{ tipo: 'crecer', ciudad: 0 }, { tipo: 'crecer', ciudad: 0 }])).toEqual([null, 'crecer_repetido']);
  });

  it('con la partida terminada devuelve lo mismo, sin eventos', () => {
    const e = partidaDos();
    ciudad(e, 0).tareas = [region(0)];
    e.terminado = true;
    e.ganador = 1;
    const v = vista(e, 0);
    const p = prever(v, { ordenes: [{ tipo: 'crecer', ciudad: 0 }] });
    expect(p.imperio).toEqual(v.imperio);
    expect(p.ciudades).toEqual(v.ciudades);
    expect(p.eventos).toEqual([]);
    expect(p.rechazos).toEqual([null]);
    expect(p.cupoUsado).toBe(0);
  });
});

describe('prever: pureza y determinismo', () => {
  it('no modifica la vista ni el plan congelados y no comparte objetos con ellos', () => {
    const e = partidaDos();
    ciudad(e, 0).poblacion = 3;
    ciudad(e, 0).tareas = [region(0), OBRA];
    const v = congelarProfundo(vista(e, 0));
    const plan = congelarProfundo<Plan>({
      ordenes: [
        { tipo: 'asignar', ciudad: 0, tareas: [OBRA, region(0), region(1)] },
        { tipo: 'construir', ciudad: 0, edificio: 'almacen' },
        { tipo: 'mercado', bien: 'madera', cantidad: 3 },
        { tipo: 'fundar', region: 2 },
        { tipo: 'crecer', ciudad: 0 },
      ],
    });
    const antesV = JSON.stringify(v);
    const antesP = JSON.stringify(plan);
    const p1 = prever(v, plan);
    const p2 = prever(v, plan);
    expect(JSON.stringify(v)).toBe(antesV);
    expect(JSON.stringify(plan)).toBe(antesP);
    expect(p2).toEqual(p1);
    expect(p1.eventos.some((x) => x.tipo === 'fundacion')).toBe(true);
    // Lo devuelto es nuevo y modificable.
    p1.imperio.deposito.grano = 999;
    p1.ciudades[0]!.tareas.push(OBRA);
    expect(JSON.stringify(v)).toBe(antesV);
    expect(prever(v, plan)).toEqual(p2);
  });
});

describe('opcionesFundar', () => {
  it('lista solo regiones libres y al alcance; las validas pasan validarOrden; el territorio coincide', () => {
    let opciones = 0;
    let validas = 0;
    recorrer(20, iaBasica, (e, i) => {
      if (e.ronda % 3 !== 0) return;
      const v = vista(e, i);
      const ops = opcionesFundar(v);
      expect(ops.map((o) => o.region)).toEqual([...ops.map((o) => o.region)].sort((a, b) => a - b));
      for (const r of e.mapa.regiones) {
        const codigo = validarOrden(e, i, { tipo: 'fundar', region: r.id })?.codigo ?? null;
        const op = ops.find((o) => o.region === r.id);
        if (codigo === 'region_ocupada' || codigo === 'region_lejana') {
          expect(op).toBeUndefined();
          continue;
        }
        expect(op).toBeDefined();
        expect(op!.rechazo?.codigo ?? null).toBe(codigo);
        opciones++;
        if (op!.rechazo !== null) continue;
        validas++;
        expect(validarOrden(v, i, { tipo: 'fundar', region: r.id })).toBeNull();
        const ps = e.imperios.map((imp) => (imp.id === i ? { ordenes: [{ tipo: 'fundar' as const, region: r.id }] } : { ordenes: [] }));
        const res = resolverRonda(e, ps);
        const f = res.eventos.find((x) => x.tipo === 'fundacion');
        expect(f).toBeDefined();
        if (f?.tipo !== 'fundacion') continue;
        expect(f.origen).toBe(op!.origen);
        expect(res.estado.ciudades[f.ciudad]!.territorio).toEqual(op!.territorio);
        expect(e.imperios[i]!.moneda - res.estado.imperios[i]!.moneda).toBe(op!.moneda + mercadoNeto(res.eventos, i));
      }
    });
    console.log(`opcionesFundar: ${opciones} opciones revisadas, ${validas} fundadas de verdad`);
    expect(validas).toBeGreaterThan(0);
  });

  it('sin origen con poblacion: origen null y sin_colonos; el recargo por mar segun el origen', () => {
    const e = partidaDos(); // capital de 2
    const ops = opcionesFundar(vista(e, 0));
    expect(ops.map((o) => [o.region, o.origen, o.porMar, o.moneda, o.rechazo?.codigo])).toEqual([
      [2, null, false, 100, 'sin_colonos'],
      [6, null, false, 100, 'sin_colonos'],
      [7, null, true, 150, 'sin_colonos'],
    ]);
    ciudad(e, 0).poblacion = 3;
    const ops3 = opcionesFundar(vista(e, 0));
    expect(ops3.find((o) => o.region === 7)).toEqual({ region: 7, origen: 0, porMar: true, moneda: 150, territorio: [7, 2, 6, 8], rechazo: null });
    expect(ops3.find((o) => o.region === 2)!.territorio).toEqual([2, 7]);
  });
});

/** Moneda que el imperio gasto neta en el mercado en esa ronda (positivo = gasto). */
function mercadoNeto(eventos: Evento[], i: number): number {
  return -eventos.reduce((s, x) => s + (x.tipo === 'mercado' && x.imperio === i ? x.moneda : 0), 0);
}

describe('rindeRegion y costoCrecer', () => {
  it('rindeRegion coincide con los eventos de produccion, en todos los climas', () => {
    for (const clima of REGLAS.climas) {
      const e = partidaDos();
      e.clima.secuencia[0] = clima.id;
      for (const r of [0, 1, 5]) {
        ciudad(e, 0).tareas = [region(r)];
        const prod = resolverRonda(e, [{ ordenes: [] }, { ordenes: [] }]).eventos.find((x) => x.tipo === 'produccion' && x.imperio === 0);
        const esperado = rindeRegion(e, r);
        expect(prod?.tipo === 'produccion' ? prod.cantidad : 0).toBe(esperado);
        expect(rindeRegion(vista(e, 0), r)).toBe(esperado);
      }
    }
  });

  it('rindeRegion coincide con la produccion en partidas de la IA', () => {
    let revisadas = 0;
    recorrer(10, iaBasica, (e, i) => {
      if (i !== 0) return;
      const v = vista(e, 0);
      const r = resolverRonda(e, e.imperios.map(() => ({ ordenes: [] })));
      const esperado: Record<string, number> = {};
      for (const c of e.ciudades.filter((x) => x.imperio === 0)) {
        for (const t of c.tareas.slice(0, c.poblacion - c.hambrientos)) {
          if (t.tarea !== 'region') continue;
          const b = e.mapa.regiones[t.region]!.bien;
          esperado[b] = (esperado[b] ?? 0) + rindeRegion(v, t.region);
        }
      }
      const real: Record<string, number> = {};
      for (const x of r.eventos) if (x.tipo === 'produccion' && x.imperio === 0) real[x.bien] = x.cantidad;
      for (const k of Object.keys(esperado)) if (esperado[k] === 0) delete esperado[k];
      expect(real).toEqual(esperado);
      revisadas++;
    });
    expect(revisadas).toBeGreaterThan(100);
  });

  it('costoCrecer es factor × poblacion, con Estado y con Vista (tambien ciudades rivales)', () => {
    const e = partidaDos();
    ciudad(e, 1).poblacion = 3;
    expect(costoCrecer(e, 0)).toBe(REGLAS.factorGranoCrecer * 2);
    expect(costoCrecer(vista(e, 0), 0)).toBe(REGLAS.factorGranoCrecer * 2);
    expect(costoCrecer(vista(e, 0), 1)).toBe(REGLAS.factorGranoCrecer * 3);
    expect(() => costoCrecer(e, 9)).toThrow();
  });
});
