/**
 * PANEL INFERIOR: uno solo, sube desde abajo y deja ver una franja de mapa (contrato §4).
 * Se cierra con su botón, tocando el mar o arrastrando hacia abajo SU ENCABEZADO.
 * El contenido solo se desplaza; nunca arrastra el panel.
 */
import { useLayoutEffect, useRef } from 'preact/hooks';
import type { Vista } from '../../nucleo/index.ts';
import { cerrarPanel, panel, vista } from '../almacen.ts';
import type { Panel as TipoPanel } from '../contrato.ts';
import { altoPanel } from '../mapa/Mapa.tsx';
import { nombreBien, nombreCiudadPorId, nombreImperio, T } from '../textos.ts';
import { FichaCiudad } from './FichaCiudad.tsx';
import { FichaRegion } from './FichaRegion.tsx';
import { PanelClima, PanelImperio, PanelMercado, PanelRival } from './Minimos.tsx';

/** Distancia de arrastre (px) a partir de la cual soltar cierra el panel. */
const UMBRAL_CIERRE = 70;

function titulo(v: Vista, p: TipoPanel): string {
  switch (p.tipo) {
    case 'cerrado':
      return '';
    case 'region':
      return nombreBien(v.mapa.regiones[p.region]?.bien ?? 'grano');
    case 'ciudad':
      return nombreCiudadPorId(v, p.ciudad);
    case 'mercado':
      return T.seccionMercado;
    case 'imperio':
      return 'Tu imperio';
    case 'clima':
      return 'Clima y pronóstico';
    case 'rival':
      return nombreImperio(v, p.imperio);
  }
}

function Contenido({ v, p }: { v: Vista; p: TipoPanel }) {
  switch (p.tipo) {
    case 'cerrado':
      return null;
    case 'region':
      return <FichaRegion v={v} region={p.region} />;
    case 'ciudad':
      return <FichaCiudad v={v} ciudad={p.ciudad} paso={p.paso} />;
    case 'mercado':
      return <PanelMercado v={v} />;
    case 'imperio':
      return <PanelImperio v={v} />;
    case 'clima':
      return <PanelClima v={v} />;
    case 'rival':
      return <PanelRival v={v} imperio={p.imperio} />;
  }
}

export function PanelInferior() {
  const v = vista.value;
  const p = panel.value;
  const abierto = v !== null && p.tipo !== 'cerrado';
  const caja = useRef<HTMLDivElement>(null);
  const cuerpo = useRef<HTMLDivElement>(null);
  const arrastre = useRef<{ id: number; y0: number; dy: number } | null>(null);
  // Al cerrar, el contenido anterior se queda mientras el panel baja.
  const ultimo = useRef<TipoPanel>(p);
  if (abierto) ultimo.current = p;
  const mostrado = ultimo.current;
  // Las listas largas (mercado, imperio, construir…) usan más alto; las fichas del mapa, menos.
  const alto = ['mercado', 'imperio', 'clima', 'rival'].includes(mostrado.tipo) || (mostrado.tipo === 'ciudad' && mostrado.paso === 'construir');

  // Mide cuánto mapa tapa (para correr lo seleccionado a la franja visible).
  useLayoutEffect(() => {
    const el = caja.current;
    if (!el) return;
    const medir = (): void => {
      altoPanel.value = abierto ? el.offsetHeight : 0;
    };
    medir();
    const ro = new ResizeObserver(medir);
    ro.observe(el);
    return () => ro.disconnect();
  }, [abierto]);

  // Cada contenido nuevo empieza arriba.
  const clave = JSON.stringify(p);
  useLayoutEffect(() => {
    if (cuerpo.current) cuerpo.current.scrollTop = 0;
  }, [clave]);

  const bajar = (ev: PointerEvent): void => {
    if ((ev.target as HTMLElement).closest('button')) return;
    (ev.currentTarget as HTMLElement).setPointerCapture(ev.pointerId);
    arrastre.current = { id: ev.pointerId, y0: ev.clientY, dy: 0 };
    if (caja.current) caja.current.style.transition = 'none';
  };
  const mover = (ev: PointerEvent): void => {
    const a = arrastre.current;
    if (!a || a.id !== ev.pointerId || !caja.current) return;
    a.dy = Math.max(0, ev.clientY - a.y0);
    caja.current.style.transform = `translateY(${a.dy}px)`;
  };
  const soltar = (ev: PointerEvent): void => {
    const a = arrastre.current;
    if (!a || a.id !== ev.pointerId) return;
    arrastre.current = null;
    const el = caja.current;
    if (el) {
      el.style.transition = '';
      el.style.transform = '';
    }
    if (a.dy > UMBRAL_CIERRE) cerrarPanel();
  };

  return (
    <div ref={caja} class={`panel${abierto ? ' abierto' : ''}${alto ? ' alto' : ''}`} aria-hidden={!abierto} role="dialog" aria-label={abierto && v ? titulo(v, p) : undefined}>
      {v && mostrado.tipo !== 'cerrado' && (
        <>
          <div class="panel-cabeza" onPointerDown={bajar} onPointerMove={mover} onPointerUp={soltar} onPointerCancel={soltar}>
            <div class="manija" aria-hidden="true" />
            <h2 class="panel-titulo">{titulo(v, mostrado)}</h2>
            <button type="button" class="panel-cerrar" onClick={cerrarPanel} aria-label={T.cerrar}>
              <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
                <path d="M5 5l14 14M19 5 5 19" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" />
              </svg>
            </button>
          </div>
          <div class="panel-cuerpo" ref={cuerpo}>
            <Contenido v={v} p={mostrado} />
          </div>
        </>
      )}
    </div>
  );
}
