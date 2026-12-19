/**
 * PANELES de Mercado, Imperio, Clima y Rival.
 * Todo lo que se estima sale de prever(); acá no se calcula ningún precio ni cupo.
 */
import { BIENES_BASICOS } from '../../nucleo/index.ts';
import type { BienBasico, ImperioId, Vista } from '../../nucleo/index.ts';
import {
  abrir,
  borrador,
  deshacerAccion,
  deshacerAsignacion,
  deshacerMercado,
  deshacerTodoLoCargado,
  fijarCantidadMercado,
  prevision,
  salirAlInicio,
  semillaPartida,
} from '../almacen.ts';
import { cantidadMercado, indiceDeAccion, indiceDeMercado } from '../borrador.ts';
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
import { BotonFundar } from './FichaCiudad.tsx';
import { Alerta, Dato, Escudo, guiaClase } from './comunes.tsx';

// ---------- Mercado ----------

function FilaMercado({ v, b }: { v: Vista; b: BienBasico }) {
  const p = prevision.value;
  const bor = borrador.value;
  const pedido = cantidadMercado(bor, b);
  const precio = v.mercado.precio[b];
  const antes = v.mercado.precioAnterior[b];
  const fondo = COLOR_BIEN[b];
  const tendencia = precio > antes ? 'sube' : precio < antes ? 'baja' : 'igual';
  const tengo = v.imperio.deposito[b];
  const alCierre = p?.imperio.deposito[b] ?? tengo;
  const ev = p?.eventos.find((e) => e.tipo === 'mercado' && e.bien === b);
  const hecho = ev && ev.tipo === 'mercado' ? ev : null;
  const i = indiceDeMercado(bor, b);
  const rechazo = i !== null ? p?.rechazos[i] ?? null : null;
  const pierde = p?.eventos.find((e) => e.tipo === 'desperdicio' && e.bien === b);
  const n = Math.abs(pedido);
  const real = hecho ? Math.abs(hecho.cantidad) : 0;
  const min = nombreBien(b).toLowerCase();
  return (
    <li class={pedido !== 0 ? 'fila-mercado con-orden' : 'fila-mercado'}>
      <div class="fila-mercado-arriba">
        <span class="chapa-bien chica" style={`background:${fondo};color:${tintaSobre(fondo)}`}>
          <Icono nombre={b} tam={20} />
        </span>
        <span class="mercado-bien">
          <span class="fila-nombre">{nombreBien(b)}</span>
          <span class="mercado-precio">
            <Icono nombre="moneda" tam={14} /> {numero(precio)} <span class={`tendencia ${tendencia}`}>{tendencia === 'sube' ? '▲' : tendencia === 'baja' ? '▼' : '='}</span>
          </span>
        </span>
        <span class="mercado-tengo">
          {numero(tengo)} → <strong>{numero(alCierre)}</strong>
        </span>
        <div class="control-cantidad">
          <button type="button" class={`boton-redondo${guiaClase(`vender-${b}`)}`} data-guia={`vender-${b}`} aria-label={`Vender uno de ${min}`} onClick={() => fijarCantidadMercado(b, pedido - 1)}>
            −
          </button>
          <span class={pedido > 0 ? 'cantidad compra' : pedido < 0 ? 'cantidad venta' : 'cantidad'}>{pedido > 0 ? `+${pedido}` : pedido}</span>
          <button type="button" class="boton-redondo" aria-label={`Comprar uno de ${min}`} onClick={() => fijarCantidadMercado(b, pedido + 1)}>
            +
          </button>
        </div>
      </div>
      {pedido !== 0 && (
        <div class="fila-mercado-abajo">
          {hecho && real > 0 ? (
            <p>
              {pedido < 0 ? `Vendés ${real}: cobrás unos ${numero(Math.abs(hecho.moneda))}.` : `Comprás ${real}: pagás unos ${numero(Math.abs(hecho.moneda))}.`}
              {real < n ? ` Pediste ${n}: ${rechazo ? rechazo.motivo : p && p.cupoUsado >= p.cupoTotal ? 'se llenó el cupo del mercado.' : 'el mercado no da para más.'}` : ''}
            </p>
          ) : (
            <p class="motivo-no">{rechazo ? rechazo.motivo : 'No se va a poder operar.'}</p>
          )}
          {pierde && pierde.tipo === 'desperdicio' && <p class="motivo-no">Se pierden {pierde.cantidad} por el tope del depósito.</p>}
          <button type="button" class="boton chico" aria-label={`Deshacer: ${pedido > 0 ? 'comprar' : 'vender'} ${n} de ${min}`} onClick={() => deshacerMercado(b)}>
            Deshacer
          </button>
        </div>
      )}
    </li>
  );
}

