/**
 * TARJETA DE RESUMEN DE RONDA (fase A: simple). Lista los eventos en palabras y "Seguir".
 * La versión cuidada (agrupada, con precios reales y lo que salió mal destacado) es de la fase B.
 */
import type { Evento, Vista } from '../../nucleo/index.ts';
import { seguir, sesion, vista } from '../almacen.ts';
import { Icono, iconoClima } from '../iconos.tsx';
import { efectoClima, nombreClima, nombreImperio, T, textoEvento, textoRonda } from '../textos.ts';

/** Orden de lectura: lo propio primero, lo que salió mal al final, lo de los rivales aparte. */
const ORDEN: Evento['tipo'][] = [
  'produccion',
  'consumo',
  'mercado',
  'obraIniciada',
  'obraTerminada',
  'fundacion',
  'crecimiento',
  'hambre',
  'desperdicio',
  'rechazo',
  'fin',
];

const MALOS = new Set<Evento['tipo']>(['hambre', 'desperdicio', 'rechazo']);

function prestigios(v: Vista): number[] {
  const p: number[] = [];
  p[v.yo] = v.miPrestigio.total;
  for (const r of v.rivales) p[r.id] = r.prestigio;
  return p;
}

export function Resumen() {
  const s = sesion.value;
  const v = vista.value;
  const ultima = s?.ultimaRonda ?? null;
  if (!v || !ultima) return null;
  const propios = ultima.eventos.filter((e) => !('imperio' in e) || e.imperio === v.yo);
  const rivales = ultima.eventos.filter((e) => 'imperio' in e && e.imperio !== v.yo);
  const ordenar = (lista: Evento[]): Evento[] =>
    lista.filter((e) => ORDEN.includes(e.tipo)).sort((a, b) => ORDEN.indexOf(a.tipo) - ORDEN.indexOf(b.tipo));
  const ahora = prestigios(v);
  const cambios = ahora.flatMap((p, i) => {
    const antes = ultima.antes.prestigio[i] ?? 0;
    return p !== antes ? [`${nombreImperio(v, i)}: prestigio ${antes} → ${p}`] : [];
  });
  const clima = ultima.eventos.find((e) => e.tipo === 'clima');

  return (
    <div class="capa-modal">
      <div class="hoja resumen" role="dialog" aria-modal="true" aria-labelledby="titulo-resumen">
        <h2 id="titulo-resumen" class="hoja-titulo">
          {textoRonda(ultima.ronda, v.reglas.rondasMax)}: así salió
        </h2>
        <div class="resumen-cuerpo">
          {clima && clima.tipo === 'clima' && <p class="resumen-linea suave">Clima: {nombreClima(v.reglas, clima.clima)}.</p>}
          <ul class="resumen-lista">
            {ordenar(propios).map((e, i) => {
              const t = textoEvento(v, e);
              return t ? (
                <li key={i} class={MALOS.has(e.tipo) ? 'resumen-linea mala' : 'resumen-linea'}>
                  {MALOS.has(e.tipo) && <Icono nombre="alerta" tam={16} />}
                  {t}
                </li>
              ) : null;
            })}
          </ul>
          {(rivales.length > 0 || cambios.length > 0) && <h3 class="ficha-titulo">Los demás</h3>}
          <ul class="resumen-lista">
            {ordenar(rivales).map((e, i) => {
              const t = textoEvento(v, e);
              return t ? (
                <li key={i} class="resumen-linea">
                  {t}
                </li>
              ) : null;
            })}
            {cambios.map((c) => (
              <li key={c} class="resumen-linea">
                {c}
              </li>
            ))}
          </ul>
          {!v.terminado && (
            <div class="resumen-viene">
              <Icono nombre={iconoClima(v.climaActual)} tam={24} />
              <p>
                Esta ronda: <strong>{nombreClima(v.reglas, v.climaActual)}</strong>. {efectoClima(v.reglas, v.climaActual)}
              </p>
            </div>
          )}
        </div>
        <div class="hoja-botones">
          <button type="button" class="boton principal ancho" onClick={seguir}>
            {T.seguir}
          </button>
        </div>
      </div>
    </div>
  );
}
