/**
 * FICHA DE REGIÓN: bien, calidad, rinde de esta ronda, de quién es y, si está libre y al
 * alcance, fundar una colonia (siempre con su botón, nunca con el toque directo).
 */
import { opcionesFundar, rindeRegion } from '../../nucleo/index.ts';
import type { RegionId, Tarea, Vista } from '../../nucleo/index.ts';
import { abrir, borrador, cargarAccion, prevision, quitarAccionIgual } from '../almacen.ts';
import { colonoDeFundar, indiceDeAccion, indiceDeAccionIgual, probarAccion, tareasDe } from '../borrador.ts';
import { COLOR_BIEN, NOMBRE_EDIFICIO } from '../contrato.ts';
import type { AccionBorrador } from '../contrato.ts';
import { Icono, tintaSobre } from '../iconos.tsx';
import { nombreBien, nombreCiudad, nombreCiudadPorId, nombreImperio, nombreNivel, numero, plural } from '../textos.ts';
import { Alerta, Costo, Dato, Escudo, guiaClase, PuntosCalidad } from './comunes.tsx';

function textoTareas(v: Vista, ts: Tarea[]): string {
  return ts.map((t) => (t.tarea === 'obra' ? 'la obra' : nombreBien(v.mapa.regiones[t.region]!.bien))).join(', ');
}

function Fundar({ v, region }: { v: Vista; region: RegionId }) {
  const o = opcionesFundar(v).find((x) => x.region === region);
  if (!o) {
    return <Dato etiqueta="De quién es">Libre, pero está demasiado lejos de tus ciudades para fundar.</Dato>;
  }
  const b = borrador.value;
  const p = prevision.value;
  const accion: AccionBorrador = { tipo: 'fundar', region };
  const i = indiceDeAccionIgual(b, accion);
  const cargada = i >= 0;
  const rechazoCargada = cargada && p ? p.rechazos[indiceDeAccion(b, i)] ?? null : null;
  const rechazo = cargada ? null : probarAccion(v, b, accion);
  const colono = rechazo === null && !rechazoCargada ? colonoDeFundar(v, b, region) : null;
  const R = v.reglas.fundar;
  return (
    <div class={cargada ? 'tarjeta cargada' : 'tarjeta'}>
      <div class="tarjeta-cabeza">
        <p class="tarjeta-titulo">Fundar una colonia</p>
        {cargada && <span class="sello">Cargada</span>}
      </div>
      <Costo canasta={R.costo} moneda={o.moneda} />
      {rechazo && <p class="motivo-no">No se puede: {rechazo.motivo}</p>}
      {o.porMar && (
        <p class="tarjeta-texto">
          Se llega solo por mar: la moneda incluye {numero(R.recargoPorMar)} de recargo.
        </p>
      )}
      <p class="tarjeta-texto">
        Su territorio: {plural(o.territorio.length, 'región', 'regiones')} (resaltado en el mapa). Nace con {plural(R.poblacionInicial, 'poblador', 'pobladores')}, trabajando
        esta región.
      </p>
      {colono && (
        <p class="tarjeta-texto">
          El colono sale de <strong>{nombreCiudadPorId(v, colono.origen)}</strong> ({colono.antes} → {colono.despues} pobladores)
          {colono.dejaDe.length > 0 ? `; deja de trabajar: ${textoTareas(v, colono.dejaDe)}.` : '; nadie deja de trabajar.'} Trabaja esta ronda y se va
          al cierre.
        </p>
      )}
      {!cargada && rechazo === null && o.rechazo !== null && (
        <p class="tarjeta-texto">Hoy no te alcanza ({o.rechazo.motivo.toLowerCase()}), pero sí con lo que producís y vendés esta ronda: se paga al cierre.</p>
      )}
      {rechazoCargada && <Alerta>No se va a cumplir: {rechazoCargada.motivo}</Alerta>}
      {cargada ? (
        <button type="button" class="boton secundario ancho" aria-label="Deshacer: fundar colonia acá" onClick={() => quitarAccionIgual(accion)}>
          Deshacer
        </button>
      ) : (
        <button type="button" class={`boton principal ancho${guiaClase('boton-fundar')}`} data-guia="boton-fundar" disabled={rechazo !== null} onClick={() => cargarAccion(accion)}>
          Fundar colonia acá
        </button>
      )}
      <p class="ficha-ayuda">Si un rival funda acá en la misma ronda, la prioridad se sortea.</p>
    </div>
  );
}

export function FichaRegion({ v, region }: { v: Vista; region: RegionId }) {
  const r = v.mapa.regiones[region];
  if (!r) return null;
  const rinde = rindeRegion(v, region);
  const mia = v.ciudades.find((c) => c.territorio.includes(region));
  const ajena = v.ciudadesRivales.find((c) => c.territorio.includes(region));
  const asentada = mia?.region === region ? mia : ajena?.region === region ? ajena : undefined;
  const trabajada = mia ? tareasDe(v, borrador.value, mia.id).some((t) => t.tarea === 'region' && t.region === region) : false;
  const fondo = COLOR_BIEN[r.bien];

  return (
    <div class="ficha">
      <div class="ficha-cabeza">
        <span class="chapa-bien" style={`background:${fondo};color:${tintaSobre(fondo)}`}>
          <Icono nombre={r.bien} tam={30} />
        </span>
        {/* El nombre del bien ya es el título del panel: acá solo calidad y costa. */}
        <p class="ficha-sub">
          <PuntosCalidad n={r.calidad} /> Calidad {r.calidad} de 3{r.costera ? ' · costera' : ''}
        </p>
      </div>

      <Dato etiqueta="Rinde esta ronda">
        {rinde} de {nombreBien(r.bien).toLowerCase()} si la trabaja un poblador
      </Dato>

      {mia && (
        <>
          <Dato etiqueta="De quién es">
            <span class="con-escudo">
              <Escudo imperio={v.yo} tam={22} /> Territorio de {nombreCiudad(mia)} (tuyo)
            </span>
          </Dato>
          <Dato etiqueta="Ahora">{trabajada ? 'La trabaja un poblador.' : 'Nadie la trabaja.'}</Dato>
          <button type="button" class="boton secundario ancho" onClick={() => abrir({ tipo: 'ciudad', ciudad: mia.id, paso: 'pobladores' })}>
            Pobladores de {nombreCiudad(mia)}
          </button>
        </>
      )}

      {ajena && (
        <Dato etiqueta="De quién es">
          <span class="con-escudo">
            <Escudo imperio={ajena.imperio} tam={22} /> Territorio de {nombreCiudad(ajena)} · {nombreImperio(v, ajena.imperio)}
          </span>
        </Dato>
      )}

      {asentada && asentada.imperio !== v.yo && (
        <Dato etiqueta="La ciudad">
          {nombreNivel(asentada.nivel)} · {plural(asentada.poblacion, 'poblador', 'pobladores')}
          {asentada.edificios.length > 0 ? ` · ${asentada.edificios.map((e) => NOMBRE_EDIFICIO[e]).join(', ')}` : ''}
        </Dato>
      )}

      {!mia && !ajena && <Fundar v={v} region={region} />}
    </div>
  );
}
