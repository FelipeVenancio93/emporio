import { describe, expect, it } from 'vitest';
import { REGLAS } from '../src/datos/reglas.ts';
import { crearPartida, precioEjecucion, resolverRonda, validarOrden, vista } from '../src/nucleo/index.ts';
import { mapaGrilla } from './ayuda/mapas.ts';
import { fijarClima } from './ayuda/escenarios.ts';
import { editable } from './ayuda/util.ts';
import type { Estado, Evento, Orden } from '../src/nucleo/tipos.ts';
import { partidaDos } from './ayuda/escenarios.ts';
import { ciudad, OBRA, planes, planesVacios, region } from './ayuda/util.ts';

type Tipo = Evento['tipo'];
function deTipo<T extends Tipo>(eventos: Evento[], tipo: T): Extract<Evento, { tipo: T }>[] {
  return eventos.filter((e): e is Extract<Evento, { tipo: T }> => e.tipo === tipo);
}
const rechazos = (ev: Evento[]): string[] => deTipo(ev, 'rechazo').map((r) => r.rechazo.codigo);
const correr = (e: Estado, ordenes0: Orden[], ordenes1: Orden[] = []) => resolverRonda(e, planes(2, { 0: ordenes0, 1: ordenes1 }));

describe('resolverRonda: generales', () => {
  it('lanza si la partida termino o si faltan planes', () => {
    const e = partidaDos();
    expect(() => resolverRonda(e, planesVacios(1))).toThrow();
    e.terminado = true;
    expect(() => resolverRonda(e, planesVacios(2))).toThrow();
  });

  it('paso 0: evento de clima con el de la ronda en curso', () => {
    const e = partidaDos();
    e.clima.secuencia[0] = 'sequia';
    expect(resolverRonda(e, planesVacios(2)).eventos[0]).toEqual({ tipo: 'clima', clima: 'sequia' });
  });

  it('paso 1: la asignacion valida reemplaza las tareas; la invalida se rechaza y no cambia nada', () => {
    const e = partidaDos();
    const r = correr(e, [
      { tipo: 'asignar', ciudad: 0, tareas: [region(0), region(1)] },
      { tipo: 'asignar', ciudad: 0, tareas: [region(2)] },
      { tipo: 'asignar', ciudad: 1, tareas: [] },
    ]);
    expect(r.estado.ciudades[0]!.tareas).toEqual([region(0), region(1)]);
    expect(rechazos(r.eventos)).toEqual(['asignacion_invalida', 'ciudad_ajena']);
  });
});

describe('paso 2: produccion', () => {
  it('rinde calidad × factor + clima, al deposito del imperio', () => {
    const e = partidaDos();
    ciudad(e, 0).tareas = [region(0), region(1)];
    const r = resolverRonda(e, planesVacios(2));
    expect(deTipo(r.eventos, 'produccion')).toEqual([
      { tipo: 'produccion', imperio: 0, bien: 'grano', cantidad: 4 },
      { tipo: 'produccion', imperio: 0, bien: 'madera', cantidad: 1 },
    ]);
    // grano 6 + 4 − 2 que comen = 8; madera 4 + 1.
    expect(r.estado.imperios[0]!.deposito.grano).toBe(8);
    expect(r.estado.imperios[0]!.deposito.madera).toBe(5);
  });

  it('el clima suma o resta y el rinde no baja de 0 (sin evento si da 0)', () => {
    const e = partidaDos();
    e.clima.secuencia[0] = 'sequia';
    ciudad(e, 0).tareas = [region(0)];
    expect(deTipo(resolverRonda(e, planesVacios(2)).eventos, 'produccion')[0]!.cantidad).toBe(3);
    const e2 = partidaDos();
    e2.clima.secuencia[0] = 'plaga';
    ciudad(e2, 0).tareas = [region(5)]; // lino calidad 1, plaga −1
    expect(deTipo(resolverRonda(e2, planesVacios(2)).eventos, 'produccion')).toEqual([]);
  });

  it('con hambrientos, los ociosos absorben el hambre primero', () => {
    const e = partidaDos();
    ciudad(e, 0).poblacion = 3;
    ciudad(e, 0).hambrientos = 1;
    ciudad(e, 0).tareas = [region(0), region(1)]; // 1 ocioso
    const prod = deTipo(resolverRonda(e, planesVacios(2)).eventos, 'produccion');
    expect(prod.map((p) => p.bien)).toEqual(['grano', 'madera']);
  });

  it('con mas hambrientos que ociosos, se cae lo ultimo de la lista', () => {
    const e = partidaDos();
    ciudad(e, 0).poblacion = 3;
    ciudad(e, 0).hambrientos = 2;
    ciudad(e, 0).tareas = [region(1), region(0), region(5)];
    const prod = deTipo(resolverRonda(e, planesVacios(2)).eventos, 'produccion');
    expect(prod).toEqual([{ tipo: 'produccion', imperio: 0, bien: 'madera', cantidad: 1 }]);
  });
});

