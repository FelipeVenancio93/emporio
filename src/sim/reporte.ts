/**
 * REPORTE DEL HITO 1: lee salida/sim_hito1.json y src/sim/lectura_hito1.html y escribe
 * salida/reporte_hito1.html (un solo archivo, sin recursos externos, celular primero).
 *
 *   node src/sim/reporte.ts      (o: npm run reporte)
 *
 * Cada cifra visible sale del JSON al generar. No usa fecha: misma entrada, mismo archivo.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { ArchivoSim, GrupoInicio, ResultadoVariante, Serie } from './metricas.ts';
import {
  barrasAgrupadas,
  COLOR,
  leyenda,
  lineas,
  marcasLindas,
  num,
  pct,
  plegable,
  tabla,
} from './reporte_graficos.ts';
import type { BarraDato, FilaBarras } from './reporte_graficos.ts';

// ---------------------------------------------------------------------------
// Nombres legibles
// ---------------------------------------------------------------------------

const NOMBRES: Record<string, string> = {
  propuesta: 'Reglas propuestas',
  sin_colono: 'Sin colono',
  grano_desparejo: 'Grano desparejo',
  anterior: 'Reglas anteriores',
  grano_simple: 'Grano simple (documento original)',
  meta_prueba: 'Meta de prueba',
  con_autarquicos: 'Con rivales que no comercian',
};

const QUE_CAMBIA: Record<string, string> = {
  propuesta: 'Todas las reglas nuevas juntas',
  sin_colono: 'Fundar no cuesta un colono',
  grano_desparejo: 'El grano inicial vuelve a ser desparejo',
  anterior: 'Las dos reglas viejas a la vez',
  grano_simple: 'El grano rinde lo mismo que los demás bienes',
  meta_prueba: 'La meta de prestigio es mucho más baja',
  con_autarquicos: 'Dos rivales no usan nunca el mercado',
};

const TIPOS_RIVAL: Record<string, string> = {
  basica: 'Comercian',
  autarquica: 'No comercian',
};

const BIENES: { id: 'grano' | 'madera' | 'piedra' | 'cobre' | 'lino'; nombre: string }[] = [
  { id: 'grano', nombre: 'Grano' },
  { id: 'madera', nombre: 'Madera' },
  { id: 'piedra', nombre: 'Piedra' },
  { id: 'cobre', nombre: 'Cobre' },
  { id: 'lino', nombre: 'Lino' },
];

/** Debajo de esta cantidad de imperios, un grupo se marca como poco confiable. */
const GRUPO_CHICO = 100;
/** Rondas que se muestran una por una en el histograma de fundaciones; el resto se junta. */
const RONDAS_SUELTAS = 11;

const nombreTanda = (id: string): string => NOMBRES[id] ?? id.replace(/_/g, ' ');

function requerido<T>(x: T | undefined | null, que: string): T {
  if (x === undefined || x === null) throw new Error(`Falta en el JSON: ${que}`);
  return x;
}

const nn = (x: number | null | undefined): number => (x === null || x === undefined ? Number.NaN : x);

// ---------------------------------------------------------------------------
// Lectura de datos
// ---------------------------------------------------------------------------

const raiz = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const datos = JSON.parse(readFileSync(resolve(raiz, 'salida', 'sim_hito1.json'), 'utf8')) as ArchivoSim;
const lectura = readFileSync(resolve(raiz, 'src', 'sim', 'lectura_hito1.html'), 'utf8');

function variante(id: string): ResultadoVariante {
  return requerido(datos.variantes[id], `variante ${id}`);
}

const V = {
  propuesta: variante('propuesta'),
  sinColono: variante('sin_colono'),
  desparejo: variante('grano_desparejo'),
  simple: variante('grano_simple'),
  autarquicos: variante('con_autarquicos'),
};

const idsTandas = Object.keys(datos.variantes);

// ---------------------------------------------------------------------------
// Cifras de verificación
// ---------------------------------------------------------------------------

function seccionVerificaciones(): string {
  const v = datos.verificaciones;
  const det = v.determinismo;
  const inv = v.invariantes;
  const sinFallas = inv.rondasRevisadas - inv.violaciones;
  const tarjeta = (cifra: string, texto: string, detalle: string): string =>
    `<li class="cifra"><span class="num">${cifra}</span><span class="txt"><strong>${texto}</strong><span>${detalle}</span></span></li>`;
  return `<section aria-labelledby="t-verif">
<h2 id="t-verif" class="sr">Verificaciones</h2>
<ul class="cifras">
${tarjeta(num(v.partidasSinError), 'partidas jugadas sin error', `de ${num(v.partidasJugadas)} simuladas, de principio a fin`)}
${tarjeta(num(det.iguales), 'repeticiones idénticas', `de ${num(det.comparadas)} repetidas: misma semilla, misma partida`)}
${tarjeta(num(sinFallas), 'revisiones sin fallas', `de ${num(inv.rondasRevisadas)} rondas revisadas con las reglas de coherencia (${num(inv.violaciones)} fallas)`)}
</ul>
</section>`;
}

