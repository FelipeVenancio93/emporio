import { describe, expect, it } from 'vitest';
import { iaBasica } from '../src/ia/basica.ts';
import { semillaDecisor } from '../src/ia/semilla.ts';
import { Azar, prever, validarOrden, vista } from '../src/nucleo/index.ts';
import type { Estado, Vista } from '../src/nucleo/index.ts';
import { crearSesion, terminarRonda, vistaDeSesion } from '../src/sesion/sesion.ts';
import type { Sesion } from '../src/sesion/sesion.ts';
import {
  agregarAccion,
  alternarRegion,
  avisosDelPlan,
  borradorVacio,
  cambiarObra,
  fijarMercado,
  limpiarBorrador,
  ordenarTareas,
  planDeBorrador,
  probarAccion,
  quitarAccion,
  tareasDe,
} from '../src/ui/borrador.ts';
import type { Borrador } from '../src/ui/contrato.ts';
import { partidaDos } from './ayuda/escenarios.ts';
import { OBRA, region } from './ayuda/util.ts';

/** Vista del imperio 0 en mapaDos (capital en 0: grano q2; territorio 0, 1 madera, 5 lino; 2 pobladores). */
function vistaDos(ajustar?: (e: Estado) => void): Vista {
  const e = partidaDos();
  ajustar?.(e);
  return vista(e, 0);
}

/** Sesiones reales en distintas rondas, para tener varias ciudades y obras. */
function sesionesDePrueba(): Sesion[] {
  const out: Sesion[] = [];
  for (const semilla of [1, 2, 3]) {
    let s = crearSesion({ semilla });
    out.push(s);
    for (let r = 0; r < 10 && !s.estado.terminado; r++) {
      const e = s.estado;
      s = terminarRonda(s, iaBasica(vistaDeSesion(s), new Azar(semillaDecisor(e.semilla, s.humano, e.ronda))));
      if (r % 3 === 2) out.push(s);
    }
  }
  return out;
}

