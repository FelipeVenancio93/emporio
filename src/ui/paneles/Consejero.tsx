/**
 * CONSEJERO de la partida guiada: una tarea por vez, con voz neutra (sin nombre ni cara:
 * eso es del Hito 6). Va en su propia fila, encima del depósito: no tapa el mapa, ni el panel,
 * ni el botón Terminar ronda. Sugiere, no traba.
 */
import { useEffect } from 'preact/hooks';
import { confirmandoSaltear, entendidoGuia, guiaActiva, pasoGuia, saltearGuia } from '../almacen.ts';

export function Consejero({ enHoja = false }: { enHoja?: boolean }) {
  const p = pasoGuia.value;
  const objetivo = p?.objetivo ?? null;

  // Lo que hay que tocar, a la vista (si está más abajo en un panel con desplazamiento).
  useEffect(() => {
    if (objetivo === null) return;
    const id = requestAnimationFrame(() => document.querySelector('.guia-objetivo')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }));
    return () => cancelAnimationFrame(id);
  }, [objetivo, p?.id]);

  if (!guiaActiva.value || p === null) return null;

  if (confirmandoSaltear.value) {
    return (
      <section class="consejero" aria-label="Guía">
        <p class="consejero-texto">¿Saltear la guía? Vas a jugar esta partida sin indicaciones. Las reglas siguen en el botón "?".</p>
        <div class="consejero-botones">
          <button type="button" class="boton secundario" onClick={() => (confirmandoSaltear.value = false)}>
            Seguir con la guía
          </button>
          <button type="button" class="boton principal" onClick={saltearGuia}>
            Saltear
          </button>
        </div>
      </section>
    );
  }

  return (
    <section class={enHoja ? 'consejero en-hoja' : 'consejero'} aria-label="Guía" aria-live="polite">
      {/* "Saltear guía" arriba a la derecha, con el texto alrededor: la tarjeta ocupa menos alto. */}
      <button type="button" class="boton texto consejero-saltear" onClick={() => (confirmandoSaltear.value = true)}>
        Saltear guía
      </button>
      <p class="consejero-texto">{p.texto}</p>
      {p.falta && <p class="consejero-falta">{p.falta}</p>}
      {p.lectura && (
        <div class="consejero-botones">
          <button type="button" class="boton principal" onClick={entendidoGuia}>
            Entendido
          </button>
        </div>
      )}
    </section>
  );
}
