/**
 * TARJETA DE RESUMEN DE RONDA. Las secciones las arma resumen.ts (puro y probado); acá solo
 * se dibujan. Entra en una pantalla en una ronda normal; si hay mucho, el cuerpo se desplaza.
 */
import { estimado, seguir, sesion, vista } from '../almacen.ts';
import { Icono, iconoClima } from '../iconos.tsx';
import { armarResumen } from '../resumen.ts';
import { Consejero } from '../paneles/Consejero.tsx';
import { guiaClase } from '../paneles/comunes.tsx';
import { efectoClima, nombreClima, T, textoRonda } from '../textos.ts';

export function Resumen() {
  const s = sesion.value;
  const v = vista.value;
  const ultima = s?.ultimaRonda ?? null;
  if (!v || !ultima) return null;
  const secciones = armarResumen(v, ultima, estimado.value);
  return (
    <div class="capa-modal">
      <div class="hoja resumen" role="dialog" aria-modal="true" aria-labelledby="titulo-resumen">
        <h2 id="titulo-resumen" class="hoja-titulo">
          {textoRonda(ultima.ronda, v.reglas.rondasMax)}: así salió
        </h2>
        <Consejero enHoja />
        <div class="resumen-cuerpo">
          {secciones.map((sec) => (
            <section key={sec.titulo} class="resumen-seccion">
              <h3 class="resumen-titulo">{sec.titulo}</h3>
              <ul class="resumen-lista">
                {sec.lineas.map((l, i) => (
                  <li key={i} class={`resumen-linea ${l.tono}`}>
                    {l.tono === 'mala' && <Icono nombre="alerta" tam={16} />}
                    {l.texto}
                  </li>
                ))}
              </ul>
            </section>
          ))}
          {!v.terminado && (
            <div class="resumen-viene">
              <Icono nombre={iconoClima(v.climaActual)} tam={24} />
              <p>
                Ahora viene <strong>{nombreClima(v.reglas, v.climaActual)}</strong>. {efectoClima(v.reglas, v.climaActual)}
              </p>
            </div>
          )}
        </div>
        <div class="hoja-botones">
          <button type="button" class={`boton principal ancho${guiaClase('seguir')}`} data-guia="seguir" onClick={seguir}>
            {v.terminado ? 'Ver el final' : T.seguir}
          </button>
        </div>
      </div>
    </div>
  );
}
