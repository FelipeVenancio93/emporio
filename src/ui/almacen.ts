/**
 * ALMACÉN: las señales de la aplicación y sus acciones (contrato §3).
 *
 * Se guarda lo mínimo (sesión, borrador, panel, mostrarFundar, fase); todo lo demás se
 * calcula: vista, plan, previsión, selección y avisos.
 */
import { batch, computed, effect, signal, untracked } from '@preact/signals';
import { MAPA, REGLAS } from '../datos/reglas.ts';
import { prever } from '../nucleo/index.ts';
import type { Bien, CiudadId, Plan, Prevision, RegionId, Vista } from '../nucleo/index.ts';
import { crearSesion, semillaDeSesion, terminarRonda, vistaDeSesion } from '../sesion/sesion.ts';
import type { Sesion } from '../sesion/sesion.ts';
import {
  alternarRegion,
  avisosDelPlan,
  borradorVacio,
  cambiarObra,
  agregarAccion,
  deshacerTodo,
  descartarAsignacion,
  fijarMercado,
  indiceDeAccionIgual,
  produccionPorRegion,
  tareasDe,
  planDeBorrador,
  quitarAccion,
} from './borrador.ts';
import type { AccionBorrador, Aviso, Borrador, Fase, Panel, Seleccion } from './contrato.ts';
import { RONDAS_PARTIDA_CORTA, TAMANOS_MAPA_PRUEBA } from './contrato.ts';
import { cargar, cargarGuia, guardar, guardarGuia } from './guardado.ts';
import type { GuiaGuardada } from './guardado.ts';
import { actualizarCumplidos, pasoVisible, RONDAS_GUIA, SEMILLA_GUIA } from './guia.ts';
import type { EntradaGuia, Objetivo, PasoVisible } from './guia.ts';
import { estimadoDePrevision } from './resumen.ts';
import type { EstimadoRonda } from './resumen.ts';
import { nombreBien } from './textos.ts';

// ---------- Estado ----------

export const sesion = signal<Sesion | null>(null);
export const borrador = signal<Borrador>(borradorVacio(1));
export const panel = signal<Panel>({ tipo: 'cerrado' });
export const mostrarFundar = signal(false);
export const fase = signal<Fase>('planificando');

/** Última ronda resuelta cuyo resumen ya se vio. Se guarda (la fase no). */
export const resumenVisto = signal(0);
/** Lo que se estimaba del mercado al cerrar la última ronda (para comparar en el resumen). */
export const estimado = signal<EstimadoRonda | null>(null);
/** Lo que se anima sobre el mapa al resolver: qué produjo cada región trabajada. */
export const animacion = signal<{ region: RegionId; cantidad: number }[]>([]);
/** Milisegundos que tardó terminarRonda la última vez (medido en el navegador). */
export const ultimaResolucionMs = signal(0);
/** Cambia cada vez que empieza o se carga una partida: el SVG del mapa se arma de nuevo solo entonces. */
export const idPartida = signal(0);

/** Hoja de confirmación de "Terminar ronda" abierta. */
export const confirmando = signal(false);
/** Mensaje breve sobre la última edición ("Lo sacaste de Madera"). */
export const nota = signal<string | null>(null);

/** Opciones de prueba (pantalla de inicio o URL). */
export const regionesPrueba = signal<number | null>(null);
export const medidorVisible = signal(false);

// ---------- Calculado ----------

/** Semilla de la partida en curso (para mostrarla chica y poder reproducirla). */
export const semillaPartida = computed(() => (sesion.value === null ? 0 : semillaDeSesion(sesion.value)));

export const vista = computed<Vista | null>(() => (sesion.value === null ? null : vistaDeSesion(sesion.value)));

export const plan = computed<Plan>(() => {
  const v = vista.value;
  return v === null ? { ordenes: [] } : planDeBorrador(v, borrador.value);
});

export const prevision = computed<Prevision | null>(() => {
  const v = vista.value;
  return v === null ? null : prever(v, plan.value);
});

export function seleccionDePanel(p: Panel): Seleccion {
  if (p.tipo === 'region') return { tipo: 'region', region: p.region };
  if (p.tipo === 'ciudad') return { tipo: 'ciudad', ciudad: p.ciudad };
  return { tipo: 'nada' };
}

export const seleccion = computed<Seleccion>(() => seleccionDePanel(panel.value));

export const avisos = computed<Aviso[]>(() => {
  const v = vista.value;
  const p = prevision.value;
  return v === null || p === null ? [] : avisosDelPlan(v, borrador.value, p);
});

