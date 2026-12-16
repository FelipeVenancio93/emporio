/** Medidor de fluidez sobre el mapa (?fps=1 o "Pruebas" en el inicio). */
import { medidorVisible } from '../almacen.ts';
import { camara } from './Mapa.tsx';
import { estadistica, probando, ultimaPrueba, ultimoGesto } from './fluidez.ts';
import type { Estadistica } from './fluidez.ts';

function linea(e: Estadistica | null): string {
  if (e === null) return '—';
  return `${Math.round(e.promedio)} cps · peor 1 %: ${Math.round(e.peor1)}`;
}

async function correrPrueba(): Promise<void> {
  const cam = camara.value;
  if (!cam || probando.value) return;
  probando.value = true;
  try {
    const tiempos = await cam.pruebaAutomatica(5000);
    ultimaPrueba.value = estadistica(tiempos);
  } finally {
    probando.value = false;
  }
}

export function Medidor() {
  if (!medidorVisible.value) return null;
  return (
    <div class="medidor" role="status">
      <div class="medidor-fila">
        <span class="medidor-et">Gesto</span>
        <span>{linea(ultimoGesto.value)}</span>
      </div>
      <div class="medidor-fila">
        <span class="medidor-et">Prueba</span>
        <span>{probando.value ? 'midiendo…' : linea(ultimaPrueba.value)}</span>
      </div>
      <div class="medidor-botones">
        <button type="button" class="medidor-boton" disabled={probando.value} onClick={() => void correrPrueba()}>
          Prueba de 5 s
        </button>
        <button type="button" class="medidor-boton" onClick={() => (medidorVisible.value = false)} aria-label="Cerrar medidor">
          ✕
        </button>
      </div>
    </div>
  );
}
