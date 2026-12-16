/**
 * Resolucion de una ronda, pasos 0 a 8. Ver "COMO SE RESUELVE UNA RONDA" en index.ts.
 *
 * Pureza: se copian en profundidad las partes del estado que cambian (imperios, ciudades,
 * mercado). Reglas, mapa y clima no cambian nunca despues de crearPartida y se comparten.
 */
import { divPiso } from './aritmetica.ts';
import { Azar } from './azar.ts';
import { calcularEjecucion, calcularPrecioNuevo, costoCrecer, cupoMercado, monedaNeta, prestigio, rindeConClima, topeDeposito } from './consultas.ts';
import { copiarPrecios } from './crear.ts';
import { BIENES, BIENES_BASICOS } from './tipos.ts';
import type {
  Bien,
  BienBasico,
  Canasta,
  Ciudad,
  CiudadId,
  Estado,
  Evento,
  ImperioId,
  Obra,
  Orden,
  Plan,
  Rechazo,
  RegionId,
  ResultadoRonda,
  Tarea,
} from './tipos.ts';
import { analizarFundacion, rechazo, territorioNuevo, validarOrden } from './validar.ts';

function copiarTarea(t: Tarea): Tarea {
  return t.tarea === 'region' ? { tarea: 'region', region: t.region } : { tarea: 'obra' };
}

function copiarObra(o: Obra): Obra {
  return o.tipo === 'edificio'
    ? { tipo: 'edificio', edificio: o.edificio, hecho: o.hecho, total: o.total }
    : { tipo: 'mejora', hecho: o.hecho, total: o.total };
}

function copiarOrden(o: Orden): Orden {
  return structuredClone(o);
}

function descontar(deposito: Record<Bien, number>, costo: Canasta): void {
  for (const b of BIENES) deposito[b] -= costo[b] ?? 0;
}

/** Orden de mercado ya recortada (paso 3a), con su indice en el plan. */
interface OrdenMercado {
  bien: Bien;
  n: number;
  i: number;
}

/** Una orden con su indice en el plan del imperio. */
interface Anotada {
  orden: Orden;
  i: number;
}

/**
 * Lo mismo que ResultadoRonda, mas el resultado de cada orden de cada plan y el cupo de
 * mercado consumido. Lo usa prever(); resolverRonda() devuelve solo estado y eventos.
 */
export interface ResolucionDetallada extends ResultadoRonda {
  /**
   * resultados[imperio][i]: null si la orden i del plan se cumplio (aunque sea recortada),
   * o el rechazo. Incluye las que el nucleo recorta a 0 o ignora sin evento:
   * mercado sin cupo ('sin_cupo'), venta sin existencias ('faltan_bienes'), compra sin
   * plata ('falta_moneda'), crecer sin grano o con hambre ('faltan_bienes').
   */
  resultados: (Rechazo | null)[][];
  /** Cupo de mercado consumido en el paso 3a, por imperio. */
  cupoUsado: number[];
}

export function resolverRonda(entrada: Estado, planes: readonly Plan[]): ResultadoRonda {
  const { estado, eventos } = resolverRondaDetallada(entrada, planes);
  return { estado, eventos };
}

const NO_CRECE_SIN_GRANO: Rechazo = { codigo: 'faltan_bienes', motivo: 'No sobra grano para crecer después de comer.' };
const NO_CRECE_CON_HAMBRE: Rechazo = { codigo: 'faltan_bienes', motivo: 'Con hambre la ciudad no crece.' };

