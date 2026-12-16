/**
 * FICHA DE CIUDAD.
 * Fase A: el resumen y el paso 'pobladores' completos. El paso 'construir' (edificios,
 * mejora, crecer) es de la fase B: por ahora muestra lo que hay, sin botones.
 */
import { rindeRegion } from '../../nucleo/index.ts';
import type { Ciudad, CiudadId, Vista } from '../../nucleo/index.ts';
import { abrir, borrador, editarObra, editarRegion, mostrarFundar, nota, prevision } from '../almacen.ts';
import { ordenarTareas, sinTarea, tareasDe } from '../borrador.ts';
import { COLOR_BIEN, NOMBRE_EDIFICIO } from '../contrato.ts';
import { Icono, tintaSobre } from '../iconos.tsx';
import { nombreBien, nombreImperio, nombreNivel, nombreObra, plural } from '../textos.ts';
import { Alerta, Dato, Escudo, PuntosCalidad } from './comunes.tsx';

interface Props {
  v: Vista;
  ciudad: CiudadId;
  paso: 'resumen' | 'pobladores' | 'construir';
}

export function FichaCiudad({ v, ciudad, paso }: Props) {
  const c = v.ciudades.find((x) => x.id === ciudad);
  if (!c) return <FichaCiudadRival v={v} ciudad={ciudad} />;
  if (paso === 'pobladores') return <PasoPobladores v={v} c={c} />;
  return <ResumenCiudad v={v} c={c} />;
}

/** Nombre de la obra que la ciudad tendría esta ronda (la que ya tiene o una cargada). */
function obraDe(v: Vista, c: Ciudad): string | null {
  if (c.obra) return nombreObra(c.obra);
  const a = borrador.value.acciones.find((x) => (x.tipo === 'construir' || x.tipo === 'mejorar') && x.ciudad === c.id);
  if (!a) return null;
  return a.tipo === 'construir' ? NOMBRE_EDIFICIO[a.edificio] : 'Mejora de nivel';
}

/** Cómo queda la obra al cierre, según la previsión. */
function obraAlCierre(c: Ciudad): string | null {
  const p = prevision.value;
  if (!p) return null;
  if (p.eventos.some((e) => e.tipo === 'obraTerminada' && e.ciudad === c.id)) return 'Termina esta ronda.';
  const despues = p.ciudades.find((x) => x.id === c.id)?.obra;
  if (!despues) return null;
  return `Al cierre: ${despues.hecho} de ${despues.total} de trabajo.`;
}

function ResumenCiudad({ v, c }: { v: Vista; c: Ciudad }) {
  const b = borrador.value;
  const tareas = tareasDe(v, b, c.id);
  const enRegion = tareas.filter((t) => t.tarea === 'region').length;
  const enObra = tareas.filter((t) => t.tarea === 'obra').length;
  const libres = sinTarea(v, b, c.id);
  const obra = obraDe(v, c);
  const tope = v.reglas.topePoblacion[c.nivel];
  const espacios = v.reglas.espaciosEdificios[c.nivel];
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
        {c.edificios.length === 0 ? 'Ninguno' : c.edificios.map((e) => NOMBRE_EDIFICIO[e]).join(', ')} · {espacios - c.edificios.length} espacio
        {espacios - c.edificios.length === 1 ? '' : 's'} libre{espacios - c.edificios.length === 1 ? '' : 's'}
      </Dato>
      {obra && (
        <Dato etiqueta="Obra">
          {obra}. {obraAlCierre(c) ?? ''}
        </Dato>
      )}
      <button type="button" class="boton principal ancho" onClick={() => abrir({ tipo: 'ciudad', ciudad: c.id, paso: 'pobladores' })}>
        <Icono nombre="poblador" tam={20} /> Pobladores
      </button>
      <button type="button" class={mostrarFundar.value ? 'boton secundario ancho activo' : 'boton secundario ancho'} aria-pressed={mostrarFundar.value} onClick={() => (mostrarFundar.value = !mostrarFundar.value)}>
        {mostrarFundar.value ? 'Ocultar dónde puedo fundar' : 'Ver en el mapa dónde puedo fundar'}
      </button>
    </div>
  );
}

function PasoPobladores({ v, c }: { v: Vista; c: Ciudad }) {
  const b = borrador.value;
  const tareas = tareasDe(v, b, c.id);
  const trabajadas = new Set(tareas.flatMap((t) => (t.tarea === 'region' ? [t.region] : [])));
  const enObra = tareas.filter((t) => t.tarea === 'obra').length;
  const libres = sinTarea(v, b, c.id);
  const obra = obraDe(v, c);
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
      <ul class="lista-regiones">
        {regiones.map((r) => {
          const reg = v.mapa.regiones[r]!;
          const on = trabajadas.has(r);
          const fondo = COLOR_BIEN[reg.bien];
          return (
            <li key={r}>
              <button type="button" class={on ? 'fila-region on' : 'fila-region'} aria-pressed={on} onClick={() => editarRegion(c.id, r)}>
                <span class="chapa-bien chica" style={`background:${fondo};color:${tintaSobre(fondo)}`}>
                  <Icono nombre={reg.bien} tam={20} />
                </span>
                <span class="fila-nombre">
                  {nombreBien(reg.bien)}
                  {r === c.region ? ' · la ciudad' : ''}
                  <PuntosCalidad n={reg.calidad} />
                </span>
                <span class="fila-rinde">+{rindeRegion(v, r)}</span>
                <span class="fila-estado">{on ? <Icono nombre="poblador" tam={18} /> : null}{on ? 'Trabaja' : 'Libre'}</span>
              </button>
            </li>
          );
        })}
      </ul>
      {obra && (
        <div class="fila-obra">
          <div>
            <p class="fila-obra-nombre">
              <Icono nombre="obra" tam={18} /> {obra}
            </p>
            <p class="fila-obra-sub">{obraAlCierre(c) ?? 'Sin nadie, la obra no avanza.'}</p>
          </div>
          <div class="control-cantidad">
            <button type="button" class="boton-redondo" aria-label="Uno menos en la obra" disabled={enObra === 0} onClick={() => editarObra(c.id, -1)}>
              −
            </button>
            <span class="cantidad">{enObra}</span>
            <button type="button" class="boton-redondo" aria-label="Uno más en la obra" disabled={enObra >= c.poblacion} onClick={() => editarObra(c.id, 1)}>
              +
            </button>
          </div>
        </div>
      )}
      <button type="button" class="boton secundario ancho" onClick={() => abrir({ tipo: 'ciudad', ciudad: c.id, paso: 'resumen' })}>
        Listo
      </button>
    </div>
  );
}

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
    </div>
  );
}