// ---------------------------------------------------------------------------
// Gráfico A: victoria según el grano inicial
// ---------------------------------------------------------------------------

function graficoGrano(): string {
  const P = V.propuesta.porPartida.porCalidadGranoInicial;
  const D = V.desparejo.porPartida.porCalidadGranoInicial;
  const claves = [...new Set([...Object.keys(P), ...Object.keys(D)])].sort((a, b) => Number(a) - Number(b));
  const nP = nombreTanda('propuesta');
  const nD = nombreTanda('grano_desparejo');
  const parejo = 1 / V.propuesta.porPartida.victoriasPorAsiento.tasa.length;

  const barra = (g: GrupoInicio | undefined, nombre: string): BarraDato => {
    if (g === undefined) return { valor: null, etiqueta: '', tip: `${nombre}: ningún imperio arrancó así` };
    const chico = g.imperios < GRUPO_CHICO;
    return {
      valor: g.tasaVictoria,
      etiqueta: pct(g.tasaVictoria) + (chico ? '*' : ''),
      detalle: `(${num(g.imperios)})`,
      tip: `${nombre}: gana el ${pct(g.tasaVictoria)} · ${num(g.imperios)} imperios · prestigio medio ${num(g.prestigioMedio, 1)}${
        chico ? ' · grupo chico, poco confiable' : ''
      }`,
      tenue: chico,
    };
  };
  const filas: FilaBarras[] = claves.map((k) => ({
    rotulo: `Grano ${k}`,
    tipTitulo: `Grano inicial ${k}`,
    barras: [barra(P[k], nP), barra(D[k], nD)],
  }));

  const grandes = (g: Record<string, GrupoInicio>): GrupoInicio[] => Object.values(g).filter((x) => x.imperios >= GRUPO_CHICO);
  const extremos = (g: Record<string, GrupoInicio>): { min: number; max: number } => {
    const t = grandes(g).map((x) => x.tasaVictoria);
    return { min: Math.min(...t), max: Math.max(...t) };
  };
  const eP = extremos(P);
  const eD = extremos(D);

  const nombre = 'Victoria según el grano con que arranca cada imperio';
  const desc = `Con las reglas propuestas, las tasas de victoria van de ${pct(eP.min)} a ${pct(eP.max)}; con el grano desparejo, de ${pct(eD.min)} a ${pct(eD.max)}.`;
  const escalaGrano = marcasLindas(Math.max(eP.max, eD.max), 5);
  const svg = barrasAgrupadas({
    nombre,
    descripcion: desc,
    colores: [COLOR.serie1, COLOR.serie2],
    filas,
    max: escalaGrano.tope,
    marcas: escalaGrano.marcas,
    fmtMarca: (n) => pct(n, 0),
    referencia: { valor: parejo, texto: `Parejo: ${pct(parejo, 0)}` },
    anchoRotulo: 62,
    anchoEtiqueta: 92,
  });
  const cuerpoTabla = tabla({
    caption: 'Victoria y cantidad de imperios según el grano inicial',
    cabecera: ['Grano inicial', `${nP}: gana`, `${nP}: imperios`, `${nD}: gana`, `${nD}: imperios`],
    filas: claves.map((k) => {
      const p = P[k];
      const d = D[k];
      return [
        `Grano ${k}`,
        p ? pct(p.tasaVictoria) : '—',
        p ? num(p.imperios) : '—',
        d ? pct(d.tasaVictoria) : '—',
        d ? num(d.imperios) : '—',
      ];
    }),
  });
  return `<section class="grafico" aria-labelledby="g-grano">
<h3 id="g-grano">${nombre}</h3>
<p class="mira"><strong>Qué mirar:</strong> a cada imperio le damos un puntaje de grano (la suma de la calidad de sus regiones de grano al arrancar) y miramos cuántas partidas gana. Con ${num(1 / parejo)} imperios parejos, ganaría el ${pct(parejo, 0)} cada uno. Con las reglas propuestas el rango va de ${pct(eP.min)} a ${pct(eP.max)}; con el grano desparejo, de ${pct(eD.min)} a ${pct(eD.max)} (sin contar los grupos chicos).</p>
${leyenda([
  { nombre: `${nP} (barra de arriba)`, color: COLOR.serie1 },
  { nombre: `${nD} (barra de abajo)`, color: COLOR.serie2 },
])}
${svg}
<p class="nota">Entre paréntesis: cuántos imperios arrancaron con ese puntaje de grano. Las barras pálidas con asterisco son grupos de menos de ${num(GRUPO_CHICO)} imperios: el porcentaje es poco confiable.</p>
${plegable('Ver los datos en tabla', cuerpoTabla)}
</section>`;
}

