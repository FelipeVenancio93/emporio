/** ARRANQUE de la interfaz. */
import { render } from 'preact';
import './estilos/tokens.css';
import './estilos/base.css';
import './estilos/juego.css';
import './estilos/mapa.css';
import './estilos/panel.css';
import './estilos/pantallas.css';
import { fase, leerUrl, sesion } from './almacen.ts';
import { PALETA } from './contrato.ts';
import { SimbolosIconos } from './iconos.tsx';
import { ComoSeJuega } from './pantallas/ComoSeJuega.tsx';
import { Final } from './pantallas/Final.tsx';
import { Inicio } from './pantallas/Inicio.tsx';
import { Juego } from './pantallas/Juego.tsx';

const { semilla } = leerUrl();

// Los colores de la paleta salen del contrato (PALETA), no se copian en el CSS.
for (const [nombre, valor] of Object.entries(PALETA)) document.documentElement.style.setProperty(`--${nombre}`, valor);

// Sin zoom de página en iOS (el pellizco es del mapa).
for (const ev of ['gesturestart', 'gesturechange', 'gestureend']) {
  document.addEventListener(ev, (e) => e.preventDefault(), { passive: false });
}

function App() {
  const s = sesion.value;
  const f = fase.value;
  return (
    <>
      <SimbolosIconos />
      {s === null ? <Inicio semillaUrl={semilla} /> : f === 'final' ? <Final /> : <Juego />}
      <ComoSeJuega />
    </>
  );
}

render(<App />, document.getElementById('app')!);
