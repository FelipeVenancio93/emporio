/**
 * RESUMEN DE RONDA: lógica pura (sin DOM) que arma la tarjeta a partir de RondaResuelta.
 *
 * Orden: lo tuyo (producción y consumo, mercado, obras, fundaciones, crecimiento), lo que
 * salió mal, lo de los demás, los precios que más se movieron y el clima que viene.
 * Corto y en palabras: se lee en 5 segundos.
 */
import type { Bien, Evento, Prevision, Vista } from '../nucleo/index.ts';
import type { RondaResuelta } from '../sesion/sesion.ts';
import { NOMBRE_EDIFICIO } from './contrato.ts';
import { nombreBien, nombreCiudadPorId, laObra, nombreImperio, numero, plural, textoOrden } from './textos.ts';

/** Lo que la previsión estimaba del mercado al tocar "Terminar ronda" (para comparar con lo real). */
export interface EstimadoRonda {
  ronda: number;
  mercado: { bien: Bien; cantidad: number; moneda: number }[];
}

export function estimadoDePrevision(ronda: number, p: Prevision): EstimadoRonda {
  return {
    ronda,
    mercado: p.eventos.flatMap((e) => (e.tipo === 'mercado' ? [{ bien: e.bien, cantidad: e.cantidad, moneda: e.moneda }] : [])),
  };
}

export interface LineaResumen {
  texto: string;
  tono: 'normal' | 'mala' | 'buena';
}

export interface SeccionResumen {
  titulo: string;
  lineas: LineaResumen[];
}

const min = (b: Bien): string => nombreBien(b).toLowerCase();
const primeraMinuscula = (s: string): string => s.charAt(0).toLowerCase() + s.slice(1);

/** "6 de grano, 2 de madera y 1 de piedra". */
function lista(partes: string[]): string {
  if (partes.length <= 1) return partes[0] ?? '';
  return `${partes.slice(0, -1).join(', ')} y ${partes[partes.length - 1]!}`;
}

function prestigios(v: Vista): number[] {
  const p: number[] = [];
  p[v.yo] = v.miPrestigio.total;
  for (const r of v.rivales) p[r.id] = r.prestigio;
  return p;
}

/**
 * Arma las secciones de la tarjeta. `v` es la vista DESPUÉS de resolver (la ronda nueva);
 * `estimado`, lo que se esperaba del mercado (null si no se guardó).
 */
