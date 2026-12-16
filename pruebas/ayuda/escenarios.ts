/** Escenarios armados a mano sobre los mapas chicos. */
import { REGLAS } from '../../src/datos/reglas.ts';
import { crearPartida } from '../../src/nucleo/index.ts';
import type { ClimaId, Estado } from '../../src/nucleo/tipos.ts';
import { mapaDoce, mapaDos, mapaUno } from './mapas.ts';
import { editable } from './util.ts';

/** Fija el clima de todas las rondas (para que la produccion sea predecible). */
export function fijarClima(e: Estado, clima: ClimaId = 'calma'): Estado {
  e.clima = {
    secuencia: e.clima.secuencia.map(() => clima),
    pronostico1: e.clima.pronostico1.map(() => clima),
    pronostico2: e.clima.pronostico2.map(() => clima),
  };
  return e;
}

/**
 * Partida de 2 imperios en mapaDos, editable, con clima en calma.
 * Capital 0 en region 0 (grano q2), territorio [0, 1, 5]; capital 1 en region 4, territorio [4, 3, 9].
 */
export function partidaDos(semilla = 1): Estado {
  return fijarClima(editable(crearPartida({ semilla, mapa: mapaDos(), reglas: REGLAS })));
}

export function partidaDoce(semilla = 1): Estado {
  return crearPartida({ semilla, mapa: mapaDoce(), reglas: REGLAS });
}

export function partidaUno(semilla = 1): Estado {
  return fijarClima(editable(crearPartida({ semilla, mapa: mapaUno(), reglas: REGLAS })));
}
