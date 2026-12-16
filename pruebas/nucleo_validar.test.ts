import { describe, expect, it } from 'vitest';
import { resolverRonda, validarOrden, vista } from '../src/nucleo/index.ts';
import type { Orden, Tarea } from '../src/nucleo/tipos.ts';
import { partidaDos } from './ayuda/escenarios.ts';
import { ciudad, planes, region } from './ayuda/util.ts';

const codigo = (r: ReturnType<typeof validarOrden>): string | null => r?.codigo ?? null;

describe('validarOrden', () => {
  it('ciudad_inexistente y ciudad_ajena', () => {
    const e = partidaDos();
    expect(codigo(validarOrden(e, 0, { tipo: 'crecer', ciudad: 99 }))).toBe('ciudad_inexistente');
    expect(codigo(validarOrden(e, 0, { tipo: 'crecer', ciudad: -1 }))).toBe('ciudad_inexistente');
    expect(codigo(validarOrden(e, 0, { tipo: 'crecer', ciudad: 0.5 }))).toBe('ciudad_inexistente');
    expect(codigo(validarOrden(e, 0, { tipo: 'mejorar', ciudad: 1 }))).toBe('ciudad_ajena');
  });

  it('asignar: valida largo, territorio y repetidas; permite obra sin obra', () => {
    const e = partidaDos();
    const asignar = (tareas: Tarea[]): string | null =>
      codigo(validarOrden(e, 0, { tipo: 'asignar', ciudad: 0, tareas }));
    expect(asignar([region(0), region(1)])).toBeNull();
    expect(asignar([region(0), { tarea: 'obra' }])).toBeNull();
    expect(asignar([{ tarea: 'obra' }, { tarea: 'obra' }])).toBeNull();
    expect(asignar([])).toBeNull();
    expect(asignar([region(0), region(1), region(5)])).toBe('asignacion_invalida'); // poblacion 2
    expect(asignar([region(0), region(0)])).toBe('asignacion_invalida');
    expect(asignar([region(2)])).toBe('asignacion_invalida'); // fuera del territorio
  });

  it('construir: obra_en_curso, edificio_repetido, sin_espacio, faltan_bienes', () => {
    const e = partidaDos();
    expect(validarOrden(e, 0, { tipo: 'construir', ciudad: 0, edificio: 'almacen' })).toBeNull();
    ciudad(e, 0).obra = { tipo: 'mejora', hecho: 0, total: 4 };
    expect(codigo(validarOrden(e, 0, { tipo: 'construir', ciudad: 0, edificio: 'almacen' }))).toBe('obra_en_curso');
    ciudad(e, 0).obra = null;
    ciudad(e, 0).edificios = ['almacen'];
    expect(codigo(validarOrden(e, 0, { tipo: 'construir', ciudad: 0, edificio: 'almacen' }))).toBe('edificio_repetido');
    ciudad(e, 0).edificios = ['almacen', 'mercado'];
    expect(codigo(validarOrden(e, 0, { tipo: 'construir', ciudad: 0, edificio: 'mercado' }))).toBe('edificio_repetido');
    // Nivel 1 tiene 2 espacios: con dos edificios no entra otro (forzamos repetir el tipo de otro nivel).
    ciudad(e, 0).edificios = ['mercado', 'mercado'];
    expect(codigo(validarOrden(e, 0, { tipo: 'construir', ciudad: 0, edificio: 'almacen' }))).toBe('sin_espacio');
    ciudad(e, 0).edificios = [];
    e.imperios[0]!.deposito.piedra = 0;
    expect(codigo(validarOrden(e, 0, { tipo: 'construir', ciudad: 0, edificio: 'almacen' }))).toBe('faltan_bienes');
  });

  it('mejorar: obra_en_curso, mejora_no_disponible, poblacion_insuficiente, faltan_bienes', () => {
    const e = partidaDos();
    const mejorar: Orden = { tipo: 'mejorar', ciudad: 0 };
    expect(codigo(validarOrden(e, 0, mejorar))).toBe('poblacion_insuficiente'); // poblacion 2 < 3
    ciudad(e, 0).poblacion = 3;
    expect(codigo(validarOrden(e, 0, mejorar))).toBe('faltan_bienes'); // piedra 2 < 4
    e.imperios[0]!.deposito.piedra = 4;
    expect(validarOrden(e, 0, mejorar)).toBeNull();
    ciudad(e, 0).obra = { tipo: 'edificio', edificio: 'almacen', hecho: 0, total: 2 };
    expect(codigo(validarOrden(e, 0, mejorar))).toBe('obra_en_curso');
    ciudad(e, 0).obra = null;
    ciudad(e, 0).nivel = 2; // no hay mejora hacia el nivel 3 en el Hito 1
    expect(codigo(validarOrden(e, 0, mejorar))).toBe('mejora_no_disponible');
  });

  it('crecer: tope_poblacion; crecer_repetido en la resolucion', () => {
    const e = partidaDos();
    expect(validarOrden(e, 0, { tipo: 'crecer', ciudad: 0 })).toBeNull();
    ciudad(e, 0).poblacion = 3;
    expect(codigo(validarOrden(e, 0, { tipo: 'crecer', ciudad: 0 }))).toBe('tope_poblacion');
    const e2 = partidaDos();
    const { eventos } = resolverRonda(e2, planes(2, { 0: [{ tipo: 'crecer', ciudad: 0 }, { tipo: 'crecer', ciudad: 0 }] }));
    const rechazos = eventos.filter((x) => x.tipo === 'rechazo');
    expect(rechazos.map((x) => x.tipo === 'rechazo' && x.rechazo.codigo)).toEqual(['crecer_repetido']);
  });

  it('fundar: region_ocupada, region_lejana, sin_colonos, faltan_bienes, falta_moneda, por tierra y por mar', () => {
    const e = partidaDos();
    // Con 2 pobladores la capital no puede mandar colonos (poblacionMinima 3).
    expect(codigo(validarOrden(e, 0, { tipo: 'fundar', region: 2 }))).toBe('sin_colonos');
    expect(codigo(validarOrden(e, 0, { tipo: 'fundar', region: 7 }))).toBe('sin_colonos');
    ciudad(e, 0).poblacion = 3;
    expect(codigo(validarOrden(e, 0, { tipo: 'fundar', region: 1 }))).toBe('region_ocupada'); // propia
    expect(codigo(validarOrden(e, 0, { tipo: 'fundar', region: 3 }))).toBe('region_ocupada'); // rival
    expect(codigo(validarOrden(e, 0, { tipo: 'fundar', region: 8 }))).toBe('region_lejana');
    expect(codigo(validarOrden(e, 0, { tipo: 'fundar', region: 99 }))).toBe('region_lejana');
    expect(validarOrden(e, 0, { tipo: 'fundar', region: 2 })).toBeNull(); // 2 saltos
    expect(validarOrden(e, 0, { tipo: 'fundar', region: 7 })).toBeNull(); // solo por mar
    e.imperios[0]!.moneda = 120;
    expect(validarOrden(e, 0, { tipo: 'fundar', region: 2 })).toBeNull();
    expect(codigo(validarOrden(e, 0, { tipo: 'fundar', region: 7 }))).toBe('falta_moneda'); // 100 + 50 de recargo
    e.imperios[0]!.moneda = 99;
    expect(codigo(validarOrden(e, 0, { tipo: 'fundar', region: 2 }))).toBe('falta_moneda');
    e.imperios[0]!.deposito.madera = 3;
    expect(codigo(validarOrden(e, 0, { tipo: 'fundar', region: 2 }))).toBe('faltan_bienes');
    // Sin costa en el origen no hay fundacion por mar.
    const e2 = partidaDos();
    e2.mapa = structuredClone(e2.mapa);
    e2.mapa.regiones[0]!.costera = false;
    ciudad(e2, 0).poblacion = 3;
    expect(codigo(validarOrden(e2, 0, { tipo: 'fundar', region: 7 }))).toBe('region_lejana');
  });

  it('mercado: cantidad_invalida', () => {
    const e = partidaDos();
    expect(validarOrden(e, 0, { tipo: 'mercado', bien: 'grano', cantidad: 3 })).toBeNull();
    expect(validarOrden(e, 0, { tipo: 'mercado', bien: 'grano', cantidad: -3 })).toBeNull();
    expect(codigo(validarOrden(e, 0, { tipo: 'mercado', bien: 'grano', cantidad: 0 }))).toBe('cantidad_invalida');
    expect(codigo(validarOrden(e, 0, { tipo: 'mercado', bien: 'grano', cantidad: 1.5 }))).toBe('cantidad_invalida');
  });

  it('con una Vista valida igual que con el Estado, y solo para vista.yo', () => {
    const e = partidaDos();
    const ordenes: Orden[] = [
      { tipo: 'crecer', ciudad: 1 },
      { tipo: 'crecer', ciudad: 7 },
      { tipo: 'construir', ciudad: 0, edificio: 'mercado' },
      { tipo: 'fundar', region: 3 },
      { tipo: 'fundar', region: 7 },
      { tipo: 'fundar', region: 8 },
      { tipo: 'asignar', ciudad: 0, tareas: [region(9)] },
    ];
    // Con la capital de 2 (sin_colonos) y de 3 pobladores (fundaciones validas).
    for (const pob of [2, 3]) {
      ciudad(e, 0).poblacion = pob;
      const v = vista(e, 0);
      for (const o of ordenes) expect(validarOrden(v, 0, o)).toEqual(validarOrden(e, 0, o));
      for (const r of [2, 7]) expect(validarOrden(v, 0, { tipo: 'fundar', region: r })).toEqual(validarOrden(e, 0, { tipo: 'fundar', region: r }));
    }
    expect(() => validarOrden(vista(e, 0), 1, { tipo: 'crecer', ciudad: 1 })).toThrow();
  });
});
