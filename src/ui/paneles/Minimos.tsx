/**
 * CONTENIDOS MÍNIMOS de Mercado, Imperio, Clima y Rival (fase A).
 * Muestran lo esencial y verdadero; sin botones de cosas que todavía no se pueden hacer.
 * La versión completa (comprar y vender, construir, fundar) es de la fase B.
 */
import { BIENES_BASICOS } from '../../nucleo/index.ts';
import type { ImperioId, Vista } from '../../nucleo/index.ts';
import {
  abrir,
  borrador,
  deshacerAccion,
  deshacerAsignacion,
  deshacerMercado,
  mostrarFundar,
  prevision,
  salirAlInicio,
  semillaPartida,
} from '../almacen.ts';
import { indiceDeAccion } from '../borrador.ts';
import { COLOR_BIEN, IDENTIDADES, NOMBRE_EDIFICIO } from '../contrato.ts';
import { Icono, iconoClima, tintaSobre } from '../iconos.tsx';
import {
  deCadaDiez,
  efectoClima,
  nombreBien,
  nombreCiudad,
  nombreClima,
  nombreImperio,
  nombreNivel,
  numero,
  plural,
  T,
  textoAccion,
  textoRonda,
} from '../textos.ts';
import { Dato, Escudo } from './comunes.tsx';