// ---------------------------------------------------------------------------
// Gráfico B: ronda de la primera fundación
// ---------------------------------------------------------------------------

interface DistFundacion {
  sueltas: number[];
  masTarde: number;
  nunca: number;
  total: number;
}

function distribucionFundacion(v: ResultadoVariante): DistFundacion {
  const h = v.porPartida.primeraFundacion.histograma;
  const sueltas = new Array<number>(RONDAS_SUELTAS).fill(0);
  let masTarde = 0;
  let nunca = 0;
  let total = 0;
  for (const [k, c] of Object.entries(h)) {
    total += c;
    if (k === 'nunca') nunca += c;
    else {
      const r = Number(k);
      if (r >= 1 && r <= RONDAS_SUELTAS) sueltas[r - 1] = (sueltas[r - 1] ?? 0) + c;
      else masTarde += c;
    }
  }
  return { sueltas, masTarde, nunca, total };
}

function graficoFundacion(): string {
  const nP = nombreTanda('propuesta');
  const nS = nombreTanda('sin_colono');
  const dP = distribucionFundacion(V.propuesta);
  const dS = distribucionFundacion(V.sinColono);
  const cats: { rotulo: string; p: number; s: number }[] = [];
  for (let r = 1; r <= RONDAS_SUELTAS; r++) cats.push({ rotulo: `Ronda ${r}`, p: dP.sueltas[r - 1] ?? 0, s: dS.sueltas[r - 1] ?? 0 });
  cats.push({ rotulo: `${RONDAS_SUELTAS + 1} o más`, p: dP.masTarde, s: dS.masTarde });
  cats.push({ rotulo: 'Nunca', p: dP.nunca, s: dS.nunca });
  const maxProp = Math.max(...cats.flatMap((c) => [c.p / dP.total, c.s / dS.total]));
  const { tope, marcas } = marcasLindas(maxProp, 4);
  const barra = (cant: number, total: number, nombre: string, rot: string): BarraDato => ({
    valor: cant / total,
    etiqueta: cant === 0 ? '0%' : pct(cant / total),
    tip: `${nombre}: ${pct(cant / total)} de los imperios (${num(cant)} de ${num(total)})${rot === 'Nunca' ? ' no fundan nunca' : ''}`,
  });
  const filas: FilaBarras[] = cats.map((c) => ({
    rotulo: c.rotulo,
    tipTitulo: c.rotulo === 'Nunca' ? 'Nunca fundan' : `Primera fundación: ${c.rotulo.toLowerCase()}`,
    barras: [barra(c.p, dP.total, nP, c.rotulo), barra(c.s, dS.total, nS, c.rotulo)],
  }));
  const medP = V.propuesta.porPartida.primeraFundacion.ronda.mediana;
  const r1S = dS.sueltas[0] ?? 0;
  const nombre = 'En qué ronda funda cada imperio su primera colonia';
  const desc = `Sin colono, ${pct(r1S / dS.total)} de los imperios funda en la ronda 1; con las reglas propuestas, la primera fundación típica llega en la ronda ${num(medP)}.`;
  const svg = barrasAgrupadas({
    nombre,
    descripcion: desc,
    colores: [COLOR.serie1, COLOR.serie2],
    filas,
    max: tope,
    marcas,
    fmtMarca: (n) => pct(n, 0),
    anchoRotulo: 62,
    anchoEtiqueta: 52,
  });
  const cuerpoTabla = tabla({
    caption: 'Imperios por ronda de su primera fundación',
    cabecera: ['Primera fundación', `${nP}: imperios`, `${nP}: proporción`, `${nS}: imperios`, `${nS}: proporción`],
    filas: cats.map((c) => [c.rotulo, num(c.p), pct(c.p / dP.total), num(c.s), pct(c.s / dS.total)]),
  });
  return `<section class="grafico" aria-labelledby="g-fund">
<h3 id="g-fund">${nombre}</h3>
<p class="mira"><strong>Qué mirar:</strong> la barra naranja se amontona en la ronda 1 (${pct(r1S / dS.total)} de los imperios): cuando fundar no cuesta nada, la tierra se reparte antes de que nadie decida. La barra azul, con las reglas propuestas, se corre hacia las rondas siguientes (típica: la ronda ${num(medP)}). Cada barra es la proporción de los ${num(dP.total)} imperios de esa tanda.</p>
${leyenda([
  { nombre: `${nP} (barra de arriba)`, color: COLOR.serie1 },
  { nombre: `${nS} (barra de abajo)`, color: COLOR.serie2 },
])}
${svg}
${plegable('Ver los datos en tabla', cuerpoTabla)}
</section>`;
}

