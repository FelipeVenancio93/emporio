/**
 * LOGICA COMUN DE LOS RIVALES DE IA (Hito 1).
 *
 * `crearDecisor({ usarMercado })` arma un Decisor. La IA basica lo usa con mercado y la
 * autarquica sin mercado: es la misma cabeza, asi la diferencia medida entre las dos es
 * exactamente lo que vale comerciar.
 *
 * Solo mira la Vista. No usa Math.random ni Date: el unico azar es el Azar recibido, y se
 * usa solo para desempatar destinos de fundacion con el mismo puntaje.
 *
 * Como decide una ronda (todo sobre la Vista de la ronda N):
 *  1. Produccion estimada. El clima de esta ronda ya se conoce (climaActual) y la
 *     produccion del paso 2 es determinista, asi que la IA calcula exactamente cuanto va a
 *     producir con las tareas que elige (respetando que los hambrientos tiran abajo las
 *     ultimas tareas de la lista).
 *  2. Proyectos deseados, en orden de prioridad:
 *       a) mejorar a Ciudad toda ciudad que puede (da prestigio);
 *       b) fundar una colonia en la mejor region libre al alcance;
 *       c) almacen, si se esta perdiendo bien por el tope del deposito;
 *       d) mercado (solo la basica), si quiere operar mas de lo que el cupo le deja.
 *     Un proyecto se emite si el deposito despues de producir (sin contar compras, que
 *     pueden quedar recortadas) cubre su costo. Si no alcanza, queda "pendiente": sus
 *     bienes se reservan (los proyectos de menor prioridad no se los comen), orientan a los
 *     pobladores y son lo que la basica sale a comprar. Un pendiente que el imperio no
 *     puede conseguir nunca (la autarquica sin regiones de ese bien) no reserva nada.
 *  3. Pobladores: primero el grano necesario para comer (con colchon segun el pronostico),
 *     en el primer lugar de la lista; despues la obra; despues el resto por valor marginal
 *     (rinde x precio, mas alto si falta para un proyecto, casi nulo si se pierde por tope).
 *     Proyectos y asignacion se recalculan hasta que el conjunto emitido sea consistente con
 *     la produccion de la asignacion final.
 *  4. Crecer si el grano que queda despues de comer paga el crecimiento y la capacidad de
 *     producir grano alcanza para la poblacion nueva (o el deposito cubre la diferencia).
 *  5. Mercado (solo la basica), con el cupo como limite y en este orden: comprar el grano
 *     que falta para comer; vender lo que se perderia por el tope; comprar lo que falta
 *     para el proyecto pendiente; vender el sobrante. Nunca compra y vende el mismo bien,
 *     ni gasta la moneda reservada para una fundacion emitida.
 */
import { BIENES, BIENES_BASICOS, cupoMercado, precioEjecucion, topeDeposito, validarOrden } from '../nucleo/index.ts';
import type {
  Azar,
  Bien,
  BienBasico,
  Canasta,
  Ciudad,
  Clima,
  Decisor,
  Edificio,
  Orden,
  Plan,
  Region,
  RegionId,
  Reglas,
  Tarea,
  Vista,
} from '../nucleo/index.ts';

export interface OpcionesIa {
  /** false: nunca manda ordenes de mercado ni construye mercados (IA autarquica). */
  usarMercado: boolean;
}

type Cuenta = Record<Bien, number>;

function cuentaCero(): Cuenta {
  const c = {} as Cuenta;
  for (const b of BIENES) c[b] = 0;
  return c;
}

function sumarCanasta(destino: Cuenta, canasta: Canasta, factor = 1): void {
  for (const b of BIENES) destino[b] += (canasta[b] ?? 0) * factor;
}

function cubre(disponible: Cuenta, costo: Canasta): boolean {
  for (const b of BIENES) if ((costo[b] ?? 0) > disponible[b]) return false;
  return true;
}

interface Proyecto {
  orden: Orden;
  /** Ciudad donde queda la obra (null para fundar). */
  ciudad: number | null;
  costo: Canasta;
  moneda: number;
  /** Trabajo de obra que pide (0 para fundar). */
  trabajo: number;
}

/** Datos fijos de la ronda, calculados una vez. */
interface Contexto {
  v: Vista;
  R: Reglas;
  usarMercado: boolean;
  tope: number;
  cupo: number;
  clima: Clima | undefined;
  climaProx: Clima | undefined;
  ciudades: Ciudad[];
  poblacionTotal: number;
  /** Regiones que ya son territorio de alguna ciudad (propia o rival). */
  ocupadas: Set<RegionId>;
  /** Bienes que tengo en algun territorio propio. */
  tengo: Set<BienBasico>;
}

function region(ctx: Contexto, id: RegionId): Region {
  const r = ctx.v.mapa.regiones[id];
  if (r === undefined) throw new Error(`IA: region inexistente ${id}`);
  return r;
}

function rinde(R: Reglas, r: Region, clima: Clima | undefined): number {
  return Math.max(0, r.calidad * R.rindeFactor[r.bien] + (clima?.efecto[r.bien] ?? 0));
}

