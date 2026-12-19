/**
 * GUARDADO EN EL NAVEGADOR: una sola clave con la sesión, el borrador y la última ronda vista.
 *
 * Reglas del contrato (§3): sesión y borrador se escriben juntos cada vez que algo cambia.
 * Al terminar la ronda, la sesión nueva (con el borrador vacío) se escribe ANTES de mostrar el
 * resumen: no se puede ver el resultado, recargar y jugar la ronda de nuevo. La fase no se
 * guarda: `resumenVisto` dice hasta qué ronda resuelta ya se mostró el resumen.
 */
import { deserializarSesion, serializarSesion, vistaDeSesion } from '../sesion/sesion.ts';
import type { Sesion } from '../sesion/sesion.ts';
import { borradorVacio, limpiarBorrador } from './borrador.ts';
import type { Borrador } from './contrato.ts';
import type { EstimadoRonda } from './resumen.ts';
import { PASOS } from './guia.ts';
import type { IdPaso } from './guia.ts';

export const CLAVE = 'emporio.partida';

export interface Guardado {
  sesion: Sesion;
  borrador: Borrador;
  /** Número de la última ronda resuelta cuyo resumen ya se vio (0 = ninguna). */
  resumenVisto: number;
  /** Lo que se estimaba del mercado al cerrar la última ronda (para el resumen). */
  estimado: EstimadoRonda | null;
}

function almacenamiento(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

export function guardar(g: Guardado): void {
  const ls = almacenamiento();
  if (ls === null) return;
  // La sesión va como texto de serializarSesion (su formato es de la sesión, no nuestro).
  const texto = JSON.stringify({ formato: 1, sesion: serializarSesion(g.sesion), borrador: g.borrador, resumenVisto: g.resumenVisto, estimado: g.estimado });
  try {
    ls.setItem(CLAVE, texto);
  } catch {
    // Sin lugar o sin permiso: se sigue jugando sin guardar.
  }
}

export function cargar(): Guardado | null {
  const ls = almacenamiento();
  const texto = ls?.getItem(CLAVE) ?? null;
  if (texto === null) return null;
  let dato: unknown;
  try {
    dato = JSON.parse(texto);
  } catch {
    return null;
  }
  if (typeof dato !== 'object' || dato === null) return null;
  const d = dato as Record<string, unknown>;
  if (d['formato'] !== 1 || typeof d['sesion'] !== 'string') return null;
  const sesion = deserializarSesion(d['sesion']);
  if (sesion === null) return null;
  const vista = vistaDeSesion(sesion);
  const borrador = vista.terminado ? borradorVacio(vista.ronda) : limpiarBorrador(vista, d['borrador']);
  const resumenVisto = typeof d['resumenVisto'] === 'number' ? d['resumenVisto'] : 0;
  const e = d['estimado'] as EstimadoRonda | null | undefined;
  const estimado = e && typeof e.ronda === 'number' && Array.isArray(e.mercado) ? e : null;
  return { sesion, borrador, resumenVisto, estimado };
}

export function borrarGuardado(): void {
  try {
    almacenamiento()?.removeItem(CLAVE);
  } catch {
    // nada
  }
}

// ---------- Guía (aparte de la partida: dice si ya se hizo o se salteó) ----------

export const CLAVE_GUIA = 'emporio.guia';

export type EstadoGuia = 'nueva' | 'activa' | 'completada' | 'salteada';

export interface GuiaGuardada {
  estado: EstadoGuia;
  cumplidos: IdPaso[];
}

export function guardarGuia(g: GuiaGuardada): void {
  try {
    almacenamiento()?.setItem(CLAVE_GUIA, JSON.stringify(g));
  } catch {
    // Sin lugar o sin permiso: la guía sigue en memoria.
  }
}

export function cargarGuia(): GuiaGuardada {
  const vacia: GuiaGuardada = { estado: 'nueva', cumplidos: [] };
  let d: unknown;
  try {
    d = JSON.parse(almacenamiento()?.getItem(CLAVE_GUIA) ?? 'null');
  } catch {
    return vacia;
  }
  if (typeof d !== 'object' || d === null) return vacia;
  const o = d as Record<string, unknown>;
  const estados: EstadoGuia[] = ['nueva', 'activa', 'completada', 'salteada'];
  const estado = estados.find((e) => e === o['estado']) ?? 'nueva';
  const ids = new Set<string>(PASOS.map((p) => p.id));
  const cumplidos = Array.isArray(o['cumplidos']) ? (o['cumplidos'].filter((x) => typeof x === 'string' && ids.has(x)) as IdPaso[]) : [];
  return { estado, cumplidos };
}