// ---------------------------------------------------------------------------
// Gráfico C: imperios con hambre
// ---------------------------------------------------------------------------

const medias = (s: Serie): number[] => s.map((r) => nn(r.media));

function graficoHambre(): string {
  const nP = nombreTanda('propuesta');
  const nG = nombreTanda('grano_simple');
  const sp = V.propuesta.porRonda;
  const sg = V.simple.porRonda;
  const vp = medias(sp.proporcionImperiosConHambre);
  const vg = medias(sg.proporcionImperiosConHambre);
  const xs = sp.ronda;
  const ultima = xs[xs.length - 1] ?? 0;
  const { tope, marcas } = marcasLindas(Math.max(...vp, ...vg), 4);
  const finP = vp[vp.length - 1] ?? 0;
  const finG = vg[vg.length - 1] ?? 0;
  const nombre = 'Imperios con hambre, ronda por ronda';
  const desc = `En la última ronda tiene hambre el ${pct(finG)} de los imperios con grano simple y el ${pct(finP)} con las reglas propuestas.`;
  const svg = lineas({
    nombre,
    descripcion: desc,
    xs,
    series: [
      { nombre: nP, color: COLOR.serie1, valores: vp, etiquetaFin: pct(finP) },
      { nombre: nG, color: COLOR.serie2, valores: vg, etiquetaFin: pct(finG) },
    ],
    max: tope,
    marcasY: marcas,
    fmtY: (n) => pct(n, 0),
    marcasX: xs.filter((r) => r === 1 || r % 6 === 0),
    tituloX: 'Ronda',
    tipTitulo: (r) => `Ronda ${r}`,
    tipValor: (s, i) => `${s.nombre}: ${pct(s.valores[i])} con hambre`,
    der: 46,
  });
  const cuerpoTabla = tabla({
    caption: 'Proporción de imperios con hambre en cada ronda',
    cabecera: ['Ronda', nP, nG],
    filas: xs.map((r, i) => [String(r), pct(vp[i]), pct(vg[i])]),
  });
  return `<section class="grafico" aria-labelledby="g-hambre">
<h3 id="g-hambre">${nombre}</h3>
<p class="mira"><strong>Qué mirar:</strong> la línea naranja (grano simple, como decía el documento original) se despega y termina en ${pct(finG)} de imperios pasando hambre en la ronda ${num(ultima)}. La azul, con el grano rindiendo el doble, queda abajo: ${pct(finP)}. Es el promedio de las ${num(V.propuesta.partidas)} partidas de cada tanda.</p>
${leyenda([
  { nombre: nP, color: COLOR.serie1 },
  { nombre: nG, color: COLOR.serie2 },
])}
${svg}
${plegable('Ver los datos en tabla', cuerpoTabla)}
</section>`;
}

// ---------------------------------------------------------------------------
// Gráfico D: precios
// ---------------------------------------------------------------------------

