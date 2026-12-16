/** Piezas chicas que comparten las fichas. */
import type { ComponentChildren } from 'preact';
import { IDENTIDADES } from '../contrato.ts';
import { Icono } from '../iconos.tsx';

export function PuntosCalidad({ n }: { n: number }) {
  return (
    <span class="calidad" aria-label={`Calidad ${n} de 3`} role="img">
      {[1, 2, 3].map((k) => (
        <span key={k} class={k <= n ? 'pto lleno' : 'pto'} />
      ))}
    </span>
  );
}

/** Emblema de un imperio sobre su color (nunca solo color). */
export function Escudo({ imperio, tam = 28 }: { imperio: number; tam?: number }) {
  const id = IDENTIDADES[imperio]!;
  return (
    <span class="escudo" style={`width:${tam}px;height:${tam}px;background:${id.color};color:${id.tinta}`}>
      <Icono nombre={id.emblema} tam={Math.round(tam * 0.66)} />
    </span>
  );
}

export function Dato({ etiqueta, children }: { etiqueta: string; children: ComponentChildren }) {
  return (
    <div class="dato">
      <span class="dato-et">{etiqueta}</span>
      <span class="dato-val">{children}</span>
    </div>
  );
}

export function Alerta({ children }: { children: ComponentChildren }) {
  return (
    <p class="alerta" role="alert">
      <Icono nombre="alerta" tam={18} />
      <span>{children}</span>
    </p>
  );
}
