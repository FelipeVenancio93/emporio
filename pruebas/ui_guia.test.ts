import { describe, expect, it } from 'vitest';
import { REGLAS } from '../src/datos/reglas.ts';
import { opcionesFundar, prever } from '../src/nucleo/index.ts';
import type { Vista } from '../src/nucleo/index.ts';
import { crearSesion, terminarRonda, vistaDeSesion } from '../src/sesion/sesion.ts';
import type { Sesion } from '../src/sesion/sesion.ts';
import {
  agregarAccion,
  alternarRegion,
  borradorVacio,
  cambiarObra,
  fijarMercado,
  ordenarTareas,
  planDeBorrador,
  sinTarea,
  tareasDe,
} from '../src/ui/borrador.ts';
import type { AccionBorrador, Borrador, Fase, Panel } from '../src/ui/contrato.ts';
import { actualizarCumplidos, capital, pasoPendiente, pasoVisible, perdida, RONDAS_GUIA, SEMILLA_GUIA } from '../src/ui/guia.ts';
import type { EntradaGuia, IdPaso } from '../src/ui/guia.ts';
import { tarjetasComoSeJuega } from '../src/ui/textos.ts';

const nueva = (): Sesion => crearSesion({ semilla: SEMILLA_GUIA, reglas: { ...REGLAS, rondasMax: RONDAS_GUIA } });

function entrada(v: Vista, b: Borrador, panel: Panel = { tipo: 'cerrado' }, fase: Fase = 'planificando', mostrarFundar = false): EntradaGuia {
  return { vista: v, borrador: b, panel, fase, prevision: prever(v, planDeBorrador(v, b)), mostrarFundar };
}

/** Pone a trabajar a todos los pobladores libres, en el orden de prioridad. */
function asignarTodos(v: Vista, b: Borrador): Borrador {
  for (const c of v.ciudades) {
    const regs = ordenarTareas(v, c.id, c.territorio.map((r) => ({ tarea: 'region' as const, region: r }))).flatMap((t) => (t.tarea === 'region' ? [t.region] : []));
    for (const r of regs) {
      if (sinTarea(v, b, c.id) <= 0) break;
      if (!tareasDe(v, b, c.id).some((t) => t.tarea === 'region' && t.region === r)) b = alternarRegion(v, b, c.id, r).borrador;
    }
  }
  return b;
}