function graficoPrecios(): string {
  const sp = V.propuesta.porRonda;
  const base = V.propuesta.reglas.precioBase;
  const xs = sp.ronda;
  const series = BIENES.map((b) => ({
    ...b,
    valores: sp.precio[b.id].map((r) => nn(r.mediana)),
    base: base[b.id],
  }));
  const maxV = Math.max(...series.flatMap((s) => [...s.valores, s.base]));
  const { tope, marcas } = marcasLindas(maxV, 4);
  const ultima = xs[xs.length - 1] ?? 0;
  const grano = series[0];
  const otros = series.slice(1);
  const finOtros = otros.map((s) => s.valores[s.valores.length - 1] ?? 0);
  const bajanTodos = otros.every((s) => (s.valores[s.valores.length - 1] ?? 0) < s.base);
  const frase = bajanTodos
    ? `los otros cuatro bajan por debajo de su base y terminan entre ${num(Math.min(...finOtros))} y ${num(Math.max(...finOtros))}: se abaratan a lo largo de la partida.`
    : `los otros cuatro terminan entre ${num(Math.min(...finOtros))} y ${num(Math.max(...finOtros))}.`;
  const nombre = 'Precio de los cinco bienes básicos, ronda por ronda';
  const desc = `El grano pasa de ${num(grano?.valores[0])} a ${num(grano?.valores[grano.valores.length - 1])}; los otros cuatro bienes terminan entre ${num(Math.min(...finOtros))} y ${num(Math.max(...finOtros))}.`;
  const paneles = series
    .map((s) => {
      const fin = s.valores[s.valores.length - 1] ?? 0;
      return `<div class="mini">${lineas({
        nombre: `Precio de ${s.nombre.toLowerCase()}`,
        descripcion: `Empieza en ${num(s.valores[0])} y termina en ${num(fin)}; el precio base es ${num(s.base)}.`,
        xs,
        series: [{ nombre: s.nombre, color: COLOR.serie1, valores: s.valores }],
        max: tope,
        marcasY: marcas,
        fmtY: (n) => num(n),
        marcasX: [1, Math.round(ultima / 2), ultima],
        tituloX: 'Ronda',
        tipTitulo: (r) => `${s.nombre} · ronda ${r}`,
        tipValor: (ss, i) => `Precio típico: ${num(ss.valores[i])} (base ${num(s.base)})`,
        referencia: { valor: s.base, texto: `base ${num(s.base)}` },
        ancho: 156,
        alto: 140,
        izq: 22,
        der: 8,
        encabezado: s.nombre,
        subencabezado: `termina en ${num(fin)}`,
        tamano: 12.5,
        maxAncho: null,
      })}</div>`;
    })
    .join('');
  const cuerpoTabla = tabla({
    caption: `Precio típico (la mediana de las ${num(V.propuesta.partidas)} partidas) al cierre de cada ronda`,
    cabecera: ['Ronda', ...BIENES.map((b) => b.nombre)],
    filas: [
      ['Precio base', ...series.map((s) => num(s.base))],
      ...xs.map((r, i) => [String(r), ...series.map((s) => num(s.valores[i]))]),
    ],
  });
  return `<section class="grafico" aria-labelledby="g-precios">
<h3 id="g-precios">${nombre}</h3>
<p class="mira"><strong>Qué mirar:</strong> los cinco gráficos usan la misma escala, así que se pueden comparar a ojo. La línea de puntos es el precio base de cada bien. El grano sube de ${num(grano?.valores[0])} a ${num(grano?.valores[grano.valores.length - 1])} (base ${num(grano?.base)}); ${frase}</p>
<div class="minis">${paneles}</div>
<p class="nota">Precio típico (mediana de las ${num(V.propuesta.partidas)} partidas) al cierre de cada ronda, en la moneda del juego, con las reglas propuestas.</p>
${plegable('Ver los datos en tabla', cuerpoTabla)}
</section>`;
}

// ---------------------------------------------------------------------------
// Gráfico E: comerciar contra no comerciar
// ---------------------------------------------------------------------------

function graficoComercio(): string {
  const tipos = V.autarquicos.porPartida.porTipoIa;
  const ids = ['basica', 'autarquica'].filter((id) => tipos[id] !== undefined);
  const colores = [COLOR.serie1, COLOR.serie2];
  const rotulo = (id: string): string => TIPOS_RIVAL[id] ?? id;
  const t = (id: string) => requerido(tipos[id], `tipo de rival ${id}`);
  const paneles: { titulo: string; valores: number[]; fmt: (n: number) => string; tipo: string }[] = [
    { titulo: 'Partidas ganadas (de cada 100 rivales)', valores: ids.map((id) => t(id).tasaVictoriaPorAsiento), fmt: (n) => (n < 0.1 ? pct(n, 2) : pct(n)), tipo: 'gana' },
    { titulo: 'Prestigio al final (promedio)', valores: ids.map((id) => nn(t(id).prestigioFinal.media)), fmt: (n) => num(n, 2), tipo: 'prestigio' },
    { titulo: 'Moneda al final (promedio)', valores: ids.map((id) => nn(t(id).monedaFinal.media)), fmt: (n) => num(n), tipo: 'moneda' },
  ];
  const svgs = paneles
    .map((p) => {
      const filas: FilaBarras[] = ids.map((id, i) => ({
        rotulo: rotulo(id),
        tipTitulo: p.titulo,
        barras: [
          {
            valor: p.valores[i] ?? 0,
            etiqueta: p.fmt(p.valores[i] ?? 0),
            tip: `${rotulo(id)}: ${p.fmt(p.valores[i] ?? 0)}`,
            color: colores[i] ?? COLOR.serie1,
          },
        ],
      }));
      return `<div class="panel-e">${barrasAgrupadas({
        nombre: p.titulo,
        descripcion: ids.map((id, i) => `${rotulo(id)}: ${p.fmt(p.valores[i] ?? 0)}`).join('; '),
        colores,
        filas,
        max: Math.max(...p.valores, 1e-9) * 1.0,
        marcas: [],
        fmtMarca: () => '',
        anchoRotulo: 84,
        anchoEtiqueta: 62,
        encabezado: p.titulo,
        sinEjes: true,
      })}</div>`;
    })
    .join('');
  const g = ids.map((id) => t(id).tasaVictoriaPorAsiento);
  const parejo = 1 / V.autarquicos.porPartida.victoriasPorAsiento.tasa.length;
  const nombre = 'Comerciar contra no comerciar';
  const cuerpoTabla = tabla({
    caption: 'Resultados por tipo de rival',
    cabecera: ['Tipo de rival', 'Lugares jugados', 'Partidas ganadas', 'Gana cada rival', 'Prestigio medio', 'Moneda media'],
    filas: ids.map((id) => [
      rotulo(id),
      num(t(id).asientos),
      num(t(id).victorias),
      pct(t(id).tasaVictoriaPorAsiento, 2),
      num(t(id).prestigioFinal.media, 2),
      num(t(id).monedaFinal.media),
    ]),
  });
  return `<section class="grafico" aria-labelledby="g-comercio">
<h3 id="g-comercio">${nombre}</h3>
<p class="mira"><strong>Qué mirar:</strong> en cada partida, dos rivales usan el mercado y dos no. Si dio lo mismo, cada rival ganaría el ${pct(parejo, 0)} de las veces. Los que comercian ganan el ${pct(g[0])}; los que no, el ${pct(g[1], 2)}. Comerciar es obligatorio. Son ${num(V.autarquicos.partidas)} partidas.</p>
${leyenda(ids.map((id, i) => ({ nombre: rotulo(id), color: colores[i] ?? COLOR.serie1 })))}
<div class="paneles-e">${svgs}</div>
${plegable('Ver los datos en tabla', cuerpoTabla)}
</section>`;
}

