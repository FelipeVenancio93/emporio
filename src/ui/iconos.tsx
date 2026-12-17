/**
 * ÍCONOS DE SILUETA (provisorios hasta el Hito 6).
 *
 * Se definen UNA vez como <symbol> en un SVG oculto (<SimbolosIconos/>) y se usan con <use>,
 * tanto en la interfaz HTML como dentro del mapa. Todos en una grilla de 24 × 24, con
 * `currentColor`: el color lo pone quien los usa.
 */
import type { JSX } from 'preact';
import type { Emblema } from './contrato.ts';
import type { BienBasico } from '../nucleo/index.ts';

export type NombreIcono =
  | BienBasico
  | 'moneda'
  | 'poblador'
  | Emblema
  | 'clima_calma'
  | 'clima_buena_cosecha'
  | 'clima_sequia'
  | 'clima_lluvias'
  | 'clima_plaga'
  | 'clima_veta_rica'
  | 'clima_derrumbe'
  | 'clima_desconocido'
  | 'alerta'
  | 'obra'
  | 'flecha';

const S = { fill: 'none', stroke: 'currentColor', 'stroke-width': 2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' } as const;

const SIMBOLOS: Record<NombreIcono, JSX.Element> = {
  // Espiga: tallo y granos alternados.
  grano: (
    <g fill="currentColor">
      <rect x="11.2" y="8" width="1.6" height="15" rx="0.8" />
      <ellipse cx="12" cy="4.2" rx="1.8" ry="3" />
      <ellipse cx="8.6" cy="8.6" rx="1.7" ry="3" transform="rotate(-35 8.6 8.6)" />
      <ellipse cx="15.4" cy="8.6" rx="1.7" ry="3" transform="rotate(35 15.4 8.6)" />
      <ellipse cx="8.6" cy="13.4" rx="1.7" ry="3" transform="rotate(-35 8.6 13.4)" />
      <ellipse cx="15.4" cy="13.4" rx="1.7" ry="3" transform="rotate(35 15.4 13.4)" />
    </g>
  ),
  // Árbol: copa en dos pisos y tronco.
  madera: (
    <g fill="currentColor">
      <path d="M12 1.5 18.5 10H15.5L20.5 17H3.5L8.5 10H5.5Z" />
      <rect x="10.4" y="16" width="3.2" height="6.5" rx="0.6" />
    </g>
  ),
  // Bloques de piedra apilados.
  piedra: (
    <g fill="currentColor">
      <rect x="2" y="15" width="9.4" height="6.5" rx="1" />
      <rect x="12.6" y="15" width="9.4" height="6.5" rx="1" />
      <rect x="7.3" y="7.4" width="9.4" height="6.5" rx="1" />
      <rect x="9.6" y="1.5" width="4.8" height="4.8" rx="1" />
    </g>
  ),
  // Lingote de cobre en "piel de buey": cuatro puntas salientes y lados hundidos.
  cobre: (
    <path
      fill="currentColor"
      d="M1.5 3.5Q12 8.5 22.5 3.5Q18.5 12 22.5 20.5Q12 15.5 1.5 20.5Q5.5 12 1.5 3.5Z"
    />
  ),
  // Flor de lino: cinco pétalos y tallo.
  lino: (
    <g fill="currentColor">
      <circle cx="12" cy="4.6" r="3" />
      <circle cx="17.4" cy="8.5" r="3" />
      <circle cx="15.4" cy="14.6" r="3" />
      <circle cx="8.6" cy="14.6" r="3" />
      <circle cx="6.6" cy="8.5" r="3" />
      <circle cx="12" cy="10" r="2.2" />
      <rect x="11.2" y="16" width="1.6" height="7" rx="0.8" />
    </g>
  ),
  // Moneda: disco con borde y una marca.
  moneda: (
    <g>
      <circle cx="12" cy="12" r="10" fill="currentColor" />
      <circle cx="12" cy="12" r="6.6" fill="none" stroke="var(--icono-fondo, #17110C)" stroke-width="1.6" opacity="0.55" />
      <path d="M12 8.5v7M9.2 12h5.6" stroke="var(--icono-fondo, #17110C)" stroke-width="1.8" stroke-linecap="round" opacity="0.55" />
    </g>
  ),
  // Poblador: cabeza y hombros (figura de vaso).
  poblador: (
    <g fill="currentColor">
      <circle cx="12" cy="6.2" r="4.2" />
      <path d="M3.5 22.5C3.5 15.5 7 11.8 12 11.8S20.5 15.5 20.5 22.5Z" />
    </g>
  ),
  // ----- Emblemas -----
  sol: (
    <g fill="currentColor">
      <circle cx="12" cy="12" r="5" />
      <g {...S} stroke-width="2.2">
        <path d="M12 1.8v3M12 19.2v3M1.8 12h3M19.2 12h3M4.8 4.8l2.1 2.1M17.1 17.1l2.1 2.1M4.8 19.2l2.1-2.1M17.1 6.9l2.1-2.1" />
      </g>
    </g>
  ),
  ancla: (
    <g {...S} stroke-width="2.3">
      <circle cx="12" cy="4.6" r="2.4" />
      <path d="M12 7v15M7.5 11h9M3.5 14.5c0 4 4 7.5 8.5 7.5s8.5-3.5 8.5-7.5" />
      <path d="M1.8 16.5 3.5 14.2 5.6 16" />
      <path d="M22.2 16.5 20.5 14.2 18.4 16" />
    </g>
  ),
  olivo: (
    <g fill="currentColor">
      <path d="M3 21.5C8 16 13 10 21 3" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" />
      <ellipse cx="7.2" cy="13.2" rx="1.7" ry="4" transform="rotate(-20 7.2 13.2)" />
      <ellipse cx="11.6" cy="16.4" rx="1.7" ry="4" transform="rotate(70 11.6 16.4)" />
      <ellipse cx="11.6" cy="7.8" rx="1.7" ry="4" transform="rotate(-25 11.6 7.8)" />
      <ellipse cx="16" cy="11" rx="1.7" ry="4" transform="rotate(65 16 11)" />
      <ellipse cx="17.2" cy="3.6" rx="1.6" ry="3.6" transform="rotate(-50 17.2 3.6)" />
      <circle cx="5.3" cy="19.2" r="1.7" />
    </g>
  ),
  lira: (
    <g {...S} stroke-width="2">
      <path d="M6.5 21.5h11" stroke-width="2.6" />
      <path d="M7.5 21C4 16 4 9 6.5 5.5 7.4 4.2 6.7 2.6 5 2.2M16.5 21C20 16 20 9 17.5 5.5 16.6 4.2 17.3 2.6 19 2.2" />
      <path d="M5.6 8h12.8" stroke-width="2.4" />
      <path d="M10 8v13M12 8v13M14 8v13" stroke-width="1.3" />
    </g>
  ),
  // ----- Clima -----
  clima_calma: (
    <g {...S}>
      <path d="M2 10c2.5-2 4.5-2 7 0s4.5 2 7 0 4.5-2 6 0" />
      <path d="M2 16c2.5-2 4.5-2 7 0s4.5 2 7 0 4.5-2 6 0" />
    </g>
  ),
  clima_buena_cosecha: (
    <g fill="currentColor">
      <rect x="11.2" y="9" width="1.6" height="14" rx="0.8" />
      <ellipse cx="12" cy="6.2" rx="1.8" ry="3" />
      <ellipse cx="8.6" cy="11" rx="1.7" ry="3" transform="rotate(-35 8.6 11)" />
      <ellipse cx="15.4" cy="11" rx="1.7" ry="3" transform="rotate(35 15.4 11)" />
      <path d="M19 1.5v6M16 4.5h6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" />
    </g>
  ),
  clima_sequia: (
    <g>
      <circle cx="12" cy="8.5" r="4.2" fill="currentColor" />
      <path d="M12 1v1.5M5 8.5H3.5M20.5 8.5H19M6.8 3.3l1 1M17.2 3.3l-1 1" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" />
      <path d="M2 18h20M8 18l2 2.5-1.5 2M15 18l-1.5 2 2 2.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />
    </g>
  ),
  clima_lluvias: (
    <g>
      <path fill="currentColor" d="M6.5 14.5a4.5 4.5 0 0 1-.4-9 6 6 0 0 1 11.3 1.4A3.8 3.8 0 0 1 17.5 14.5Z" />
      <path d="M8 17.5 7 21M12.5 17.5l-1 3.5M17 17.5l-1 3.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" />
    </g>
  ),
  clima_plaga: (
    <g>
      <ellipse cx="13" cy="12" rx="7.5" ry="3.6" fill="currentColor" />
      <circle cx="5" cy="10.6" r="2.6" fill="currentColor" />
      <path d="M10 14.5 7 20M14 15l-1.5 5.5M17 14.5l3 5M4 8.5 2 4.5M6 8.2l.5-4.2" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" />
    </g>
  ),
  clima_veta_rica: (
    <g>
      <path fill="currentColor" d="M12 22 3 10l3.5-6h11l3.5 6Z" />
      <path d="M3 10h18M9 4l-2 6 5 12 5-12-2-6" fill="none" stroke="var(--icono-fondo, #17110C)" stroke-width="1.2" opacity="0.5" />
    </g>
  ),
  clima_derrumbe: (
    <g fill="currentColor">
      <path d="M2 22 9 9l4 6 3-4 6 11Z" />
      <circle cx="17" cy="4.5" r="2.4" />
      <circle cx="21" cy="8.5" r="1.6" />
    </g>
  ),
  clima_desconocido: (
    <g {...S}>
      <circle cx="12" cy="12" r="9.5" />
      <path d="M9.2 9.4a2.9 2.9 0 1 1 3.9 2.7c-.7.3-1.1.9-1.1 1.7v.8" />
      <circle cx="12" cy="17.6" r="0.6" fill="currentColor" />
    </g>
  ),
  alerta: (
    <g>
      <path fill="currentColor" d="M12 2 23 21.5H1Z" />
      <path d="M12 9v6" stroke="var(--icono-fondo, #F2E3BE)" stroke-width="2.4" stroke-linecap="round" />
      <circle cx="12" cy="18.2" r="1.4" fill="var(--icono-fondo, #F2E3BE)" />
    </g>
  ),
  obra: (
    <g {...S} stroke-width="2.2">
      <path d="M3 21h18M6 21V9h12v12M6 9l6-6 6 6M10 21v-6h4v6" />
    </g>
  ),
  flecha: (
    <g {...S} stroke-width="2.4">
      <path d="M4 12h15M13 6l6 6-6 6" />
    </g>
  ),
};

/** Ícono de un clima por su id (los desconocidos, con signo de pregunta). */
export function iconoClima(id: string | null): NombreIcono {
  const n = `clima_${id ?? 'desconocido'}`;
  return (n in SIMBOLOS ? n : 'clima_desconocido') as NombreIcono;
}

/** El sprite: se monta una sola vez en la raíz de la aplicación. */
export function SimbolosIconos() {
  return (
    <svg width="0" height="0" style="position:absolute" aria-hidden="true" focusable="false">
      <defs>
        {(Object.keys(SIMBOLOS) as NombreIcono[]).map((n) => (
          <symbol id={`i-${n}`} viewBox="0 0 24 24" key={n}>
            {SIMBOLOS[n]}
          </symbol>
        ))}
      </defs>
    </svg>
  );
}

interface PropsIcono {
  nombre: NombreIcono;
  /** Tamaño en px (por defecto 20). */
  tam?: number;
  clase?: string;
  /** Texto para lectores de pantalla; sin él, el ícono es decorativo. */
  titulo?: string;
  color?: string;
}

/** Ícono para la interfaz HTML. */
export function Icono({ nombre, tam = 20, clase, titulo, color }: PropsIcono) {
  return (
    <svg
      class={clase ? `icono ${clase}` : 'icono'}
      width={tam}
      height={tam}
      viewBox="0 0 24 24"
      role={titulo ? 'img' : undefined}
      aria-label={titulo}
      aria-hidden={titulo ? undefined : 'true'}
      style={color ? `color:${color}` : undefined}
    >
      <use href={`#i-${nombre}`} />
    </svg>
  );
}

/** Luminancia relativa de un color #RRGGBB (WCAG). */
export function luminancia(hex: string): number {
  const v = (i: number): number => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * v(1) + 0.7152 * v(3) + 0.0722 * v(5);
}

/** Tinta legible sobre un fondo: oscura sobre claro, clara sobre oscuro (la de mejor contraste). */
export function tintaSobre(fondo: string, oscura = '#17110C', clara = '#FBF7EC'): string {
  const l = luminancia(fondo);
  const contraste = (a: number, b: number): number => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
  return contraste(l, luminancia(oscura)) >= contraste(l, luminancia(clara)) ? oscura : clara;
}
