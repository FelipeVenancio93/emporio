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
 *   (la interfaz puede leer src/datos SOLO para configurar una partida nueva: rondas de la
 *   partida corta, tamaño del mapa. Durante la partida, los números salen de vista.reglas.)
 * - La interfaz juega SOLO a través de src/sesion/sesion.ts: crearSesion, vistaDeSesion,
 *   terminarRonda, semillaDeSesion, serializarSesion, deserializarSesion.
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
 *   panel     : Panel                  qué muestra el panel inferior (MANDA sobre la selección)
 *   mostrarFundar : boolean            resaltar en el mapa dónde se puede fundar
 *   fase      : Fase                   planificando / resolviendo / resumen / final
 * Calculado (computed):
 *   vista     = vistaDeSesion(sesion)
 *   plan      = planDeBorrador(vista, borrador)
 *   prevision = prever(vista, plan)    lo que pasaría al cierre; alimenta TODA la pantalla
 *   seleccion = seleccionDePanel(panel)   lo resaltado en el mapa sale SIEMPRE del panel
 *   avisos    = avisosDelPlan(vista, borrador, prevision)
 * Regla: los componentes leen la previsión para mostrar consecuencias ("grano 6 → 8",
 * "van a pasar hambre 2") y nunca hacen esa cuenta por su lado.
 *
 * QUÉ SE PUEDE Y QUÉ NO: la disponibilidad de una acción NUNCA sale de validarOrden(vista),
 * que mira el arranque de la ronda. El núcleo paga obras y fundaciones DESPUÉS de producir y
 * de operar en el mercado, así que lo correcto es probarla contra el plan entero:
 *   se puede cargar X  ⇔  prever(vista, plan + X).rechazos[último] === null
 *   lo ya cargado      →  prevision.rechazos[i] (si no es null, se muestra el motivo)
 * (borrador.ts expone una función para eso: probarAccion(vista, borrador, accion).)
 *
 * GUARDADO: sesión y borrador van en UNA sola clave y se escriben juntos cada vez que algo
 * cambia. Al terminar la ronda, terminarRonda() y la escritura de la sesión nueva (con el
 * borrador ya vacío) son el mismo paso, ANTES de mostrar la animación o el resumen: así no
 * se puede ver el resultado, recargar y jugar la ronda de nuevo. La fase no se guarda: al
 * cargar, si hay sesion.ultimaRonda sin ver, se abre el resumen. Un borrador cargado pasa
 * por limpiarBorrador(vista, borrador), que descarta lo que ya no valga (otra ronda, ciudad
 * que no existe, región fuera del territorio, más tareas que pobladores).
 *
 * =====================================================================
 * 4. LA PANTALLA DE JUEGO (celular en vertical, 360 a 430 px de ancho)
 * =====================================================================
 * De arriba hacia abajo (GDD §16):
 *   1. Barra de tiempo, en UNA línea: estación y ronda ("Verano · 6 de 12"), el clima de
 *      esta ronda (ícono y nombre) y dos íconos chicos con el pronóstico. Tocarla abre el
 *      detalle en el panel: el efecto de cada clima en palabras y la certeza del pronóstico
 *      ("se cumple 7 de cada 10 veces", "5 de cada 10").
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
 *   - Se cierra con su botón, tocando el mar o arrastrando hacia abajo SU ENCABEZADO (la
 *     manija). El contenido del panel solo se desplaza; nunca arrastra el panel.
 *   - Cuando el panel está abierto, el mapa corre lo seleccionado a la franja visible.
 *   - Un panel muestra UNA cosa. Si no entra, se divide en pasos; no se achica la letra ni
 *     se llena de pestañas.
 *
 * Qué tiene que poder hacer el jugador, y dónde:
 *   - Poner o sacar un poblador de una región: en la ficha de la ciudad, paso 'pobladores'.
 *     Mientras ese paso está abierto, tocar en el mapa una región del territorio de ESA
 *     ciudad pone o saca un poblador al instante, y cada región muestra su rinde de esta
 *     ronda (con el clima). En cualquier otro momento, tocar una región abre su ficha.
 *     Poner: usa un poblador sin tarea; si no hay, mueve al último de la lista de prioridad
 *     (primero uno de obra, después el de la región de menor rinde) y la ficha lo dice.
 *     Sacar: el poblador queda sin tarea.
 *   - Empezar un edificio, mejorar la ciudad, pedir crecer: en la ficha de la ciudad. Cada
 *     acción muestra su costo y, si no se puede, por qué (el motivo de prever).
 *     Al cargar un edificio o una mejora, AHÍ MISMO se elige cuántos pobladores trabajan en
 *     la obra (menos y más) y se lee en cuántas rondas termina. Una obra sin nadie no avanza.
 *     Crecer dice cuánto grano cuesta y cuánto va a sobrar al cierre.
 *     Si la ciudad tiene pobladores que no comieron, la ficha lo dice: "1 no trabaja esta ronda".
 *   - Fundar: siempre con un botón en la ficha de una región libre, nunca con el toque
 *     directo. Las regiones donde se puede fundar se resaltan en el mapa cuando el jugador
 *     lo pide (desde la ficha de su ciudad o desde "Imperio"). La ficha de la región muestra
 *     el costo, el recargo si es por mar, el territorio que tendría la colonia (resaltado en
 *     el mapa) y de dónde sale el colono, con su consecuencia en una línea: "El colono sale
 *     de <ciudad> (3 → 2 pobladores); deja de trabajar: Madera". El colono trabaja esta
 *     ronda en su ciudad y se va al cierre.
 *   - Comprar y vender: en "Mercado". Por bien: precio, tendencia contra la ronda anterior,
 *     cuánto tengo, y un control de menos y más (menos vende, más compra). Debajo, en
 *     palabras: "Vendés 3 de madera: cobrás unos 81". Arriba, el cupo ("usaste 3 de 4").
 *     Si una compra pasa el tope del depósito, lo dice: "se pierden 2 por el tope".
 *     Los montos son estimados y se dice ("unos", "aprox."), porque el precio final depende
 *     de lo que hagan los demás (GDD D29).
 *   - Ver su imperio y a los rivales: en "Imperio" (sus ciudades, su prestigio, las órdenes
 *     cargadas con su botón de deshacer) y tocando a un rival en la carrera de prestigio
 *     (lo que se ve de él según GDD D32: moneda, prestigio, ciudades y edificios).
 *   - Deshacer: cada orden cargada se puede quitar hasta tocar "Terminar ronda".
 *
 * Terminar ronda:
 *   - Si la previsión muestra algo evidente (pobladores sin tarea, una obra sin nadie
 *     trabajando, hambre y en qué ciudades cae, bienes que se pierden por el tope, una orden
 *     que no se va a cumplir), el botón lo avisa ANTES y pide confirmar. Si no hay avisos,
 *     cierra de un toque. Un poblador puesto en 'obra' en una ciudad sin obra cuenta como
 *     sin tarea (así lo trata el núcleo).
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
 * - Gestos con Pointer Events y setPointerCapture: un dedo mueve, dos dedos hacen zoom sobre
 *   el punto medio. NO hay doble toque (obligaría a demorar cada selección). Con límites
 *   para no perder el mapa de vista. pointercancel se trata igual que soltar.
 * - Un toque es: menos de 10 px de movimiento y menos de 300 ms. Un arrastre nunca selecciona.
 * - Nitidez: will-change: transform SOLO mientras dura el gesto. Al soltar, el zoom pasa al
 *   transform del grupo raíz del SVG y se quita will-change, para que se vuelva a dibujar
 *   nítido. En ese mismo momento los marcadores (íconos, ciudades, números) reciben la
 *   escala inversa, acotada, para conservar su tamaño en pantalla. Todo vive en el mismo
 *   SVG: no hay una capa HTML que sincronizar.
 * - Prohibido en este hito: filtros SVG (sombras, desenfoques), máscaras animadas y
 *   vector-effect en trazos masivos.
 * - Página fija: html y body con overscroll-behavior: none y alto 100dvh; el mapa con
 *   touch-action: none; el contenido del panel con touch-action: pan-y; se cancela el
 *   pellizco de página en iOS (gesturestart, gesturechange).
 * - Toque en regiones chicas: si el toque cae en el mar o a menos de unos píxeles de una
 *   frontera, gana la región cuya ancla esté más cerca (dentro de 22 px).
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
 *   1. regiones de grano
 *   2. las demás regiones
 *   3. obra
 * Dentro de 1 y de 2: de mayor a menor rinde BASE (calidad × rindeFactor, SIN clima, para
 * que el orden no cambie de una ronda a otra); a igual rinde, menor id de región.
 */