export function PanelMercado({ v }: { v: Vista }) {
  const p = prevision.value;
  return (
    <div class="ficha">
      <p class="ficha-ayuda">Precios de esta ronda. Cupo: {plural(p?.cupoTotal ?? 0, 'unidad', 'unidades')} por ronda entre compras y ventas.</p>
      <ul class="lista-precios">
        {BIENES_BASICOS.map((b) => {
          const precio = v.mercado.precio[b];
          const antes = v.mercado.precioAnterior[b];
          const fondo = COLOR_BIEN[b];
          const tendencia = precio > antes ? 'sube' : precio < antes ? 'baja' : 'igual';
          return (
            <li key={b} class="fila-precio">
              <span class="chapa-bien chica" style={`background:${fondo};color:${tintaSobre(fondo)}`}>
                <Icono nombre={b} tam={20} />
              </span>
              <span class="fila-nombre">{nombreBien(b)}</span>
              <span class="fila-precio-val">
                <Icono nombre="moneda" tam={16} /> {numero(precio)}
              </span>
              <span class={`tendencia ${tendencia}`}>
                {tendencia === 'sube' ? '▲ sube' : tendencia === 'baja' ? '▼ baja' : '= igual'}
              </span>
              <span class="fila-tengo">tenés {numero(v.imperio.deposito[b])}</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export function PanelImperio({ v }: { v: Vista }) {
  const b = borrador.value;
  const p = prevision.value;
  const hayOrdenes = b.asignaciones.length + b.mercado.length + b.acciones.length > 0;
  return (
    <div class="ficha">
      <div class="ficha-cabeza">
        <Escudo imperio={v.yo} tam={40} />
        <div>
          <p class="ficha-grande">{IDENTIDADES[v.yo]!.nombre}</p>
          <p class="ficha-sub">
            Prestigio {v.miPrestigio.total} de {v.reglas.prestigioMeta} · {textoRonda(v.ronda, v.reglas.rondasMax)}
          </p>
        </div>
      </div>

      <h3 class="ficha-titulo">Tus ciudades</h3>
      <ul class="lista-simple">
        {v.ciudades.map((c) => (
          <li key={c.id}>
            <button type="button" class="fila-boton" onClick={() => abrir({ tipo: 'ciudad', ciudad: c.id, paso: 'resumen' })}>
              <span class="fila-nombre">{nombreCiudad(c)}</span>
              <span class="fila-detalle">
                {nombreNivel(c.nivel)} · {plural(c.poblacion, 'poblador', 'pobladores')}
              </span>
            </button>
          </li>
        ))}
      </ul>

      <h3 class="ficha-titulo">Órdenes de esta ronda</h3>
      {!hayOrdenes && <p class="ficha-ayuda">Todavía no cargaste nada. Los pobladores siguen como en la ronda anterior.</p>}
      <ul class="lista-simple">
        {b.asignaciones.map((a) => (
          <li key={`a${a.ciudad}`} class="fila-orden">
            <span>Pobladores de {nombreCiudad(v.ciudades.find((c) => c.id === a.ciudad) ?? { region: 0 })}</span>
            <button type="button" class="boton chico" onClick={() => deshacerAsignacion(a.ciudad)}>
              Deshacer
            </button>
          </li>
        ))}
        {b.mercado.map((m) => (
          <li key={`m${m.bien}`} class="fila-orden">
            <span>
              {m.cantidad > 0 ? 'Comprar' : 'Vender'} {Math.abs(m.cantidad)} de {nombreBien(m.bien).toLowerCase()}
            </span>
            <button type="button" class="boton chico" onClick={() => deshacerMercado(m.bien)}>
              Deshacer
            </button>
          </li>
        ))}
        {b.acciones.map((a, i) => {
          const r = p?.rechazos[indiceDeAccion(b, i)] ?? null;
          return (
            <li key={`x${i}`} class="fila-orden">
              <span>
                {textoAccion(v, a)}
                {r && <span class="motivo">{r.motivo}</span>}
              </span>
              <button type="button" class="boton chico" onClick={() => deshacerAccion(i)}>
                Deshacer
              </button>
            </li>
          );
        })}
      </ul>

      <button type="button" class={mostrarFundar.value ? 'boton secundario ancho activo' : 'boton secundario ancho'} aria-pressed={mostrarFundar.value} onClick={() => (mostrarFundar.value = !mostrarFundar.value)}>
        {mostrarFundar.value ? 'Ocultar dónde puedo fundar' : 'Ver en el mapa dónde puedo fundar'}
      </button>
      <button type="button" class="boton secundario ancho" onClick={salirAlInicio}>
        Volver al inicio (la partida queda guardada)
      </button>
      <p class="semilla">{T.semilla(semillaPartida.value)}</p>
    </div>
  );
}

export function PanelClima({ v }: { v: Vista }) {
  const [p1, p2] = v.pronostico;
  const fila = (id: string | null, cuando: string, certeza: string | null) => (
    <div class="fila-clima">
      <span class="chapa-clima">
        <Icono nombre={iconoClima(id)} tam={26} />
      </span>
      <div>
        <p class="fila-clima-titulo">
          {cuando}: {id === null ? 'no hay más rondas' : nombreClima(v.reglas, id)}
        </p>
        {id !== null && <p class="fila-clima-sub">{efectoClima(v.reglas, id)}</p>}
        {id !== null && certeza && <p class="fila-clima-sub">{certeza}</p>}
      </div>
    </div>
  );
  return (
    <div class="ficha">
      {fila(v.climaActual, 'Esta ronda', null)}
      {fila(p1, 'La próxima', `Pronóstico: se cumple ${deCadaDiez(v.reglas.pronostico.aciertoPct1)} veces.`)}
      {fila(p2, 'La siguiente', `Pronóstico: se cumple ${deCadaDiez(v.reglas.pronostico.aciertoPct2)} veces.`)}
    </div>
  );
}

export function PanelRival({ v, imperio }: { v: Vista; imperio: ImperioId }) {
  const r = v.rivales.find((x) => x.id === imperio);
  if (!r) return null;
  const ciudades = v.ciudadesRivales.filter((c) => c.imperio === imperio);
  return (
    <div class="ficha">
      <div class="ficha-cabeza">
        <Escudo imperio={imperio} tam={40} />
        <div>
          <p class="ficha-grande">{nombreImperio(v, imperio)}</p>
          <p class="ficha-sub">
            Prestigio {r.prestigio} de {v.reglas.prestigioMeta}
          </p>
        </div>
      </div>
      <Dato etiqueta="Moneda">
        <Icono nombre="moneda" tam={16} /> {numero(r.moneda)}
      </Dato>
      <h3 class="ficha-titulo">Sus ciudades</h3>
      <ul class="lista-simple">
        {ciudades.map((c) => (
          <li key={c.id}>
            <button type="button" class="fila-boton" onClick={() => abrir({ tipo: 'ciudad', ciudad: c.id, paso: 'resumen' })}>
              <span class="fila-nombre">{nombreCiudad(c)}</span>
              <span class="fila-detalle">
                {nombreNivel(c.nivel)} · {plural(c.poblacion, 'poblador', 'pobladores')}
                {c.edificios.length > 0 ? ` · ${c.edificios.map((e) => NOMBRE_EDIFICIO[e]).join(', ')}` : ''}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
