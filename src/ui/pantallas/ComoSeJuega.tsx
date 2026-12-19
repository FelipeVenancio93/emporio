/**
 * "CÓMO SE JUEGA": seis tarjetas a pantalla completa, una por vez. Se pasan deslizando de
 * costado o con Anterior/Siguiente. Las cifras salen de las reglas (vista.reglas o REGLAS).
 * Sin ilustraciones nuevas: cada tarjeta lleva íconos que ya existen en el juego.
 */
import { useEffect, useRef, useState } from 'preact/hooks';
import { REGLAS } from '../../datos/reglas.ts';
import { empezarGuia, tarjetas, vista } from '../almacen.ts';
import { COLOR_BIEN, IDENTIDADES } from '../contrato.ts';
import { Icono, tintaSobre } from '../iconos.tsx';
import type { NombreIcono } from '../iconos.tsx';
import { tarjetasComoSeJuega } from '../textos.ts';

/** *énfasis* → cursiva. */
function ConEnfasis({ texto }: { texto: string }) {
  return (
    <>
      {texto.split('*').map((t, i) => (i % 2 === 1 ? <em key={i}>{t}</em> : t))}
    </>
  );
}

function Chapa({ nombre, fondo }: { nombre: NombreIcono; fondo: string }) {
  return (
    <span class="ayuda-chapa" style={`background:${fondo};color:${tintaSobre(fondo)}`}>
      <Icono nombre={nombre} tam={34} />
    </span>
  );
}

/** Recorte de la celda del depósito con su flechita (como en la pantalla de juego). */
function CeldaDeposito() {
  return (
    <span class="ayuda-celda" aria-hidden="true">
      <span class="dep-linea">
        <span class="dep-icono" style={`background:${COLOR_BIEN.grano};color:${tintaSobre(COLOR_BIEN.grano)}`}>
          <Icono nombre="grano" tam={16} />
        </span>
        <span class="dep-hay">8</span>
      </span>
      <span class="dep-queda">→ 12</span>
    </span>
  );
}

function Figura({ i }: { i: number }) {
  const sol = IDENTIDADES[0]!;
  switch (i) {
    case 0:
      return <Chapa nombre={sol.emblema} fondo={sol.color} />;
    case 1:
      return <CeldaDeposito />;
    case 2:
      return (
        <>
          <Chapa nombre="poblador" fondo="#FBF7EC" />
          <Chapa nombre="grano" fondo={COLOR_BIEN.grano} />
        </>
      );
    case 3:
      return (
        <>
          <Chapa nombre="madera" fondo={COLOR_BIEN.madera} />
          <Chapa nombre="moneda" fondo="#17110C" />
        </>
      );
    case 4:
      return (
        <>
          <Chapa nombre="poblador" fondo="#FBF7EC" />
          <Chapa nombre="poblador" fondo="#FBF7EC" />
        </>
      );
    default:
      return (
        <>
          <Chapa nombre="obra" fondo="#FBF7EC" />
          <Chapa nombre="piedra" fondo={COLOR_BIEN.piedra} />
        </>
      );
  }
}

export function ComoSeJuega() {
  const modo = tarjetas.value;
  const [i, setI] = useState(0);
  const inicio = useRef<{ id: number; x: number } | null>(null);
  const lista = tarjetasComoSeJuega(vista.value?.reglas ?? REGLAS);
  const ultima = i === lista.length - 1;

  useEffect(() => setI(0), [modo]);

  if (modo === null) return null;
  const t = lista[i]!;
  const cerrar = (): void => {
    if (modo === 'antesDeGuia') empezarGuia();
    else tarjetas.value = null;
  };
  const ir = (d: number): void => setI((x) => Math.max(0, Math.min(lista.length - 1, x + d)));

  return (
    <div class="ayuda" role="dialog" aria-modal="true" aria-labelledby="ayuda-titulo">
      <div class="ayuda-cabeza">
        <p class="ayuda-etiqueta">Cómo se juega</p>
        <button type="button" class="boton texto ayuda-cerrar" onClick={() => (tarjetas.value = null)}>
          {modo === 'antesDeGuia' ? 'Volver' : 'Cerrar'}
        </button>
      </div>
      <div
        class="ayuda-tarjeta"
        onPointerDown={(e) => (inicio.current = { id: e.pointerId, x: e.clientX })}
        onPointerUp={(e) => {
          const a = inicio.current;
          inicio.current = null;
          if (!a || a.id !== e.pointerId) return;
          const dx = e.clientX - a.x;
          if (Math.abs(dx) > 50) ir(dx < 0 ? 1 : -1);
        }}
        onPointerCancel={() => (inicio.current = null)}
      >
        <div class="ayuda-figura">
          <Figura i={i} />
        </div>
        <p class="ayuda-numero">
          {i + 1} de {lista.length}
        </p>
        <h2 id="ayuda-titulo" class="ayuda-titulo">
          {t.titulo}
        </h2>
        <p class="ayuda-texto">
          <ConEnfasis texto={t.texto} />
        </p>
      </div>
      <div class="ayuda-puntos" aria-hidden="true">
        {lista.map((_, k) => (
          <span key={k} class={k === i ? 'punto activo' : 'punto'} />
        ))}
      </div>
      <div class="ayuda-botones">
        <button type="button" class="boton secundario" disabled={i === 0} onClick={() => ir(-1)}>
          Anterior
        </button>
        {ultima ? (
          <button type="button" class="boton principal" onClick={cerrar}>
            {modo === 'antesDeGuia' ? 'Empezar' : 'Cerrar'}
          </button>
        ) : (
          <button type="button" class="boton principal" onClick={() => ir(1)}>
            Siguiente
          </button>
        )}
      </div>
    </div>
  );
}
