/**
 * FICHA DE CIUDAD: resumen, paso 'pobladores' y paso 'construir' (edificios, mejora, crecer).
 * Lo que se puede y lo que no sale de probarAccion() / prever(): acá no se hace ninguna cuenta
 * de reglas, salvo "en cuántas rondas termina" (ver rondasParaTerminar en borrador.ts).
 */
import { costoCrecer, rindeRegion, topeDeposito } from '../../nucleo/index.ts';
import type { Canasta, Ciudad, CiudadId, Edificio, Vista } from '../../nucleo/index.ts';
import {
  abrir,
  borrador,
  cargarAccion,
  editarObra,
  editarRegion,
  mostrarFundar,
  nota,
  prevision,
  quitarAccionIgual,
} from '../almacen.ts';
import {
  indiceDeAccion,
  indiceDeAccionIgual,
  obrerosEfectivos,
  ordenarTareas,
  preverCon,
  probarAccion,
  rondasParaTerminar,
  sinTarea,
  tareasDe,
} from '../borrador.ts';
import { COLOR_BIEN, NOMBRE_EDIFICIO } from '../contrato.ts';
import type { AccionBorrador } from '../contrato.ts';
import { Icono, tintaSobre } from '../iconos.tsx';
import { nombreBien, nombreImperio, nombreNivel, nombreObra, numero, plural } from '../textos.ts';
import { Alerta, Costo, Dato, Escudo, guiaClase, PuntosCalidad } from './comunes.tsx';

interface Props {
  v: Vista;
  ciudad: CiudadId;
  paso: 'resumen' | 'pobladores' | 'construir';
}

export function FichaCiudad({ v, ciudad, paso }: Props) {
  const c = v.ciudades.find((x) => x.id === ciudad);
  if (!c) return <FichaCiudadRival v={v} ciudad={ciudad} />;
  if (paso === 'pobladores') return <PasoPobladores v={v} c={c} />;
  if (paso === 'construir') return <PasoConstruir v={v} c={c} />;
  return <ResumenCiudad v={v} c={c} />;
}

// ---------- Obra: estado y control ----------

interface EstadoObra {
  nombre: string;
  /** Avance al empezar la ronda (0 si es nueva). */
  hecho: number;
  total: number;
  /** Como queda al cierre según prever (null si termina esta ronda). */
  alCierre: { hecho: number; total: number } | null;
  obreros: number;
  rondas: number | null;
}

/** La obra que la ciudad tendría esta ronda (la que ya tiene o una cargada que se cumple). */
function estadoObra(v: Vista, c: Ciudad): EstadoObra | null {
  const p = prevision.value;
  if (!p) return null;
  const b = borrador.value;
  let nombre: string | null = null;
  let hecho = 0;
  let total = 0;
  if (c.obra) {
    nombre = nombreObra(c.obra);
    hecho = c.obra.hecho;
    total = c.obra.total;
  } else {
    const i = b.acciones.findIndex((a) => (a.tipo === 'construir' || a.tipo === 'mejorar') && a.ciudad === c.id);
    const a = b.acciones[i];
    if (!a || p.rechazos[indiceDeAccion(b, i)] !== null) return null;
    if (a.tipo === 'construir') {
      nombre = NOMBRE_EDIFICIO[a.edificio];
      total = v.reglas.edificios[a.edificio].trabajo;
    } else if (a.tipo === 'mejorar') {
      nombre = `Mejora a ${nombreNivel((c.nivel + 1) as 2 | 3)}`;
      total = v.reglas.mejora[(c.nivel + 1) as 2 | 3]?.trabajo ?? 0;
    }
  }
  if (nombre === null) return null;
  const termina = p.eventos.some((e) => e.tipo === 'obraTerminada' && e.ciudad === c.id);
  const despues = p.ciudades.find((x) => x.id === c.id)?.obra ?? null;
  const alCierre = termina ? null : despues ? { hecho: despues.hecho, total: despues.total } : { hecho, total };
  const obreros = obrerosEfectivos(v, b, c.id);
  return { nombre, hecho, total, alCierre, obreros, rondas: rondasParaTerminar(alCierre, obreros) };
}

function textoRondas(o: EstadoObra): string {
  if (o.rondas === null) return 'Sin nadie trabajando, la obra no avanza.';
  if (o.rondas === 1) return 'Termina al cierre de esta ronda.';
  return `Termina en ${o.rondas} rondas, con esta gente.`;
}