describe('editar asignaciones', () => {
  it('cualquier secuencia de ediciones da órdenes asignar válidas', () => {
    for (const s of sesionesDePrueba()) {
      const v = vistaDeSesion(s);
      const az = new Azar(1000 + v.ronda);
      let b = borradorVacio(v.ronda);
      for (let k = 0; k < 200; k++) {
        const c = v.ciudades[az.entero(0, v.ciudades.length - 1)]!;
        const tirada = az.entero(1, 10);
        if (tirada <= 6) {
          // A veces una región del territorio, a veces cualquiera (tiene que ignorarla).
          const r = tirada <= 5 ? c.territorio[az.entero(0, c.territorio.length - 1)]! : az.entero(0, v.mapa.regiones.length - 1);
          b = alternarRegion(v, b, c.id, r).borrador;
        } else if (tirada <= 8) {
          b = cambiarObra(v, b, c.id, az.entero(-2, 2)).borrador;
        } else {
          b = agregarAccion(b, { tipo: 'construir', ciudad: c.id, edificio: 'almacen' });
          b = quitarAccion(v, b, b.acciones.length - 1);
        }
        for (const o of planDeBorrador(v, b).ordenes) {
          if (o.tipo === 'asignar') expect(validarOrden(v, v.yo, o)).toBeNull();
        }
      }
    }
  });

  it('poner usa a alguien sin tarea; si no hay, mueve al último de la prioridad', () => {
    const v = vistaDos();
    let b = borradorVacio(v.ronda);
    let r = alternarRegion(v, b, 0, 5);
    expect(r.cambio).toBe('puesto');
    b = r.borrador;
    r = alternarRegion(v, b, 0, 0);
    expect(r.cambio).toBe('puesto');
    b = r.borrador;
    // El grano queda primero aunque se puso después.
    expect(tareasDe(v, b, 0)).toEqual([region(0), region(5)]);
    // Sin nadie libre: poner la madera (1) mueve al de lino (5), el último.
    r = alternarRegion(v, b, 0, 1);
    expect(r.cambio).toBe('movido');
    expect(r.movido).toEqual(region(5));
    expect(tareasDe(v, r.borrador, 0)).toEqual([region(0), region(1)]);
  });

  it('poner mueve primero a uno de obra', () => {
    const v = vistaDos((e) => {
      e.ciudades[0]!.tareas = [OBRA, region(0)];
    });
    const r = alternarRegion(v, borradorVacio(v.ronda), 0, 1);
    expect(r.cambio).toBe('movido');
    expect(r.movido).toEqual(OBRA);
    expect(tareasDe(v, r.borrador, 0)).toEqual([region(0), region(1)]);
  });

  it('sacar deja al poblador sin tarea y fuera del territorio no se puede', () => {
    const v = vistaDos((e) => {
      e.ciudades[0]!.tareas = [region(0), region(1)];
    });
    const r = alternarRegion(v, borradorVacio(v.ronda), 0, 1);
    expect(r.cambio).toBe('sacado');
    expect(tareasDe(v, r.borrador, 0)).toEqual([region(0)]);
    const fuera = alternarRegion(v, borradorVacio(v.ronda), 0, 2);
    expect(fuera.cambio).toBe('sin_cambio');
    expect(fuera.borrador.asignaciones).toEqual([]);
  });

  it('volver a dejar todo como estaba borra la asignación del borrador', () => {
    const v = vistaDos((e) => {
      e.ciudades[0]!.tareas = [region(0)];
    });
    let b = alternarRegion(v, borradorVacio(v.ronda), 0, 1).borrador;
    expect(b.asignaciones).toHaveLength(1);
    b = alternarRegion(v, b, 0, 1).borrador;
    expect(b.asignaciones).toEqual([]);
  });

  it('cambiarObra suma con gente libre y después saca de la región de menor prioridad', () => {
    const v = vistaDos((e) => {
      e.ciudades[0]!.tareas = [region(0)];
    });
    let r = cambiarObra(v, borradorVacio(v.ronda), 0, 1);
    expect(r.cambio).toBe('puesto');
    expect(tareasDe(v, r.borrador, 0)).toEqual([region(0), OBRA]);
    r = cambiarObra(v, r.borrador, 0, 1);
    expect(r.cambio).toBe('movido');
    expect(r.movido).toEqual(region(0));
    expect(tareasDe(v, r.borrador, 0)).toEqual([OBRA, OBRA]);
    r = cambiarObra(v, r.borrador, 0, -1);
    expect(tareasDe(v, r.borrador, 0)).toEqual([OBRA]);
  });

  it('ordenarTareas: grano, demás regiones por rinde base, obra', () => {
    const v = vistaDos();
    expect(ordenarTareas(v, 0, [OBRA, region(5), region(1), region(0)])).toEqual([region(0), region(1), region(5), OBRA]);
  });

  it('no modifica el borrador que recibe', () => {
    const v = vistaDos();
    const b = borradorVacio(v.ronda);
    const copia = structuredClone(b);
    alternarRegion(v, b, 0, 0);
    fijarMercado(b, 'grano', 2);
    agregarAccion(b, { tipo: 'crecer', ciudad: 0 });
    expect(b).toEqual(copia);
  });
});

describe('el plan', () => {
  it('ordena: asignaciones, ventas, compras, acciones (en el orden cargado)', () => {
    const v = vistaDos();
    let b = borradorVacio(v.ronda);
    b = agregarAccion(b, { tipo: 'crecer', ciudad: 0 });
    b = fijarMercado(b, 'piedra', 2);
    b = fijarMercado(b, 'madera', -1);
    b = alternarRegion(v, b, 0, 0).borrador;
    b = agregarAccion(b, { tipo: 'construir', ciudad: 0, edificio: 'almacen' });
    b = fijarMercado(b, 'grano', -2);
    const tipos = planDeBorrador(v, b).ordenes.map((o) => (o.tipo === 'mercado' ? `mercado ${o.bien} ${o.cantidad}` : o.tipo));
    expect(tipos).toEqual(['asignar', 'mercado grano -2', 'mercado madera -1', 'mercado piedra 2', 'crecer', 'construir']);
  });

  it('fijarMercado reemplaza y con 0 quita', () => {
    let b = borradorVacio(1);
    b = fijarMercado(b, 'grano', 3);
    b = fijarMercado(b, 'grano', -1);
    expect(b.mercado).toEqual([{ bien: 'grano', cantidad: -1 }]);
    b = fijarMercado(b, 'grano', 0);
    expect(b.mercado).toEqual([]);
  });

  it('quitar una obra nueva libera a los pobladores puestos en la obra', () => {
    const v = vistaDos();
    let b = agregarAccion(borradorVacio(v.ronda), { tipo: 'construir', ciudad: 0, edificio: 'almacen' });
    b = cambiarObra(v, b, 0, 1).borrador;
    expect(tareasDe(v, b, 0)).toEqual([OBRA]);
    b = quitarAccion(v, b, 0);
    expect(b.acciones).toEqual([]);
    expect(tareasDe(v, b, 0)).toEqual([]);
  });
});