// ---------------------------------------------------------------------------
// Tabla resumen
// ---------------------------------------------------------------------------

function tablaResumen(): string {
  const filas = idsTandas.map((id) => {
    const v = variante(id);
    const p = v.porPartida;
    return [
      `${nombreTanda(id)}|${QUE_CAMBIA[id] ?? ''}`,
      num(v.partidas),
      num(p.ciudadesFinalTodos.media, 2),
      num(p.prestigioTodos.media, 2),
      num(p.prestigioGanador.media, 2),
      pct(p.primeraFundacion.proporcionNunca),
      p.primeraFundacion.ronda.mediana === null ? '—' : num(p.primeraFundacion.ronda.mediana),
      num(p.brechaPrestigio.media, 2),
    ];
  });
  const cab = [
    'Tanda',
    'Partidas',
    'Ciudades por imperio',
    'Prestigio medio',
    'Prestigio del ganador',
    'Nunca funda',
    'Ronda típica de la 1.ª fundación',
    'Brecha de prestigio (primero − último)',
  ];
  const cabHtml = cab.map((c) => `<th scope="col">${c}</th>`).join('');
  const cuerpo = filas
    .map((f) => {
      const [primera = '', ...resto] = f;
      const [nom = '', desc = ''] = primera.split('|');
      return `<tr><th scope="row">${nom}<small>${desc}</small></th>${resto.map((c) => `<td>${c}</td>`).join('')}</tr>`;
    })
    .join('');
  return `<section class="grafico" aria-labelledby="g-resumen">
<h3 id="g-resumen">Las siete tandas, lado a lado</h3>
<p class="mira"><strong>Qué mirar:</strong> compará cada fila con «${nombreTanda('propuesta')}». Todas usan los mismos mapas. «Nunca funda» es la proporción de imperios que no llegan a fundar una segunda ciudad; la brecha es la diferencia de prestigio entre el primero y el último de cada partida, en promedio.</p>
<div class="tabla-wrap" tabindex="0" role="region" aria-label="Resumen de las siete tandas"><table class="fija ancha"><caption class="sr">Resumen de las siete tandas</caption><thead><tr>${cabHtml}</tr></thead><tbody>${cuerpo}</tbody></table></div>
<p class="nota">Deslizá la tabla hacia los costados para ver todas las columnas.</p>
</section>`;
}

// ---------------------------------------------------------------------------
// Pie
// ---------------------------------------------------------------------------

function pie(): string {
  const items = idsTandas
    .map((id) => {
      const v = variante(id);
      return `<li><strong>${nombreTanda(id)}</strong>: ${num(v.partidas)} partidas, semillas ${num(v.semillas.desde)} a ${num(v.semillas.hasta)}</li>`;
    })
    .join('');
  return `<footer class="pie"><div class="interior">
<h2>De dónde salen los datos</h2>
<p>Simulación de ${num(datos.verificaciones.partidasJugadas)} partidas completas, jugadas por rivales manejados por la máquina, en ${num(idsTandas.length)} tandas. Cada partida arranca de una «semilla» que fija el mapa y el azar: la misma semilla da siempre la misma partida, y todas las tandas usan los mismos mapas para poder compararse.</p>
<ul>${items}</ul>
<p><strong>Ojo:</strong> los números del juego (precios, costos, rendimientos, topes) son valores iniciales de diseño, puestos para probar que la economía anda. No son definitivos y se van a ajustar con lo que muestren estas mediciones.</p>
</div></footer>`;
}