describe('paso 3: mercado', () => {
  it('compra: precio de ejecucion con la mitad del impacto y precio nuevo con reversion', () => {
    const e = partidaDos();
    const r = correr(e, [{ tipo: 'mercado', bien: 'madera', cantidad: 2 }]);
    // ejec = redondear(30 × (2000 + 40·2), 2000) = 31,2 → 31
    expect(precioEjecucion(e, 'madera', 2)).toBe(31);
    expect(deTipo(r.eventos, 'mercado')).toEqual([{ tipo: 'mercado', imperio: 0, bien: 'madera', cantidad: 2, moneda: -62 }]);
    expect(r.estado.imperios[0]!.moneda).toBe(138);
    expect(r.estado.imperios[0]!.deposito.madera).toBe(6);
    // nuevo = redondear(30·1080·90 + 30·1000·10, 100000) = 32,16 → 32
    expect(r.estado.mercado.precio.madera).toBe(32);
    expect(r.estado.mercado.precioAnterior.madera).toBe(30);
    expect(deTipo(r.eventos, 'precio')).toEqual([{ tipo: 'precio', bien: 'madera', antes: 30, despues: 32 }]);
  });

  it('venta: cobra con el diferencial sobre la ejecucion', () => {
    const e = partidaDos();
    const r = correr(e, [{ tipo: 'mercado', bien: 'piedra', cantidad: -2 }]);
    // ejec = redondear(40 × 1920, 2000) = 38,4 → 38; cobra floor(2·38·90/100) = 68
    expect(deTipo(r.eventos, 'mercado')).toEqual([{ tipo: 'mercado', imperio: 0, bien: 'piedra', cantidad: -2, moneda: 68 }]);
    expect(r.estado.imperios[0]!.moneda).toBe(268);
    expect(r.estado.imperios[0]!.deposito.piedra).toBe(0);
    // nuevo = redondear(40·920·90 + 40·1000·10, 100000) = 37,12 → 37
    expect(r.estado.mercado.precio.piedra).toBe(37);
  });

  it('recorta por cupo (compras + ventas, todos los bienes)', () => {
    const e = partidaDos();
    const r = correr(e, [
      { tipo: 'mercado', bien: 'piedra', cantidad: -1 },
      { tipo: 'mercado', bien: 'madera', cantidad: 10 },
      { tipo: 'mercado', bien: 'grano', cantidad: 5 },
    ]);
    expect(deTipo(r.eventos, 'mercado').map((m) => [m.bien, m.cantidad])).toEqual([['piedra', -1], ['madera', 3]]);
  });

  it('con mercados el cupo sube, hasta cupoMax', () => {
    const e = partidaDos();
    e.imperios[0]!.moneda = 10000;
    ciudad(e, 0).edificios = ['mercado'];
    expect(deTipo(correr(e, [{ tipo: 'mercado', bien: 'madera', cantidad: 20 }]).eventos, 'mercado')[0]!.cantidad).toBe(6);
    ciudad(e, 0).edificios = ['mercado', 'mercado', 'mercado', 'mercado'];
    expect(deTipo(correr(e, [{ tipo: 'mercado', bien: 'madera', cantidad: 20 }]).eventos, 'mercado')[0]!.cantidad).toBe(REGLAS.mercado.cupoMax);
  });

  it('recorta ventas por existencias, descontando lo ya comprometido en el plan', () => {
    const e = partidaDos(); // piedra 2
    const r = correr(e, [
      { tipo: 'mercado', bien: 'piedra', cantidad: -1 },
      { tipo: 'mercado', bien: 'piedra', cantidad: -3 },
      { tipo: 'mercado', bien: 'piedra', cantidad: -1 },
    ]);
    expect(deTipo(r.eventos, 'mercado').map((m) => m.cantidad)).toEqual([-1, -1]);
    expect(r.estado.imperios[0]!.deposito.piedra).toBe(0);
    expect(rechazos(r.eventos)).toEqual([]); // lo que queda en 0 se descarta sin evento
  });

  it('recorta compras por presupuesto tentativo, que suma lo cobrado por las ventas', () => {
    const e = partidaDos();
    e.imperios[0]!.moneda = 50;
    expect(deTipo(correr(e, [{ tipo: 'mercado', bien: 'madera', cantidad: 3 }]).eventos, 'mercado')[0]!.cantidad).toBe(1);
    e.imperios[0]!.moneda = 10;
    // Sin ventas no compra nada; con la venta de 2 piedras el presupuesto es 10 + 72.
    expect(deTipo(correr(e, [{ tipo: 'mercado', bien: 'madera', cantidad: 2 }]).eventos, 'mercado')).toEqual([]);
    const r = correr(e, [
      { tipo: 'mercado', bien: 'madera', cantidad: 2 },
      { tipo: 'mercado', bien: 'piedra', cantidad: -2 },
    ]);
    // Ventas antes que compras: cobra 68 y despues paga 2 × 31.
    expect(deTipo(r.eventos, 'mercado')).toEqual([
      { tipo: 'mercado', imperio: 0, bien: 'piedra', cantidad: -2, moneda: 68 },
      { tipo: 'mercado', imperio: 0, bien: 'madera', cantidad: 2, moneda: -62 },
    ]);
    expect(r.estado.imperios[0]!.moneda).toBe(16);
  });

  it('en la ejecucion, la compra se recorta a lo que alcanza al precio de ejecucion', () => {
    const e = partidaDos();
    e.imperios[0]!.moneda = 61; // tentativo: floor(61/30) = 2; ejecucion 31 → solo 1
    const r = correr(e, [{ tipo: 'mercado', bien: 'madera', cantidad: 2 }]);
    expect(deTipo(r.eventos, 'mercado')).toEqual([{ tipo: 'mercado', imperio: 0, bien: 'madera', cantidad: 1, moneda: -31 }]);
    // El precio nuevo usa el neto REAL (1): redondear(30·1040·90 + 300000, 100000) = 31,08 → 31
    expect(r.estado.mercado.precio.madera).toBe(31);
  });

  it('el neto es entre todos: compra y venta del mismo bien se compensan', () => {
    const e = partidaDos();
    const r = correr(e, [{ tipo: 'mercado', bien: 'madera', cantidad: 2 }], [{ tipo: 'mercado', bien: 'madera', cantidad: -2 }]);
    expect(deTipo(r.eventos, 'mercado')).toEqual([
      { tipo: 'mercado', imperio: 1, bien: 'madera', cantidad: -2, moneda: 54 },
      { tipo: 'mercado', imperio: 0, bien: 'madera', cantidad: 2, moneda: -60 },
    ]);
    expect(r.estado.mercado.precio.madera).toBe(30);
    expect(deTipo(r.eventos, 'precio')).toEqual([]);
  });

  it('el precio revierte hacia la base y respeta piso y techo', () => {
    const e = partidaDos();
    e.mercado.precio.madera = 40;
    e.mercado.precio.lino = 200; // techo = 90
    e.mercado.precio.cobre = 5; // piso = 20
    const r = resolverRonda(e, planesVacios(2));
    expect(r.estado.mercado.precio.madera).toBe(39);
    expect(r.estado.mercado.precio.lino).toBe(90);
    expect(r.estado.mercado.precio.cobre).toBe(20);
    expect(r.estado.mercado.precioAnterior.madera).toBe(40);
    expect(deTipo(r.eventos, 'precio').map((p) => p.bien)).toEqual(['madera', 'cobre', 'lino']);
  });

  it('las ordenes invalidas dan rechazo', () => {
    const e = partidaDos();
    const r = correr(e, [
      { tipo: 'mercado', bien: 'madera', cantidad: 0 },
      { tipo: 'mercado', bien: 'madera', cantidad: 0.5 },
    ]);
    expect(rechazos(r.eventos)).toEqual(['cantidad_invalida', 'cantidad_invalida']);
  });
});