function armarContexto(v: Vista, opciones: OpcionesIa): Contexto {
  const R = v.reglas;
  const ciudades = v.ciudades.slice().sort((a, b) => a.id - b.id);
  const ocupadas = new Set<RegionId>();
  for (const c of [...v.ciudades, ...v.ciudadesRivales]) for (const t of c.territorio) ocupadas.add(t);
  const tengo = new Set<BienBasico>();
  for (const c of ciudades) for (const t of c.territorio) tengo.add(v.mapa.regiones[t]!.bien);
  return {
    v,
    R,
    usarMercado: opciones.usarMercado,
    tope: topeDeposito(v, v.yo),
    cupo: opciones.usarMercado ? cupoMercado(v, v.yo) : 0,
    clima: R.climas.find((k) => k.id === v.climaActual),
    climaProx: v.pronostico[0] === null ? undefined : R.climas.find((k) => k.id === v.pronostico[0]),
    ciudades,
    poblacionTotal: ciudades.reduce((s, c) => s + c.poblacion, 0),
    ocupadas,
    tengo,
  };
}

/**
 * Grano maximo que se podria producir con todos los pobladores en el grano, con esas
 * poblaciones y ese clima. Sirve para saber si crecer o fundar es sostenible.
 */
function capacidadGrano(ctx: Contexto, clima: Clima | undefined, extra: Map<number, number>): number {
  let total = 0;
  for (const c of ctx.ciudades) {
    const rindes = c.territorio
      .map((id) => region(ctx, id))
      .filter((r) => r.bien === 'grano')
      .map((r) => rinde(ctx.R, r, clima))
      .sort((a, b) => b - a);
    const n = Math.min(rindes.length, c.poblacion + (extra.get(c.id) ?? 0));
    for (let i = 0; i < n; i++) total += rindes[i]!;
  }
  return total;
}

// ---------------------------------------------------------------------------
// Proyectos
// ---------------------------------------------------------------------------

/** Regiones a `maximo` saltos o menos por tierra desde una region. */
function alcanceTierra(ctx: Contexto, desde: RegionId, maximo: number): Set<RegionId> {
  const vistas = new Set<RegionId>([desde]);
  let frente: RegionId[] = [desde];
  for (let d = 1; d <= maximo; d++) {
    const sig: RegionId[] = [];
    for (const r of frente) {
      for (const n of region(ctx, r).vecinos) {
        if (!vistas.has(n)) {
          vistas.add(n);
          sig.push(n);
        }
      }
    }
    frente = sig;
  }
  return vistas;
}

function alcanzaPorMarDesde(ctx: Contexto, origen: Region, destino: Region): boolean {
  if (!destino.costera || !origen.costera) return false;
  const max = ctx.R.fundar.distanciaMar;
  const dx = origen.centro.x - destino.centro.x;
  const dy = origen.centro.y - destino.centro.y;
  return dx * dx + dy * dy <= max * max;
}

/** Cuanto cambia la poblacion total al fundar: nace la colonia, se van los colonos. */
function netoFundar(R: Reglas): number {
  return R.fundar.poblacionInicial - R.fundar.colonos;
}

/** Poblacion que necesita una ciudad para mandar colonos (regla del nucleo). */
function minimaOrigen(R: Reglas): number {
  return Math.max(R.fundar.poblacionMinima, R.fundar.colonos + 1);
}

/** ¿La ciudad todavia tiene que empezar su mejora? (Entonces no conviene sacarle colonos.) */
function debeMejorar(R: Reglas, c: Ciudad): boolean {
  return R.mejora[(c.nivel + 1) as 1 | 2 | 3] !== undefined && !(c.obra !== null && c.obra.tipo === 'mejora');
}

/** ¿El imperio puede llegar a pagar la mejora de esa ciudad? (Sin mercado, solo con lo que produce.) */
function mejoraPosible(ctx: Contexto, c: Ciudad): boolean {
  const m = ctx.R.mejora[(c.nivel + 1) as 1 | 2 | 3];
  if (m === undefined) return false;
  if (ctx.usarMercado) return true;
  for (const b of BIENES) {
    const n = m.costo[b] ?? 0;
    if (n <= ctx.v.imperio.deposito[b]) continue;
    if (!((BIENES_BASICOS as readonly Bien[]).includes(b) && ctx.tengo.has(b as BienBasico))) return false;
  }
  return true;
}

/**
 * Ciudad de origen que elegiria el nucleo para fundar en `destino` (entre las que lo
 * alcanzan y tienen poblacion: primero por tierra, despues la mas poblada, despues menor id),
 * o null si ninguna puede.
 */
