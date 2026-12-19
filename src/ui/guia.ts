/**
 * PRIMERA PARTIDA GUIADA (GDD §16, adelantada al Hito 2): lógica pura, sin DOM.
 *
 * Un consejero da una tarea por vez. Sugiere, no traba: todo lo demás funciona siempre.
 * Un paso se da por cumplido apenas su condición se ve (aunque el jugador se haya adelantado)
 * y queda cumplido. Los pasos atados a una ronda se saltean si la ronda ya pasó.
 * Lo que "se puede" o "no se puede" sale de prever() (probarAccion) o de opcionesFundar().
 */
import { BIENES_BASICOS, costoCrecer, opcionesFundar, topeDeposito } from '../nucleo/index.ts';
import type { BienBasico, Ciudad, Prevision, Vista } from '../nucleo/index.ts';
import { indiceDeAccion, probarAccion, sinTarea, tareasDe } from './borrador.ts';
import type { AccionBorrador, Borrador, Fase, Panel } from './contrato.ts';
import { nombreBien, nombreCiudad } from './textos.ts';

/** Semilla de la partida guiada (elegida con un script sobre el núcleo; ver el informe). */
export const SEMILLA_GUIA = 48;
/** Rondas de la partida guiada. */
export const RONDAS_GUIA = 12;

export type IdPaso =
  | 'ciudad'
  | 'pobladores'
  | 'flechita'
  | 'terminar1'
  | 'resumen1'
  | 'vender'
  | 'terminar2'
  | 'crecer'
  | 'almacen'
  | 'obra'
  | 'fundar'
  | 'fin'
  /** No es un paso de la lista: lo de esta ronda ya está y lo que sigue es de una ronda próxima. */
  | 'esperar';

interface DefPaso {
  id: IdPaso;
  /** Ronda desde la que se pide. */
  desde: number;
  /** Si la ronda ya pasó de esta, el paso se saltea. */
  hasta?: number;
  /** Paso de solo lectura: se cumple con "Entendido". */
  lectura?: boolean;
  /** Paso que se pide solo cuando hace falta (si no, se pasa de largo sin darlo por cumplido). */
  cuando?: (e: EntradaGuia) => boolean;
}

export const PASOS: readonly DefPaso[] = [
  { id: 'ciudad', desde: 1, hasta: 1 },
  { id: 'pobladores', desde: 1, hasta: 1 },
  { id: 'flechita', desde: 1, hasta: 1, lectura: true },
  // Vender aparece la primera vez que prever() da pérdida por el tope (aunque sea en la ronda 1).
  { id: 'vender', desde: 1, cuando: (e) => perdida(e) !== null },
  { id: 'terminar1', desde: 1, hasta: 1 },
  { id: 'resumen1', desde: 2, hasta: 2 },
  { id: 'terminar2', desde: 2, hasta: 2 },
  { id: 'crecer', desde: 3 },
  { id: 'almacen', desde: 4 },
  { id: 'obra', desde: 4 },
  { id: 'fundar', desde: 4 },
  { id: 'fin', desde: 1, lectura: true },
];

/** Dónde tocar. El DOM lo marca con data-guia="<objetivo>"; 'mapa-capital' lo dibuja el mapa. */
export type Objetivo =
  | 'mapa-capital'
  | 'boton-pobladores'
  | 'lista-regiones'
  | 'deposito'
  | 'terminar'
  | 'seguir'
  | 'seccion-mercado'
  | 'seccion-mapa'
  | 'seccion-imperio'
  | `vender-${BienBasico}`
  | 'boton-construir'
  | 'boton-crecer'
  | 'boton-almacen'
  | 'obra-mas'
  | 'toggle-fundar'
  | 'boton-fundar';

export interface EntradaGuia {
  vista: Vista;
  borrador: Borrador;
  panel: Panel;
  fase: Fase;
  prevision: Prevision;
  mostrarFundar: boolean;
}

export interface PasoVisible {
  id: IdPaso;
  texto: string;
  /** Qué falta para poder hacerlo, en palabras (null si ya se puede). */
  falta: string | null;
  objetivo: Objetivo | null;
  lectura: boolean;
}

// ---------- Consultas ----------

/** La capital: la primera ciudad propia (la del arranque). */
export function capital(v: Vista): Ciudad | undefined {
  return v.ciudades[0];
}