/** Ciudad cuyo paso 'pobladores' está abierto (los toques en el mapa ponen y sacan gente). */
export const ciudadAsignando = computed<CiudadId | null>(() => {
  const p = panel.value;
  return p.tipo === 'ciudad' && p.paso === 'pobladores' && vista.value?.ciudades.some((c) => c.id === p.ciudad) ? p.ciudad : null;
});

// ---------- Guardado automático ----------

effect(() => {
  const s = sesion.value;
  if (s === null) return;
  guardar({ sesion: s, borrador: borrador.value, resumenVisto: resumenVisto.value, estimado: estimado.value });
});

// ---------- Partidas ----------

/** Semilla nueva: la elige la interfaz (acá sí hay azar del navegador). */
export function semillaAlAzar(): number {
  const a = new Uint32Array(1);
  crypto.getRandomValues(a);
  return a[0]! % 1_000_000_000;
}

export interface OpcionesNueva {
  corta: boolean;
  semilla?: number;
  regiones?: number | null;
}

export function nuevaPartida(op: OpcionesNueva): void {
  const semilla = op.semilla ?? semillaAlAzar();
  const regiones = op.regiones ?? regionesPrueba.value;
  const reglas = op.corta ? { ...REGLAS, rondasMax: RONDAS_PARTIDA_CORTA } : REGLAS;
  const opcionesMapa = regiones !== null && regiones !== undefined && regiones !== MAPA.regionesObjetivo ? { regiones } : undefined;
  const s = crearSesion(opcionesMapa ? { semilla, reglas, opcionesMapa } : { semilla, reglas });
  batch(() => {
    sesion.value = s;
    estimado.value = null;
    borrador.value = borradorVacio(vistaDeSesion(s).ronda);
    resumenVisto.value = 0;
    panel.value = { tipo: 'cerrado' };
    mostrarFundar.value = false;
    confirmando.value = false;
    nota.value = null;
    fase.value = 'planificando';
    idPartida.value += 1;
  });
}

/** Carga la partida guardada. Si hay una ronda resuelta sin ver, abre su resumen. */
export function continuarPartida(): boolean {
  const g = cargar();
  if (g === null) return false;
  const ultima = g.sesion.ultimaRonda;
  const sinVer = ultima !== null && ultima.ronda > g.resumenVisto;
  const terminada = vistaDeSesion(g.sesion).terminado;
  batch(() => {
    sesion.value = g.sesion;
    estimado.value = g.estimado;
    borrador.value = g.borrador;
    resumenVisto.value = g.resumenVisto;
    panel.value = { tipo: 'cerrado' };
    mostrarFundar.value = false;
    confirmando.value = false;
    nota.value = null;
    fase.value = sinVer ? 'resumen' : terminada ? 'final' : 'planificando';
    idPartida.value += 1;
  });
  return true;
}

export function salirAlInicio(): void {
  batch(() => {
    sesion.value = null;
    panel.value = { tipo: 'cerrado' };
    confirmando.value = false;
  });
}

// ---------- Paneles ----------

export function abrir(p: Panel): void {
  batch(() => {
    panel.value = p;
    nota.value = null;
  });
}

export function cerrarPanel(): void {
  abrir({ tipo: 'cerrado' });
}

/** Ciudad (propia o rival) asentada en esa región, si hay. */
export function ciudadEnRegion(v: Vista, region: RegionId): { id: CiudadId; propia: boolean } | null {
  const propia = v.ciudades.find((c) => c.region === region);
  if (propia) return { id: propia.id, propia: true };
  const rival = v.ciudadesRivales.find((c) => c.region === region);
  return rival ? { id: rival.id, propia: false } : null;
}

/** Un toque en el mapa: una región (o la ciudad de esa región) o el mar. */
export function tocarMapa(t: { tipo: 'mar' } | { tipo: 'region'; region: RegionId; enCiudad: boolean }): void {
  const v = vista.value;
  if (v === null || fase.value !== 'planificando') return;
  if (t.tipo === 'mar') {
    cerrarPanel();
    return;
  }
  const asignando = ciudadAsignando.value;
  if (asignando !== null) {
    const c = v.ciudades.find((x) => x.id === asignando);
    if (c?.territorio.includes(t.region)) {
      editarRegion(asignando, t.region);
      return;
    }
  }
  const ciudad = t.enCiudad ? ciudadEnRegion(v, t.region) : null;
  if (ciudad !== null) abrir({ tipo: 'ciudad', ciudad: ciudad.id, paso: 'resumen' });
  else abrir({ tipo: 'region', region: t.region });
}

