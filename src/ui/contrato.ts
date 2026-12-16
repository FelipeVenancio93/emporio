/**
 * CONTRATO DE LA INTERFAZ — Hito 2 ("se juega en el celular")
 *
 * Este archivo fija cómo se arma la pantalla: capas, estado, tipos compartidos y reglas
 * de interacción. Cambiarlo es un cambio estructural: lo decide el orquestador.
 * Manda el GDD (§15 Estética, §16 Experiencia de uso). Si algo de acá lo contradice, gana el GDD.
 *
 * =====================================================================
 * 1. QUÉ SE CONSTRUYE EN ESTE HITO
 * =====================================================================
 * La economía básica del Hito 1, jugable de punta a punta en un celular en vertical:
 * mapa, asignar pobladores, construir, mejorar, crecer, fundar, mercado, terminar ronda,
 * tarjeta de resumen y pantalla final. NO hay tratos, rutas, elaborados, piratas ni crédito
 * (hitos 3 y 4): no se dibuja nada de eso, ni siquiera deshabilitado.
 *
 * =====================================================================
 * 2. CAPAS (quién puede importar a quién)
 * =====================================================================
 *   ui  →  sesion  →  nucleo, mapa, ia, datos
 * - La interfaz juega SOLO a través de src/sesion/sesion.ts: crearSesion, vistaDeSesion,
 *   terminarRonda, serializarSesion, deserializarSesion.
 * - La interfaz dibuja SOLO a partir de la Vista (nunca lee sesion.estado) y de
 *   dibujoDelMapa(vista.mapa) (src/mapa/dibujo.ts).
 * - Ninguna regla del juego se reescribe en la interfaz. Todo número que se muestra sale del
 *   núcleo: prever(), validarOrden(), rindeRegion(), opcionesFundar(), costoCrecer(),
 *   topeDeposito(), cupoMercado(), o de vista.reglas. Si falta una consulta, se pide; no se
 *   improvisa una cuenta en un componente.
 *
 * Archivos (cada uno con un solo dueño):
 *   src/ui/contrato.ts        este archivo (tipos y reglas; del orquestador)
 *   src/ui/borrador.ts        lógica pura del plan en borrador. Sin DOM: se prueba en Node.
 *   src/ui/almacen.ts         señales (signals) de la aplicación y sus acciones
 *   src/ui/guardado.ts        guardar y cargar en el almacenamiento del navegador
 *   src/ui/textos.ts          todos los textos visibles y el formato de números
 *   src/ui/estilos/           CSS: tokens.css (colores, medidas) y uno por zona
 *   src/ui/mapa/              el mapa SVG, el gesto de mover y hacer zoom, el medidor de fluidez
 *   src/ui/paneles/           panel inferior y sus contenidos (fichas, mercado, imperio)
 *   src/ui/pantallas/         inicio, juego, resumen de ronda, final
 *   src/ui/iconos.tsx         íconos de silueta en SVG (provisorios hasta el Hito 6)
 *   src/ui/main.tsx           arranque
 *
 * =====================================================================
 * 3. EL ESTADO DE LA PANTALLA
 * =====================================================================
 * Un solo almacén de señales (almacen.ts). Lo que se guarda es mínimo; todo lo demás se
 * calcula:
 *   sesion    : Sesion | null          la partida (null = pantalla de inicio)
 *   borrador  : Borrador               lo que el jugador cargó en esta ronda
 *   seleccion : Seleccion              qué está tocado en el mapa
 *   panel     : Panel                  qué muestra el panel inferior
 *   fase      : Fase                   planificando / resolviendo / resumen / final
 * Calculado (computed):
 *   vista     = vistaDeSesion(sesion)
 *   plan      = planDeBorrador(vista, borrador)
 *   prevision = prever(vista, plan)    lo que pasaría al cierre; alimenta TODA la pantalla
 *   avisos    = avisosDelPlan(vista, prevision)
 * Regla: los componentes leen la previsión para mostrar consecuencias ("grano 6 → 8",
 * "van a pasar hambre 2") y nunca hacen esa cuenta por su lado.
 *
 * El borrador se guarda junto con la sesión cada vez que cambia: si el celular se bloquea
 * o la pestaña se recarga, el jugador vuelve exactamente a donde estaba.
 *
 * =====================================================================
 * 4. LA PANTALLA DE JUEGO (celular en vertical, 360 a 430 px de ancho)
 * =====================================================================
 * De arriba hacia abajo (GDD §16):
 *   1. Barra de tiempo: año y estación, ronda N de M, clima de esta ronda con su efecto en
 *      palabras, y el pronóstico de las dos siguientes con su certeza ("7 de cada 10",
 *      "5 de cada 10").
 *   2. Carrera de prestigio: los cuatro imperios (emblema + puntos) y la meta.
 *   3. Mapa: todo el espacio que sobre.
 *   4. Depósito: los cinco básicos y la moneda en una línea. Cada uno muestra lo que hay
 *      y, si el plan lo cambia, a cuánto va a quedar al cierre. En alerta si va a faltar
 *      grano o si se va a perder algo por el tope.
 *   5. Terminar ronda: el único botón principal.
 *   6. Secciones: Mapa · Mercado · Imperio.
 *
 * Panel inferior (uno solo, sube desde abajo, deja ver una franja de mapa):
 *   - Tocar una región o una ciudad abre su ficha ahí. "Mercado" e "Imperio" abren los suyos.
 *     "Mapa" cierra el panel.
 *   - Se cierra arrastrándolo hacia abajo, tocando el mapa libre o con su botón de cerrar.
 *   - Cuando el panel está abierto, el mapa corre lo seleccionado a la franja visible.
 *   - Un panel muestra UNA cosa. Si no entra, se divide en pasos; no se achica la letra ni
 *     se llena de pestañas.
 *
 * Qué tiene que poder hacer el jugador, y dónde:
 *   - Poner o sacar un poblador de una región de su territorio: tocando la región en el
 *     mapa (camino rápido) o desde la ficha de la ciudad.
 *   - Mandar pobladores a la obra, empezar un edificio, mejorar la ciudad, pedir crecer:
 *     en la ficha de la ciudad. Cada acción muestra su costo y, si hoy no se puede, por qué
 *     (el motivo que da el núcleo).
 *   - Fundar: tocando una región libre. Las regiones donde se puede fundar se distinguen en
 *     el mapa cuando el jugador lo pide desde la ficha de su ciudad o desde "Imperio". La
 *     ficha de la región muestra el costo, de qué ciudad sale el colono, el recargo si es
 *     por mar y, resaltado en el mapa, el territorio que tendría la colonia.
 *   - Comprar y vender: en "Mercado". Por bien: precio, tendencia contra la ronda anterior,
 *     cuánto tengo, y un control de menos y más (menos vende, más compra). Debajo, en
 *     palabras: "Vendés 3 de madera: cobrás unos 81". Arriba, el cupo ("usaste 3 de 4").
 *     Los montos son estimados y se dice ("unos", "aprox."), porque el precio final depende
 *     de lo que hagan los demás (GDD D29).
 *   - Ver su imperio y a los rivales: en "Imperio" (sus ciudades, su prestigio, las órdenes
 *     cargadas con su botón de deshacer) y tocando a un rival en la carrera de prestigio
 *     (lo que se ve de él según GDD D32: moneda, prestigio, ciudades y edificios).
 *   - Deshacer: cada orden cargada se puede quitar hasta tocar "Terminar ronda".
 *
 * Terminar ronda:
 *   - Si la previsión muestra algo evidente (pobladores sin tarea, hambre, bienes que se
 *     pierden por el tope, una orden que no se va a cumplir), el botón lo avisa ANTES y pide
 *     confirmar. Si no hay avisos, cierra de un toque.
 *   - Después: una animación breve sobre el mapa (se saltea con un toque) y la tarjeta de
 *     resumen: qué produjiste y comiste, qué compraste y vendiste y a qué precio real, obras
 *     y fundaciones (tuyas y de los rivales), cambios de prestigio, lo que salió mal (hambre,
 *     desperdicio, órdenes rechazadas con su motivo) y el clima que viene.
 *   - Al terminar la partida: pantalla final con la tabla de posiciones y "Nueva partida".
 *
 * =====================================================================
 * 5. REGLAS DE DISEÑO (no negociables)
 * =====================================================================
 * - Todo lo tocable mide al menos 44 × 44 px. Nada depende de pasar el cursor por encima.
 * - Texto de lectura de 15 px o más; ningún texto por debajo de 12 px.
 * - Claridad antes que cantidad: cada pantalla responde una pregunta. Si un dato no ayuda
 *   a decidir en ese momento, no va.
 * - Nunca solo color: los imperios se distinguen por color Y emblema; los bienes por color
 *   E ícono; las alertas por color Y texto.
 * - Castellano rioplatense, de "vos". Palabras del juego, no de programación.
 * - Estética: barras e interfaz en negro cerámica con texto crema y acento terracota; los
 *   paneles en crema con texto oscuro; el mapa en colores planos y luminosos. Sobrio.
 *   Tipografía, íconos definitivos, grecas, animación fina y sonido son del Hito 6: acá van
 *   provisorios, prolijos y consistentes.
 * - Sin scroll de página, sin zoom de página, sin rebote: solo se mueve el mapa y, si hace
 *   falta, el contenido del panel. Respeta las zonas seguras del celular (muesca, barra).
 * - Vertical primero. En una pantalla ancha (PC) se usa la misma pantalla centrada, con el
 *   mapa más grande; no se rediseña.
 *
 * =====================================================================
 * 6. FLUIDEZ (se mide, no se supone)
 * =====================================================================
 * Meta: 60 cuadros por segundo al mover y hacer zoom en un celular real.
 * - Durante el gesto solo cambia un `transform` CSS sobre el contenedor del mapa, puesto a
 *   mano (sin pasar por el render de Preact). Nada del árbol se vuelve a dibujar mientras
 *   el dedo se mueve.
 * - El SVG del mapa se arma una vez por partida; por ronda solo cambian atributos de las
 *   capas que cambian (dueños, pobladores, selección).
 * - Gestos con Pointer Events: un dedo mueve, dos dedos hacen zoom sobre el punto medio,
 *   doble toque acerca. Con límites para no perder el mapa de vista.
 * - Un toque corto sin arrastre es una selección; un arrastre nunca selecciona.
 * - Medidor de fluidez incorporado (se abre con ?fps=1 o desde la pantalla de inicio,
 *   "Pruebas"): mide el tiempo entre cuadros durante los gestos y además tiene una prueba
 *   automática de 5 segundos que mueve y acerca el mapa sola y muestra el promedio y el
 *   peor 1 %. Es lo que Felipe va a leer en su celular.
 * - "Pruebas" también deja elegir el tamaño del mapa (30, 38, 44 o 50 regiones) para la
 *   prueba de legibilidad.
 */