export function armarResumen(v: Vista, ultima: RondaResuelta, estimado: EstimadoRonda | null): SeccionResumen[] {
  const ev = ultima.eventos;
  const mios = (e: Evento): boolean => 'imperio' in e && e.imperio === v.yo;
  const secciones: SeccionResumen[] = [];
  const tuyo: LineaResumen[] = [];

  // Producción y consumo, en una o dos líneas.
  const prod = ev.flatMap((e) => (e.tipo === 'produccion' && mios(e) ? [`${numero(e.cantidad)} de ${min(e.bien)}`] : []));
  tuyo.push({ texto: prod.length > 0 ? `Produjiste ${lista(prod)}.` : 'No produjiste nada.', tono: prod.length > 0 ? 'normal' : 'mala' });
  for (const e of ev) if (e.tipo === 'consumo' && mios(e)) tuyo.push({ texto: `Tu gente comió ${numero(e.grano)} de grano.`, tono: 'normal' });

  // Mercado: precio real por unidad y comparación con lo estimado.
  for (const e of ev) {
    if (e.tipo !== 'mercado' || !mios(e)) continue;
    const n = Math.abs(e.cantidad);
    const plata = Math.abs(e.moneda);
    const porUnidad = Math.round(plata / Math.max(1, n));
    const pedido = ultima.plan.ordenes.find((o) => o.tipo === 'mercado' && o.bien === e.bien);
    const esperado = estimado?.ronda === ultima.ronda ? estimado.mercado.find((m) => m.bien === e.bien) : undefined;
    let texto =
      e.cantidad > 0
        ? `Compraste ${numero(n)} de ${min(e.bien)} a ${numero(porUnidad)} c/u: pagaste ${numero(plata)}.`
        : `Vendiste ${numero(n)} de ${min(e.bien)} a unos ${numero(porUnidad)} c/u: cobraste ${numero(plata)}.`;
    if (pedido && pedido.tipo === 'mercado' && Math.abs(pedido.cantidad) !== n) texto += ` Habías pedido ${numero(Math.abs(pedido.cantidad))}.`;
    else if (esperado && Math.abs(esperado.moneda) !== plata) texto += ` Esperabas unos ${numero(Math.abs(esperado.moneda))}.`;
    tuyo.push({ texto, tono: 'normal' });
  }

  // Obras, fundaciones y crecimiento propios.
  for (const e of ev) {
    if (!mios(e)) continue;
    if (e.tipo === 'obraIniciada') tuyo.push({ texto: `Empezaste ${laObra(e.obra)} en ${nombreCiudadPorId(v, e.ciudad)}.`, tono: 'normal' });
    if (e.tipo === 'obraTerminada') tuyo.push({ texto: `Terminaste ${laObra(e.obra)} en ${nombreCiudadPorId(v, e.ciudad)}.`, tono: 'buena' });
    if (e.tipo === 'fundacion') tuyo.push({ texto: `Fundaste ${nombreCiudadPorId(v, e.ciudad)}.`, tono: 'buena' });
    if (e.tipo === 'crecimiento') tuyo.push({ texto: `${nombreCiudadPorId(v, e.ciudad)} creció: un poblador más.`, tono: 'buena' });
  }
  for (const c of v.ciudades) {
    if (c.obra && c.obra.hecho > 0) {
      const nombre = c.obra.tipo === 'edificio' ? NOMBRE_EDIFICIO[c.obra.edificio] : 'Mejora';
      tuyo.push({ texto: `${nombre} en ${nombreCiudadPorId(v, c.id)}: va ${c.obra.hecho} de ${c.obra.total}.`, tono: 'normal' });
    }
  }
  secciones.push({ titulo: 'Lo tuyo', lineas: tuyo });

  // Lo que salió mal.
  const mal: LineaResumen[] = [];
  for (const e of ev) {
    if (!mios(e)) continue;
    if (e.tipo === 'hambre')
      mal.push({ texto: `En ${nombreCiudadPorId(v, e.ciudad)} pasaron hambre ${numero(e.pobladores)}: no trabajan esta ronda.`, tono: 'mala' });
    if (e.tipo === 'desperdicio') mal.push({ texto: `Se perdieron ${numero(e.cantidad)} de ${min(e.bien)} por el tope del depósito.`, tono: 'mala' });
    if (e.tipo === 'rechazo') mal.push({ texto: `No se cumplió: ${primeraMinuscula(textoOrden(v, e.orden))}. ${e.rechazo.motivo}`, tono: 'mala' });
  }
  if (mal.length > 0) secciones.push({ titulo: 'Lo que salió mal', lineas: mal });

  // Los demás.
  const demas: LineaResumen[] = [];
  for (const e of ev) {
    if (!('imperio' in e) || e.imperio === v.yo) continue;
    if (e.tipo === 'fundacion') demas.push({ texto: `${nombreImperio(v, e.imperio)} fundó ${nombreCiudadPorId(v, e.ciudad)}.`, tono: 'normal' });
    if (e.tipo === 'obraTerminada')
      demas.push({ texto: `${nombreImperio(v, e.imperio)} terminó ${laObra(e.obra)} en ${nombreCiudadPorId(v, e.ciudad)}.`, tono: 'normal' });
  }
  const crecieron = ev.filter((e) => e.tipo === 'crecimiento' && e.imperio !== v.yo).length;
  if (crecieron > 0) demas.push({ texto: `Crecieron ${plural(crecieron, 'ciudad rival', 'ciudades rivales')}.`, tono: 'normal' });
  prestigios(v).forEach((p, i) => {
    const antes = ultima.antes.prestigio[i] ?? 0;
    if (p !== antes) {
      demas.push({
        texto: `${i === v.yo ? 'Tu prestigio' : `Prestigio de ${nombreImperio(v, i)}`}: ${antes} → ${p}.`,
        tono: i === v.yo ? (p > antes ? 'buena' : 'mala') : 'normal',
      });
    }
  });
  if (demas.length > 0) secciones.push({ titulo: 'Los demás', lineas: demas });

  // Precios que más se movieron (hasta tres, de los que cambiaron).
  const precios = ev
    .flatMap((e) => (e.tipo === 'precio' ? [e] : []))
    .map((e) => ({ e, cambio: Math.abs(e.despues - e.antes) / Math.max(1, e.antes) }))
    .sort((a, b) => b.cambio - a.cambio)
    .slice(0, 3);
  if (precios.length > 0) {
    secciones.push({
      titulo: 'Precios',
      lineas: precios.map(({ e }) => ({
        texto: `${nombreBien(e.bien)}: ${numero(e.antes)} → ${numero(e.despues)} (${e.despues > e.antes ? 'sube' : 'baja'}).`,
        tono: 'normal',
      })),
    });
  }
  return secciones;
}

/**
 * Por qué ganó el ganador (decidido por el núcleo): llegó a la meta de prestigio o se
 * terminaron las rondas; si empató en prestigio, desempató la moneda.
 */
export function porQueGano(v: Vista, filas: { id: number; prestigio: number; moneda: number }[]): string {
  if (v.ganador === null) return 'Nadie llegó a la meta.';
  const g = filas.find((f) => f.id === v.ganador);
  if (!g) return '';
  const quien = v.ganador === v.yo ? 'Llegaste' : `${nombreImperio(v, v.ganador)} llegó`;
  const empate = filas.some((f) => f.id !== g.id && f.prestigio === g.prestigio);
  const base =
    g.prestigio >= v.reglas.prestigioMeta
      ? `${quien} a ${g.prestigio} de prestigio: la meta era ${v.reglas.prestigioMeta}.`
      : `Se terminaron las ${v.reglas.rondasMax} rondas sin que nadie llegara a ${v.reglas.prestigioMeta} de prestigio: ganó el de más prestigio.`;
  return empate ? `${base} Hubo empate en prestigio y desempató la moneda (${numero(g.moneda)}).` : base;
}