export type CriterioPrioridad = 'grano_primero';

// ---------- Selección y paneles ----------

/** Lo resaltado en el mapa. NO es una señal propia: se calcula a partir del Panel. */
export type Seleccion =
  | { tipo: 'nada' }
  | { tipo: 'region'; region: RegionId }
  | { tipo: 'ciudad'; ciudad: CiudadId };

export type Panel =
  | { tipo: 'cerrado' }
  | { tipo: 'region'; region: RegionId }
  | { tipo: 'ciudad'; ciudad: CiudadId; paso: 'resumen' | 'pobladores' | 'construir' }
  | { tipo: 'mercado' }
  | { tipo: 'clima' }
  | { tipo: 'imperio' }
  | { tipo: 'rival'; imperio: ImperioId };

export type Fase = 'planificando' | 'resolviendo' | 'resumen' | 'final';

/** Algo evidente que conviene revisar antes de cerrar la ronda. */
export interface Aviso {
  tipo: 'ociosos' | 'obra_sin_gente' | 'hambre' | 'desperdicio' | 'orden_rechazada';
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
  /** Color del emblema sobre ese fondo, y del filo de la banda de territorio. */
  tinta: string;
}

/**
 * identidades[i] es la del imperio i (el 0 es el jugador).
 * Con seis colores de fondo en el mapa (cinco tierras y el mar) no existen cuatro colores
 * más que se distingan de todos de a pares con daltonismo (se buscó con validate_palette.js).
 * Por eso la identidad NUNCA va sola: la banda de territorio lleva siempre un filo del color
 * `tinta` (claro sobre los imperios oscuros, oscuro sobre el blanco) y cada ciudad su emblema.
 * El jugador es el blanco: es el que más contrasta con todas las tierras.
 */