import type { Bien, BienBasico, CiudadId, Edificio, ImperioId, Orden, RegionId, Tarea } from '../nucleo/index.ts';

// ---------- El plan en borrador ----------

/** Una acción cargada, en el orden en que el jugador la cargó (ese orden decide quién paga primero). */
export type AccionBorrador = Extract<Orden, { tipo: 'construir' | 'mejorar' | 'fundar' | 'crecer' }>;

/**
 * Lo que el jugador cargó en la ronda en curso. Serializable a JSON.
 * Se convierte en un Plan con planDeBorrador() (borrador.ts), en este orden de órdenes:
 * asignaciones, mercado (primero las ventas, después las compras), acciones.
 */
export interface Borrador {
  /** Ronda a la que pertenece. Un borrador de otra ronda se descarta. */
  ronda: number;
  /**
   * Solo las ciudades que el jugador tocó: su lista de tareas nueva, completa y ya ordenada
   * por prioridad (ver ordenarTareas). Las que no figuran quedan como estaban.
   */
  asignaciones: { ciudad: CiudadId; tareas: Tarea[] }[];
  /** A lo sumo una entrada por bien. cantidad > 0 compra, < 0 vende; nunca 0. */
  mercado: { bien: Bien; cantidad: number }[];
  acciones: AccionBorrador[];
}