// ---------------------------------------------------------------------------
// Estilos y script
// ---------------------------------------------------------------------------

const CSS = `
:root{--negro:#17110C;--crema:#F2E3BE;--terra:#C9682F;--fondo:#FAF5E8;--tinta:#241B14;--sec:#5E5246;--borde:#E4D8BC;--cab:#F4ECD6}
*{box-sizing:border-box}
html{-webkit-text-size-adjust:100%}
body{margin:0;background:var(--fondo);color:var(--tinta);font:17px/1.6 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;overflow-wrap:break-word}
.sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}
header.cab{background:var(--negro);color:var(--crema);border-bottom:4px solid var(--terra)}
header.cab .interior{max-width:760px;margin:0 auto;padding:28px 18px 24px}
header.cab .marca{font-size:13px;letter-spacing:.14em;text-transform:uppercase;color:var(--terra);font-weight:700;margin:0 0 6px}
header.cab h1{margin:0 0 10px;font-size:clamp(25px,6.4vw,38px);line-height:1.15;color:var(--crema)}
header.cab p{margin:0;color:#DCCBA3;font-size:16px}
main{max-width:760px;margin:0 auto;padding:22px 14px 40px}
.cifras{list-style:none;margin:0 0 8px;padding:0;display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:12px}
.cifra{background:#fff;border:1px solid var(--borde);border-top:4px solid var(--terra);border-radius:10px;padding:12px 14px;display:flex;flex-direction:column;gap:2px}
.cifra .num{font-size:42px;font-weight:700;line-height:1.1;color:var(--negro)}
.cifra .txt{display:flex;flex-direction:column;font-size:15px;line-height:1.35}
.cifra .txt span{color:var(--sec);font-size:14px}
.lectura h2,.pie h2,.grafos>h2{font-size:22px;line-height:1.25;margin:34px 0 10px;padding-left:10px;border-left:5px solid var(--terra)}
.lectura h3{font-size:18px;margin:22px 0 6px}
.lectura p,.lectura li{max-width:68ch}
.lectura ul,.lectura ol{padding-left:22px}
.lectura li{margin:6px 0}
.lectura strong{color:var(--negro)}
.destacado{background:#F6EBCB;border-left:5px solid var(--terra);padding:14px 16px;border-radius:0 8px 8px 0;font-size:18px;line-height:1.5}
section.grafico{background:#fff;border:1px solid var(--borde);border-radius:10px;padding:14px 12px;margin:18px 0}
section.grafico h3{margin:0 0 6px;font-size:19px;line-height:1.3}
p.mira{margin:0 0 10px;font-size:16px}
p.nota{margin:8px 0;font-size:14px;color:var(--sec)}
.leyenda{list-style:none;display:flex;flex-wrap:wrap;gap:4px 16px;margin:6px 0;padding:0;font-size:14px}
.leyenda .muestra{display:inline-block;width:12px;height:12px;border-radius:3px;margin-right:6px;vertical-align:-1px}
svg.vis{display:block;margin:6px auto;touch-action:pan-y;overflow:visible}
svg.vis text{font-family:inherit}
.fila .m{transition:opacity .1s}
.fila:hover .m,.fila:focus .m{opacity:.8}
.fila:focus{outline:none}
.fila:focus-visible rect{stroke:var(--terra);stroke-width:2;fill:rgba(201,104,47,.08)}
.minis{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px 8px;margin:8px 0}
@media(min-width:640px){.minis{grid-template-columns:repeat(3,minmax(0,1fr))}}
.mini{min-width:0}
.paneles-e{display:grid;grid-template-columns:1fr;gap:10px}
details{margin-top:10px;border-top:1px solid var(--borde)}
summary{cursor:pointer;padding:12px 0;min-height:44px;font-size:15px;font-weight:600;color:var(--tinta)}
.tabla-wrap{overflow-x:auto;-webkit-overflow-scrolling:touch;border:1px solid var(--borde);border-radius:8px;max-width:100%}
.tabla-wrap:focus-visible{outline:2px solid var(--terra)}
table{border-collapse:collapse;width:100%;font-size:14px;line-height:1.35}
caption{text-align:left;padding:8px 10px;font-weight:600;color:var(--sec)}
caption.sr{position:absolute}
th,td{padding:7px 10px;text-align:right;border-top:1px solid var(--borde);font-variant-numeric:tabular-nums;vertical-align:top}
thead th{background:var(--cab);font-weight:600;text-align:right;border-top:0;font-size:13px}
tbody th{text-align:left;font-weight:600;background:#fff}
thead th:first-child{text-align:left}
table.fija th:first-child{position:sticky;left:0;z-index:1}
table.ancha{min-width:760px}
table.ancha tbody th{min-width:150px;max-width:190px}
table.ancha small{display:block;font-weight:400;color:var(--sec);font-size:12px;line-height:1.3}
footer.pie{background:var(--negro);color:var(--crema);border-top:4px solid var(--terra)}
footer.pie .interior{max-width:760px;margin:0 auto;padding:6px 18px 34px;font-size:15px}
footer.pie h2{color:var(--crema);font-size:20px}
footer.pie li{margin:4px 0}
footer.pie ul{padding-left:20px}
#tip{position:fixed;z-index:10;left:0;top:0;background:var(--negro);color:var(--crema);padding:8px 11px;border-radius:7px;font-size:13px;line-height:1.35;max-width:250px;pointer-events:none;box-shadow:0 2px 10px rgba(0,0,0,.3)}
#tip[hidden]{display:none}
#tip .t{font-weight:700;margin-bottom:3px}
@media print{#tip{display:none}}
`;

