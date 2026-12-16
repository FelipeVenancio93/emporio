/**
 * SESIÓN DE JUEGO: una partida de una persona contra rivales de IA.
 *
 * Es lo único que la interfaz usa para jugar. No dibuja nada y no depende del navegador:
 * corre igual en Node, así se prueba sin pantalla.
 *
 * - Una Sesion es un objeto plano serializable a JSON (se guarda tal cual).
 * - Las funciones son puras: devuelven una Sesion nueva y no modifican la que reciben.
 * - La interfaz nunca toca `sesion.estado`: pide la Vista con vistaDeSesion() y arma un Plan.
 *   El `estado` guarda cosas que el jugador no puede ver (depósitos rivales, clima futuro).
 * - Los rivales deciden con el mismo azar que usa el simulador (semillaDecisor): una partida
 *   jugada en pantalla se puede reproducir sin pantalla con su semilla y sus planes.
 */
import { REGLAS } from '../datos/reglas.ts';
import { iaBasica } from '../ia/basica.ts';
import { semillaDecisor } from '../ia/semilla.ts';
import { generarMapa } from '../mapa/generar.ts';
import type { OpcionesMapa } from '../mapa/generar.ts';
import { Azar, crearPartida, eventosPara, resolverRonda, vista } from '../nucleo/index.ts';
import type { Bien, Estado, Evento, ImperioId, Plan, Reglas, Vista } from '../nucleo/index.ts';

/** Versión del formato de guardado. Si cambia Sesion o Estado de forma incompatible, se sube. */
export const VERSION_SESION = 1;

export interface OpcionesSesion {
  semilla: number;
  /** Por defecto, REGLAS. Para una partida corta: { ...REGLAS, rondasMax: 12 }. */
  reglas?: Reglas;
  /** Opciones del generador de mapas (por ejemplo, cantidad de regiones). */
  opcionesMapa?: OpcionesMapa;
}

/** Lo que pasó en la última ronda resuelta, para la tarjeta de resumen. */
export interface RondaResuelta {
  /** Número de la ronda que se resolvió. */
  ronda: number;
  /** Los eventos que el jugador tiene derecho a ver (eventosPara). */
  eventos: Evento[];
  /** El plan que mandó el jugador. */
  plan: Plan;
  /** Cómo estaba todo ANTES de resolver, para mostrar los cambios. */
  antes: {
    moneda: number;
    deposito: Record<Bien, number>;
    /** prestigio[i] es el del imperio i. */
    prestigio: number[];
  };
}

export interface Sesion {
  version: typeof VERSION_SESION;
  /** El imperio de la persona. Siempre 0 por ahora. */
  humano: ImperioId;
  /** NO leer desde la interfaz: usar vistaDeSesion(). */
  estado: Estado;
  /** null hasta que se resuelve la primera ronda. */
  ultimaRonda: RondaResuelta | null;
}

export function crearSesion(opciones: OpcionesSesion): Sesion {
  const semilla = opciones.semilla >>> 0;
  const mapa = generarMapa(semilla, opciones.opcionesMapa);
  const estado = crearPartida({ semilla, mapa, reglas: opciones.reglas ?? REGLAS });
  return { version: VERSION_SESION, humano: 0, estado, ultimaRonda: null };
}

/** Lo que ve el jugador. Es lo que la interfaz dibuja y lo que le pasa a prever(). */
export function vistaDeSesion(sesion: Sesion): Vista {
  return vista(sesion.estado, sesion.humano);
}

/** La semilla de la partida, para mostrarla y poder reproducirla. */
export function semillaDeSesion(sesion: Sesion): number {
  return sesion.estado.semilla;
}

/** Prestigio de todos los imperios tal como lo ve el jugador (es público). */
function prestigios(v: Vista): number[] {
  const p: number[] = [];
  p[v.yo] = v.miPrestigio.total;
  for (const r of v.rivales) p[r.id] = r.prestigio;
  return p;
}

/**
 * Cierra la ronda: los rivales deciden, se resuelve y se guarda el resumen.
 * Lanza un error si la partida ya terminó.
 */
export function terminarRonda(sesion: Sesion, plan: Plan): Sesion {
  const estado = sesion.estado;
  if (estado.terminado) throw new Error('terminarRonda: la partida ya terminó');
  const antesVista = vistaDeSesion(sesion);
  const planes: Plan[] = estado.imperios.map((imp) =>
    imp.id === sesion.humano
      ? plan
      : iaBasica(vista(estado, imp.id), new Azar(semillaDecisor(estado.semilla, imp.id, estado.ronda))),
  );
  const resultado = resolverRonda(estado, planes);
  return {
    version: VERSION_SESION,
    humano: sesion.humano,
    estado: resultado.estado,
    ultimaRonda: {
      ronda: estado.ronda,
      eventos: eventosPara(resultado.eventos, sesion.humano),
      plan,
      antes: {
        moneda: antesVista.imperio.moneda,
        deposito: { ...antesVista.imperio.deposito },
        prestigio: prestigios(antesVista),
      },
    },
  };
}

/** Texto para guardar (por ejemplo en el almacenamiento del navegador). */
export function serializarSesion(sesion: Sesion): string {
  return JSON.stringify(sesion);
}

/**
 * Lee una sesión guardada. Devuelve null si el texto no es una sesión de esta versión
 * (formato viejo, dato roto): en ese caso la interfaz ofrece una partida nueva.
 */
export function deserializarSesion(texto: string): Sesion | null {
  let dato: unknown;
  try {
    dato = JSON.parse(texto);
  } catch {
    return null;
  }
  if (typeof dato !== 'object' || dato === null) return null;
  const s = dato as Partial<Sesion>;
  if (s.version !== VERSION_SESION) return null;
  if (typeof s.humano !== 'number' || typeof s.estado !== 'object' || s.estado === null) return null;
  const e = s.estado as Partial<Estado>;
  if (e.version !== 1 || !Array.isArray(e.imperios) || !Array.isArray(e.ciudades)) return null;
  if (typeof e.ronda !== 'number' || typeof e.mapa !== 'object' || e.mapa === null) return null;
  if (s.humano < 0 || s.humano >= e.imperios.length) return null;
  return { version: VERSION_SESION, humano: s.humano, estado: s.estado, ultimaRonda: s.ultimaRonda ?? null };
}