// ---------- Ediciones del borrador ----------

function textoTarea(v: Vista, t: { tarea: 'obra' } | { tarea: 'region'; region: RegionId }): string {
  return t.tarea === 'obra' ? 'la obra' : nombreBien(v.mapa.regiones[t.region]!.bien);
}

export function editarRegion(ciudad: CiudadId, region: RegionId): void {
  const v = vista.value;
  if (v === null) return;
  const r = alternarRegion(v, borrador.value, ciudad, region);
  batch(() => {
    borrador.value = r.borrador;
    if (r.cambio === 'movido' && r.movido) nota.value = `No había nadie libre: pasó un poblador de ${textoTarea(v, r.movido)} a ${nombreBien(v.mapa.regiones[region]!.bien)}.`;
    else if (r.cambio === 'sin_cambio') nota.value = r.motivo;
    else nota.value = null;
  });
}

export function editarObra(ciudad: CiudadId, delta: number): void {
  const v = vista.value;
  if (v === null) return;
  const r = cambiarObra(v, borrador.value, ciudad, delta);
  batch(() => {
    borrador.value = r.borrador;
    if (r.cambio === 'movido' && r.movido) nota.value = `No había nadie libre: pasó un poblador de ${textoTarea(v, r.movido)} a la obra.`;
    else if (r.cambio === 'sin_cambio') nota.value = r.motivo;
    else nota.value = null;
  });
}

export function deshacerAsignacion(ciudad: CiudadId): void {
  borrador.value = descartarAsignacion(borrador.value, ciudad);
}

export function deshacerMercado(bien: Bien): void {
  borrador.value = fijarMercado(borrador.value, bien, 0);
}

/**
 * Carga una acción. Una obra nueva arranca con un poblador en la obra (uno sin tarea o, si no
 * hay, el de la región de menor prioridad; la nota lo dice). Después se elige cuántos.
 */
export function cargarAccion(accion: AccionBorrador): void {
  const v = vista.value;
  if (v === null) return;
  let b = agregarAccion(borrador.value, accion);
  let texto: string | null = null;
  if (accion.tipo === 'construir' || accion.tipo === 'mejorar') {
    const yaHay = tareasDe(v, b, accion.ciudad).some((t) => t.tarea === 'obra');
    if (!yaHay) {
      const r = cambiarObra(v, b, accion.ciudad, 1);
      b = r.borrador;
      if (r.cambio === 'movido' && r.movido) texto = `Para que la obra avance pasó un poblador de ${textoTarea(v, r.movido)} a la obra. Cambialo con menos y más.`;
    }
  }
  batch(() => {
    borrador.value = b;
    nota.value = texto;
  });
}

/** Quita una acción igual a esta (desde la ficha donde se cargó). */
export function quitarAccionIgual(accion: AccionBorrador): void {
  const i = indiceDeAccionIgual(borrador.value, accion);
  if (i >= 0) deshacerAccion(i);
}

export function fijarCantidadMercado(bien: Bien, cantidad: number): void {
  borrador.value = fijarMercado(borrador.value, bien, cantidad);
}

export function deshacerTodoLoCargado(): void {
  borrador.value = deshacerTodo(borrador.value);
}

export function deshacerAccion(indice: number): void {
  const v = vista.value;
  if (v === null) return;
  borrador.value = quitarAccion(v, borrador.value, indice);
}

// ---------- Terminar ronda ----------

/** Toca "Terminar ronda": si hay avisos, los muestra y pide confirmar; si no, cierra de una. */
export function pedirTerminar(): void {
  if (fase.value !== 'planificando' || vista.value === null || vista.value.terminado) return;
  if (avisos.value.length > 0) {
    confirmando.value = true;
    return;
  }
  resolverRonda();
}

/** Resuelve de verdad. Guarda la sesión nueva (con el borrador vacío) ANTES de mostrar nada. */
export function resolverRonda(): void {
  const s = sesion.value;
  if (s === null || fase.value !== 'planificando') return;
  const v = vista.value!;
  const p = prevision.value;
  const est = p ? estimadoDePrevision(v.ronda, p) : null;
  const produccion = produccionPorRegion(v, borrador.value);
  const t0 = performance.now();
  const nueva = terminarRonda(s, plan.value);
  const ms = performance.now() - t0;
  console.info(`[emporio] ronda ${v.ronda} resuelta en ${ms.toFixed(1)} ms`);
  const vacio = borradorVacio(vistaDeSesion(nueva).ronda);
  guardar({ sesion: nueva, borrador: vacio, resumenVisto: resumenVisto.value, estimado: est });
  batch(() => {
    ultimaResolucionMs.value = ms;
    estimado.value = est;
    animacion.value = produccion;
    sesion.value = nueva;
    borrador.value = vacio;
    confirmando.value = false;
    panel.value = { tipo: 'cerrado' };
    mostrarFundar.value = false;
    nota.value = null;
    fase.value = 'resolviendo';
  });
}

