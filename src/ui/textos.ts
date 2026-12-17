/**
 * TEXTOS VISIBLES Y FORMATO DE NÚMEROS.
 *
 * Todo lo que se lee en pantalla sale de acá. Castellano rioplatense, de "vos".
 * Puro: sin DOM, se usa también desde borrador.ts (que se prueba en Node).
 */
import { IDENTIDADES, NOMBRE_BIEN, NOMBRE_EDIFICIO, ESTACIONES, NOMBRE_NIVEL } from './contrato.ts';
import type { AccionBorrador } from './contrato.ts';
import type { Bien, BienBasico, Ciudad, CiudadVisible, Evento, ImperioId, Obra, Orden, Reglas, Vista } from '../nucleo/index.ts';

// ---------- Números ----------

/** Entero con separador de miles (punto), como se escribe en la Argentina. */
export function numero(n: number): string {
  const s = String(Math.abs(Math.trunc(n)));
  const conPuntos = s.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return (n < 0 ? '−' : '') + conPuntos;
}

/** Con signo explícito: "+3", "−2", "0". */
export function conSigno(n: number): string {
  if (n > 0) return '+' + numero(n);
  return numero(n);
}

/** "1 poblador" / "3 pobladores". */
export function plural(n: number, uno: string, varios: string): string {
  return `${numero(n)} ${n === 1 ? uno : varios}`;
}

/** "x de cada 10" a partir de un porcentaje (70 → "7 de cada 10"). */
export function deCadaDiez(pct: number): string {
  if (pct % 10 === 0) return `${pct / 10} de cada 10`;
  return `${pct} de cada 100`;
}

// ---------- Nombres ----------

/**
 * Nombres de ciudad provisorios. El núcleo no nombra las ciudades: la interfaz les da un
 * nombre fijo según la región donde están (el mismo en cada carga y en cada pantalla).
 */
const NOMBRES_CIUDAD = [
  'Akros', 'Belene', 'Kalymna', 'Doris', 'Eretria', 'Faros', 'Gelos', 'Halia', 'Itanos', 'Kerkis',
  'Lampsa', 'Melos', 'Naxa', 'Olbia', 'Pella', 'Rhodea', 'Samia', 'Tenos', 'Ulia', 'Xanta',
  'Zakros', 'Abdera', 'Byblia', 'Chalke', 'Delia', 'Elaia', 'Gortyn', 'Hydra', 'Iasos', 'Kymé',
  'Lebedos', 'Myra', 'Nisyra', 'Oinoe', 'Paros', 'Selina', 'Thasia', 'Velia', 'Akanthe', 'Bargylia',
  'Kaunos', 'Dion', 'Ephyra', 'Gaza', 'Himera', 'Kition', 'Lindos', 'Mylai', 'Neapolis', 'Phokaia',
  'Sestos', 'Tyros', 'Amathe', 'Kamiros', 'Larisa', 'Mesembria', 'Priene', 'Sinope', 'Teos', 'Zankle',
];

export function nombreCiudad(c: { region: number }): string {
  const base = NOMBRES_CIUDAD[c.region % NOMBRES_CIUDAD.length]!;
  const vuelta = Math.floor(c.region / NOMBRES_CIUDAD.length);
  return vuelta === 0 ? base : `${base} ${vuelta + 1}`;
}

export function nombreCiudadPorId(v: Vista, id: number): string {
  const c: Ciudad | CiudadVisible | undefined = v.ciudades.find((x) => x.id === id) ?? v.ciudadesRivales.find((x) => x.id === id);
  return c === undefined ? 'una ciudad' : nombreCiudad(c);
}

/** Nombre de un imperio en pantalla. El del jugador es "Vos". */
export function nombreImperio(v: Vista, id: ImperioId): string {
  if (id === v.yo) return 'Vos';
  return IDENTIDADES[id]?.nombre ?? `Imperio ${id + 1}`;
}

export function nombreBien(b: Bien): string {
  return NOMBRE_BIEN[b];
}

export function nombreNivel(n: 1 | 2 | 3): string {
  return NOMBRE_NIVEL[n];
}

/** "Verano · 6 de 12". */
export function textoRonda(ronda: number, rondasMax: number): string {
  const estacion = ESTACIONES[(ronda - 1) % 4]!;
  return `${estacion} · ${ronda} de ${rondasMax}`;
}

export function nombreClima(reglas: Reglas, id: string): string {
  return reglas.climas.find((c) => c.id === id)?.nombre ?? id;
}

/** Efecto de un clima en palabras: "El grano rinde 1 más en cada región trabajada." */
export function efectoClima(reglas: Reglas, id: string): string {
  const c = reglas.climas.find((x) => x.id === id);
  if (c === undefined) return '';
  const partes = (Object.entries(c.efecto) as [BienBasico, number][]).filter(([, n]) => n !== 0);
  if (partes.length === 0) return 'Sin efecto sobre la producción.';
  const frases = partes.map(([b, n]) => `${nombreBien(b).toLowerCase()} rinde ${Math.abs(n)} ${n > 0 ? 'más' : 'menos'}`);
  const unidas = frases.length === 1 ? frases[0]! : `${frases.slice(0, -1).join(', ')} y ${frases[frases.length - 1]!}`;
  return `${unidas.charAt(0).toUpperCase()}${unidas.slice(1)} en cada región trabajada.`;
}

export function nombreObra(o: Obra): string {
  return o.tipo === 'edificio' ? NOMBRE_EDIFICIO[o.edificio] : 'Mejora de nivel';
}

/** "el almacén", "el mercado", "la mejora de nivel" (para frases). */
export function laObra(o: Obra): string {
  return o.tipo === 'edificio' ? `el ${NOMBRE_EDIFICIO[o.edificio].toLowerCase()}` : 'la mejora de nivel';
}