function origenFundacion(
  ctx: Contexto,
  destino: Region,
  alcances: Map<number, Set<RegionId>>,
): { ciudad: Ciudad; porMar: boolean } | null {
  const minima = minimaOrigen(ctx.R);
  const candidatos: { ciudad: Ciudad; porMar: boolean }[] = [];
  for (const c of ctx.ciudades) {
    if (c.poblacion < minima) continue;
    if (alcances.get(c.id)!.has(destino.id)) candidatos.push({ ciudad: c, porMar: false });
    else if (alcanzaPorMarDesde(ctx, region(ctx, c.region), destino)) candidatos.push({ ciudad: c, porMar: true });
  }
  candidatos.sort(
    (x, y) => Number(x.porMar) - Number(y.porMar) || y.ciudad.poblacion - x.ciudad.poblacion || x.ciudad.id - y.ciudad.id,
  );
  return candidatos[0] ?? null;
}

/** Mejor region libre para fundar, o null. */
function destinoFundacion(ctx: Contexto, azar: Azar): Proyecto | null {
  const R = ctx.R;
  const alcances = new Map<number, Set<RegionId>>();
  for (const c of ctx.ciudades) alcances.set(c.id, alcanceTierra(ctx, c.region, R.fundar.distanciaTierra));
  // Poblacion planeada: cada ciudad que todavia puede mejorar, llevada a la poblacion minima
  // de su mejora. La colonia nueva tambien se cuenta con esa poblacion.
  const minima = R.mejora[2]?.poblacionMinima ?? R.fundar.poblacionInicial;
  const extra = new Map<number, number>();
  let poblacionPlan = 0;
  for (const c of ctx.ciudades) {
    const m = R.mejora[(c.nivel + 1) as 1 | 2 | 3];
    const plan = m === undefined ? c.poblacion : Math.max(c.poblacion, m.poblacionMinima);
    extra.set(c.id, plan - c.poblacion);
    poblacionPlan += plan;
  }
  const colonia = Math.max(minima, R.fundar.poblacionInicial);
  // Grano que faltaria (con todos en el grano y clima normal) para sostener esa poblacion.
  const faltaGrano = (poblacionPlan + colonia) * R.granoPorPoblador - capacidadGrano(ctx, undefined, extra);
  /** Grano que podria producir la colonia en su territorio, con `colonia` pobladores. */
  const granoColonia = (r: Region): number =>
    [r, ...r.vecinos.filter((n) => !ctx.ocupadas.has(n)).map((n) => region(ctx, n))]
      .filter((x) => x.bien === 'grano')
      .map((x) => rinde(R, x, undefined))
      .sort((a, b) => b - a)
      .slice(0, colonia)
      .reduce((s, q) => s + q, 0);
  const valor = (r: Region): number => {
    const base = rinde(R, r, undefined) * R.precioBase[r.bien];
    const nuevo = ctx.tengo.has(r.bien) ? base : base * 1.5;
    return r.bien === 'grano' && faltaGrano > -2 ? nuevo * 2 : nuevo;
  };
  // Deficit de grano tolerable: la autarquica ninguno; la basica lo que pueda comprar con una
  // cuarta parte del cupo (1 con el cupo inicial).
  const tolerable = ctx.usarMercado ? Math.floor(ctx.cupo / 4) : 0;
  let mejores: { region: RegionId; moneda: number }[] = [];
  let mejorPuntaje = -Infinity;
  for (const r of ctx.v.mapa.regiones) {
    if (ctx.ocupadas.has(r.id)) continue;
    // Solo destinos que alguna ciudad con colonos alcanza (asi nunca da 'sin_colonos'), y
    // sin sacarle colonos a una ciudad que todavia tiene que empezar su mejora: primero
    // Ciudad, despues colonias.
    const origen = origenFundacion(ctx, r, alcances);
    if (origen === null) continue;
    if (R.fundar.colonos > 0 && debeMejorar(R, origen.ciudad) && mejoraPosible(ctx, origen.ciudad)) continue;
    if (faltaGrano - granoColonia(r) > tolerable) continue;
    const moneda = R.fundar.moneda + (origen.porMar ? R.fundar.recargoPorMar : 0);
    let puntaje = valor(r);
    for (const n of r.vecinos) {
      if (!ctx.ocupadas.has(n)) puntaje += 0.5 * valor(region(ctx, n));
    }
    puntaje -= (moneda - R.fundar.moneda) * 0.3;
    if (puntaje > mejorPuntaje) {
      mejorPuntaje = puntaje;
      mejores = [{ region: r.id, moneda }];
    } else if (puntaje === mejorPuntaje) {
      mejores.push({ region: r.id, moneda });
    }
  }
  if (mejores.length === 0) return null;
  const elegido = mejores.length === 1 ? mejores[0]! : azar.elegir(mejores);
  return {
    orden: { tipo: 'fundar', region: elegido.region },
    ciudad: null,
    costo: R.fundar.costo,
    moneda: elegido.moneda,
    trabajo: 0,
  };
}