export function PanelMercado({ v }: { v: Vista }) {
  const p = prevision.value;
  return (
    <div class="ficha">
      <div class="mercado-cabeza">
        <span>
          Cupo <strong>{p?.cupoUsado ?? 0}</strong> de {p?.cupoTotal ?? 0}
        </span>
        <span>
          <Icono nombre="moneda" tam={16} /> al cierre: <strong>unos {numero(p?.imperio.moneda ?? v.imperio.moneda)}</strong>
        </span>
      </div>
      <p class="ficha-ayuda">Menos vende, más compra. Los montos son estimados: dependen de lo que hagan los demás.</p>
      <ul class="lista-mercado">
        {BIENES_BASICOS.map((b) => (
          <FilaMercado key={b} v={v} b={b} />
        ))}
      </ul>
    </div>
  );
}

// ---------- Imperio ----------

export function PanelImperio({ v }: { v: Vista }) {
  const b = borrador.value;
  const p = prevision.value;
  const hayOrdenes = b.asignaciones.length + b.mercado.length + b.acciones.length > 0;
  const otros = v.miPrestigio.total - v.miPrestigio.ciudades;
  const conPres = v.ciudades.filter((c) => c.nivel >= 2);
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
      <Dato etiqueta="De dónde sale">
        {v.miPrestigio.total === 0
          ? `Todavía nada. Cada colonia que mejorás a ${nombreNivel(2)} suma ${v.reglas.prestigioPorNivel[2]}.`
          : `${conPres.length > 0 ? `${plural(conPres.length, 'ciudad mejorada', 'ciudades mejoradas')}: ${v.miPrestigio.ciudades}` : ''}${otros > 0 ? ` · otras fuentes: ${otros}` : ''}.`}
      </Dato>

      <h3 class="ficha-titulo">Tus ciudades</h3>
      <ul class="lista-simple">
        {v.ciudades.map((c) => (
          <li key={c.id}>
            <button type="button" class="fila-boton" aria-label={`${nombreCiudad(c)}: ${nombreNivel(c.nivel)}, ${plural(c.poblacion, 'poblador', 'pobladores')}`} onClick={() => abrir({ tipo: 'ciudad', ciudad: c.id, paso: 'resumen' })}>
              <span class="fila-nombre">{nombreCiudad(c)}</span>
              <span class="fila-detalle">
                {nombreNivel(c.nivel)} · {plural(c.poblacion, 'poblador', 'pobladores')}
              </span>
            </button>
          </li>
        ))}
      </ul>
      <BotonFundar />

      <h3 class="ficha-titulo">Órdenes de esta ronda</h3>
      {!hayOrdenes && <p class="ficha-ayuda">Todavía no cargaste nada. Los pobladores siguen como en la ronda anterior.</p>}
      <ul class="lista-simple">
        {b.asignaciones.map((a, i) => {
          const r = p?.rechazos[i] ?? null;
          return (
            <li key={`a${a.ciudad}`} class="fila-orden">
              <span>
                Cambiaste los pobladores de {nombreCiudad(v.ciudades.find((c) => c.id === a.ciudad) ?? { region: 0 })}
                {r && <span class="motivo">No se cumple: {r.motivo}</span>}
              </span>
              <button type="button" class="boton chico" aria-label={`Deshacer: pobladores de ${nombreCiudad(v.ciudades.find((c) => c.id === a.ciudad) ?? { region: 0 })}`} onClick={() => deshacerAsignacion(a.ciudad)}>
                Deshacer
              </button>
            </li>
          );
        })}
        {b.mercado.map((m) => {
          const i = indiceDeMercado(b, m.bien);
          const r = i !== null ? p?.rechazos[i] ?? null : null;
          return (
            <li key={`m${m.bien}`} class="fila-orden">
              <span>
                {m.cantidad > 0 ? 'Comprar' : 'Vender'} {Math.abs(m.cantidad)} de {nombreBien(m.bien).toLowerCase()}
                {r && <span class="motivo">No se cumple: {r.motivo}</span>}
              </span>
              <button type="button" class="boton chico" aria-label={`Deshacer: ${m.cantidad > 0 ? 'comprar' : 'vender'} ${Math.abs(m.cantidad)} de ${nombreBien(m.bien).toLowerCase()}`} onClick={() => deshacerMercado(m.bien)}>
                Deshacer
              </button>
            </li>
          );
        })}
        {b.acciones.map((a, i) => {
          const r = p?.rechazos[indiceDeAccion(b, i)] ?? null;
          return (
            <li key={`x${i}`} class="fila-orden">
              <span>
                {textoAccion(v, a)}
                {r && <span class="motivo">No se cumple: {r.motivo}</span>}
              </span>
              <button type="button" class="boton chico" aria-label={`Deshacer: ${textoAccion(v, a).charAt(0).toLowerCase()}${textoAccion(v, a).slice(1)}`} onClick={() => deshacerAccion(i)}>
                Deshacer
              </button>
            </li>
          );
        })}
      </ul>
      {hayOrdenes && (
        <button type="button" class="boton secundario ancho" onClick={deshacerTodoLoCargado}>
          Deshacer todo
        </button>
      )}
      <button type="button" class="boton secundario ancho" onClick={salirAlInicio}>
        Volver al inicio (la partida queda guardada)
      </button>
      <p class="semilla">{T.semilla(semillaPartida.value)}</p>
    </div>
  );
}