function ControlObra({ v, c, o }: { v: Vista; c: Ciudad; o: EstadoObra }) {
  const enObra = tareasDe(v, borrador.value, c.id).filter((t) => t.tarea === 'obra').length;
  const hechoCierre = o.alCierre ? o.alCierre.hecho : o.total;
  return (
    <div class="obra-control">
      <div class="barra-avance" role="img" aria-label={`Avance: ${o.hecho} de ${o.total}; al cierre ${hechoCierre}`}>
        <span class="barra-hecho" style={`width:${(100 * o.hecho) / Math.max(1, o.total)}%`} />
        <span class="barra-ronda" style={`width:${(100 * Math.max(0, hechoCierre - o.hecho)) / Math.max(1, o.total)}%`} />
      </div>
      <p class="obra-texto">
        {o.hecho} de {o.total} de trabajo{hechoCierre !== o.hecho ? ` → ${Math.min(hechoCierre, o.total)} al cierre` : ''}. {textoRondas(o)}
      </p>
      <div class="fila-control">
        <span>
          <Icono nombre="poblador" tam={18} /> Trabajan en la obra
        </span>
        <div class="control-cantidad">
          <button type="button" class="boton-redondo" aria-label="Uno menos en la obra" disabled={enObra === 0} onClick={() => editarObra(c.id, -1)}>
            −
          </button>
          <span class="cantidad">{enObra}</span>
          <button type="button" class={`boton-redondo${guiaClase('obra-mas')}`} data-guia="obra-mas" aria-label="Uno más en la obra" disabled={enObra >= c.poblacion} onClick={() => editarObra(c.id, 1)}>
            +
          </button>
        </div>
      </div>
      {enObra > o.obreros && <p class="ficha-ayuda">{enObra - o.obreros} no trabaja esta ronda: pasó hambre.</p>}
    </div>
  );
}

// ---------- Resumen ----------

function ResumenCiudad({ v, c }: { v: Vista; c: Ciudad }) {
  const b = borrador.value;
  const tareas = tareasDe(v, b, c.id);
  const enRegion = tareas.filter((t) => t.tarea === 'region').length;
  const enObra = tareas.filter((t) => t.tarea === 'obra').length;
  const libres = sinTarea(v, b, c.id);
  const obra = estadoObra(v, c);
  const tope = v.reglas.topePoblacion[c.nivel];
  const espacios = v.reglas.espaciosEdificios[c.nivel];
  const libresEd = espacios - c.edificios.length;
  return (
    <div class="ficha">
      <div class="ficha-cabeza">
        <Escudo imperio={v.yo} tam={40} />
        <div>
          <p class="ficha-grande">{nombreNivel(c.nivel)}</p>
          <p class="ficha-sub">
            {plural(c.poblacion, 'poblador', 'pobladores')} · tope {tope}
          </p>
        </div>
      </div>
      {c.hambrientos > 0 && <Alerta>{plural(c.hambrientos, 'no trabaja', 'no trabajan')} esta ronda: pasaron hambre.</Alerta>}
      <Dato etiqueta="Trabajo">
        {enRegion} en regiones{enObra > 0 ? ` · ${enObra} en la obra` : ''}
        {libres > 0 ? ` · ${libres} sin tarea` : ''}
      </Dato>
      <Dato etiqueta="Edificios">
        {c.edificios.length === 0 ? 'Ninguno' : c.edificios.map((e) => NOMBRE_EDIFICIO[e]).join(', ')} · {plural(libresEd, 'espacio libre', 'espacios libres')}
      </Dato>
      {obra && (
        <Dato etiqueta="Obra">
          {obra.nombre}. {textoRondas(obra)}
        </Dato>
      )}
      <div class="botones-dos">
        <button type="button" class={`boton principal${guiaClase('boton-pobladores')}`} data-guia="boton-pobladores" onClick={() => abrir({ tipo: 'ciudad', ciudad: c.id, paso: 'pobladores' })}>
          <Icono nombre="poblador" tam={20} /> Pobladores
        </button>
        <button type="button" class={`boton principal${guiaClase('boton-construir')}`} data-guia="boton-construir" onClick={() => abrir({ tipo: 'ciudad', ciudad: c.id, paso: 'construir' })}>
          <Icono nombre="obra" tam={20} /> Construir y crecer
        </button>
      </div>
      <BotonFundar />
    </div>
  );
}