describe('la guía: pasos', () => {
  it('ronda 1: ciudad → pobladores → flechita (solo con Entendido) → vender → terminar', () => {
    const v = vistaDeSesion(nueva());
    let b = borradorVacio(v.ronda);
    let c: IdPaso[] = [];
    expect(pasoPendiente(entrada(v, b), c)?.id).toBe('ciudad');
    expect(pasoVisible(entrada(v, b), c)?.objetivo).toBe('mapa-capital');
    const cap = capital(v)!;
    c = actualizarCumplidos(entrada(v, b, { tipo: 'ciudad', ciudad: cap.id, paso: 'resumen' }), c);
    expect(pasoVisible(entrada(v, b, { tipo: 'ciudad', ciudad: cap.id, paso: 'resumen' }), c)).toMatchObject({ id: 'pobladores', objetivo: 'boton-pobladores' });
    b = asignarTodos(v, b);
    c = actualizarCumplidos(entrada(v, b), c);
    const flecha = pasoVisible(entrada(v, b), c)!;
    expect(flecha).toMatchObject({ id: 'flechita', lectura: true, objetivo: 'deposito' });
    // Sigue ahí aunque pase el tiempo: solo se cumple con "Entendido".
    expect(actualizarCumplidos(entrada(v, b), c)).toEqual(c);
    c = [...c, 'flechita'];
    // Con pérdida al cierre, antes de terminar viene vender.
    expect(pasoVisible(entrada(v, b), c)).toMatchObject({ id: 'vender', objetivo: 'seccion-mercado' });
    expect(pasoVisible(entrada(v, b), [...c, 'vender'])).toMatchObject({ id: 'terminar1', objetivo: 'terminar' });
  });

  it('vender aparece apenas prever da pérdida, pide la cantidad justa y se cumple cuando la pérdida queda en 0', () => {
    const v = vistaDeSesion(nueva());
    let b = asignarTodos(v, borradorVacio(v.ronda));
    const pe = perdida(entrada(v, b));
    expect(pe).not.toBeNull();
    // El paso del depósito avisa lo rojo con el tope de las reglas.
    const flecha = pasoVisible(entrada(v, b), ['ciudad', 'pobladores'])!;
    expect(flecha.texto).toContain(`En rojo: lo que se pierde al cierre porque no entra (tope ${REGLAS.deposito.topeBase}).`);
    const c: IdPaso[] = ['ciudad', 'pobladores', 'flechita'];
    const p = pasoVisible(entrada(v, b, { tipo: 'mercado' }), c)!;
    expect(p).toMatchObject({ id: 'vender', objetivo: `vender-${pe!.bien}` });
    expect(p.texto).toContain(`Vendé ${pe!.cantidad} de `);
    // Una venta de menos no alcanza.
    if (pe!.cantidad > 1) {
      const poco = fijarMercado(b, pe!.bien, -(pe!.cantidad - 1));
      expect(actualizarCumplidos(entrada(v, poco), c)).not.toContain('vender');
    }
    b = fijarMercado(b, pe!.bien, -pe!.cantidad);
    expect(perdida(entrada(v, b))).toBeNull();
    const c2 = actualizarCumplidos(entrada(v, b), c);
    expect(c2).toContain('vender');
    expect(pasoVisible(entrada(v, b), c2)?.id).toBe('terminar1');
  });

  it('si vender quedó en la ronda 1, la ronda 2 no lo repite', () => {
    const v = vistaDeSesion(terminarRonda(nueva(), { ordenes: [] }));
    const b = borradorVacio(v.ronda);
    const c: IdPaso[] = ['ciudad', 'pobladores', 'flechita', 'vender', 'terminar1', 'resumen1'];
    expect(pasoVisible(entrada(v, b), c)?.id).toBe('terminar2');
  });

  it('si el cupo no alcanza, lo dice y se cumple con el cupo lleno', () => {
    const v = vistaDeSesion(nueva());
    let b = asignarTodos(v, borradorVacio(v.ronda));
    const pe = perdida(entrada(v, b))!;
    // Llenar el cupo comprando otra cosa, menos una operación.
    const otro = pe.bien === 'piedra' ? 'madera' : 'piedra';
    const cupo = entrada(v, b).prevision.cupoTotal;
    b = fijarMercado(b, otro, cupo - 1);
    const p = pasoVisible(entrada(v, b), ['ciudad', 'pobladores', 'flechita'])!;
    if (pe.total > 1) expect(p.falta).toMatch(/El mercado te deja 1 operación más esta ronda/);
    b = fijarMercado(b, pe.bien, -1);
    expect(actualizarCumplidos(entrada(v, b), [])).toContain('vender');
  });

  it('los pasos de una ronda que ya pasó se saltean', () => {
    const s = terminarRonda(terminarRonda(nueva(), { ordenes: [] }), { ordenes: [] });
    const v = vistaDeSesion(s);
    expect(v.ronda).toBe(3);
    const b = borradorVacio(v.ronda);
    expect(pasoPendiente(entrada(v, b), [])?.id).toBe('crecer');
  });

  it('el resumen de la ronda 1 solo habla con la tarjeta abierta', () => {
    const v = vistaDeSesion(terminarRonda(nueva(), { ordenes: [] }));
    const b = borradorVacio(v.ronda);
    const c: IdPaso[] = ['ciudad', 'pobladores', 'flechita', 'terminar1'];
    expect(pasoVisible(entrada(v, b, { tipo: 'cerrado' }, 'resumen'), c)).toMatchObject({ id: 'resumen1', objetivo: 'seguir' });
    expect(pasoVisible(entrada(v, b, { tipo: 'cerrado' }, 'resolviendo'), c)).toBeNull();
    expect(actualizarCumplidos(entrada(v, b), c)).toContain('resumen1');
  });

  it('si no se puede crecer, dice qué falta en palabras', () => {
    let s = nueva();
    s = terminarRonda(s, { ordenes: [] });
    s = terminarRonda(s, { ordenes: [] });
    const v = vistaDeSesion(s);
    // Vender todo el grano: al cierre no alcanza para crecer.
    const b = fijarMercado(borradorVacio(v.ronda), 'grano', -v.imperio.deposito.grano);
    const p = pasoVisible(entrada(v, b), ['ciudad', 'pobladores', 'flechita', 'terminar1', 'resumen1', 'vender', 'terminar2']);
    expect(p?.id).toBe('crecer');
    expect(p?.falta).toMatch(/Todavía te falta grano para crecer: al cierre vas a tener \d+ y necesitás \d+\./);
  });
});

