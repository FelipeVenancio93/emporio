/**
 * EL MAPA: un SVG armado una vez por partida, dentro de un lienzo que mueve la Cámara.
 * El SVG no recibe eventos (pointer-events: none): los toques se resuelven en toque.ts.
 */
import { computed, signal, untracked, useSignalEffect } from '@preact/signals';
import { useEffect, useRef } from 'preact/hooks';
import { dibujoDelMapa } from '../../mapa/dibujo.ts';
import type { DibujoMapa } from '../../mapa/dibujo.ts';
import type { Mapa } from '../../nucleo/index.ts';
import { ciudadAsignando, ciudadEnRegion, idPartida, seleccion, tocarMapa, vista } from '../almacen.ts';
import { Camara } from './camara.ts';
import { CapaAsignar, CapaBienes, CapaCierre, CapaCiudades, CapaFija, CapaFundar, CapaPobladores, CapaSeleccion, CapaTerritorios } from './capas.tsx';
import { indiceToque, RADIO_CIUDAD_PX, regionTocada } from './toque.ts';
import type { IndiceToque } from './toque.ts';

export interface DatosMapa {
  dibujo: DibujoMapa;
  mapa: Mapa;
  indice: IndiceToque;
}

/** El dibujo se calcula solo cuando cambia la partida (no en cada ronda). */
export const datosMapa = computed<DatosMapa | null>(() => {
  idPartida.value;
  const v = untracked(() => vista.value);
  if (v === null) return null;
  const dibujo = dibujoDelMapa(v.mapa);
  return { dibujo, mapa: v.mapa, indice: indiceToque(dibujo) };
});

/** Píxeles que tapa el panel abierto (los pone el panel al medirse). */
export const altoPanel = signal(0);

/** La cámara activa, para el medidor de fluidez. */
export const camara = signal<Camara | null>(null);

export function MapaJuego() {
  const datos = datosMapa.value;
  const cont = useRef<HTMLDivElement>(null);
  const lienzo = useRef<HTMLDivElement>(null);
  const svg = useRef<SVGSVGElement>(null);
  const raiz = useRef<SVGGElement>(null);

  useEffect(() => {
    if (!datos || !cont.current || !lienzo.current || !svg.current || !raiz.current) return;
    const cam = new Camara(cont.current, lienzo.current, svg.current, raiz.current, datos.mapa, (_pantalla, p, escala) => {
      const region = regionTocada(datos.indice, p, escala);
      if (region === null) {
        tocarMapa({ tipo: 'mar' });
        return;
      }
      const v = vista.value;
      const a = datos.dibujo.anclas[region]!;
      const enCiudad = v !== null && ciudadEnRegion(v, region) !== null && Math.hypot(a.x - p.x, a.y - p.y) * escala <= RADIO_CIUDAD_PX;
      tocarMapa({ tipo: 'region', region, enCiudad });
    });
    camara.value = cam;
    return () => {
      cam.destruir();
      if (camara.peek() === cam) camara.value = null;
    };
  }, [datos]);

  // Con el panel abierto, lo seleccionado se corre a la franja de mapa que queda visible.
  useSignalEffect(() => {
    const cam = camara.value;
    const d = datosMapa.value;
    const sel = seleccion.value;
    const alto = altoPanel.value;
    const asignando = ciudadAsignando.value;
    if (!cam || !d || !cont.current) return;
    const total = cont.current.clientHeight;
    cam.fijarAltoVisible(total - alto);
    if (sel.tipo === 'nada' || alto === 0) return;
    const v = untracked(() => vista.value);
    if (!v) return;
    let region: number | undefined;
    let acercar = 0;
    if (sel.tipo === 'region') region = sel.region;
    else {
      const c = v.ciudades.find((x) => x.id === sel.ciudad) ?? v.ciudadesRivales.find((x) => x.id === sel.ciudad);
      region = c?.region;
      // Al poner pobladores, que el territorio entero se vea grande en la franja.
      if (c && asignando === c.id) {
        let x0 = Infinity;
        let y0 = Infinity;
        let x1 = -Infinity;
        let y1 = -Infinity;
        for (const r of c.territorio) {
          for (const p of d.dibujo.regiones[r]!) {
            x0 = Math.min(x0, p.x);
            y0 = Math.min(y0, p.y);
            x1 = Math.max(x1, p.x);
            y1 = Math.max(y1, p.y);
          }
        }
        acercar = Math.min((cont.current.clientWidth * 0.85) / (x1 - x0), ((total - alto) * 0.8) / (y1 - y0));
        const centro = { x: (x0 + x1) / 2, y: (y0 + y1) / 2 };
        cam.enfocar(centro, acercar);
        return;
      }
    }
    if (region === undefined) return;
    const a = d.dibujo.anclas[region];
    if (a) cam.enfocar(a, acercar);
  });

  if (!datos) return <div class="mapa" />;
  return (
    <div class="mapa" ref={cont}>
      <div class="mapa-lienzo" ref={lienzo}>
        <svg ref={svg} class="mapa-svg" width="100%" height="100%" aria-label="Mapa" role="img">
          <g ref={raiz}>
            <CapaFija dibujo={datos.dibujo} mapa={datos.mapa} />
            <CapaTerritorios dibujo={datos.dibujo} />
            <CapaFundar dibujo={datos.dibujo} />
            <CapaSeleccion dibujo={datos.dibujo} />
            <CapaBienes dibujo={datos.dibujo} mapa={datos.mapa} />
            <CapaAsignar dibujo={datos.dibujo} />
            <CapaPobladores dibujo={datos.dibujo} />
            <CapaCiudades dibujo={datos.dibujo} />
            <CapaCierre dibujo={datos.dibujo} />
          </g>
        </svg>
      </div>
    </div>
  );
}
