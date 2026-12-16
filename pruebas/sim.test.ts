import { describe, expect, it } from 'vitest';
import { REGLAS } from '../src/datos/reglas.ts';
import { iaAutarquica } from '../src/ia/autarquica.ts';
import { iaBasica } from '../src/ia/basica.ts';
import { BIENES_BASICOS } from '../src/nucleo/index.ts';
import { agregarVariante } from '../src/sim/metricas.ts';
import { jugarPartida, semillaDecisor } from '../src/sim/partida.ts';

const cuatro = [iaBasica, iaBasica, iaBasica, iaBasica];

describe('jugarPartida', () => {
  it('es determinista (estado final y metricas)', () => {
    for (const s of [1, 17, 99]) {
      const a = jugarPartida({ semilla: s, decisores: cuatro });
      const b = jugarPartida({ semilla: s, decisores: cuatro });
      expect(JSON.stringify(a.estado)).toBe(JSON.stringify(b.estado));
      expect(a.rondas).toEqual(b.rondas);
    }
  });

  it('acepta reglas de variante sin tocar REGLAS', () => {
    const reglas = structuredClone(REGLAS);
    reglas.prestigioMeta = 1;
    const r = jugarPartida({ semilla: 5, reglas, decisores: cuatro });
    expect(r.estado.reglas.prestigioMeta).toBe(1);
    expect(REGLAS.prestigioMeta).toBe(10);
    expect(r.partida.motivo).toBe('meta');
    expect(r.partida.rondaFinal).toBeLessThan(REGLAS.rondasMax);
  });

  it('la semilla del azar de cada decisor depende de (semilla, imperio, ronda)', () => {
    const vistas = new Set<number>();
    for (let i = 0; i < 4; i++) for (let r = 1; r <= 24; r++) vistas.add(semillaDecisor(123, i, r));
    expect(vistas.size).toBe(96);
    expect(semillaDecisor(123, 2, 5)).toBe(semillaDecisor(123, 2, 5));
  });

  it('las metricas cuadran con los eventos y con el estado', () => {
    const r = jugarPartida({ semilla: 11, decisores: [iaBasica, iaAutarquica, iaBasica, iaAutarquica], guardarEventos: true });
    const eventos = r.eventos!;
    expect(eventos.length).toBe(r.rondas.length);
    let totalProducido = 0;
    let totalMetrica = 0;
    r.rondas.forEach((m, k) => {
      const evs = eventos[k]!;
      for (const b of BIENES_BASICOS) {
        const prod = evs.filter((e) => e.tipo === 'produccion' && e.bien === b).reduce((s, e) => s + (e.tipo === 'produccion' ? e.cantidad : 0), 0);
        expect(m.produccion[b]).toBe(prod);
        totalProducido += prod;
        totalMetrica += m.produccion[b];
        const compras = evs.reduce((s, e) => s + (e.tipo === 'mercado' && e.bien === b && e.cantidad > 0 ? e.cantidad : 0), 0);
        const ventas = evs.reduce((s, e) => s + (e.tipo === 'mercado' && e.bien === b && e.cantidad < 0 ? -e.cantidad : 0), 0);
        expect(m.comprado[b]).toBe(compras);
        expect(m.vendido[b]).toBe(ventas);
      }
      const consumo = evs.reduce((s, e) => s + (e.tipo === 'consumo' ? e.grano : 0), 0);
      expect(m.consumoGrano).toBe(consumo);
      const hambre = evs.reduce((s, e) => s + (e.tipo === 'hambre' ? e.pobladores : 0), 0);
      expect(m.hambrientos).toBe(hambre);
      expect(m.consumoGrano + hambre).toBeLessThanOrEqual(m.granoNecesario);
      const rechazos = evs.filter((e) => e.tipo === 'rechazo').length;
      expect(Object.values(m.rechazos).reduce((s, n) => s + (n ?? 0), 0)).toBe(rechazos);
      expect(m.ordenes).toBe(r.planes![k]!.reduce((s, p) => s + p.ordenes.length, 0));
    });
    expect(totalMetrica).toBe(totalProducido);
    expect(totalProducido).toBeGreaterThan(0);
    // La ultima ronda medida coincide con el estado final.
    const ultima = r.rondas[r.rondas.length - 1]!;
    r.estado.imperios.forEach((imp, i) => {
      expect(ultima.porImperio[i]!.moneda).toBe(imp.moneda);
      expect(ultima.porImperio[i]!.ciudades).toBe(r.estado.ciudades.filter((c) => c.imperio === i).length);
      expect(r.partida.monedaFinal[i]).toBe(imp.moneda);
    });
    expect(r.partida.ganador).toBe(r.estado.ganador);
    expect(r.partida.decisores).toEqual(['ia0', 'ia1', 'ia2', 'ia3']);
  });

  it('agregarVariante resume bien una tanda chica', () => {
    const datos = [1, 2, 3].map((s) => {
      const r = jugarPartida({ semilla: s, decisores: cuatro, nombres: ['basica', 'basica', 'basica', 'basica'] });
      return { rondas: r.rondas, partida: r.partida };
    });
    const v = agregarVariante(
      { nombre: 'x', descripcion: 'x', partidas: 3, semillas: { desde: 1, hasta: 3 }, asientos: '4 x basica', reglas: REGLAS, opcionesMapa: {}, errores: [] },
      datos,
    );
    expect(v.partidasSinError).toBe(3);
    expect(v.porRonda.ronda.length).toBe(REGLAS.rondasMax);
    expect(v.porRonda.partidasEnRonda[0]).toBe(3);
    expect(v.porRonda.imperio.moneda[0]!.n).toBe(12);
    expect(v.porPartida.victoriasPorAsiento.victorias.reduce((s, x) => s + x, 0)).toBe(3);
    expect(v.porPartida.porTipoIa['basica']!.asientos).toBe(12);
    const r1 = v.porRonda.precio.grano[0]!;
    expect(r1.p10! <= r1.mediana! && r1.mediana! <= r1.p90!).toBe(true);
  });
});
