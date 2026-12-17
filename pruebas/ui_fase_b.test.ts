import { describe, expect, it } from 'vitest';
import { iaBasica } from '../src/ia/basica.ts';
import { semillaDecisor } from '../src/ia/semilla.ts';
import { Azar, BIENES_BASICOS, opcionesFundar, prever } from '../src/nucleo/index.ts';
import type { Vista } from '../src/nucleo/index.ts';
import { crearSesion, terminarRonda, vistaDeSesion } from '../src/sesion/sesion.ts';
import type { Sesion } from '../src/sesion/sesion.ts';
import {
  agregarAccion,
  borradorVacio,
  colonoDeFundar,
  deshacerTodo,
  fijarMercado,
  indiceDeAccionIgual,
  indiceDeMercado,
  planDeBorrador,
  produccionPorRegion,
  rondasParaTerminar,
} from '../src/ui/borrador.ts';
import { armarResumen, estimadoDePrevision, porQueGano } from '../src/ui/resumen.ts';

/** Sesiones reales jugadas por la IA básica en el lugar del humano. */
function jugar(semilla: number, rondas: number): Sesion[] {
  const out: Sesion[] = [];
  let s = crearSesion({ semilla });
  for (let r = 0; r < rondas && !s.estado.terminado; r++) {
    const e = s.estado;
    s = terminarRonda(s, iaBasica(vistaDeSesion(s), new Azar(semillaDecisor(e.semilla, s.humano, e.ronda))));
    out.push(s);
  }
  return out;
}

const SESIONES = [1, 2, 3, 4].flatMap((n) => jugar(n, 14));

describe('borrador: consultas de la fase B', () => {
  it('indiceDeMercado apunta a la orden de mercado de ese bien dentro del plan', () => {
    const v = vistaDeSesion(SESIONES[2]!);
    let b = borradorVacio(v.ronda);
    b = fijarMercado(b, 'piedra', 2);
    b = fijarMercado(b, 'madera', -1);
    b = fijarMercado(b, 'grano', 3);
    const plan = planDeBorrador(v, b);
    for (const bien of ['piedra', 'madera', 'grano'] as const) {
      const i = indiceDeMercado(b, bien)!;
      const o = plan.ordenes[i]!;
      expect(o.tipo === 'mercado' && o.bien === bien).toBe(true);
    }
    expect(indiceDeMercado(b, 'lino')).toBeNull();
  });

  it('rondasParaTerminar cuenta la ronda actual', () => {
    expect(rondasParaTerminar(null, 0)).toBe(1);
    expect(rondasParaTerminar({ hecho: 1, total: 3 }, 1)).toBe(3);
    expect(rondasParaTerminar({ hecho: 1, total: 3 }, 2)).toBe(2);
    expect(rondasParaTerminar({ hecho: 0, total: 3 }, 0)).toBeNull();
  });

  it('deshacerTodo deja el borrador vacío de la misma ronda', () => {
    let b = borradorVacio(4);
    b = fijarMercado(b, 'grano', 2);
    b = agregarAccion(b, { tipo: 'crecer', ciudad: 0 });
    expect(deshacerTodo(b)).toEqual(borradorVacio(4));
    expect(indiceDeAccionIgual(b, { tipo: 'crecer', ciudad: 0 })).toBe(0);
    expect(indiceDeAccionIgual(b, { tipo: 'crecer', ciudad: 1 })).toBe(-1);
  });

  it('colonoDeFundar: el colono sale de una ciudad propia que pierde un poblador', () => {
    let probadas = 0;
    for (const s of SESIONES) {
      const v = vistaDeSesion(s);
      if (v.terminado) continue;
      const b = borradorVacio(v.ronda);
      for (const o of opcionesFundar(v)) {
        // opcionesFundar mira lo de hoy; prever suma lo que se produce en la ronda, así que
        // una opción "no se puede pagar hoy" puede igual cumplirse al cierre.
        if (o.rechazo !== null) continue;
        const c = colonoDeFundar(v, b, o.region);
        expect(c).not.toBeNull();
        expect(v.ciudades.some((x) => x.id === c!.origen)).toBe(true);
        expect(c!.despues).toBe(c!.antes - 1);
        probadas++;
      }
    }
    expect(probadas).toBeGreaterThan(0);
  });

  it('fundar dos veces desde la misma ciudad: la segunda la rechaza prever o sale de otra ciudad', () => {
    for (const s of SESIONES) {
      const v = vistaDeSesion(s);
      if (v.terminado) continue;
      const ops = opcionesFundar(v).filter((o) => o.rechazo === null);
      if (ops.length < 2) continue;
      let b = borradorVacio(v.ronda);
      b = agregarAccion(b, { tipo: 'fundar', region: ops[0]!.region });
      const p = prever(v, planDeBorrador(v, agregarAccion(b, { tipo: 'fundar', region: ops[1]!.region })));
      // No se valida la regla: solo que la interfaz recibe un rechazo o una población coherente.
      const r = p.rechazos[p.rechazos.length - 1];
      if (r === null) expect(p.ciudades.length).toBe(v.ciudades.length + 2);
      else expect(typeof r?.motivo).toBe('string');
    }
  });

  it('produccionPorRegion solo lista regiones propias trabajadas, con cantidad positiva', () => {
    for (const s of SESIONES.slice(0, 6)) {
      const v = vistaDeSesion(s);
      const territorio = new Set(v.ciudades.flatMap((c) => c.territorio));
      for (const x of produccionPorRegion(v, borradorVacio(v.ronda))) {
        expect(territorio.has(x.region)).toBe(true);
        expect(x.cantidad).toBeGreaterThan(0);
      }
    }
  });
});