const SCRIPT = `
(function(){
var tip=document.getElementById('tip');
var actual=null;
function ocultar(){tip.hidden=true;if(actual&&actual.ownerSVGElement){var c=actual.ownerSVGElement.querySelector('.cruz');if(c)c.setAttribute('visibility','hidden');}actual=null;}
function mostrar(el,x,y){
  if(actual&&actual!==el){ocultar();}
  actual=el;
  var t=el.getAttribute('data-tip')||'';
  while(tip.firstChild)tip.removeChild(tip.firstChild);
  t.split('\\n').forEach(function(l,i){var d=document.createElement('div');if(i===0)d.className='t';d.textContent=l;tip.appendChild(d);});
  tip.hidden=false;
  var w=tip.offsetWidth,h=tip.offsetHeight,vw=document.documentElement.clientWidth;
  var left=Math.max(8,Math.min(x-w/2,vw-w-8));
  var top=y-h-16; if(top<8)top=y+20;
  tip.style.left=left+'px';tip.style.top=top+'px';
  var dx=el.getAttribute('data-x');
  if(dx&&el.ownerSVGElement){var c=el.ownerSVGElement.querySelector('.cruz');if(c){c.setAttribute('x1',dx);c.setAttribute('x2',dx);c.setAttribute('visibility','visible');}}
}
function objetivo(e){return e.target&&e.target.closest?e.target.closest('[data-tip]'):null;}
document.addEventListener('pointermove',function(e){var el=objetivo(e);if(el)mostrar(el,e.clientX,e.clientY);else ocultar();});
document.addEventListener('pointerdown',function(e){var el=objetivo(e);if(el)mostrar(el,e.clientX,e.clientY);else ocultar();});
document.addEventListener('focusin',function(e){var el=objetivo(e);if(el){var r=el.getBoundingClientRect();mostrar(el,r.left+r.width/2,r.top);}});
document.addEventListener('focusout',ocultar);
document.addEventListener('keydown',function(e){if(e.key==='Escape')ocultar();});
window.addEventListener('scroll',ocultar,{passive:true});
})();
`;

// ---------------------------------------------------------------------------
// Armado de la página
// ---------------------------------------------------------------------------

function pagina(): string {
  const nPartidas = datos.verificaciones.partidasJugadas;
  const contexto = `Simulamos ${num(nPartidas)} partidas completas, con cuatro rivales manejados por la máquina, en ${num(idsTandas.length)} tandas que cambian una regla por vez. Esto es lo que se midió.`;
  return `<!DOCTYPE html>
<html lang="es-AR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light">
<title>Emporio · Hito 1: la economía funciona</title>
<style>${CSS}</style>
</head>
<body>
<header class="cab"><div class="interior">
<p class="marca">Emporio · Informe de simulación</p>
<h1>Emporio · Hito 1: la economía funciona</h1>
<p>${contexto}</p>
</div></header>
<main>
${seccionVerificaciones()}
<div class="lectura">
${lectura}
</div>
<div class="grafos">
<h2>Los gráficos</h2>
${graficoGrano()}
${graficoFundacion()}
${graficoHambre()}
${graficoPrecios()}
${graficoComercio()}
<h2>Resumen</h2>
${tablaResumen()}
</div>
</main>
${pie()}
<div id="tip" role="tooltip" hidden></div>
<script>${SCRIPT}</script>
</body>
</html>
`;
}

const salida = resolve(raiz, 'salida', 'reporte_hito1.html');
mkdirSync(dirname(salida), { recursive: true });
writeFileSync(salida, pagina(), 'utf8');
console.log(`Reporte escrito en ${salida}`);
