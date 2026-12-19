/**
 * PANTALLA DE JUEGO (contrato §4), de arriba hacia abajo:
 * barra de tiempo · carrera de prestigio · mapa (con el panel) · depósito · Terminar ronda · secciones.
 */
import { useEffect } from 'preact/hooks';
import { BIENES_BASICOS } from '../../nucleo/index.ts';
import type { Vista } from '../../nucleo/index.ts';
import {
  abrir,
  avisos,
  confirmando,
  fase,
  panel,
  pedirTerminar,
  prevision,
  resolverRonda,
  tarjetas,
  verResumen,
  vista,
} from '../almacen.ts';
import { COLOR_BIEN, IDENTIDADES } from '../contrato.ts';
import { Icono, iconoClima, tintaSobre } from '../iconos.tsx';
import { MapaJuego } from '../mapa/Mapa.tsx';
import { Medidor } from '../mapa/Medidor.tsx';
import { PanelInferior } from '../paneles/Panel.tsx';
import { nombreBien, nombreClima, numero, T, textoRonda } from '../textos.ts';
import { Resumen } from './Resumen.tsx';
import { Consejero } from '../paneles/Consejero.tsx';
import { guiaClase } from '../paneles/comunes.tsx';

// ---------- 1. Barra de tiempo ----------

function BarraTiempo({ v }: { v: Vista }) {
  const [p1, p2] = v.pronostico;
  return (
    <div class="barra-tiempo-fila">
    <button type="button" class="barra-tiempo" onClick={() => abrir({ tipo: 'clima' })} aria-label="Clima y pronóstico">
      <span class="bt-ronda">{textoRonda(v.ronda, v.reglas.rondasMax)}</span>
      <span class="bt-clima">
        <Icono nombre={iconoClima(v.climaActual)} tam={22} />
        <span class="bt-clima-nombre">{nombreClima(v.reglas, v.climaActual)}</span>
      </span>
      <span class="bt-pronostico" aria-label="Pronóstico">
        <Icono nombre={iconoClima(p1)} tam={16} />
        <Icono nombre={iconoClima(p2)} tam={16} />
      </span>
    </button>
    <button type="button" class="boton-ayuda" aria-label="Cómo se juega" onClick={() => (tarjetas.value = 'ayuda')}>
      ?
    </button>
    </div>
  );
}

// ---------- 2. Carrera de prestigio ----------

function Carrera({ v }: { v: Vista }) {
  const filas = [{ id: v.yo, puntos: v.miPrestigio.total }, ...v.rivales.map((r) => ({ id: r.id, puntos: r.prestigio }))].sort(
    (a, b) => b.puntos - a.puntos || a.id - b.id,
  );
  return (
    <div class="carrera" aria-label="Carrera de prestigio">
      {filas.map((f) => {
        const id = IDENTIDADES[f.id]!;
        const yo = f.id === v.yo;
        return (
          <button
            key={f.id}
            type="button"
            class={yo ? 'carrera-item yo' : 'carrera-item'}
            onClick={() => abrir(yo ? { tipo: 'imperio' } : { tipo: 'rival', imperio: f.id })}
            aria-label={`${yo ? 'Vos' : id.nombre}: ${f.puntos} de prestigio`}
          >
            <span class="escudo" style={`width:26px;height:26px;background:${id.color};color:${id.tinta}`}>
              <Icono nombre={id.emblema} tam={17} />
            </span>
            <span class="carrera-puntos">{f.puntos}</span>
            {yo && <span class="carrera-vos">Vos</span>}
          </button>
        );
      })}
      <span class="carrera-meta">{T.meta(v.reglas.prestigioMeta)}</span>
    </div>
  );
}

// ---------- 4. Depósito ----------

function Deposito({ v }: { v: Vista }) {
  const p = prevision.value;
  const hambre = p ? p.eventos.reduce((s, e) => (e.tipo === 'hambre' ? s + e.pobladores : s), 0) : 0;
  return (
    <div class={`deposito${guiaClase('deposito')}`} data-guia="deposito" aria-label="Depósito">
      {BIENES_BASICOS.map((b) => {
        const hay = v.imperio.deposito[b];
        const queda = p ? p.imperio.deposito[b] : hay;
        const pierde = p ? p.eventos.reduce((s, e) => (e.tipo === 'desperdicio' && e.bien === b ? s + e.cantidad : s), 0) : 0;
        const alerta = pierde > 0 ? `pierde ${pierde}` : b === 'grano' && hambre > 0 ? `hambre ${hambre}` : null;
        return (
          <button
            key={b}
            type="button"
            class={alerta ? 'dep-celda alerta' : 'dep-celda'}
            onClick={() => abrir({ tipo: 'mercado' })}
            aria-label={`${nombreBien(b)}: ${hay}${queda !== hay ? `, al cierre ${queda}` : ''}${alerta ? `, ${alerta}` : ''}`}
          >
            <span class="dep-linea">
              <span class="dep-icono" style={`background:${COLOR_BIEN[b]};color:${tintaSobre(COLOR_BIEN[b])}`}>
                <Icono nombre={b} tam={16} />
              </span>
              <span class="dep-hay">{numero(hay)}</span>
            </span>
            <span class="dep-queda">{alerta ?? (queda !== hay ? `→ ${numero(queda)}` : '')}</span>
          </button>
        );
      })}
      <button
        type="button"
        class="dep-celda moneda"
        onClick={() => abrir({ tipo: 'mercado' })}
        aria-label={`Moneda: ${v.imperio.moneda}${p && p.imperio.moneda !== v.imperio.moneda ? `, al cierre ${p.imperio.moneda}` : ''}`}
      >
        <span class="dep-linea">
          <span class="dep-icono moneda">
            <Icono nombre="moneda" tam={18} />
          </span>
          <span class="dep-hay">{numero(v.imperio.moneda)}</span>
        </span>
        <span class="dep-queda">{p && p.imperio.moneda !== v.imperio.moneda ? `→ ${numero(p.imperio.moneda)}` : ''}</span>
      </button>
    </div>
  );
}