describe('paso 4: obras y fundaciones', () => {
  it('construir: paga, avanza en la misma ronda y termina en la siguiente', () => {
    const e = partidaDos();
    const r1 = correr(e, [
      { tipo: 'asignar', ciudad: 0, tareas: [region(0), OBRA] },
      { tipo: 'construir', ciudad: 0, edificio: 'almacen' },
    ]);
    expect(deTipo(r1.eventos, 'obraIniciada')).toEqual([{ tipo: 'obraIniciada', imperio: 0, ciudad: 0, obra: { tipo: 'edificio', edificio: 'almacen', hecho: 0, total: 2 } }]);
    expect(r1.estado.ciudades[0]!.obra).toEqual({ tipo: 'edificio', edificio: 'almacen', hecho: 1, total: 2 });
    expect(r1.estado.imperios[0]!.deposito.madera).toBe(1);
    expect(r1.estado.imperios[0]!.deposito.piedra).toBe(1);
    const r2 = resolverRonda(r1.estado, planesVacios(2));
    expect(deTipo(r2.eventos, 'obraTerminada')).toEqual([{ tipo: 'obraTerminada', imperio: 0, ciudad: 0, obra: { tipo: 'edificio', edificio: 'almacen', hecho: 2, total: 2 } }]);
    expect(r2.estado.ciudades[0]!.edificios).toEqual(['almacen']);
    expect(r2.estado.ciudades[0]!.obra).toBeNull();
    expect(r2.estado.ciudades[0]!.tareas).toEqual([region(0)]); // se quitan las tareas 'obra'
  });

  it('una obra puede empezar y terminar en la misma ronda', () => {
    const e = partidaDos();
    ciudad(e, 0).tareas = [OBRA, OBRA];
    const r = correr(e, [{ tipo: 'construir', ciudad: 0, edificio: 'almacen' }]);
    expect(r.estado.ciudades[0]!.edificios).toEqual(['almacen']);
    expect(r.estado.ciudades[0]!.tareas).toEqual([]);
  });

  it('las tareas de obra de pobladores hambrientos no avanzan; sin obra no hacen nada', () => {
    const e = partidaDos();
    ciudad(e, 0).tareas = [OBRA, OBRA];
    ciudad(e, 0).hambrientos = 1;
    const r = correr(e, [{ tipo: 'construir', ciudad: 0, edificio: 'almacen' }]);
    expect(r.estado.ciudades[0]!.obra!.hecho).toBe(1);
    const e2 = partidaDos();
    ciudad(e2, 0).tareas = [OBRA];
    const r2 = resolverRonda(e2, planesVacios(2));
    expect(r2.estado.ciudades[0]!.obra).toBeNull();
    expect(r2.estado.ciudades[0]!.tareas).toEqual([OBRA]);
  });

  it('se paga despues del mercado: lo vendido no esta y lo comprado si', () => {
    const e = partidaDos();
    const r = correr(e, [
      { tipo: 'construir', ciudad: 0, edificio: 'almacen' },
      { tipo: 'mercado', bien: 'madera', cantidad: -4 },
    ]);
    expect(rechazos(r.eventos)).toEqual(['faltan_bienes']);
    const e2 = partidaDos();
    e2.imperios[0]!.deposito.madera = 0;
    const r2 = correr(e2, [
      { tipo: 'construir', ciudad: 0, edificio: 'almacen' },
      { tipo: 'mercado', bien: 'madera', cantidad: 3 },
    ]);
    expect(rechazos(r2.eventos)).toEqual([]);
    expect(r2.estado.ciudades[0]!.obra).not.toBeNull();
    expect(r2.estado.imperios[0]!.deposito.madera).toBe(0);
  });

  it('mejorar: sube el nivel al terminar', () => {
    const e = partidaDos();
    ciudad(e, 0).poblacion = 3;
    ciudad(e, 0).tareas = [OBRA, OBRA, OBRA];
    e.imperios[0]!.deposito.piedra = 4;
    const r1 = correr(e, [{ tipo: 'mejorar', ciudad: 0 }]);
    expect(r1.estado.ciudades[0]!.obra).toEqual({ tipo: 'mejora', hecho: 3, total: 4 });
    expect(r1.estado.imperios[0]!.deposito.piedra).toBe(0);
    expect(r1.estado.imperios[0]!.deposito.madera).toBe(0);
    const r2 = resolverRonda(r1.estado, planesVacios(2));
    expect(r2.estado.ciudades[0]!.nivel).toBe(2);
    expect(deTipo(r2.eventos, 'obraTerminada')[0]!.obra).toEqual({ tipo: 'mejora', hecho: 6, total: 4 });
  });

  it('una segunda obra en la misma ronda se rechaza', () => {
    const e = partidaDos();
    e.imperios[0]!.deposito.madera = 8;
    e.imperios[0]!.deposito.piedra = 4;
    const r = correr(e, [
      { tipo: 'construir', ciudad: 0, edificio: 'almacen' },
      { tipo: 'construir', ciudad: 0, edificio: 'mercado' },
    ]);
    expect(rechazos(r.eventos)).toEqual(['obra_en_curso']);
  });

  it('fundar por tierra: paga, crea la colonia trabajando su region y reclama vecinas libres', () => {
    const e = partidaDos();
    ciudad(e, 0).poblacion = 3; // poblacionMinima del origen
    const r = correr(e, [{ tipo: 'fundar', region: 2 }]);
    expect(deTipo(r.eventos, 'fundacion')).toEqual([{ tipo: 'fundacion', imperio: 0, ciudad: 2, region: 2, origen: 0 }]);
    expect(r.estado.ciudades[0]!.poblacion).toBe(2); // el origen pierde un colono
    expect(r.estado.ciudades[2]).toEqual({
      id: 2, imperio: 0, region: 2, nivel: 1, poblacion: 1, hambrientos: 0,
      territorio: [2, 7], tareas: [region(2)], edificios: [], obra: null,
    });
    expect(r.estado.imperios[0]!.moneda).toBe(100);
    expect(r.estado.imperios[0]!.deposito.madera).toBe(0);
    // La colonia come en la misma ronda: 6 − 2 (costo) − 3 (poblacion total).
    expect(deTipo(r.eventos, 'consumo').find((c) => c.imperio === 0)!.grano).toBe(3);
    expect(r.estado.imperios[0]!.deposito.grano).toBe(1);
    // Produce desde la ronda siguiente: region 2 es piedra calidad 1.
    const r2 = resolverRonda(r.estado, planesVacios(2));
    expect(deTipo(r2.eventos, 'produccion')).toEqual([{ tipo: 'produccion', imperio: 0, bien: 'piedra', cantidad: 1 }]);
  });

  it('fundar por mar cobra el recargo', () => {
    const e = partidaDos();
    ciudad(e, 0).poblacion = 3;
    const r = correr(e, [{ tipo: 'fundar', region: 7 }]);
    expect(r.estado.ciudades[2]!.territorio).toEqual([7, 2, 6, 8]);
    expect(r.estado.imperios[0]!.moneda).toBe(50);
  });

  it('dos imperios que fundan en la misma region: el orden sorteado decide, el otro recibe region_ocupada', () => {
    let ganoCero = 0;
    let ganoUno = 0;
    for (let s = 1; s <= 40; s++) {
      const e = partidaDos(s);
      ciudad(e, 0).poblacion = 3;
      ciudad(e, 1).poblacion = 3;
      const r = correr(e, [{ tipo: 'fundar', region: 2 }], [{ tipo: 'fundar', region: 2 }]);
      const f = deTipo(r.eventos, 'fundacion');
      expect(f).toHaveLength(1);
      expect(rechazos(r.eventos)).toEqual(['region_ocupada']);
      if (f[0]!.imperio === 0) ganoCero++;
      else ganoUno++;
    }
    expect(ganoCero).toBeGreaterThan(0);
    expect(ganoUno).toBeGreaterThan(0);
  });
});