/** Lista de proyectos deseados, en orden de prioridad (sin mirar si alcanzan los bienes). */
function proyectosDeseados(ctx: Contexto, azar: Azar, prod: Cuenta): Proyecto[] {
  const R = ctx.R;
  const lista: Proyecto[] = [];
  const conObra = new Set<number>();
  for (const c of ctx.ciudades) if (c.obra !== null) conObra.add(c.id);

  // a) Mejoras.
  for (const c of ctx.ciudades) {
    if (conObra.has(c.id)) continue;
    const m = R.mejora[(c.nivel + 1) as 1 | 2 | 3];
    if (m === undefined || c.poblacion < m.poblacionMinima) continue;
    lista.push({ orden: { tipo: 'mejorar', ciudad: c.id }, ciudad: c.id, costo: m.costo, moneda: 0, trabajo: m.trabajo });
    conObra.add(c.id);
  }

  // b) Fundar, si no hay hambre (el grano para la colonia se mira al elegir el destino).
  const hayHambre = ctx.ciudades.some((c) => c.hambrientos > 0);
  if (!hayHambre) {
    const f = destinoFundacion(ctx, azar);
    if (f !== null) lista.push(f);
  }

  // c) y d) Edificios: uno por ronda, en la ciudad mas poblada con espacio y sin obra.
  const p = cuentaCero();
  for (const b of BIENES) p[b] = ctx.v.imperio.deposito[b] + prod[b];
  let desborde = 0;
  for (const b of BIENES_BASICOS) {
    const consumo = b === 'grano' ? ctx.poblacionTotal : 0;
    desborde += Math.max(0, p[b] - consumo - ctx.tope);
  }
  const yaHayObraDe = (e: Edificio): boolean =>
    ctx.ciudades.some((c) => c.obra !== null && c.obra.tipo === 'edificio' && c.obra.edificio === e);
  const quiero: Edificio[] = [];
  const almacenUtil = ctx.usarMercado ? desborde > ctx.cupo : desborde > 0;
  if (almacenUtil && !yaHayObraDe('almacen')) quiero.push('almacen');
  if (ctx.usarMercado && ctx.cupo < R.mercado.cupoMax && !yaHayObraDe('mercado')) {
    const faltaGrano = Math.max(0, ctx.poblacionTotal - p.grano);
    if (desborde + faltaGrano > ctx.cupo) quiero.push('mercado');
  }
  const candidatas = ctx.ciudades
    .filter((c) => !conObra.has(c.id) && c.edificios.length < R.espaciosEdificios[c.nivel] && c.poblacion >= 2)
    .sort((a, b) => b.poblacion - a.poblacion || a.id - b.id);
  for (const e of quiero) {
    const c = candidatas.find((x) => !x.edificios.includes(e) && !conObra.has(x.id));
    if (c === undefined) continue;
    const costo = R.edificios[e];
    lista.push({ orden: { tipo: 'construir', ciudad: c.id, edificio: e }, ciudad: c.id, costo: costo.costo, moneda: 0, trabajo: costo.trabajo });
    conObra.add(c.id);
    break;
  }
  return lista;
}

/** ¿Puede el imperio llegar a juntar ese costo? (La autarquica solo con lo que produce.) */
function alcanzable(ctx: Contexto, p: Proyecto): boolean {
  if (ctx.usarMercado) return true;
  // Sin mercado no entra moneda nunca: la que falta no se consigue.
  if (p.moneda > ctx.v.imperio.moneda) return false;
  for (const b of BIENES) {
    const n = p.costo[b] ?? 0;
    if (n <= ctx.v.imperio.deposito[b]) continue;
    const producible = (BIENES_BASICOS as readonly Bien[]).includes(b) && ctx.tengo.has(b as BienBasico);
    if (!producible) return false;
  }
  return true;
}

interface Seleccion {
  emitidos: Proyecto[];
  pendientes: Proyecto[];
}

/** Separa los proyectos que se pueden pagar esta ronda de los que quedan pendientes. */
function seleccionar(ctx: Contexto, deseados: Proyecto[], prod: Cuenta): Seleccion {
  const disp = cuentaCero();
  for (const b of BIENES) disp[b] = ctx.v.imperio.deposito[b] + prod[b];
  // El grano para comer esta ronda no se toca.
  disp.grano -= ctx.poblacionTotal;
  let moneda = ctx.v.imperio.moneda;
  const emitidos: Proyecto[] = [];
  const pendientes: Proyecto[] = [];
  for (const p of deseados) {
    const extraGrano = p.orden.tipo === 'fundar' ? Math.max(0, netoFundar(ctx.R)) * ctx.R.granoPorPoblador : 0;
    const costo: Canasta = { ...p.costo, grano: (p.costo.grano ?? 0) + extraGrano };
    if (cubre(disp, costo) && moneda >= p.moneda) {
      emitidos.push(p);
      sumarCanasta(disp, costo, -1);
      moneda -= p.moneda;
    } else if (alcanzable(ctx, p)) {
      pendientes.push(p);
      // Reserva: lo de menor prioridad no se come lo que este necesita.
      sumarCanasta(disp, p.costo, -1);
      moneda -= p.moneda;
    }
  }
  return { emitidos, pendientes };
}

// ---------------------------------------------------------------------------
// Pobladores
// ---------------------------------------------------------------------------

