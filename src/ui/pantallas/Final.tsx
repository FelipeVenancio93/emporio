/** PANTALLA FINAL: posiciones, quién ganó y por qué, la semilla y "Nueva partida". */
import { nuevaPartida, salirAlInicio, semillaPartida, vista } from '../almacen.ts';
import { IDENTIDADES, RONDAS_PARTIDA_CORTA } from '../contrato.ts';
import { Icono } from '../iconos.tsx';
import { nombreImperio, numero, T } from '../textos.ts';
import { porQueGano } from '../resumen.ts';
import { Escudo } from '../paneles/comunes.tsx';

export function Final() {
  const v = vista.value;
  if (!v) return null;
  const filas = [
    { id: v.yo, prestigio: v.miPrestigio.total, moneda: v.imperio.moneda },
    ...v.rivales.map((r) => ({ id: r.id, prestigio: r.prestigio, moneda: r.moneda })),
  ];
  // El ganador lo decide el núcleo; el resto se lista por prestigio y moneda.
  filas.sort((a, b) => Number(b.id === v.ganador) - Number(a.id === v.ganador) || b.prestigio - a.prestigio || b.moneda - a.moneda || a.id - b.id);
  const gane = v.ganador === v.yo;
  return (
    <main class="final">
      <h1 class="final-titulo">{gane ? '¡Ganaste!' : 'Terminó la partida'}</h1>
      <p class="final-bajada">
        {gane ? 'Tu imperio es el de más prestigio del Mediterráneo.' : `Ganó ${v.ganador === null ? 'nadie' : IDENTIDADES[v.ganador]!.nombre}.`}
      </p>
      <p class="final-porque">{porQueGano(v, filas)}</p>
      <ol class="posiciones">
        {filas.map((f, i) => (
          <li key={f.id} class={f.id === v.yo ? 'posicion yo' : 'posicion'}>
            <span class="pos-numero">{i + 1}</span>
            <Escudo imperio={f.id} tam={32} />
            <span class="pos-nombre">{f.id === v.yo ? `Vos · ${IDENTIDADES[f.id]!.nombre}` : nombreImperio(v, f.id)}</span>
            <span class="pos-datos">
              <span>{f.prestigio} de prestigio</span>
              <span class="pos-moneda">
                <Icono nombre="moneda" tam={14} /> {numero(f.moneda)}
              </span>
            </span>
          </li>
        ))}
      </ol>
      <div class="final-botones">
        <button type="button" class="boton principal ancho alto" onClick={() => nuevaPartida({ corta: v.reglas.rondasMax === RONDAS_PARTIDA_CORTA })}>
          {T.nuevaPartida}
        </button>
        <button type="button" class="boton secundario ancho alto" onClick={salirAlInicio}>
          {T.volverInicio}
        </button>
      </div>
      <p class="semilla claro">{T.semilla(semillaPartida.value)}</p>
    </main>
  );
}