describe('paso 5: alimentacion', () => {
  it('sin grano suficiente, come lo que hay y marca hambrientos', () => {
    const e = partidaDos();
    e.imperios[0]!.deposito.grano = 1;
    const r = resolverRonda(e, planesVacios(2));
    expect(deTipo(r.eventos, 'consumo')).toEqual([
      { tipo: 'consumo', imperio: 0, grano: 1 },
      { tipo: 'consumo', imperio: 1, grano: 2 },
    ]);
    expect(deTipo(r.eventos, 'hambre')).toEqual([{ tipo: 'hambre', imperio: 0, ciudad: 0, pobladores: 1 }]);
    expect(r.estado.ciudades[0]!.hambrientos).toBe(1);
    expect(r.estado.ciudades[1]!.hambrientos).toBe(0);
  });

  it('reparte el hambre de a uno desde la ciudad mas poblada, sin pasar su poblacion', () => {
    const armar = (grano: number): Estado => {
      const e = partidaDos();
      e.ciudades.push({ id: 2, imperio: 0, region: 2, nivel: 1, poblacion: 1, hambrientos: 0, territorio: [2], tareas: [], edificios: [], obra: null });
      ciudad(e, 0).poblacion = 3;
      e.imperios[0]!.deposito.grano = grano;
      return e;
    };
    const r3 = resolverRonda(armar(1), planesVacios(2)); // faltan 3
    expect(r3.estado.ciudades[0]!.hambrientos).toBe(2);
    expect(r3.estado.ciudades[2]!.hambrientos).toBe(1);
    const r4 = resolverRonda(armar(0), planesVacios(2)); // faltan 4
    expect(r4.estado.ciudades[0]!.hambrientos).toBe(3);
    expect(r4.estado.ciudades[2]!.hambrientos).toBe(1);
    expect(deTipo(r4.eventos, 'hambre').map((h) => [h.ciudad, h.pobladores])).toEqual([[0, 3], [2, 1]]);
  });

  it('desempate por menor id con igual poblacion; y si alcanza, hambrientos vuelve a 0', () => {
    const e = partidaDos();
    e.ciudades.push({ id: 2, imperio: 0, region: 2, nivel: 1, poblacion: 2, hambrientos: 0, territorio: [2], tareas: [], edificios: [], obra: null });
    e.imperios[0]!.deposito.grano = 3; // faltan 1
    const r = resolverRonda(e, planesVacios(2));
    expect(r.estado.ciudades[0]!.hambrientos).toBe(1);
    expect(r.estado.ciudades[2]!.hambrientos).toBe(0);
    const s = structuredClone(r.estado);
    s.imperios[0]!.deposito.grano = 8;
    const r2 = resolverRonda(s, planesVacios(2));
    expect(r2.estado.ciudades[0]!.hambrientos).toBe(0);
  });
});