// ---------- 5 y 6. Terminar ronda y secciones ----------

function BotonTerminar() {
  const n = avisos.value.length;
  return (
    <button type="button" class={`boton-terminar${guiaClase('terminar')}`} data-guia="terminar" onClick={pedirTerminar} aria-label={n > 0 ? `${T.terminarRonda}, ${n === 1 ? '1 aviso' : `${n} avisos`}` : T.terminarRonda}>
      <span>{T.terminarRonda}</span>
      {n > 0 && (
        <span class="terminar-avisos">
          <Icono nombre="alerta" tam={16} />
          {n === 1 ? '1 aviso' : `${n} avisos`}
        </span>
      )}
    </button>
  );
}

function Secciones() {
  const p = panel.value.tipo;
  const item = (tipo: 'cerrado' | 'mercado' | 'imperio', texto: string) => {
    const activo = p === tipo || (tipo === 'cerrado' && !['mercado', 'imperio'].includes(p));
    return (
      <button
        type="button"
        class={`${activo ? 'seccion activa' : 'seccion'}${guiaClase(tipo === 'cerrado' ? 'seccion-mapa' : tipo === 'mercado' ? 'seccion-mercado' : 'seccion-imperio')}`}
        data-guia={tipo === 'cerrado' ? 'seccion-mapa' : `seccion-${tipo}`}
        aria-current={activo ? 'page' : undefined} onClick={() => abrir({ tipo } as const)}>
        {texto}
      </button>
    );
  };
  return (
    <nav class="secciones" aria-label="Secciones">
      {item('cerrado', T.seccionMapa)}
      {item('mercado', T.seccionMercado)}
      {item('imperio', T.seccionImperio)}
    </nav>
  );
}

// ---------- Confirmación antes de terminar ----------

function Confirmar() {
  if (!confirmando.value) return null;
  const lista = avisos.value;
  return (
    <div class="capa-modal" onClick={(e) => e.target === e.currentTarget && (confirmando.value = false)}>
      <div class="hoja" role="alertdialog" aria-modal="true" aria-labelledby="titulo-confirmar">
        <h2 id="titulo-confirmar" class="hoja-titulo">
          {T.antesDeTerminar}
        </h2>
        <ul class="lista-avisos">
          {lista.map((a, i) => (
            <li key={i}>
              <button
                type="button"
                class="fila-aviso"
                aria-label={`${a.texto}. Revisar`}
                onClick={() => {
                  confirmando.value = false;
                  abrir(a.ir);
                }}
              >
                <Icono nombre="alerta" tam={18} />
                <span>{a.texto}</span>
                <Icono nombre="flecha" tam={18} />
              </button>
            </li>
          ))}
        </ul>
        <div class="hoja-botones">
          <button type="button" class="boton secundario" onClick={() => (confirmando.value = false)}>
            {T.revisar}
          </button>
          <button type="button" class="boton principal" onClick={resolverRonda}>
            {T.terminarIgual}
          </button>
        </div>
      </div>
    </div>
  );
}

// ---------- Animación breve (fase A: un velo que se saltea con un toque) ----------

function Resolviendo() {
  useEffect(() => {
    const t = window.setTimeout(verResumen, 1600);
    return () => window.clearTimeout(t);
  }, []);
  return (
    <button type="button" class="velo-resolviendo" onClick={verResumen} aria-label={T.tocaParaSeguir}>
      <span>{T.resolviendo}</span>
    </button>
  );
}

// ---------- Pantalla ----------

export function Juego() {
  const v = vista.value;
  if (v === null) return null;
  const f = fase.value;
  return (
    <div class="juego">
      <BarraTiempo v={v} />
      <Carrera v={v} />
      <div class="zona-mapa">
        <MapaJuego />
        <Medidor />
        <PanelInferior />
        {f === 'resolviendo' && <Resolviendo />}
      </div>
      <Consejero />
      <Deposito v={v} />
      <BotonTerminar />
      <Secciones />
      <Confirmar />
      {f === 'resumen' && <Resumen />}
    </div>
  );
}