// ---------- Órdenes ----------

export function textoAccion(v: Vista, a: AccionBorrador): string {
  switch (a.tipo) {
    case 'construir':
      return `Construir ${NOMBRE_EDIFICIO[a.edificio].toLowerCase()} en ${nombreCiudadPorId(v, a.ciudad)}`;
    case 'mejorar':
      return `Mejorar ${nombreCiudadPorId(v, a.ciudad)}`;
    case 'crecer':
      return `Crecer ${nombreCiudadPorId(v, a.ciudad)}`;
    case 'fundar':
      return `Fundar una colonia en una región de ${nombreBien(v.mapa.regiones[a.region]?.bien ?? 'grano').toLowerCase()}`;
  }
}

export function textoOrden(v: Vista, o: Orden): string {
  switch (o.tipo) {
    case 'asignar':
      return `Pobladores de ${nombreCiudadPorId(v, o.ciudad)}`;
    case 'mercado':
      return o.cantidad > 0
        ? `Comprar ${numero(o.cantidad)} de ${nombreBien(o.bien).toLowerCase()}`
        : `Vender ${numero(-o.cantidad)} de ${nombreBien(o.bien).toLowerCase()}`;
    default:
      return textoAccion(v, o);
  }
}

// ---------- Eventos (resumen de ronda) ----------

/** Una línea en palabras por evento. Devuelve null si el evento no se muestra. */
export function textoEvento(v: Vista, e: Evento): string | null {
  const quien = (id: ImperioId): string => nombreImperio(v, id);
  switch (e.tipo) {
    case 'clima':
      return `Clima: ${nombreClima(v.reglas, e.clima)}.`;
    case 'produccion':
      return `Produjiste ${numero(e.cantidad)} de ${nombreBien(e.bien).toLowerCase()}.`;
    case 'consumo':
      return `Tu gente comió ${numero(e.grano)} de grano.`;
    case 'mercado':
      return e.cantidad > 0
        ? `Compraste ${numero(e.cantidad)} de ${nombreBien(e.bien).toLowerCase()} y pagaste ${numero(-e.moneda)}.`
        : `Vendiste ${numero(-e.cantidad)} de ${nombreBien(e.bien).toLowerCase()} y cobraste ${numero(e.moneda)}.`;
    case 'precio':
      return `${nombreBien(e.bien)}: el precio pasó de ${numero(e.antes)} a ${numero(e.despues)}.`;
    case 'obraIniciada':
      return `Empezaste ${nombreObra(e.obra).toLowerCase()} en ${nombreCiudadPorId(v, e.ciudad)}.`;
    case 'obraTerminada':
      return e.imperio === v.yo
        ? `Terminaste ${nombreObra(e.obra).toLowerCase()} en ${nombreCiudadPorId(v, e.ciudad)}.`
        : `${quien(e.imperio)} terminó ${nombreObra(e.obra).toLowerCase()} en ${nombreCiudadPorId(v, e.ciudad)}.`;
    case 'fundacion':
      return e.imperio === v.yo
        ? `Fundaste ${nombreCiudadPorId(v, e.ciudad)}.`
        : `${quien(e.imperio)} fundó ${nombreCiudadPorId(v, e.ciudad)}.`;
    case 'crecimiento':
      return e.imperio === v.yo
        ? `${nombreCiudadPorId(v, e.ciudad)} creció: un poblador más.`
        : `${nombreCiudadPorId(v, e.ciudad)} (${quien(e.imperio)}) creció.`;
    case 'hambre':
      return `En ${nombreCiudadPorId(v, e.ciudad)} pasaron hambre ${plural(e.pobladores, 'poblador', 'pobladores')}: no trabajan la ronda que viene.`;
    case 'desperdicio':
      return `Se perdieron ${numero(e.cantidad)} de ${nombreBien(e.bien).toLowerCase()} por el tope del depósito.`;
    case 'rechazo':
      return `No se pudo: ${textoOrden(v, e.orden).toLowerCase()}. ${e.rechazo.motivo}`;
    case 'fin':
      return e.ganador === v.yo ? 'Terminó la partida: ganaste.' : `Terminó la partida: ganó ${quien(e.ganador)}.`;
  }
}

// ---------- Fijos ----------

export const T = {
  titulo: 'Emporio',
  bajada: 'Comercio y estrategia en el Mediterráneo antiguo',
  nuevaPartida: 'Nueva partida',
  partidaCorta: (n: number) => `Corta · ${n} rondas`,
  partidaCompleta: (n: number) => `Completa · ${n} rondas`,
  continuar: 'Continuar',
  continuarDetalle: (ronda: number, max: number) => `Ronda ${ronda} de ${max}`,
  pruebas: 'Pruebas',
  tamanoMapa: 'Tamaño del mapa',
  regiones: (n: number) => `${n} regiones`,
  medidor: 'Medidor de fluidez',
  semilla: (s: number) => `Semilla ${s}`,
  terminarRonda: 'Terminar ronda',
  seccionMapa: 'Mapa',
  seccionMercado: 'Mercado',
  seccionImperio: 'Imperio',
  cerrar: 'Cerrar',
  seguir: 'Seguir',
  revisar: 'Revisar',
  terminarIgual: 'Terminar igual',
  antesDeTerminar: 'Antes de terminar la ronda',
  resolviendo: 'Se resuelve la ronda… (tocá para saltear)',
  tocaParaSeguir: 'Tocá para seguir',
  meta: (n: number) => `Meta ${n}`,
  sinGuardado: 'No hay partida guardada.',
  volverInicio: 'Inicio',
} as const;