describe('paso 6: crecimiento', () => {
  it('crece uno por ciudad, pagando factor × poblacion en grano', () => {
    const e = partidaDos(); // grano 6 − 2 que comen = 4 = 2 × 2
    const r = correr(e, [{ tipo: 'crecer', ciudad: 0 }]);
    expect(deTipo(r.eventos, 'crecimiento')).toEqual([{ tipo: 'crecimiento', imperio: 0, ciudad: 0 }]);
    expect(r.estado.ciudades[0]!.poblacion).toBe(3);
    expect(r.estado.ciudades[0]!.tareas).toEqual([]);
    expect(r.estado.imperios[0]!.deposito.grano).toBe(0);
  });

  it('si no alcanza el grano, se ignora sin evento', () => {
    const e = partidaDos();
    e.imperios[0]!.deposito.grano = 5;
    const r = correr(e, [{ tipo: 'crecer', ciudad: 0 }]);
    expect(deTipo(r.eventos, 'crecimiento')).toEqual([]);
    expect(rechazos(r.eventos)).toEqual([]);
  });

  it('no crece si el imperio tuvo hambre en la ronda', () => {
    const e = partidaDos();
    e.imperios[0]!.deposito.grano = 1;
    const r = correr(e, [{ tipo: 'crecer', ciudad: 0 }]);
    expect(deTipo(r.eventos, 'crecimiento')).toEqual([]);
    expect(rechazos(r.eventos)).toEqual([]);
  });

  it('rechaza ciudad ajena, tope y repetida', () => {
    const e = partidaDos();
    e.imperios[0]!.deposito.grano = 8;
    ciudad(e, 1).poblacion = 3;
    const r = correr(e, [
      { tipo: 'crecer', ciudad: 1 },
      { tipo: 'crecer', ciudad: 0 },
      { tipo: 'crecer', ciudad: 0 },
    ], [{ tipo: 'crecer', ciudad: 1 }]);
    expect(rechazos(r.eventos)).toEqual(['ciudad_ajena', 'crecer_repetido', 'tope_poblacion']);
    expect(r.estado.ciudades[0]!.poblacion).toBe(3);
  });
});