export function BotonFundar() {
  return (
    <>
      <button
        type="button"
        class={`${mostrarFundar.value ? 'boton secundario ancho activo' : 'boton secundario ancho'}${guiaClase('toggle-fundar')}`}
        data-guia="toggle-fundar"
        aria-pressed={mostrarFundar.value}
        onClick={() => (mostrarFundar.value = !mostrarFundar.value)}
      >
        {mostrarFundar.value ? 'Ocultar dónde puedo fundar' : 'Ver en el mapa dónde puedo fundar'}
      </button>
      {mostrarFundar.value && (
        <p class="ficha-ayuda">En el mapa: aclarado y con borde, lo que podés pagar hoy; solo con borde punteado, lo que está a tu alcance pero hoy no podés pagar. Tocá una para ver el detalle.</p>
      )}
    </>
  );
}

// ---------- Paso 'pobladores' ----------

function PasoPobladores({ v, c }: { v: Vista; c: Ciudad }) {
  const b = borrador.value;
  const tareas = tareasDe(v, b, c.id);
  const trabajadas = new Set(tareas.flatMap((t) => (t.tarea === 'region' ? [t.region] : [])));
  const libres = sinTarea(v, b, c.id);
  const obra = estadoObra(v, c);
  // La lista en el mismo orden de prioridad que usa el plan.
  const regiones = ordenarTareas(
    v,
    c.id,
    c.territorio.map((r) => ({ tarea: 'region' as const, region: r })),
  ).flatMap((t) => (t.tarea === 'region' ? [t.region] : []));

  return (
    <div class="ficha">
      <p class="ficha-ayuda">Tocá una región de la lista o del mapa para poner o sacar un poblador.</p>
      <div class="cuenta-pob">
        <span>
          <strong>{c.poblacion}</strong> {c.poblacion === 1 ? 'poblador' : 'pobladores'}
        </span>
        <span class={libres > 0 ? 'libres hay' : 'libres'}>
          {libres > 0 && <Icono nombre="alerta" tam={16} />}
          {libres === 0 ? 'Todos con tarea' : `${libres} sin tarea`}
        </span>
      </div>
      {c.hambrientos > 0 && <Alerta>{plural(c.hambrientos, 'no trabaja', 'no trabajan')} esta ronda: pasaron hambre.</Alerta>}
      {nota.value && <p class="nota-edicion">{nota.value}</p>}
      <ul class={`lista-regiones${guiaClase('lista-regiones')}`} data-guia="lista-regiones">
        {regiones.map((r) => {
          const reg = v.mapa.regiones[r]!;
          const on = trabajadas.has(r);
          const fondo = COLOR_BIEN[reg.bien];
          return (
            <li key={r}>
              <button
                type="button"
                class={on ? 'fila-region on' : 'fila-region'}
                aria-pressed={on}
                aria-label={`${nombreBien(reg.bien)}${r === c.region ? ', la ciudad' : ''}, calidad ${reg.calidad}, rinde ${rindeRegion(v, r)}, ${on ? 'trabaja' : 'libre'}`}
                onClick={() => editarRegion(c.id, r)}
              >
                <span class="chapa-bien chica" style={`background:${fondo};color:${tintaSobre(fondo)}`}>
                  <Icono nombre={reg.bien} tam={20} />
                </span>
                <span class="fila-nombre">
                  {nombreBien(reg.bien)}
                  {r === c.region ? ' · la ciudad' : ''}
                  <PuntosCalidad n={reg.calidad} />
                </span>
                <span class="fila-rinde">+{rindeRegion(v, r)}</span>
                <span class="fila-estado">
                  {on ? <Icono nombre="poblador" tam={18} /> : null}
                  {on ? 'Trabaja' : 'Libre'}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      {obra && (
        <div class="tarjeta">
          <p class="tarjeta-titulo">
            <Icono nombre="obra" tam={18} /> {obra.nombre}
          </p>
          <ControlObra v={v} c={c} o={obra} />
        </div>
      )}
      <button type="button" class="boton secundario ancho" onClick={() => abrir({ tipo: 'ciudad', ciudad: c.id, paso: 'resumen' })}>
        Listo
      </button>
    </div>
  );
}

// ---------- Paso 'construir' ----------

function paraQueSirve(v: Vista, c: Ciudad, a: AccionBorrador): string {
  const R = v.reglas;
  if (a.tipo === 'construir') {
    if (a.edificio === 'almacen') {
      const tope = topeDeposito(v, v.yo);
      return `Guarda más: el tope de cada bien pasa de ${tope} a ${tope + R.deposito.topePorAlmacen}.`;
    }
    return `Podés operar ${R.mercado.cupoPorMercado} unidades más por ronda en el mercado (hasta ${R.mercado.cupoMax}).`;
  }
  if (a.tipo === 'mejorar') {
    const n = (c.nivel + 1) as 2 | 3;
    const m = R.mejora[n];
    const pres = R.prestigioPorNivel[n];
    return `Pasa a ${nombreNivel(n)}: ${plural(pres, 'punto', 'puntos')} de prestigio, hasta ${R.topePoblacion[n]} pobladores y ${R.espaciosEdificios[n]} edificios.${m ? ` Pide ${m.poblacionMinima} pobladores.` : ''}`;
  }
  return '';
}

function TarjetaObra({ v, c, accion, titulo, costo, trabajo }: { v: Vista; c: Ciudad; accion: AccionBorrador; titulo: string; costo: Canasta | null; trabajo: number | null }) {
  const b = borrador.value;
  const p = prevision.value;
  const i = indiceDeAccionIgual(b, accion);
  const cargada = i >= 0;
  const rechazoCargada = cargada && p ? p.rechazos[indiceDeAccion(b, i)] ?? null : null;
  const yaHecho = accion.tipo === 'construir' && c.edificios.includes(accion.edificio);
  const rechazo = !cargada && !yaHecho ? probarAccion(v, b, accion) : null;
  const obra = cargada ? estadoObra(v, c) : null;
  const esAlmacen = accion.tipo === 'construir' && accion.edificio === 'almacen';
  return (
    <div class={cargada ? 'tarjeta cargada' : 'tarjeta'}>
      <div class="tarjeta-cabeza">
        <p class="tarjeta-titulo">{titulo}</p>
        {cargada && <span class="sello">Cargada</span>}
      </div>
      {costo && <Costo canasta={costo} trabajo={trabajo} />}
      <p class="tarjeta-texto">{paraQueSirve(v, c, accion)}</p>
      {yaHecho && <p class="tarjeta-estado">Ya lo tenés.</p>}
      {rechazoCargada && <Alerta>No se va a cumplir: {rechazoCargada.motivo}</Alerta>}
      {obra && <ControlObra v={v} c={c} o={obra} />}
      {cargada ? (
        <button type="button" class="boton secundario ancho" aria-label={`Deshacer: ${titulo.toLowerCase()}`} onClick={() => quitarAccionIgual(accion)}>
          Deshacer
        </button>
      ) : (
        !yaHecho && (
          <>
            {rechazo && <p class="motivo-no">{rechazo.motivo}</p>}
            <button
              type="button"
              class={`boton principal ancho${esAlmacen ? guiaClase('boton-almacen') : ''}`}
              data-guia={esAlmacen ? 'boton-almacen' : undefined}
              disabled={rechazo !== null}
              onClick={() => cargarAccion(accion)}
            >
              {accion.tipo === 'mejorar' ? 'Empezar la mejora' : `Construir ${titulo.toLowerCase()}`}
            </button>
          </>
        )
      )}
    </div>
  );
}

function TarjetaCrecer({ v, c }: { v: Vista; c: Ciudad }) {
  const b = borrador.value;
  const p = prevision.value;
  const accion: AccionBorrador = { tipo: 'crecer', ciudad: c.id };
  const i = indiceDeAccionIgual(b, accion);
  const cargada = i >= 0;
  const costo = costoCrecer(v, c.id);
  const rechazoCargada = cargada && p ? p.rechazos[indiceDeAccion(b, i)] ?? null : null;
  const rechazo = cargada ? null : probarAccion(v, b, accion);
  const granoCierre = cargada ? p?.imperio.deposito.grano ?? 0 : rechazo === null ? preverCon(v, b, accion).imperio.deposito.grano : null;
  return (
    <div class={cargada ? 'tarjeta cargada' : 'tarjeta'}>
      <div class="tarjeta-cabeza">
        <p class="tarjeta-titulo">Crecer</p>
        {cargada && <span class="sello">Cargada</span>}
      </div>
      <Costo canasta={{ grano: costo }} trabajo={null} />
      <p class="tarjeta-texto">
        Suma un poblador al cierre de la ronda, si después de comer sobra el grano y nadie pasó hambre. Queda sin tarea: asignalo la ronda que
        viene.
      </p>
      {granoCierre !== null && !rechazoCargada && (
        <p class="tarjeta-estado">
          {cargada ? 'Al cierre te quedan' : 'Al cierre te quedarían'} {numero(granoCierre)} de grano.
        </p>
      )}
      {rechazoCargada && <Alerta>No se va a cumplir: {rechazoCargada.motivo}</Alerta>}
      {cargada ? (
        <button type="button" class="boton secundario ancho" aria-label="Deshacer: crecer" onClick={() => quitarAccionIgual(accion)}>
          Deshacer
        </button>
      ) : (
        <>
          {rechazo && <p class="motivo-no">{rechazo.motivo}</p>}
          <button type="button" class={`boton principal ancho${guiaClase('boton-crecer')}`} data-guia="boton-crecer" disabled={rechazo !== null} onClick={() => cargarAccion(accion)}>
            Pedir crecer
          </button>
        </>
      )}
    </div>
  );
}

function PasoConstruir({ v, c }: { v: Vista; c: Ciudad }) {
  const R = v.reglas;
  const enCurso = c.obra ? estadoObra(v, c) : null;
  const siguiente = (c.nivel + 1) as 2 | 3;
  const mejora = R.mejora[siguiente];
  const edificios: Edificio[] = ['almacen', 'mercado'];
  return (
    <div class="ficha">
      <p class="ficha-ayuda">
        {nombreNivel(c.nivel)} · {plural(c.poblacion, 'poblador', 'pobladores')} · {plural(R.espaciosEdificios[c.nivel] - c.edificios.length, 'espacio libre', 'espacios libres')}. Una obra
        a la vez; se paga al cierre, después de producir y de operar en el mercado.
      </p>
      {nota.value && <p class="nota-edicion">{nota.value}</p>}
      {enCurso && (
        <div class="tarjeta cargada">
          <p class="tarjeta-titulo">
            <Icono nombre="obra" tam={18} /> En obra: {enCurso.nombre}
          </p>
          <ControlObra v={v} c={c} o={enCurso} />
          <p class="ficha-ayuda">Cuando termine vas a poder empezar otra.</p>
        </div>
      )}
      {/* Con una obra en curso solo se ve esa obra y Crecer: las demás tarjetas vuelven cuando la ciudad queda libre. */}
      {!c.obra && edificios.map((e) => (
        <TarjetaObra
          key={e}
          v={v}
          c={c}
          accion={{ tipo: 'construir', ciudad: c.id, edificio: e }}
          titulo={NOMBRE_EDIFICIO[e]}
          costo={R.edificios[e].costo}
          trabajo={R.edificios[e].trabajo}
        />
      ))}
      {!c.obra && c.nivel < 3 && (
        <TarjetaObra
          v={v}
          c={c}
          accion={{ tipo: 'mejorar', ciudad: c.id }}
          titulo={`Mejorar a ${nombreNivel(siguiente)}`}
          costo={mejora?.costo ?? null}
          trabajo={mejora?.trabajo ?? null}
        />
      )}
      <TarjetaCrecer v={v} c={c} />
      <button type="button" class="boton secundario ancho" onClick={() => abrir({ tipo: 'ciudad', ciudad: c.id, paso: 'resumen' })}>
        Listo
      </button>
    </div>
  );
}

// ---------- Ciudad rival ----------

function FichaCiudadRival({ v, ciudad }: { v: Vista; ciudad: CiudadId }) {
  const c = v.ciudadesRivales.find((x) => x.id === ciudad);
  if (!c) return null;
  return (
    <div class="ficha">
      <div class="ficha-cabeza">
        <Escudo imperio={c.imperio} tam={40} />
        <div>
          <p class="ficha-grande">{nombreNivel(c.nivel)}</p>
          <p class="ficha-sub">{nombreImperio(v, c.imperio)}</p>
        </div>
      </div>
      <Dato etiqueta="Pobladores">{c.poblacion}</Dato>
      <Dato etiqueta="Edificios">{c.edificios.length === 0 ? 'Ninguno' : c.edificios.map((e) => NOMBRE_EDIFICIO[e]).join(', ')}</Dato>
      <Dato etiqueta="Territorio">{plural(c.territorio.length, 'región', 'regiones')}</Dato>
      <p class="ficha-ayuda">No se ve qué tiene en su depósito ni en qué trabaja su gente.</p>
      <button type="button" class="boton secundario ancho" onClick={() => abrir({ tipo: 'rival', imperio: c.imperio })}>
        Ver a {nombreImperio(v, c.imperio)}
      </button>
    </div>
  );
}
