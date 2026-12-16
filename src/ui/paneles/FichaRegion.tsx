/**
 * FICHA DE REGIÓN (fase A): bien, calidad, rinde de esta ronda y de quién es.
 * Fundar (con su botón, costo y colono) es de la fase B: acá solo se dice si está al alcance.
 */
import { opcionesFundar, rindeRegion } from '../../nucleo/index.ts';
import type { RegionId, Vista } from '../../nucleo/index.ts';
import { abrir, borrador } from '../almacen.ts';
import { tareasDe } from '../borrador.ts';
import { COLOR_BIEN, NOMBRE_EDIFICIO } from '../contrato.ts';
import { Icono, tintaSobre } from '../iconos.tsx';
import { nombreBien, nombreCiudad, nombreImperio, nombreNivel, plural } from '../textos.ts';
import { Dato, Escudo, PuntosCalidad } from './comunes.tsx';

export function FichaRegion({ v, region }: { v: Vista; region: RegionId }) {
  const r = v.mapa.regiones[region];
  if (!r) return null;
  const rinde = rindeRegion(v, region);
  const mia = v.ciudades.find((c) => c.territorio.includes(region));
  const ajena = v.ciudadesRivales.find((c) => c.territorio.includes(region));
  const asentada = mia?.region === region ? mia : ajena?.region === region ? ajena : undefined;
  const trabajada = mia ? tareasDe(v, borrador.value, mia.id).some((t) => t.tarea === 'region' && t.region === region) : false;
  const fundar = !mia && !ajena ? opcionesFundar(v).find((o) => o.region === region) : undefined;
  const fondo = COLOR_BIEN[r.bien];

  return (
    <div class="ficha">
      <div class="ficha-cabeza">
        <span class="chapa-bien" style={`background:${fondo};color:${tintaSobre(fondo)}`}>
          <Icono nombre={r.bien} tam={30} />
        </span>
        <div>
          <p class="ficha-grande">{nombreBien(r.bien)}</p>
          <p class="ficha-sub">
            <PuntosCalidad n={r.calidad} /> Calidad {r.calidad} de 3{r.costera ? ' · costera' : ''}
          </p>
        </div>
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

      {!mia && !ajena && (
        <Dato etiqueta="De quién es">
          {fundar
            ? fundar.rechazo === null
              ? 'Libre y al alcance para fundar una colonia.'
              : `Libre y al alcance, pero hoy no se puede fundar: ${fundar.rechazo.motivo}`
            : 'Libre, fuera de tu alcance para fundar.'}
        </Dato>
      )}
    </div>
  );
}