function accionCumplible(e: EntradaGuia, pred: (a: AccionBorrador) => boolean): boolean {
  const b = e.borrador;
  return b.acciones.some((a, i) => pred(a) && e.prevision.rechazos[indiceDeAccion(b, i)] === null);
}

function obraEnCapital(e: EntradaGuia): boolean {
  const c = capital(e.vista);
  if (!c) return false;
  return c.obra !== null || accionCumplible(e, (a) => (a.tipo === 'construir' || a.tipo === 'mejorar') && a.ciudad === c.id);
}

/** ¿Se ve cumplida ahora la condición del paso? (Los de lectura solo se cumplen con "Entendido".) */
export function seCumple(id: IdPaso, e: EntradaGuia): boolean {
  const v = e.vista;
  const c = capital(v);
  if (!c) return false;
  switch (id) {
    case 'ciudad':
      return e.panel.tipo === 'ciudad' && e.panel.ciudad === c.id;
    case 'pobladores':
      return sinTarea(v, e.borrador, c.id) === 0;
    case 'terminar1':
      return v.ronda >= 2;
    case 'resumen1':
      return v.ronda >= 2 && e.fase === 'planificando';
    case 'vender': {
      // Cumplido cuando, con alguna venta cargada, ya no se pierde nada (o el cupo se llenó).
      const vende = e.borrador.mercado.some((m) => m.cantidad < 0);
      return vende && (perdida(e) === null || e.prevision.cupoUsado >= e.prevision.cupoTotal);
    }
    case 'terminar2':
      return v.ronda >= 3;
    case 'crecer':
      return c.poblacion >= 3 || v.ciudades.length >= 2 || accionCumplible(e, (a) => a.tipo === 'crecer' && a.ciudad === c.id);
    case 'almacen':
      return (
        c.edificios.includes('almacen') ||
        (c.obra?.tipo === 'edificio' && c.obra.edificio === 'almacen') ||
        accionCumplible(e, (a) => a.tipo === 'construir' && a.ciudad === c.id && a.edificio === 'almacen')
      );
    case 'obra':
      return c.edificios.includes('almacen') || (obraEnCapital(e) && tareasDe(v, e.borrador, c.id).some((t) => t.tarea === 'obra'));
    case 'fundar':
      return v.ciudades.length >= 2 || accionCumplible(e, (a) => a.tipo === 'fundar');
    case 'flechita':
    case 'fin':
    case 'esperar':
      return false;
  }
}

/** Suma a los cumplidos todo lo que ahora se ve hecho (en cualquier orden: adelantarse vale). */
export function actualizarCumplidos(e: EntradaGuia, cumplidos: readonly IdPaso[]): IdPaso[] {
  const out = [...cumplidos];
  for (const p of PASOS) if (!out.includes(p.id) && seCumple(p.id, e)) out.push(p.id);
  return out;
}

/** El paso pendiente que toca ahora (null si la guía terminó o no hay nada que pedir). */
export function pasoPendiente(e: EntradaGuia, cumplidos: readonly IdPaso[]): DefPaso | null {
  const r = e.vista.ronda;
  for (const p of PASOS) {
    if (cumplidos.includes(p.id)) continue;
    if (p.hasta !== undefined && r > p.hasta) continue;
    if (p.cuando && !p.cuando(e)) continue;
    if (p.id === 'fin') return p;
    return r >= p.desde ? p : ESPERAR;
  }
  return null;
}

const ESPERAR: DefPaso = { id: 'esperar', desde: 1 };

// ---------- Textos y objetivos ----------

/** Recordatorio para los pasos de terminar: si algo se pierde al cierre, cuánto y cómo evitarlo. */
function recordarPerdida(e: EntradaGuia): string {
  const pe = perdida(e);
  if (pe === null) return '';
  return ` Ojo: al cierre se pierden ${pe.cantidad} de ${nombreBien(pe.bien).toLowerCase()} porque no entran; si no querés perderlos, vendelos antes en el Mercado.`;
}

/** Lo que prever() da por perdido al cierre por el tope del depósito (el bien que más pierde), o null. */
export function perdida(e: EntradaGuia): { bien: BienBasico; cantidad: number; total: number } | null {
  let mejor: { bien: BienBasico; cantidad: number } | null = null;
  let total = 0;
  for (const x of e.prevision.eventos) {
    if (x.tipo !== 'desperdicio' || x.cantidad <= 0 || !(BIENES_BASICOS as readonly string[]).includes(x.bien)) continue;
    total += x.cantidad;
    if (mejor === null || x.cantidad > mejor.cantidad) mejor = { bien: x.bien as BienBasico, cantidad: x.cantidad };
  }
  return mejor === null ? null : { ...mejor, total };
}