/** Fin de la animación breve (o un toque para saltearla). */
export function verResumen(): void {
  if (fase.value === 'resolviendo') fase.value = 'resumen';
}

/** "Seguir" en la tarjeta de resumen. */
export function seguir(): void {
  const s = sesion.value;
  if (s === null) return;
  batch(() => {
    resumenVisto.value = s.ultimaRonda?.ronda ?? resumenVisto.value;
    fase.value = vistaDeSesion(s).terminado ? 'final' : 'planificando';
  });
}

// ---------- Opciones por URL ----------

/** ?semilla=123 · ?regiones=38 · ?fps=1 */
export function leerUrl(): { semilla: number | null } {
  const p = new URLSearchParams(location.search);
  const reg = Number(p.get('regiones'));
  if ((TAMANOS_MAPA_PRUEBA as readonly number[]).includes(reg)) regionesPrueba.value = reg;
  if (p.get('fps') === '1') medidorVisible.value = true;
  const sem = p.get('semilla');
  const n = sem === null ? NaN : Number(sem);
  return { semilla: Number.isInteger(n) && n >= 0 ? n : null };
}

// ---------- Guía y "Cómo se juega" ----------

/** Progreso de la guía (se guarda aparte de la partida). */
export const guia = signal<GuiaGuardada>(cargarGuia());
/** Tarjetas "Cómo se juega" abiertas: como ayuda, o antes de la partida guiada (la última dice "Empezar"). */
export const tarjetas = signal<null | 'ayuda' | 'antesDeGuia'>(null);
/** Pidiendo confirmación para saltear la guía. */
export const confirmandoSaltear = signal(false);

effect(() => guardarGuia(guia.value));

/** La guía habla solo en la partida guiada, mientras no se completó ni se salteó. */
export const guiaActiva = computed<boolean>(() => {
  const s = sesion.value;
  const v = vista.value;
  return guia.value.estado === 'activa' && s !== null && v !== null && !v.terminado && semillaDeSesion(s) === SEMILLA_GUIA && v.reglas.rondasMax === RONDAS_GUIA;
});

const entradaGuia = computed<EntradaGuia | null>(() => {
  const v = vista.value;
  const p = prevision.value;
  if (!guiaActiva.value || v === null || p === null) return null;
  return { vista: v, borrador: borrador.value, panel: panel.value, fase: fase.value, prevision: p, mostrarFundar: mostrarFundar.value };
});

// Lo que se ve hecho queda cumplido (adelantarse vale).
effect(() => {
  const e = entradaGuia.value;
  if (e === null) return;
  const g = untracked(() => guia.value);
  const nuevos = actualizarCumplidos(e, g.cumplidos);
  if (nuevos.length !== g.cumplidos.length) guia.value = { ...g, cumplidos: nuevos };
});

export const pasoGuia = computed<PasoVisible | null>(() => {
  const e = entradaGuia.value;
  return e === null ? null : pasoVisible(e, guia.value.cumplidos);
});

export const objetivoGuia = computed<Objetivo | null>(() => pasoGuia.value?.objetivo ?? null);

/** "Primera partida (guiada)": la partida corta de semilla fija, con el consejero desde cero. */
export function empezarGuia(): void {
  batch(() => {
    guia.value = { estado: 'activa', cumplidos: [] };
    tarjetas.value = null;
    nuevaPartida({ corta: true, semilla: SEMILLA_GUIA, regiones: MAPA.regionesObjetivo });
  });
}

/** "Entendido" en un paso de lectura. El último cierra la guía. */
export function entendidoGuia(): void {
  const p = pasoGuia.value;
  if (p === null || !p.lectura) return;
  const g = guia.value;
  guia.value = { estado: p.id === 'fin' ? 'completada' : g.estado, cumplidos: [...g.cumplidos, p.id] };
}

export function saltearGuia(): void {
  batch(() => {
    guia.value = { ...guia.value, estado: 'salteada' };
    confirmandoSaltear.value = false;
  });
}