describe('limpiarBorrador', () => {
  it('descarta un borrador de otra ronda o con basura', () => {
    const v = vistaDos();
    expect(limpiarBorrador(v, { ...borradorVacio(v.ronda + 1), acciones: [{ tipo: 'crecer', ciudad: 0 }] })).toEqual(borradorVacio(v.ronda));
    expect(limpiarBorrador(v, null)).toEqual(borradorVacio(v.ronda));
    expect(limpiarBorrador(v, 'hola')).toEqual(borradorVacio(v.ronda));
  });

  it('saca ciudades ajenas o inexistentes, regiones fuera del territorio y tareas de más', () => {
    const v = vistaDos();
    const sucio = {
      ronda: v.ronda,
      asignaciones: [
        { ciudad: 0, tareas: [region(5), region(2), region(0), region(0), region(1)] },
        { ciudad: 1, tareas: [region(4)] },
        { ciudad: 9, tareas: [] },
      ],
      mercado: [
        { bien: 'grano', cantidad: 2 },
        { bien: 'grano', cantidad: 5 },
        { bien: 'oro', cantidad: 1 },
        { bien: 'madera', cantidad: 0 },
        { bien: 'lino', cantidad: 1.5 },
      ],
      acciones: [{ tipo: 'crecer', ciudad: 7 }, { tipo: 'construir', ciudad: 0, edificio: 'almacen' }, { tipo: 'volar' }],
    };
    const b = limpiarBorrador(v, sucio);
    // 2 pobladores: quedan las dos de mayor prioridad (grano 0 y madera 1).
    expect(b.asignaciones).toEqual([{ ciudad: 0, tareas: [region(0), region(1)] }]);
    expect(b.mercado).toEqual([{ bien: 'grano', cantidad: 2 }]);
    expect(b.acciones).toEqual([{ tipo: 'construir', ciudad: 0, edificio: 'almacen' }]);
  });

  it('un borrador sano queda igual', () => {
    const v = vistaDos();
    let b: Borrador = alternarRegion(v, borradorVacio(v.ronda), 0, 0).borrador;
    b = fijarMercado(b, 'piedra', 1);
    b = agregarAccion(b, { tipo: 'fundar', region: 2 });
    expect(limpiarBorrador(v, JSON.parse(JSON.stringify(b)))).toEqual(b);
  });
});