/**
 * Prioridad de las tareas dentro de una ciudad. El jugador no la maneja en este hito:
 * se ordena sola, así el hambre deja caer primero lo menos importante.
 *   1. regiones de grano (de mayor a menor rinde)
 *   2. las demás regiones (de mayor a menor rinde; a igual rinde, menor id)
 *   3. obra
 */
export type CriterioPrioridad = 'grano_primero';

// ---------- Selección y paneles ----------

export type Seleccion =
  | { tipo: 'nada' }
  | { tipo: 'region'; region: RegionId }
  | { tipo: 'ciudad'; ciudad: CiudadId };

export type Panel =
  | { tipo: 'cerrado' }
  | { tipo: 'region'; region: RegionId }
  | { tipo: 'ciudad'; ciudad: CiudadId; paso: 'resumen' | 'pobladores' | 'construir' }
  | { tipo: 'mercado' }
  | { tipo: 'imperio' }
  | { tipo: 'rival'; imperio: ImperioId };

export type Fase = 'planificando' | 'resolviendo' | 'resumen' | 'final';

/** Algo evidente que conviene revisar antes de cerrar la ronda. */
export interface Aviso {
  tipo: 'ociosos' | 'hambre' | 'desperdicio' | 'orden_rechazada';
  /** Frase corta lista para mostrar: "2 pobladores sin tarea en Capital". */
  texto: string;
  /** A dónde lleva tocar el aviso. */
  ir: Panel;
}