export const IDENTIDADES: readonly IdentidadImperio[] = [
  { nombre: 'Casa del Sol', emblema: 'sol', color: '#FFFFFF', tinta: '#17110C' },
  { nombre: 'Casa del Ancla', emblema: 'ancla', color: '#12305E', tinta: '#F2E3BE' },
  { nombre: 'Casa del Olivo', emblema: 'olivo', color: '#17110C', tinta: '#F2E3BE' },
  { nombre: 'Casa de la Lira', emblema: 'lira', color: '#A61E36', tinta: '#F2E3BE' },
];

/**
 * Color de la tierra según el bien que da. Siempre acompañado por su ícono.
 * Elegidos por búsqueda dentro de la gama del GDD (arena, monte, gris, terracota, lila) para
 * que los cinco y el mar se distingan entre sí de a pares, también con daltonismo: peor par
 * 11,8 con visión protán/deután simulada y 17,1 con visión normal (validate_palette.js,
 * todos los pares). La paleta anterior daba 1,0: cobre y madera eran el mismo color para
 * un daltónico. Si se cambia un color, hay que volver a correr el validador.
 */
export const COLOR_BIEN: Readonly<Record<BienBasico, string>> = {
  grano: '#FBDE81',
  madera: '#335A01',
  piedra: '#ADAFA9',
  cobre: '#C4682F',
  lino: '#917BCA',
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