describe('probarAccion contra el plan entero', () => {
  it('compro piedra y construyo en la misma ronda', () => {
    // Sin piedra: el almacén (3 madera, 1 piedra) no se puede… salvo que compre piedra antes.
    const v = vistaDos((e) => {
      e.imperios[0]!.deposito.piedra = 0;
    });
    const almacen = { tipo: 'construir', ciudad: 0, edificio: 'almacen' } as const;
    expect(validarOrden(v, 0, almacen)?.codigo).toBe('faltan_bienes');
    const b = borradorVacio(v.ronda);
    expect(probarAccion(v, b, almacen)?.codigo).toBe('faltan_bienes');
    expect(probarAccion(v, fijarMercado(b, 'piedra', 1), almacen)).toBeNull();
  });

  it('vendo madera y ya no me alcanza para construir', () => {
    const v = vistaDos(); // madera 4; el almacén pide 3
    const almacen = { tipo: 'construir', ciudad: 0, edificio: 'almacen' } as const;
    const b = borradorVacio(v.ronda);
    expect(probarAccion(v, b, almacen)).toBeNull();
    expect(probarAccion(v, fijarMercado(b, 'madera', -2), almacen)?.codigo).toBe('faltan_bienes');
  });

  it('producir en la ronda también cuenta (trabajar la madera alcanza)', () => {
    const v = vistaDos((e) => {
      e.imperios[0]!.deposito.madera = 2;
    });
    const almacen = { tipo: 'construir', ciudad: 0, edificio: 'almacen' } as const;
    const b = borradorVacio(v.ronda);
    expect(probarAccion(v, b, almacen)?.codigo).toBe('faltan_bienes');
    expect(probarAccion(v, alternarRegion(v, b, 0, 1).borrador, almacen)).toBeNull();
  });
});

describe('avisos', () => {
  const avisos = (v: Vista, b: Borrador) => avisosDelPlan(v, b, prever(v, planDeBorrador(v, b)));

  it('pobladores sin tarea, y la obra sin ciudad en obra cuenta como sin tarea', () => {
    const v = vistaDos();
    let b = borradorVacio(v.ronda);
    expect(avisos(v, b).map((a) => a.tipo)).toEqual(['ociosos']);
    expect(avisos(v, b)[0]!.texto).toMatch(/^2 pobladores sin tarea en /);
    b = alternarRegion(v, b, 0, 0).borrador;
    b = cambiarObra(v, b, 0, 1).borrador; // obra sin obra: sigue ocioso
    expect(avisos(v, b).filter((a) => a.tipo === 'ociosos')).toHaveLength(1);
    expect(avisos(v, b)[0]!.texto).toMatch(/^1 poblador sin tarea en /);
    // Con un almacén cargado, el de obra ya trabaja.
    b = agregarAccion(b, { tipo: 'construir', ciudad: 0, edificio: 'almacen' });
    expect(avisos(v, b)).toEqual([]);
  });

  it('obra sin nadie trabajando', () => {
    const v = vistaDos();
    let b = alternarRegion(v, borradorVacio(v.ronda), 0, 0).borrador;
    b = alternarRegion(v, b, 0, 1).borrador;
    b = agregarAccion(b, { tipo: 'construir', ciudad: 0, edificio: 'almacen' });
    const a = avisos(v, b);
    expect(a.map((x) => x.tipo)).toEqual(['obra_sin_gente']);
    expect(a[0]!.ir).toEqual({ tipo: 'ciudad', ciudad: 0, paso: 'pobladores' });
  });

  it('hambre y en qué ciudad', () => {
    const v = vistaDos((e) => {
      e.imperios[0]!.deposito.grano = 0;
    });
    // Trabajan la madera y el lino: no producen grano y no hay en depósito.
    let b = alternarRegion(v, borradorVacio(v.ronda), 0, 1).borrador;
    b = alternarRegion(v, b, 0, 5).borrador;
    const a = avisos(v, b);
    expect(a.map((x) => x.tipo)).toEqual(['hambre']);
    expect(a[0]!.texto).toMatch(/^Van a pasar hambre 2 en /);
  });

  it('desperdicio por el tope y orden rechazada', () => {
    const v = vistaDos((e) => {
      e.imperios[0]!.deposito.piedra = 8;
      e.imperios[0]!.moneda = 1000;
    });
    let b = alternarRegion(v, borradorVacio(v.ronda), 0, 0).borrador;
    b = alternarRegion(v, b, 0, 1).borrador;
    b = fijarMercado(b, 'piedra', 2);
    b = agregarAccion(b, { tipo: 'mejorar', ciudad: 0 }); // población 2 < 3
    const a = avisos(v, b);
    expect(a.map((x) => x.tipo)).toEqual(['desperdicio', 'orden_rechazada']);
    expect(a[0]!.texto).toMatch(/^Se pierden 2 de piedra/);
    expect(a[1]!.texto).toMatch(/Falta población/);
  });
});