describe('paso 7: deposito', () => {
  it('lo que supera el tope se pierde; el almacen sube el tope', () => {
    const e = partidaDos();
    e.imperios[0]!.deposito.madera = 8;
    ciudad(e, 0).tareas = [region(1)];
    const r = resolverRonda(e, planesVacios(2));
    expect(deTipo(r.eventos, 'desperdicio')).toEqual([{ tipo: 'desperdicio', imperio: 0, bien: 'madera', cantidad: 1 }]);
    expect(r.estado.imperios[0]!.deposito.madera).toBe(8);
    ciudad(e, 0).edificios = ['almacen'];
    const r2 = resolverRonda(e, planesVacios(2));
    expect(deTipo(r2.eventos, 'desperdicio')).toEqual([]);
    expect(r2.estado.imperios[0]!.deposito.madera).toBe(9);
  });
});

describe('paso 8: cierre', () => {
  it('sigue a la ronda siguiente si nadie llego a la meta', () => {
    const r = resolverRonda(partidaDos(), planesVacios(2));
    expect(r.estado.ronda).toBe(2);
    expect(r.estado.terminado).toBe(false);
    expect(deTipo(r.eventos, 'fin')).toEqual([]);
  });

  it('termina por meta: gana el de mayor prestigio', () => {
    const e = partidaDos();
    e.reglas = { ...REGLAS, prestigioMeta: 1 };
    ciudad(e, 1).nivel = 2;
    const r = resolverRonda(e, planesVacios(2));
    expect(r.estado.terminado).toBe(true);
    expect(r.estado.ganador).toBe(1);
    expect(r.estado.ronda).toBe(1);
    expect(deTipo(r.eventos, 'fin')).toEqual([{ tipo: 'fin', ganador: 1 }]);
    expect(() => resolverRonda(r.estado, planesVacios(2))).toThrow();
  });

  it('desempata por moneda neta y despues por menor id', () => {
    const e = partidaDos();
    e.reglas = { ...REGLAS, prestigioMeta: 1 };
    ciudad(e, 0).nivel = 2;
    ciudad(e, 1).nivel = 2;
    e.imperios[1]!.moneda = 201;
    expect(resolverRonda(e, planesVacios(2)).estado.ganador).toBe(1);
    e.imperios[1]!.moneda = 200;
    expect(resolverRonda(e, planesVacios(2)).estado.ganador).toBe(0);
  });

  it('termina en la ultima ronda aunque nadie llegue a la meta', () => {
    const e = partidaDos();
    e.ronda = REGLAS.rondasMax;
    e.imperios[1]!.moneda = 300;
    const r = resolverRonda(e, planesVacios(2));
    expect(r.estado.terminado).toBe(true);
    expect(r.estado.ganador).toBe(1);
    expect(r.estado.ronda).toBe(REGLAS.rondasMax);
  });
});