interface Asignacion {
  tareas: Map<number, Tarea[]>;
  prod: Cuenta;
}

/**
 * Asigna pobladores. `obras`: trabajo pendiente por ciudad. `objetivoGrano`: produccion
 * de grano buscada. `necesidad`: unidades por bien que hacen falta (proyectos y comida).
 */
function asignar(ctx: Contexto, obras: Map<number, number>, objetivoGrano: number, necesidad: Cuenta): Asignacion {
  const R = ctx.R;
  const prod = cuentaCero();
  const grano = new Map<number, Tarea[]>();
  const obra = new Map<number, Tarea[]>();
  const resto = new Map<number, Tarea[]>();
  const usadas = new Set<RegionId>();
  for (const c of ctx.ciudades) {
    grano.set(c.id, []);
    obra.set(c.id, []);
    resto.set(c.id, []);
  }
  const cuenta = (c: Ciudad): number => grano.get(c.id)!.length + obra.get(c.id)!.length + resto.get(c.id)!.length;
  const activas = (c: Ciudad): number => Math.max(0, c.poblacion - c.hambrientos);

  // Fase 1: grano para comer, al principio de la lista.
  for (;;) {
    if (prod.grano >= objetivoGrano) break;
    let mejor: { c: Ciudad; r: Region; q: number } | null = null;
    for (const c of ctx.ciudades) {
      if (cuenta(c) >= activas(c)) continue;
      for (const id of c.territorio) {
        if (usadas.has(id)) continue;
        const r = region(ctx, id);
        if (r.bien !== 'grano') continue;
        const q = rinde(R, r, ctx.clima);
        if (q <= 0) continue;
        if (mejor === null || q > mejor.q) mejor = { c, r, q };
      }
    }
    if (mejor === null) break;
    grano.get(mejor.c.id)!.push({ tarea: 'region', region: mejor.r.id });
    usadas.add(mejor.r.id);
    prod.grano += mejor.q;
  }

  // Fase 2: obra.
  for (const c of ctx.ciudades) {
    const pendiente = obras.get(c.id) ?? 0;
    const n = Math.max(0, Math.min(pendiente, activas(c) - cuenta(c)));
    for (let i = 0; i < n; i++) obra.get(c.id)!.push({ tarea: 'obra' });
  }

  // Fase 3: el resto, por valor marginal.
  const tope = ctx.tope;
  const dep = ctx.v.imperio.deposito;
  const valor = (b: BienBasico, q: number): number => {
    const precio = ctx.v.mercado.precio[b];
    const proyectado = dep[b] + prod[b];
    const falta = Math.max(0, necesidad[b] - proyectado);
    const util = Math.min(q, falta);
    const consumo = b === 'grano' ? ctx.poblacionTotal : 0;
    const entra = Math.max(0, Math.min(q - util, tope + consumo - proyectado - util));
    const sobra = q - util - entra;
    const pesoEntra = ctx.usarMercado ? 1 : 0.6;
    const pesoSobra = ctx.usarMercado ? 0.3 : 0;
    return precio * (1.5 * util + pesoEntra * entra + pesoSobra * sobra);
  };
  for (;;) {
    let mejor: { c: Ciudad; r: Region; q: number; val: number; ejecuta: boolean } | null = null;
    for (const c of ctx.ciudades) {
      if (cuenta(c) >= c.poblacion) continue;
      const ejecuta = cuenta(c) < activas(c);
      for (const id of c.territorio) {
        if (usadas.has(id)) continue;
        const r = region(ctx, id);
        const q = rinde(R, r, ctx.clima);
        const val = ejecuta ? valor(r.bien, q) : 0;
        if (mejor === null || val > mejor.val || (val === mejor.val && q > mejor.q)) mejor = { c, r, q, val, ejecuta };
      }
    }
    if (mejor === null) break;
    resto.get(mejor.c.id)!.push({ tarea: 'region', region: mejor.r.id });
    usadas.add(mejor.r.id);
    if (mejor.ejecuta) prod[mejor.r.bien] += mejor.q;
  }

  const tareas = new Map<number, Tarea[]>();
  for (const c of ctx.ciudades) tareas.set(c.id, [...grano.get(c.id)!, ...obra.get(c.id)!, ...resto.get(c.id)!]);
  return { tareas, prod };
}

// ---------------------------------------------------------------------------
// Decision completa
// ---------------------------------------------------------------------------

function poblacionCrecible(ctx: Contexto, c: Ciudad): number {
  const R = ctx.R;
  const tope = R.topePoblacion[c.nivel];
  const m = R.mejora[(c.nivel + 1) as 1 | 2 | 3];
  if (m !== undefined) return Math.min(tope, Math.max(m.poblacionMinima, c.territorio.length + 1));
  // Ya mejorada: hasta trabajar su territorio, y al menos lo que pide mandar colonos.
  const colonos = R.fundar.colonos > 0 ? minimaOrigen(R) : 0;
  return Math.min(tope, Math.max(c.territorio.length + 1, colonos));
}