// ---------- Clima ----------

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
      <h3 class="ficha-titulo">Los climas posibles</h3>
      <ul class="lista-climas">
        {v.reglas.climas.map((c) => (
          <li key={c.id}>
            <Icono nombre={iconoClima(c.id)} tam={18} /> <strong>{c.nombre}.</strong> {efectoClima(v.reglas, c.id)}
          </li>
        ))}
      </ul>
    </div>
  );
}

// ---------- Rival (D32: moneda, prestigio, ciudades y edificios; no depósito ni tareas) ----------

export function PanelRival({ v, imperio }: { v: Vista; imperio: ImperioId }) {
  const r = v.rivales.find((x) => x.id === imperio);
  if (!r) return null;
  const ciudades = v.ciudadesRivales.filter((c) => c.imperio === imperio);
  const regiones = ciudades.reduce((s, c) => s + c.territorio.length, 0);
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
      <Dato etiqueta="Territorio">
        {plural(ciudades.length, 'ciudad', 'ciudades')} · {plural(regiones, 'región', 'regiones')}
      </Dato>
      <h3 class="ficha-titulo">Sus ciudades</h3>
      <ul class="lista-simple">
        {ciudades.map((c) => (
          <li key={c.id}>
            <button type="button" class="fila-boton" aria-label={`${nombreCiudad(c)}: ${nombreNivel(c.nivel)}, ${plural(c.poblacion, 'poblador', 'pobladores')}`} onClick={() => abrir({ tipo: 'ciudad', ciudad: c.id, paso: 'resumen' })}>
              <span class="fila-nombre">{nombreCiudad(c)}</span>
              <span class="fila-detalle">
                {nombreNivel(c.nivel)} · {plural(c.poblacion, 'poblador', 'pobladores')}
                {c.edificios.length > 0 ? ` · ${c.edificios.map((e) => NOMBRE_EDIFICIO[e]).join(', ')}` : ''}
              </span>
            </button>
          </li>
        ))}
      </ul>
      <p class="ficha-ayuda">No se ve su depósito ni en qué trabaja su gente: lo que le sobra y le falta se deduce de su territorio.</p>
    </div>
  );
}