// ---------- Identidad visual provisoria (la definitiva es del Hito 6) ----------

export type Emblema = 'sol' | 'ancla' | 'olivo' | 'lira';

export interface IdentidadImperio {
  /** Cómo se lo nombra en pantalla. El del jugador se muestra como "Vos" donde entra. */
  nombre: string;
  emblema: Emblema;
  /** Color de marca: bordes de territorio, bandera de la ciudad, fila en la carrera. */
  color: string;
  /** Color del emblema sobre ese fondo. */
  tinta: string;
}

/**
 * identidades[i] es la del imperio i. Colores de partida: hay que validarlos sobre el mapa
 * real (contra las cinco tierras y el mar) y entre sí, y ajustarlos si no se distinguen.
 */
export const IDENTIDADES: readonly IdentidadImperio[] = [
  { nombre: 'Casa del Sol', emblema: 'sol', color: '#6B2D7B', tinta: '#F2E3BE' },
  { nombre: 'Casa del Ancla', emblema: 'ancla', color: '#1B4F8C', tinta: '#F2E3BE' },
  { nombre: 'Casa del Olivo', emblema: 'olivo', color: '#17110C', tinta: '#F2E3BE' },
  { nombre: 'Casa de la Lira', emblema: 'lira', color: '#A61E36', tinta: '#F2E3BE' },
];

/** Color de la tierra según el bien que da (provisorio). Siempre acompañado por su ícono. */
export const COLOR_BIEN: Readonly<Record<BienBasico, string>> = {
  grano: '#E8C98A',
  madera: '#6E8B4E',
  piedra: '#B9AE9B',
  cobre: '#C7774A',
  lino: '#D9A45B',
};

export const NOMBRE_BIEN: Readonly<Record<Bien, string>> = {
  grano: 'Grano',
  madera: 'Madera',
  piedra: 'Piedra',
  cobre: 'Cobre',
  lino: 'Lino',
  bronce: 'Bronce',
  purpura: 'Púrpura',
  estatuas: 'Estatuas',
};

export const NOMBRE_EDIFICIO: Readonly<Record<Edificio, string>> = {
  almacen: 'Almacén',
  mercado: 'Mercado',
};

/** Estación de una ronda: la ronda 1 es la primavera del año 1. */
export const ESTACIONES = ['Primavera', 'Verano', 'Otoño', 'Invierno'] as const;

export const NOMBRE_NIVEL = { 1: 'Colonia', 2: 'Ciudad', 3: 'Metrópoli' } as const;

/** Paleta de la interfaz (GDD §15). Los tokens CSS salen de acá. */
export const PALETA = {
  negro: '#17110C',
  terracota: '#C9682F',
  crema: '#F2E3BE',
  mar: '#2B6C8A',
  alerta: '#B5432E',
  monte: '#6E8B4E',
} as const;

/** Cantidades de regiones que ofrece la prueba de legibilidad. */
export const TAMANOS_MAPA_PRUEBA = [30, 38, 44, 50] as const;

/** Rondas de la partida corta que se ofrece en la pantalla de inicio (la completa usa REGLAS). */
export const RONDAS_PARTIDA_CORTA = 12;