describe('la partida guiada, jugada siguiendo la guía', () => {
  it('se completa la guía, se funda y se llega a Ciudad antes de la ronda 12', () => {
    let s = nueva();
    let c: IdPaso[] = [];
    let rondaFundacion: number | null = null;
    let rondaCiudad: number | null = null;
    let granoPerdido = 0;
    for (let k = 0; k < RONDAS_GUIA; k++) {
      const v = vistaDeSesion(s);
      if (v.terminado) break;
      const cap = capital(v)!;
      let b = borradorVacio(v.ronda);
      const probar = (a: AccionBorrador): boolean => {
        const bb = agregarAccion(b, a);
        const p = prever(v, planDeBorrador(v, bb));
        if (p.rechazos[p.rechazos.length - 1] !== null) return false;
        b = bb;
        return true;
      };
      c = actualizarCumplidos(entrada(v, b, { tipo: 'ciudad', ciudad: cap.id, paso: 'resumen' }), c);
      b = asignarTodos(v, b);
      if (v.ronda >= 3) probar({ tipo: 'crecer', ciudad: cap.id });
      if (v.ronda >= 4 && !cap.obra && !cap.edificios.includes('almacen')) probar({ tipo: 'construir', ciudad: cap.id, edificio: 'almacen' });
      if (v.ronda >= 4 && v.ciudades.length < 2) for (const o of opcionesFundar(v)) if (probar({ tipo: 'fundar', region: o.region })) break;
      if (v.ciudades.length >= 2) for (const x of v.ciudades) if (!x.obra) probar({ tipo: 'mejorar', ciudad: x.id });
      for (const x of v.ciudades) {
        const conObra = x.obra !== null || b.acciones.some((a) => (a.tipo === 'construir' || a.tipo === 'mejorar') && a.ciudad === x.id);
        if (conObra && !tareasDe(v, b, x.id).some((t) => t.tarea === 'obra')) b = cambiarObra(v, b, x.id, 1).borrador;
      }
      // Mercado: vender lo que se pierde; comprar piedra y madera para mejorar.
      const p0 = prever(v, planDeBorrador(v, b));
      for (const e of p0.eventos) if (e.tipo === 'desperdicio') b = fijarMercado(b, e.bien, -Math.min(e.cantidad, 4));
      if (v.ronda >= 3) for (const bien of ['piedra', 'madera'] as const) if (p0.imperio.deposito[bien] < 4) b = fijarMercado(b, bien, Math.min(4 - p0.imperio.deposito[bien], 3));
      c = actualizarCumplidos(entrada(v, b, { tipo: 'mercado' }), c);
      if (v.ronda === 1) c = [...c, 'flechita'];
      const antes = v.ciudades.length;
      s = terminarRonda(s, planDeBorrador(v, b));
      const v2 = vistaDeSesion(s);
      c = actualizarCumplidos(entrada(v2, borradorVacio(v2.ronda)), c);
      if (rondaFundacion === null && v2.ciudades.length > antes) rondaFundacion = v.ronda;
      if (rondaCiudad === null && v2.ciudades.some((x) => x.nivel >= 2)) rondaCiudad = v.ronda;
      for (const ev of s.ultimaRonda?.eventos ?? []) if (ev.tipo === 'desperdicio' && ev.imperio === v.yo && ev.bien === 'grano') granoPerdido += ev.cantidad;
    }
    for (const id of ['ciudad', 'pobladores', 'flechita', 'terminar1', 'resumen1', 'vender', 'terminar2', 'crecer', 'almacen', 'obra', 'fundar'] as IdPaso[]) {
      expect(c).toContain(id);
    }
    expect(rondaFundacion).not.toBeNull();
    expect(rondaCiudad).not.toBeNull();
    expect(rondaCiudad!).toBeLessThan(RONDAS_GUIA);
    console.log(`[guia] fundación ronda ${rondaFundacion}, Ciudad ronda ${rondaCiudad}, grano perdido ${granoPerdido}`);
  });
});

describe('Cómo se juega', () => {
  it('seis tarjetas con las cifras de las reglas', () => {
    const t = tarjetasComoSeJuega(REGLAS);
    expect(t).toHaveLength(6);
    expect(t[0]!.texto).toContain(`${REGLAS.prestigioMeta} de prestigio`);
    expect(t[3]!.texto).toContain(`hasta ${REGLAS.deposito.topeBase} de cada bien`);
    expect(t[4]!.texto).toContain(`${REGLAS.fundar.moneda} monedas`);
    expect(t[5]!.texto).toContain(`${REGLAS.mejora[2]!.costo.piedra} de piedra`);
  });
});