/** Bienes que conviene guardar aunque no haya proyecto pendiente (para mejoras futuras). */
function colchon(ctx: Contexto): Cuenta {
  const c = cuentaCero();
  c.grano = ctx.poblacionTotal;
  const quedanMejoras = ctx.ciudades.some((x) => ctx.R.mejora[(x.nivel + 1) as 1 | 2 | 3] !== undefined);
  const m = ctx.R.mejora[2];
  if (quedanMejoras && m !== undefined) {
    for (const b of BIENES) c[b] = Math.max(c[b], m.costo[b] ?? 0);
  }
  return c;
}

function mismasTareas(a: readonly Tarea[], b: readonly Tarea[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    const x = a[i]!;
    const y = b[i]!;
    if (x.tarea !== y.tarea) return false;
    if (x.tarea === 'region' && y.tarea === 'region' && x.region !== y.region) return false;
  }
  return true;
}

export function decidir(v: Vista, azar: Azar, opciones: OpcionesIa): Plan {
  if (v.terminado) return { ordenes: [] };
  const ctx = armarContexto(v, opciones);
  const R = ctx.R;
  const dep = v.imperio.deposito;

  // Necesidad de grano para comer esta ronda, con colchon segun el pronostico.
  const granoBase = (seleccion: Seleccion): { objetivo: number; consumo: number; usoFundar: number } => {
    const funda = seleccion.emitidos.some((p) => p.orden.tipo === 'fundar');
    const consumo = (ctx.poblacionTotal + (funda ? netoFundar(R) : 0)) * R.granoPorPoblador;
    const usoFundar = funda ? (R.fundar.costo.grano ?? 0) : 0;
    // Colchon: media ronda de consumo, y mas si se anuncia mal clima para el grano.
    const castigo = Math.max(0, -(ctx.climaProx?.efecto.grano ?? 0));
    const granosTrabajables = ctx.ciudades.reduce(
      (s, c) => s + Math.min(c.poblacion, c.territorio.filter((id) => region(ctx, id).bien === 'grano').length),
      0,
    );
    const colchonGrano = Math.ceil(ctx.poblacionTotal / 2) + castigo * granosTrabajables;
    // Crecimiento deseado: la ciudad mas chica que todavia puede crecer.
    let crecer = 0;
    for (const c of ctx.ciudades) {
      if (c.poblacion < poblacionCrecible(ctx, c)) {
        crecer = R.factorGranoCrecer * c.poblacion;
        break;
      }
    }
    const objetivo = Math.max(0, consumo + usoFundar + colchonGrano + crecer - dep.grano);
    return { objetivo, consumo, usoFundar };
  };

  // (El grano de fundar ya viene en el costo del proyecto emitido.)
  const necesidadDe = (seleccion: Seleccion, consumo: number): Cuenta => {
    const n = cuentaCero();
    for (const p of [...seleccion.emitidos, ...seleccion.pendientes.slice(0, 2)]) sumarCanasta(n, p.costo);
    n.grano += consumo + Math.ceil(ctx.poblacionTotal / 2);
    return n;
  };

  const obrasDe = (seleccion: Seleccion): Map<number, number> => {
    const obras = new Map<number, number>();
    for (const c of ctx.ciudades) if (c.obra !== null) obras.set(c.id, Math.max(0, c.obra.total - c.obra.hecho));
    for (const p of seleccion.emitidos) if (p.ciudad !== null) obras.set(p.ciudad, p.trabajo);
    return obras;
  };

  // Primera pasada: sin proyectos nuevos, para estimar la produccion.
  let seleccion: Seleccion = { emitidos: [], pendientes: [] };
  let g = granoBase(seleccion);
  let asig = asignar(ctx, obrasDe(seleccion), g.objetivo, necesidadDe(seleccion, g.consumo));
  const deseados = proyectosDeseados(ctx, azar, asig.prod);
  seleccion = seleccionar(ctx, deseados, asig.prod);
  // Iterar hasta que los proyectos emitidos se paguen con la produccion de la asignacion final.
  for (let paso = 0; paso < 4; paso++) {
    g = granoBase(seleccion);
    asig = asignar(ctx, obrasDe(seleccion), g.objetivo, necesidadDe(seleccion, g.consumo));
    const nueva = seleccionar(ctx, deseados, asig.prod);
    const mismos =
      nueva.emitidos.length === seleccion.emitidos.length && nueva.emitidos.every((p, i) => p === seleccion.emitidos[i]);
    if (mismos) break;
    // Solo se permite achicar el conjunto emitido para que el ciclo termine.
    seleccion = {
      emitidos: seleccion.emitidos.filter((p) => nueva.emitidos.includes(p)),
      pendientes: nueva.pendientes,
    };
  }
  // Control final: si aun asi no cierra, sin proyectos nuevos.
  {
    g = granoBase(seleccion);
    asig = asignar(ctx, obrasDe(seleccion), g.objetivo, necesidadDe(seleccion, g.consumo));
    const control = seleccionar(ctx, seleccion.emitidos, asig.prod);
    if (control.emitidos.length !== seleccion.emitidos.length) {
      seleccion = { emitidos: [], pendientes: [...seleccion.emitidos, ...seleccion.pendientes] };
      g = granoBase(seleccion);
      asig = asignar(ctx, obrasDe(seleccion), g.objetivo, necesidadDe(seleccion, g.consumo));
    }
  }

  const ordenes: Orden[] = [];

  // Asignaciones (solo las que cambian).
  for (const c of ctx.ciudades) {
    const tareas = asig.tareas.get(c.id) ?? [];
    if (mismasTareas(tareas, c.tareas)) continue;
    const orden: Orden = { tipo: 'asignar', ciudad: c.id, tareas };
    if (validarOrden(v, v.yo, orden) === null) ordenes.push(orden);
  }

  // Lo que se va a usar si o si esta ronda.
  const p = cuentaCero();
  for (const b of BIENES) p[b] = dep[b] + asig.prod[b];
  const usoInmediato = cuentaCero();
  for (const pr of seleccion.emitidos) sumarCanasta(usoInmediato, pr.costo);
  usoInmediato.grano += g.consumo;

  // Crecimiento.
  const crecer: Orden[] = [];
  let granoLibre = p.grano - usoInmediato.grano;
  const funda = seleccion.emitidos.some((x) => x.orden.tipo === 'fundar');
  const crecidos = new Map<number, number>();
  let poblacionProx = ctx.poblacionTotal + (funda ? netoFundar(R) : 0);
  let granoParaCrecer = 0;
  // Primero las que estan por llegar a la poblacion minima de su mejora (la mas cercana
  // primero); despues el resto, de la mas chica a la mas grande.
  const faltaParaMejora = (c: Ciudad): number => {
    const m = R.mejora[(c.nivel + 1) as 1 | 2 | 3];
    return m === undefined || c.poblacion >= m.poblacionMinima ? Infinity : m.poblacionMinima - c.poblacion;
  };
  const ordenCrecer = ctx.ciudades
    .slice()
    .sort((a, b) => faltaParaMejora(a) - faltaParaMejora(b) || a.poblacion - b.poblacion || a.id - b.id);
  for (const c of ordenCrecer) {
    if (c.poblacion >= poblacionCrecible(ctx, c)) continue;
    const costo = R.factorGranoCrecer * c.poblacion;
    const extra = new Map(crecidos);
    extra.set(c.id, (extra.get(c.id) ?? 0) + 1);
    const capacidad = capacidadGrano(ctx, ctx.climaProx, extra);
    const faltaria = Math.max(0, (poblacionProx + 1) * R.granoPorPoblador - capacidad);
    // Sin provocar hambre sostenida: con clima normal y todos en el grano tiene que alcanzar.
    // La basica tolera un deficit si tiene moneda para comprarlo durante 3 rondas y si el
    // deficit es chico frente al cupo (deficit <= cupo / 4: 1 con el cupo inicial).
    const deficit = (poblacionProx + 1) * R.granoPorPoblador - capacidadGrano(ctx, undefined, extra);
    if (deficit > 0) {
      const comprable =
        ctx.usarMercado && deficit <= Math.floor(ctx.cupo / 4) && v.imperio.moneda >= deficit * v.mercado.precio.grano * 3;
      if (!comprable) continue;
    }
    if (granoLibre - costo < faltaria) {
      // Sostenible pero sin el grano hoy: la basica lo compra para crecer la ronda que viene.
      if (granoParaCrecer === 0) granoParaCrecer = costo + faltaria - granoLibre;
      continue;
    }
    const orden: Orden = { tipo: 'crecer', ciudad: c.id };
    if (validarOrden(v, v.yo, orden) !== null) continue;
    crecer.push(orden);
    granoLibre -= costo;
    usoInmediato.grano += costo;
    crecidos.set(c.id, 1);
    poblacionProx += 1;
  }

  // Mercado.
  if (ctx.usarMercado) ordenes.push(...ordenesMercado(ctx, p, usoInmediato, seleccion, g.consumo + g.usoFundar, granoParaCrecer));

  // Proyectos (con control: nada que ya se sepa invalido por algo que no sean bienes o moneda).
  for (const pr of seleccion.emitidos) {
    const r = validarOrden(v, v.yo, pr.orden);
    if (r !== null && r.codigo !== 'faltan_bienes' && r.codigo !== 'falta_moneda') continue;
    ordenes.push(pr.orden);
  }
  ordenes.push(...crecer);
  return { ordenes };
}