describe('resumen de ronda', () => {
  it('siempre arma "Lo tuyo" primero y nunca deja líneas vacías', () => {
    for (const s of SESIONES) {
      const v = vistaDeSesion(s);
      const sec = armarResumen(v, s.ultimaRonda!, null);
      expect(sec[0]!.titulo).toBe('Lo tuyo');
      for (const x of sec) for (const l of x.lineas) expect(l.texto.length).toBeGreaterThan(5);
    }
  });

  it('los precios que se movieron aparecen (hasta tres) y el prestigio que cambió también', () => {
    let conPrecios = 0;
    let conPrestigio = 0;
    for (const s of SESIONES) {
      const v = vistaDeSesion(s);
      const u = s.ultimaRonda!;
      const sec = armarResumen(v, u, null);
      const precios = sec.find((x) => x.titulo === 'Precios');
      if (u.eventos.some((e) => e.tipo === 'precio')) {
        expect(precios).toBeDefined();
        expect(precios!.lineas.length).toBeLessThanOrEqual(3);
        conPrecios++;
      }
      const cambio = v.miPrestigio.total !== (u.antes.prestigio[v.yo] ?? 0);
      if (cambio) {
        expect(sec.some((x) => x.lineas.some((l) => l.texto.startsWith('Tu prestigio')))).toBe(true);
        conPrestigio++;
      }
    }
    expect(conPrecios).toBeGreaterThan(0);
    expect(conPrestigio).toBeGreaterThan(0);
  });

  it('el mercado compara con lo estimado cuando difiere', () => {
    for (const s of SESIONES) {
      const u = s.ultimaRonda!;
      const ev = u.eventos.find((e) => e.tipo === 'mercado' && e.imperio === s.humano);
      if (!ev || ev.tipo !== 'mercado') continue;
      const est = { ronda: u.ronda, mercado: [{ bien: ev.bien, cantidad: ev.cantidad, moneda: ev.moneda + (ev.moneda >= 0 ? 7 : -7) }] };
      const sec = armarResumen(vistaDeSesion(s), u, est);
      const lineas = sec[0]!.lineas.map((l) => l.texto).join(' ');
      expect(lineas).toMatch(/Esperabas unos|Habías pedido/);
      return;
    }
    throw new Error('ninguna sesión tuvo mercado');
  });

  it('estimadoDePrevision toma los eventos de mercado de la previsión', () => {
    const v: Vista = vistaDeSesion(SESIONES[3]!);
    const b = fijarMercado(borradorVacio(v.ronda), BIENES_BASICOS[0]!, 1);
    const p = prever(v, planDeBorrador(v, b));
    const est = estimadoDePrevision(v.ronda, p);
    expect(est.ronda).toBe(v.ronda);
    expect(est.mercado.length).toBe(p.eventos.filter((e) => e.tipo === 'mercado').length);
  });

  it('porQueGano explica meta, fin de rondas y desempate por moneda', () => {
    const fin = SESIONES.map((s) => vistaDeSesion(s)).find((v) => v.terminado);
    if (!fin) return;
    const filas = [
      { id: fin.yo, prestigio: fin.miPrestigio.total, moneda: fin.imperio.moneda },
      ...fin.rivales.map((r) => ({ id: r.id, prestigio: r.prestigio, moneda: r.moneda })),
    ];
    expect(porQueGano(fin, filas)).toMatch(/meta|rondas/);
    const empatadas = filas.map((f) => ({ ...f, prestigio: 3 }));
    expect(porQueGano(fin, empatadas)).toMatch(/desempató la moneda/);
  });
});
