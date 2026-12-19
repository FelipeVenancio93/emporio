/** PANTALLA DE INICIO: nueva partida (corta o completa), continuar y pruebas. */
import { useMemo, useState } from 'preact/hooks';
import { MAPA, REGLAS } from '../../datos/reglas.ts';
import { vistaDeSesion } from '../../sesion/sesion.ts';
import { continuarPartida, guia, medidorVisible, nuevaPartida, regionesPrueba, tarjetas } from '../almacen.ts';
import { RONDAS_PARTIDA_CORTA, TAMANOS_MAPA_PRUEBA } from '../contrato.ts';
import { cargar } from '../guardado.ts';
import { Icono } from '../iconos.tsx';
import { T } from '../textos.ts';

export function Inicio({ semillaUrl }: { semillaUrl: number | null }) {
  const guardada = useMemo(() => {
    const g = cargar();
    if (g === null) return null;
    const v = vistaDeSesion(g.sesion);
    return { ronda: v.ronda, max: v.reglas.rondasMax, terminada: v.terminado };
  }, []);
  const guiaPendiente = guia.value.estado !== 'completada' && guia.value.estado !== 'salteada';
  const [pruebas, setPruebas] = useState(regionesPrueba.value !== null || medidorVisible.value);
  const nueva = (corta: boolean): void => nuevaPartida(semillaUrl === null ? { corta } : { corta, semilla: semillaUrl });

  return (
    <main class="inicio">
      <div class="inicio-marca">
        <div class="inicio-emblemas" aria-hidden="true">
          <Icono nombre="sol" tam={26} />
          <Icono nombre="ancla" tam={26} />
          <Icono nombre="olivo" tam={26} />
          <Icono nombre="lira" tam={26} />
        </div>
        <h1 class="inicio-titulo">{T.titulo}</h1>
        <p class="inicio-bajada">{T.bajada}</p>
      </div>

      <div class="inicio-botones">
        {guardada && (
          <button type="button" class="boton principal ancho alto" onClick={() => continuarPartida()}>
            <span>{T.continuar}</span>
            <span class="boton-detalle">{guardada.terminada ? 'Partida terminada' : T.continuarDetalle(guardada.ronda, guardada.max)}</span>
          </button>
        )}
        {/* Mientras la guía no se completó ni se salteó, la partida guiada va primero. */}
        {guiaPendiente && (
          <button type="button" class={guardada ? 'boton secundario ancho alto' : 'boton principal ancho alto'} onClick={() => (tarjetas.value = 'antesDeGuia')}>
            <span>Primera partida (guiada)</span>
            <span class="boton-detalle">Primero las reglas en seis tarjetas</span>
          </button>
        )}
        <p class="inicio-etiqueta">{T.nuevaPartida}</p>
        <button type="button" class={guardada || guiaPendiente ? 'boton secundario ancho alto' : 'boton principal ancho alto'} onClick={() => nueva(true)}>
          {T.partidaCorta(RONDAS_PARTIDA_CORTA)}
        </button>
        <button type="button" class="boton secundario ancho alto" onClick={() => nueva(false)}>
          {T.partidaCompleta(REGLAS.rondasMax)}
        </button>
        <button type="button" class="boton secundario ancho" onClick={() => (tarjetas.value = 'ayuda')}>
          Cómo se juega
        </button>
        {semillaUrl !== null && <p class="semilla">{T.semilla(semillaUrl)} (fijada en la dirección)</p>}
      </div>

      <div class="inicio-pruebas">
        <button type="button" class="boton texto" aria-expanded={pruebas} onClick={() => setPruebas(!pruebas)}>
          {T.pruebas} {pruebas ? '▴' : '▾'}
        </button>
        {pruebas && (
          <div class="pruebas-caja">
            <p class="inicio-etiqueta">{T.tamanoMapa}</p>
            <div class="segmentos" role="radiogroup" aria-label={T.tamanoMapa}>
              {TAMANOS_MAPA_PRUEBA.map((n) => {
                const activo = (regionesPrueba.value ?? MAPA.regionesObjetivo) === n;
                return (
                  <button key={n} type="button" role="radio" aria-checked={activo} class={activo ? 'segmento activo' : 'segmento'} onClick={() => (regionesPrueba.value = n)}>
                    {n}
                  </button>
                );
              })}
            </div>
            <label class="casilla">
              <input type="checkbox" checked={medidorVisible.value} onChange={(e) => (medidorVisible.value = (e.currentTarget as HTMLInputElement).checked)} />
              <span>{T.medidor}</span>
            </label>
            <p class="ficha-ayuda claro">El tamaño vale para la próxima partida nueva.</p>
          </div>
        )}
      </div>
    </main>
  );
}