describe('fundar con colonos', () => {
  /**
   * Un solo imperio en una grilla 2×5 (como mapaDos, sin rival):
   *   0  1  2  3  4
   *   5  6  7  8  9
   * Capital A (id 0) en la region 0; ciudad B (id 1) agregada en `regionB`.
   * Region 7: desde 0 solo por mar (447 unidades); desde 9 por tierra (2 saltos).
   * Region 2: desde 0 y desde 4 por tierra (2 saltos).
   */
  function dosCiudades(regionB: number, pobA: number, pobB: number): Estado {
    const e = fijarClima(editable(crearPartida({ semilla: 3, mapa: mapaGrilla({ filas: 2, columnas: 5, inicios: [0] }), reglas: REGLAS })));
    e.imperios[0]!.moneda = 1000;
    ciudad(e, 0).poblacion = pobA;
    ciudad(e, 0).nivel = 2;
    e.ciudades.push({ id: 1, imperio: 0, region: regionB, nivel: 2, poblacion: pobB, hambrientos: 0, territorio: [regionB], tareas: [], edificios: [], obra: null });
    return e;
  }
  const fundar = (e: Estado, r: number) => resolverRonda(e, [{ ordenes: [{ tipo: 'fundar', region: r }] }]);

  it('el origen pierde un poblador y la colonia nace con uno', () => {
    const e = partidaDos();
    ciudad(e, 0).poblacion = 3;
    const r = correr(e, [{ tipo: 'fundar', region: 2 }]);
    expect(r.estado.ciudades[0]!.poblacion).toBe(2);
    expect(r.estado.ciudades[2]!.poblacion).toBe(1);
    expect(deTipo(r.eventos, 'fundacion')[0]!.origen).toBe(0);
  });

  it('si al origen le sobran tareas, se recorta el final de la lista', () => {
    const e = partidaDos();
    ciudad(e, 0).poblacion = 3;
    ciudad(e, 0).tareas = [region(0), region(1), region(5)];
    const r = correr(e, [{ tipo: 'fundar', region: 2 }]);
    expect(r.estado.ciudades[0]!.tareas).toEqual([region(0), region(1)]);
    // La produccion de esta ronda ya ocurrio con las tres tareas.
    expect(deTipo(r.eventos, 'produccion').map((p) => p.bien)).toEqual(['grano', 'madera', 'lino']);
    // Con tareas que entran, no se tocan.
    const e2 = partidaDos();
    ciudad(e2, 0).poblacion = 3;
    ciudad(e2, 0).tareas = [region(0), OBRA];
    expect(correr(e2, [{ tipo: 'fundar', region: 2 }]).estado.ciudades[0]!.tareas).toEqual([region(0), OBRA]);
  });

  it('el origen conserva sus hambrientos acotados a la poblacion nueva', () => {
    // hambrientos = min(hambrientos, poblacion) en el paso 4; el paso 5 los recalcula igual.
    const e = partidaDos();
    ciudad(e, 0).poblacion = 3;
    ciudad(e, 0).hambrientos = 3;
    e.imperios[0]!.deposito.grano = 2; // paga el costo y queda en 0: hay hambre
    const r = correr(e, [{ tipo: 'fundar', region: 2 }]);
    const c0 = r.estado.ciudades[0]!;
    expect(c0.poblacion).toBe(2);
    expect(c0.hambrientos).toBeLessThanOrEqual(c0.poblacion);
    expect(r.estado.ciudades[2]!.hambrientos).toBeLessThanOrEqual(1);
  });

  it('sin_colonos cuando ninguna ciudad que alcanza llega a la poblacion minima', () => {
    const e = partidaDos(); // capital de 2
    const r = correr(e, [{ tipo: 'fundar', region: 2 }]);
    expect(rechazos(r.eventos)).toEqual(['sin_colonos']);
    expect(r.estado.ciudades).toHaveLength(2);
    // B en 3 llega a 7 por tierra (3→2→7) pero tiene 2; A llega por mar y tiene 2: sin_colonos.
    const e2 = dosCiudades(3, 2, 2);
    expect(rechazos(fundar(e2, 7).eventos)).toEqual(['sin_colonos']);
    // Una ciudad grande que NO alcanza no sirve de origen.
    const e3 = mapaLejano();
    expect(codigo3(e3)).toBe('sin_colonos');
  });

  it('elige primero por tierra aunque otra mas poblada llegue por mar, y no cobra recargo', () => {
    const e = dosCiudades(9, 5, 3); // A (5) llega a 7 por mar; B (3) por tierra
    const r = fundar(e, 7);
    expect(deTipo(r.eventos, 'fundacion')[0]!.origen).toBe(1);
    expect(r.estado.imperios[0]!.moneda).toBe(900);
    expect(r.estado.ciudades[1]!.poblacion).toBe(2);
    expect(r.estado.ciudades[0]!.poblacion).toBe(5);
  });

  it('si el unico origen con colonos llega por mar, cobra el recargo', () => {
    const e = dosCiudades(9, 3, 2); // B llega por tierra pero tiene 2
    const r = fundar(e, 7);
    expect(deTipo(r.eventos, 'fundacion')[0]!.origen).toBe(0);
    expect(r.estado.imperios[0]!.moneda).toBe(850);
    expect(r.estado.ciudades[0]!.poblacion).toBe(2);
  });

  it('entre los que llegan igual, la mayor poblacion; despues el menor id', () => {
    expect(deTipo(fundar(dosCiudades(4, 3, 4), 2).eventos, 'fundacion')[0]!.origen).toBe(1);
    expect(deTipo(fundar(dosCiudades(4, 4, 3), 2).eventos, 'fundacion')[0]!.origen).toBe(0);
    expect(deTipo(fundar(dosCiudades(4, 3, 3), 2).eventos, 'fundacion')[0]!.origen).toBe(0);
  });

  it('validarOrden con una Vista da lo mismo que con el Estado en todos estos casos', () => {
    const casos: [Estado, number][] = [
      [dosCiudades(9, 5, 3), 7], [dosCiudades(9, 3, 2), 7], [dosCiudades(3, 2, 2), 7],
      [dosCiudades(4, 3, 4), 2], [dosCiudades(9, 2, 2), 2], [mapaLejano(), 5],
    ];
    for (const [e, r] of casos) {
      for (const moneda of [1000, 120, 99]) {
        e.imperios[0]!.moneda = moneda;
        const o: Orden = { tipo: 'fundar', region: r };
        expect(validarOrden(vista(e, 0), 0, o)).toEqual(validarOrden(e, 0, o));
      }
    }
  });

  it('con poblacionMinima 0 y colonos 0 se comporta como antes', () => {
    const viejas = { ...REGLAS, fundar: { ...REGLAS.fundar, poblacionMinima: 0, colonos: 0 } };
    const e = partidaDos();
    e.reglas = viejas;
    const r = correr(e, [{ tipo: 'fundar', region: 2 }]);
    expect(rechazos(r.eventos)).toEqual([]);
    expect(r.estado.ciudades[0]!.poblacion).toBe(2);
    expect(r.estado.ciudades[2]).toMatchObject({ poblacion: 1, territorio: [2, 7], tareas: [region(2)] });
    expect(r.estado.imperios[0]!.moneda).toBe(100);
    const e2 = partidaDos();
    e2.reglas = viejas;
    const r2 = correr(e2, [{ tipo: 'fundar', region: 7 }]);
    expect(r2.estado.imperios[0]!.moneda).toBe(50); // recargo por mar, como antes
    expect(r2.estado.ciudades[0]!.poblacion).toBe(2);
    // Si una ciudad llega por tierra, no hay recargo aunque otra llegue por mar.
    const e3 = dosCiudades(9, 1, 1);
    e3.reglas = viejas;
    expect(fundar(e3, 7).estado.imperios[0]!.moneda).toBe(900);
  });
});

/** Grilla 3×6 sin costa, capital de 2 en 0 y ciudad de 6 en 17: la region 2 solo la alcanza la capital. */
function mapaLejano(): Estado {
  const e = fijarClima(editable(crearPartida({ semilla: 3, mapa: mapaGrilla({ filas: 3, columnas: 6, inicios: [0], costera: () => false }), reglas: REGLAS })));
  e.imperios[0]!.moneda = 1000;
  e.ciudades.push({ id: 1, imperio: 0, region: 17, nivel: 2, poblacion: 6, hambrientos: 0, territorio: [17], tareas: [], edificios: [], obra: null });
  return e;
}
function codigo3(e: Estado): string | null {
  return validarOrden(e, 0, { tipo: 'fundar', region: 2 })?.codigo ?? null;
}
