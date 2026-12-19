/** Piezas chicas que comparten las fichas. */
import { objetivoGuia } from '../almacen.ts';
import type { Objetivo } from '../guia.ts';
import type { ComponentChildren } from 'preact';
import type { Bien, BienBasico, Canasta } from '../../nucleo/index.ts';
import { COLOR_BIEN, IDENTIDADES } from '../contrato.ts';
import { Icono, tintaSobre } from '../iconos.tsx';
import { nombreBien, numero } from '../textos.ts';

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

/** Costo en bienes (con su ícono), moneda y trabajo: "3 [madera] · 1 [piedra] · 2 de trabajo". */
export function Costo({ canasta, moneda, trabajo }: { canasta: Canasta; moneda?: number; trabajo?: number | null }) {
  const partes = (Object.entries(canasta) as [Bien, number][]).filter(([, n]) => n > 0);
  return (
    <p class="costo" aria-label="Costo">
      {partes.map(([b, n]) => (
        <span key={b} class="costo-item">
          {n}
          <span class="chapa-mini" style={`background:${COLOR_BIEN[b as BienBasico] ?? '#ccc'};color:${tintaSobre(COLOR_BIEN[b as BienBasico] ?? '#cccccc')}`}>
            <Icono nombre={b as BienBasico} tam={14} />
          </span>
          {nombreBien(b).toLowerCase()}
        </span>
      ))}
      {moneda !== undefined && moneda > 0 && (
        <span class="costo-item">
          {numero(moneda)}
          <span class="chapa-mini moneda">
            <Icono nombre="moneda" tam={14} />
          </span>
          moneda
        </span>
      )}
      {trabajo !== undefined && trabajo !== null && <span class="costo-item">{trabajo} de trabajo</span>}
    </p>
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

/** Clase del anillo de la guía si este elemento es lo que hay que tocar ahora. */
export function guiaClase(o: Objetivo): string {
  return objetivoGuia.value === o ? ' guia-objetivo' : '';
}