function enCapital(e: EntradaGuia, c: Ciudad): 'resumen' | 'pobladores' | 'construir' | null {
  return e.panel.tipo === 'ciudad' && e.panel.ciudad === c.id ? e.panel.paso : null;
}

/** Hacia dónde llevar al jugador para usar el paso 'construir' de la capital. */
function haciaConstruir(e: EntradaGuia, c: Ciudad, final: Objetivo): Objetivo {
  const paso = enCapital(e, c);
  if (paso === 'construir') return final;
  if (paso !== null) return 'boton-construir';
  return 'mapa-capital';
}

function faltaPara(e: EntradaGuia, accion: AccionBorrador, nombre: string): string | null {
  const r = probarAccion(e.vista, e.borrador, accion);
  if (r === null) return null;
  return `Todavía no se puede ${nombre}: ${r.motivo.charAt(0).toLowerCase()}${r.motivo.slice(1)}`;
}

export function pasoVisible(e: EntradaGuia, cumplidos: readonly IdPaso[]): PasoVisible | null {
  const p = pasoPendiente(e, cumplidos);
  const v = e.vista;
  const c = capital(v);
  if (!p || !c) return null;
  // Fuera de la planificación solo habla en el resumen de la primera ronda.
  if (e.fase !== 'planificando' && !(p.id === 'resumen1' && e.fase === 'resumen')) return null;
  const nombre = nombreCiudad(c);
  const base = { id: p.id, lectura: p.lectura === true, falta: null as string | null };
  switch (p.id) {
    case 'ciudad':
      return { ...base, texto: `Tocá tu ciudad, ${nombre}, en el mapa.`, objetivo: 'mapa-capital' };
    case 'pobladores': {
      const paso = enCapital(e, c);
      const libres = sinTarea(v, e.borrador, c.id);
      const objetivo: Objetivo = paso === 'pobladores' ? 'lista-regiones' : paso !== null ? 'boton-pobladores' : 'mapa-capital';
      return {
        ...base,
        texto:
          paso === 'pobladores'
            ? `Poné a tu gente a trabajar: tocá regiones hasta que nadie quede sin tarea (faltan ${libres}). El grano primero: es la comida.`
            : paso !== null
              ? `Poné a tu gente a trabajar: abrí los Pobladores de ${nombre}.`
              : `Poné a tu gente a trabajar: tocá ${nombre} en el mapa y después Pobladores.`,
        objetivo,
      };
    }
    case 'flechita':
      return {
        ...base,
        texto:
          'Mirá el depósito: el número grande es lo que tenés hoy y la flechita "→" es lo que vas a tener al cerrar la ronda.' +
          (perdida(e) !== null ? ` En rojo: lo que se pierde al cierre porque no entra (tope ${topeDeposito(v, v.yo)}).` : ''),
        objetivo: 'deposito',
      };
    case 'terminar1':
    case 'terminar2':
      return { ...base, texto: 'Listo por esta ronda: tocá Terminar ronda. Los rivales deciden al mismo tiempo.' + recordarPerdida(e), objetivo: 'terminar' };
    case 'resumen1':
      return { ...base, texto: 'Este es el resumen de lo que pasó. Leelo y tocá Seguir.', objetivo: 'seguir' };
    case 'vender': {
      const pe = perdida(e);
      if (pe === null) return { ...base, texto: 'Ya no se pierde nada al cierre.', objetivo: null };
      const bien = nombreBien(pe.bien).toLowerCase();
      const libre = e.prevision.cupoTotal - e.prevision.cupoUsado;
      const yaVende = e.borrador.mercado.some((m) => m.bien === pe.bien && m.cantidad < 0);
      const texto = `Vendé ${pe.cantidad}${yaVende ? ' más' : ''} de ${bien} en el Mercado: así no perdés nada.`;
      const falta =
        pe.total > libre
          ? `El mercado te deja ${libre === 1 ? '1 operación más' : `${libre} operaciones más`} esta ronda y se pierden ${pe.total}: vendé lo que entre y el resto se pierde igual.`
          : null;
      const enMercado = e.panel.tipo === 'mercado';
      return {
        ...base,
        texto: enMercado ? `${texto} Tocá "−" en ${nombreBien(pe.bien)}.` : `${texto} Abrilo abajo.`,
        falta,
        objetivo: enMercado ? `vender-${pe.bien}` : 'seccion-mercado',
      };
    }
    case 'crecer': {
      const accion: AccionBorrador = { tipo: 'crecer', ciudad: c.id };
      const r = probarAccion(v, e.borrador, accion);
      let falta: string | null = null;
      if (r !== null) {
        falta =
          r.codigo === 'faltan_bienes'
            ? `Todavía te falta grano para crecer: al cierre vas a tener ${e.prevision.imperio.deposito.grano} y necesitás ${costoCrecer(v, c.id)}.`
            : `Todavía no se puede crecer: ${r.motivo.charAt(0).toLowerCase()}${r.motivo.slice(1)}`;
      }
      return {
        ...base,
        texto: `Hacé crecer ${nombre}: en Construir y crecer, tocá Pedir crecer. Suma un poblador al cierre.`,
        falta,
        objetivo: haciaConstruir(e, c, 'boton-crecer'),
      };
    }
    case 'almacen':
      return {
        ...base,
        texto: `Construí un Almacén en ${nombre}: agranda el depósito para que no se pierda lo que producís.`,
        falta: faltaPara(e, { tipo: 'construir', ciudad: c.id, edificio: 'almacen' }, 'construirlo'),
        objetivo: haciaConstruir(e, c, 'boton-almacen'),
      };
    case 'obra':
      return {
        ...base,
        texto: 'Poné gente en la obra: sin nadie trabajando no avanza. Usá el "+" de Trabajan en la obra.',
        objetivo: haciaConstruir(e, c, 'obra-mas'),
      };
    case 'fundar': {
      const R = v.reglas.fundar;
      const ops = opcionesFundar(v);
      let falta: string | null = null;
      if (!v.ciudades.some((x) => x.poblacion >= R.poblacionMinima)) {
        falta = `Para fundar, una ciudad tuya necesita ${R.poblacionMinima} pobladores: ${nombre} tiene ${c.poblacion}. Hacela crecer.`;
      } else if (ops.length === 0) {
        falta = 'No hay tierra libre al alcance de tus ciudades.';
      } else if (ops.every((o) => probarAccion(v, e.borrador, { tipo: 'fundar', region: o.region }) !== null)) {
        const r = probarAccion(v, e.borrador, { tipo: 'fundar', region: ops[0]!.region })!;
        falta = `Todavía no se puede fundar: ${r.motivo.charAt(0).toLowerCase()}${r.motivo.slice(1)}`;
      }
      let objetivo: Objetivo | null;
      let texto: string;
      const enRegion = e.panel.tipo === 'region' && ops.some((o) => e.panel.tipo === 'region' && o.region === e.panel.region);
      if (enRegion) {
        objetivo = 'boton-fundar';
        texto = 'Tocá Fundar colonia acá.';
      } else if (e.mostrarFundar && e.panel.tipo !== 'cerrado') {
        objetivo = 'seccion-mapa';
        texto = 'Fundá una colonia: tocá Mapa para ver las regiones aclaradas.';
      } else if (e.mostrarFundar) {
        objetivo = null;
        texto = 'Fundá una colonia: tocá en el mapa una región aclarada (son las que podés pagar hoy). Si no ves ninguna, mové el mapa.';
      } else {
        objetivo = e.panel.tipo === 'imperio' || enCapital(e, c) === 'resumen' ? 'toggle-fundar' : 'seccion-imperio';
        texto = 'Fundá una colonia: en Imperio, tocá Ver en el mapa dónde puedo fundar.';
      }
      return { ...base, texto, falta, objetivo };
    }
    case 'esperar':
      return { ...base, texto: 'Por esta ronda ya está. Tocá Terminar ronda: lo que sigue viene en la próxima.' + recordarPerdida(e), objetivo: 'terminar' };
    case 'fin':
      return {
        ...base,
        texto: `Ahora llevá una de tus colonias a Ciudad: vale ${v.reglas.prestigioPorNivel[2]} de prestigio. Desde acá jugás solo.`,
        objetivo: null,
      };
  }
}