export function resolverRondaDetallada(entrada: Estado, planes: readonly Plan[]): ResolucionDetallada {
  if (entrada.terminado) throw new Error('La partida ya terminó');
  if (planes.length !== entrada.imperios.length) {
    throw new Error(`Hace falta un plan por imperio: hay ${entrada.imperios.length} imperios y ${planes.length} planes`);
  }

  const estado: Estado = {
    ...entrada,
    imperios: structuredClone(entrada.imperios),
    ciudades: structuredClone(entrada.ciudades),
    mercado: structuredClone(entrada.mercado),
  };
  const R = estado.reglas;
  const N = estado.ronda;
  const a = new Azar(estado.azar);
  const eventos: Evento[] = [];
  const ids: ImperioId[] = estado.imperios.map((i) => i.id);
  const resultados: (Rechazo | null)[][] = ids.map((id) => (planes[id] as Plan).ordenes.map(() => null));
  const cupoUsado: number[] = ids.map(() => 0);
  /** Rechazo con evento. */
  const rechazar = (imperio: ImperioId, o: Anotada, r: Rechazo): void => {
    resultados[imperio]![o.i] = r;
    eventos.push({ tipo: 'rechazo', imperio, orden: copiarOrden(o.orden), rechazo: r });
  };
  /** Orden que no se cumple y que el nucleo descarta sin evento (solo queda en resultados). */
  const marcar = (imperio: ImperioId, i: number, r: Rechazo): void => {
    resultados[imperio]![i] = r;
  };

  // ---------- Paso 0: clima ----------
  const climaId = estado.clima.secuencia[N - 1];
  if (climaId === undefined) throw new Error(`No hay clima para la ronda ${N}`);
  eventos.push({ tipo: 'clima', clima: climaId });

  // ---------- Paso 1: asignaciones (y se anotan las demas ordenes) ----------
  const ordenesMercado: Anotada[][] = ids.map(() => []);
  const ordenesObra: Anotada[][] = ids.map(() => []);
  const ordenesCrecer: Anotada[][] = ids.map(() => []);
  for (const id of ids) {
    const plan = planes[id] as Plan;
    plan.ordenes.forEach((orden, i) => {
      const o: Anotada = { orden, i };
      switch (orden.tipo) {
        case 'asignar': {
          const r = validarOrden(estado, id, orden);
          if (r !== null) rechazar(id, o, r);
          else (estado.ciudades[orden.ciudad] as Ciudad).tareas = orden.tareas.map(copiarTarea);
          break;
        }
        case 'mercado':
          ordenesMercado[id]!.push(o);
          break;
        case 'construir':
        case 'mejorar':
        case 'fundar':
          ordenesObra[id]!.push(o);
          break;
        case 'crecer':
          ordenesCrecer[id]!.push(o);
          break;
      }
    });
  }

  // ---------- Paso 2: produccion ----------
  const producido: Record<BienBasico, number>[] = ids.map(() => ({ grano: 0, madera: 0, piedra: 0, cobre: 0, lino: 0 }));
  const obraEjecutada = new Map<CiudadId, number>();
  for (const ciudad of estado.ciudades) {
    const activas = Math.max(0, ciudad.poblacion - ciudad.hambrientos);
    const ejecutadas = ciudad.tareas.slice(0, activas);
    let obras = 0;
    for (const t of ejecutadas) {
      if (t.tarea === 'obra') {
        obras++;
        continue;
      }
      const region = estado.mapa.regiones[t.region];
      if (region === undefined) continue;
      const rinde = rindeConClima(R, region, climaId);
      (producido[ciudad.imperio] as Record<BienBasico, number>)[region.bien] += rinde;
    }
    obraEjecutada.set(ciudad.id, obras);
  }
  for (const id of ids) {
    const imp = estado.imperios[id]!;
    const prod = producido[id]!;
    for (const b of BIENES_BASICOS) {
      if (prod[b] > 0) {
        imp.deposito[b] += prod[b];
        eventos.push({ tipo: 'produccion', imperio: id, bien: b, cantidad: prod[b] });
      }
    }
  }

  // ---------- Paso 3: mercado ----------
  const apertura = copiarPrecios(estado.mercado.precio);
  const diferencial = R.mercado.diferencialPct;
  // a) Recortes tentativos.
  const ventas: OrdenMercado[][] = ids.map(() => []);
  const compras: OrdenMercado[][] = ids.map(() => []);
  for (const id of ids) {
    const imp = estado.imperios[id]!;
    let cupo = cupoMercado(estado, id);
    const comprometido: Partial<Record<Bien, number>> = {};
    const cupoInicial = cupo;
    const tentativas: { bien: Bien; n: number; venta: boolean; i: number }[] = [];
    for (const o of ordenesMercado[id]!) {
      const orden = o.orden;
      if (orden.tipo !== 'mercado') continue;
      const r = validarOrden(estado, id, orden);
      if (r !== null) {
        rechazar(id, o, r);
        continue;
      }
      const venta = orden.cantidad < 0;
      let n = Math.min(Math.abs(orden.cantidad), cupo);
      if (venta) n = Math.min(n, imp.deposito[orden.bien] - (comprometido[orden.bien] ?? 0));
      n = Math.max(0, n);
      if (n === 0) marcar(id, o.i, rechazo(cupo === 0 ? 'sin_cupo' : 'faltan_bienes'));
      cupo -= n;
      if (venta) comprometido[orden.bien] = (comprometido[orden.bien] ?? 0) + n;
      tentativas.push({ bien: orden.bien, n, venta, i: o.i });
    }
    cupoUsado[id] = cupoInicial - cupo;
    let presupuesto = imp.moneda;
    for (const t of tentativas) {
      if (t.venta) presupuesto += divPiso(t.n * apertura[t.bien] * (100 - diferencial), 100);
    }
    for (const t of tentativas) {
      if (!t.venta && t.n > 0) {
        t.n = Math.min(t.n, divPiso(presupuesto, apertura[t.bien]));
        presupuesto -= t.n * apertura[t.bien];
        if (t.n === 0) marcar(id, t.i, rechazo('falta_moneda'));
      }
      if (t.n > 0) (t.venta ? ventas[id]! : compras[id]!).push({ bien: t.bien, n: t.n, i: t.i });
    }
  }
  // b) Precio de ejecucion por bien.
  const netoTentativo = {} as Record<Bien, number>;
  for (const b of BIENES) netoTentativo[b] = 0;
  for (const id of ids) {
    for (const v of ventas[id]!) netoTentativo[v.bien] -= v.n;
    for (const c of compras[id]!) netoTentativo[c.bien] += c.n;
  }
  const ejec = {} as Record<Bien, number>;
  for (const b of BIENES) ejec[b] = calcularEjecucion(R, apertura[b], netoTentativo[b]);
  const netoReal = {} as Record<Bien, number>;
  for (const b of BIENES) netoReal[b] = 0;
  // c) Ventas.
  for (const id of ids) {
    const imp = estado.imperios[id]!;
    for (const v of ventas[id]!) {
      const cobro = divPiso(v.n * ejec[v.bien] * (100 - diferencial), 100);
      imp.deposito[v.bien] -= v.n;
      imp.moneda += cobro;
      netoReal[v.bien] -= v.n;
      eventos.push({ tipo: 'mercado', imperio: id, bien: v.bien, cantidad: -v.n, moneda: cobro });
    }
  }
  // d) Compras.
  for (const id of ids) {
    const imp = estado.imperios[id]!;
    for (const c of compras[id]!) {
      const n = Math.min(c.n, divPiso(imp.moneda, ejec[c.bien]));
      if (n <= 0) {
        marcar(id, c.i, rechazo('falta_moneda'));
        continue;
      }
      const pago = n * ejec[c.bien];
      imp.moneda -= pago;
      imp.deposito[c.bien] += n;
      netoReal[c.bien] += n;
      eventos.push({ tipo: 'mercado', imperio: id, bien: c.bien, cantidad: n, moneda: -pago });
    }
  }
  // e) Precio nuevo.
  for (const b of BIENES) {
    const nuevo = calcularPrecioNuevo(R, b, apertura[b], netoReal[b]);
    estado.mercado.precio[b] = nuevo;
    if (nuevo !== apertura[b]) eventos.push({ tipo: 'precio', bien: b, antes: apertura[b], despues: nuevo });
  }
  estado.mercado.precioAnterior = apertura;

  // ---------- Paso 4: obras y fundaciones ----------
  const ordenImperios = a.mezclar(ids);
  for (const id of ordenImperios) {
    const imp = estado.imperios[id]!;
    for (const o of ordenesObra[id]!) {
      const orden = o.orden;
      const r = validarOrden(estado, id, orden);
      if (r !== null) {
        rechazar(id, o, r);
        continue;
      }
      if (orden.tipo === 'construir') {
        const ciudad = estado.ciudades[orden.ciudad]!;
        const costo = R.edificios[orden.edificio];
        descontar(imp.deposito, costo.costo);
        ciudad.obra = { tipo: 'edificio', edificio: orden.edificio, hecho: 0, total: costo.trabajo };
        eventos.push({ tipo: 'obraIniciada', imperio: id, ciudad: ciudad.id, obra: copiarObra(ciudad.obra) });
      } else if (orden.tipo === 'mejorar') {
        const ciudad = estado.ciudades[orden.ciudad]!;
        const mejora = R.mejora[(ciudad.nivel + 1) as 1 | 2 | 3]!;
        descontar(imp.deposito, mejora.costo);
        ciudad.obra = { tipo: 'mejora', hecho: 0, total: mejora.trabajo };
        eventos.push({ tipo: 'obraIniciada', imperio: id, ciudad: ciudad.id, obra: copiarObra(ciudad.obra) });
      } else if (orden.tipo === 'fundar') {
        const analisis = analizarFundacion(estado, id, orden.region);
        if ('rechazo' in analisis) {
          rechazar(id, o, analisis.rechazo);
          continue;
        }
        descontar(imp.deposito, R.fundar.costo);
        imp.moneda -= analisis.moneda;
        const region = orden.region;
        const territorio = territorioNuevo(estado, region);
        const poblacion = R.fundar.poblacionInicial;
        const nueva: Ciudad = {
          id: estado.ciudades.length,
          imperio: id,
          region,
          nivel: 1,
          poblacion,
          hambrientos: 0,
          territorio,
          tareas: poblacion >= 1 ? [{ tarea: 'region', region }] : [],
          edificios: [],
          obra: null,
        };
        // Los colonos salen de la ciudad de origen.
        const origen = estado.ciudades[analisis.origen]!;
        origen.poblacion -= R.fundar.colonos;
        if (origen.tareas.length > origen.poblacion) origen.tareas = origen.tareas.slice(0, origen.poblacion);
        origen.hambrientos = Math.min(origen.hambrientos, origen.poblacion);
        estado.ciudades.push(nueva);
        eventos.push({ tipo: 'fundacion', imperio: id, ciudad: nueva.id, region, origen: origen.id });
      }
    }
  }
  // c) Avance.
  for (const ciudad of estado.ciudades) {
    if (ciudad.obra === null) continue;
    ciudad.obra.hecho += obraEjecutada.get(ciudad.id) ?? 0;
    if (ciudad.obra.hecho >= ciudad.obra.total) {
      const terminada = copiarObra(ciudad.obra);
      if (terminada.tipo === 'edificio') ciudad.edificios.push(terminada.edificio);
      else ciudad.nivel = Math.min(3, ciudad.nivel + 1) as 1 | 2 | 3;
      ciudad.obra = null;
      ciudad.tareas = ciudad.tareas.filter((t) => t.tarea !== 'obra');
      eventos.push({ tipo: 'obraTerminada', imperio: ciudad.imperio, ciudad: ciudad.id, obra: terminada });
    }
  }

  // ---------- Paso 5: alimentacion ----------
  const tuvoHambre: boolean[] = ids.map(() => false);
  for (const id of ids) {
    const imp = estado.imperios[id]!;
    const propias = estado.ciudades.filter((c) => c.imperio === id);
    const poblacionTotal = propias.reduce((s, c) => s + c.poblacion, 0);
    const necesita = poblacionTotal * R.granoPorPoblador;
    const come = Math.min(imp.deposito.grano, necesita);
    imp.deposito.grano -= come;
    eventos.push({ tipo: 'consumo', imperio: id, grano: come });
    for (const c of propias) c.hambrientos = 0;
    const falta = necesita - come;
    if (falta <= 0) continue;
    tuvoHambre[id] = true;
    let sinComer = Math.min(poblacionTotal, Math.ceil(falta / R.granoPorPoblador));
    const orden = propias.slice().sort((x, y) => y.poblacion - x.poblacion || x.id - y.id);
    while (sinComer > 0) {
      let repartio = false;
      for (const c of orden) {
        if (sinComer === 0) break;
        if (c.hambrientos < c.poblacion) {
          c.hambrientos++;
          sinComer--;
          repartio = true;
        }
      }
      if (!repartio) break;
    }
    for (const c of propias) {
      if (c.hambrientos > 0) eventos.push({ tipo: 'hambre', imperio: id, ciudad: c.id, pobladores: c.hambrientos });
    }
  }

  // ---------- Paso 6: crecimiento ----------
  for (const id of ids) {
    const imp = estado.imperios[id]!;
    const pedidas = new Set<CiudadId>();
    for (const o of ordenesCrecer[id]!) {
      const orden = o.orden;
      if (orden.tipo !== 'crecer') continue;
      // La repeticion se mira primero: si la primera orden hizo crecer la ciudad hasta su
      // tope, la segunda es 'crecer_repetido' y no 'tope_poblacion'.
      if (pedidas.has(orden.ciudad)) {
        rechazar(id, o, rechazo('crecer_repetido'));
        continue;
      }
      pedidas.add(orden.ciudad);
      const r = validarOrden(estado, id, orden);
      if (r !== null) {
        rechazar(id, o, r);
        continue;
      }
      const ciudad = estado.ciudades[orden.ciudad]!;
      const costo = costoCrecer(estado, ciudad.id);
      if (tuvoHambre[id]) {
        marcar(id, o.i, NO_CRECE_CON_HAMBRE);
        continue;
      }
      if (imp.deposito.grano < costo) {
        marcar(id, o.i, NO_CRECE_SIN_GRANO);
        continue;
      }
      imp.deposito.grano -= costo;
      ciudad.poblacion += 1;
      eventos.push({ tipo: 'crecimiento', imperio: id, ciudad: ciudad.id });
    }
  }

  // ---------- Paso 7: deposito ----------
  for (const id of ids) {
    const imp = estado.imperios[id]!;
    const tope = topeDeposito(estado, id);
    for (const b of BIENES) {
      if (imp.deposito[b] > tope) {
        const cantidad = imp.deposito[b] - tope;
        imp.deposito[b] = tope;
        eventos.push({ tipo: 'desperdicio', imperio: id, bien: b, cantidad });
      }
    }
  }

  // ---------- Paso 8: cierre ----------
  const prestigios = ids.map((id) => prestigio(estado, id).total);
  if (prestigios.some((p) => p >= R.prestigioMeta) || N === R.rondasMax) {
    let ganador = ids[0]!;
    for (const id of ids) {
      const p = prestigios[id]!;
      const pg = prestigios[ganador]!;
      if (p > pg || (p === pg && monedaNeta(estado, id) > monedaNeta(estado, ganador))) ganador = id;
    }
    estado.terminado = true;
    estado.ganador = ganador;
    eventos.push({ tipo: 'fin', ganador });
  } else {
    estado.ronda = N + 1;
  }
  estado.azar = a.estado();
  return { estado, eventos, resultados, cupoUsado };
}