function ordenesMercado(
  ctx: Contexto,
  p: Cuenta,
  usoInmediato: Cuenta,
  seleccion: Seleccion,
  granoComer: number,
  granoParaCrecer: number,
): Orden[] {
  const v = ctx.v;
  const R = ctx.R;
  let cupo = ctx.cupo;
  const compra = cuentaCero();
  const venta = cuentaCero();
  const reservada = seleccion.emitidos.reduce((s, x) => s + x.moneda, 0);
  let monedaLibre = v.imperio.moneda - reservada;

  /** Cuantas unidades puedo pagar, con un margen por si los demas tambien compran. */
  const pagables = (b: Bien, quiero: number): number => {
    let n = Math.min(quiero, cupo);
    while (n > 0 && n * precioEjecucion(v, b, n + 8) > monedaLibre) n--;
    return n;
  };
  const comprar = (b: Bien, n: number): void => {
    if (n <= 0 || venta[b] > 0) return;
    compra[b] += n;
    cupo -= n;
    monedaLibre -= n * precioEjecucion(v, b, compra[b] + 8);
  };
  const vender = (b: Bien, n: number): void => {
    n = Math.min(n, cupo, p[b] - venta[b]);
    if (n <= 0 || compra[b] > 0) return;
    venta[b] += n;
    cupo -= n;
  };

  const porPrecio = BIENES_BASICOS.slice().sort((a, b) => v.mercado.precio[b] - v.mercado.precio[a]);
  const cobro = (b: Bien, n: number): number =>
    Math.floor((n * precioEjecucion(v, b, -n - 8) * (100 - R.mercado.diferencialPct)) / 100);

  // 1. Grano para no pasar hambre. Si no alcanza la moneda, vende lo que no se usa esta
  //    ronda para pagarlo (las ventas se cobran antes de pagar las compras).
  let faltaGrano = Math.max(0, granoComer - p.grano);
  while (faltaGrano > 0 && cupo > 0) {
    const precioGrano = precioEjecucion(v, 'grano', compra.grano + 1 + 8);
    if (monedaLibre >= precioGrano) {
      compra.grano += 1;
      cupo -= 1;
      monedaLibre -= precioGrano;
      faltaGrano -= 1;
      continue;
    }
    if (cupo < 2) break;
    const b = porPrecio.find((x) => x !== 'grano' && compra[x] === 0 && p[x] - usoInmediato[x] - venta[x] > 0);
    if (b === undefined) break;
    monedaLibre += cobro(b, venta[b] + 1) - cobro(b, venta[b]);
    venta[b] += 1;
    cupo -= 1;
  }

  // 2. Lo que falta para el proyecto pendiente mas prioritario (antes que vender: un
  //    proyecto trabado vale mas que el sobrante que se pierde por el tope).
  const pendiente = seleccion.pendientes[0];
  if (pendiente !== undefined) {
    for (const b of BIENES) {
      const falta = (pendiente.costo[b] ?? 0) - (p[b] - usoInmediato[b]);
      if (falta <= 0) continue;
      if (v.mercado.precio[b] > 2 * R.precioBase[b]) continue;
      comprar(b, pagables(b, falta));
    }
  }

  // 2b. Grano para poder crecer la ronda que viene (si el crecimiento es sostenible).
  if (granoParaCrecer > 0 && v.mercado.precio.grano <= 2 * R.precioBase.grano) {
    comprar('grano', pagables('grano', granoParaCrecer));
  }

  // 2c. Colchon de grano si se anuncia mal clima para el grano y sobra moneda.
  if ((ctx.climaProx?.efecto.grano ?? 0) < 0 && v.mercado.precio.grano <= 2 * R.precioBase.grano) {
    const queda = p.grano + compra.grano - usoInmediato.grano;
    const falta = ctx.poblacionTotal * R.granoPorPoblador - queda;
    if (falta > 0) {
      const n = pagables('grano', falta);
      if (monedaLibre - n * precioEjecucion(v, 'grano', n + 8) >= 100) comprar('grano', n);
    }
  }

  // 3. Lo que se perderia por el tope.
  for (const b of porPrecio) vender(b, p[b] - usoInmediato[b] - ctx.tope);

  // 4. El sobrante, si el precio no esta hundido o si hace falta moneda.
  const reserva = colchon(ctx);
  for (const b of BIENES) reserva[b] += usoInmediato[b];
  for (const pr of seleccion.pendientes.slice(0, 2)) sumarCanasta(reserva, pr.costo);
  const monedaBuscada = seleccion.pendientes.reduce((s, x) => s + x.moneda, 0);
  for (const b of porPrecio) {
    const sobra = p[b] - venta[b] - reserva[b];
    if (sobra <= 0) continue;
    const precioOk = v.mercado.precio[b] * 10 >= R.precioBase[b] * 8;
    if (precioOk || v.imperio.moneda < monedaBuscada) vender(b, sobra);
  }

  const ordenes: Orden[] = [];
  for (const b of BIENES) {
    if (compra[b] > 0) ordenes.push({ tipo: 'mercado', bien: b, cantidad: compra[b] });
    if (venta[b] > 0) ordenes.push({ tipo: 'mercado', bien: b, cantidad: -venta[b] });
  }
  return ordenes;
}

export function crearDecisor(opciones: OpcionesIa): Decisor {
  return (vista: Vista, azar: Azar): Plan => decidir(vista, azar, opciones);
}
