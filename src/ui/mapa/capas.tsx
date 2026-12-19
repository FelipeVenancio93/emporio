/**
 * CAPAS DEL MAPA SVG.
 *
 * La capa fija (mar, tierras, fronteras, costa) se arma una vez por partida y no lee
 * señales. Las demás leen solo las señales que las afectan, así un cambio en el borrador
 * vuelve a dibujar los pobladores y nada más.
 *
 * Los marcadores se dibujan en PÍXELES DE PANTALLA dentro de un grupo `.m`, que recibe la
 * escala inversa por CSS (--inv): conservan su tamaño en pantalla con cualquier zoom.
 */
import { IDENTIDADES, COLOR_BIEN, PALETA } from '../contrato.ts';
import type { DibujoMapa } from '../../mapa/dibujo.ts';
import { opcionesFundar, rindeRegion } from '../../nucleo/index.ts';
import type { ImperioId, Mapa, Punto, RegionId, Vista } from '../../nucleo/index.ts';
import { animacion, borrador, ciudadAsignando, fase, mostrarFundar, objetivoGuia, seleccion, sesion, vista } from '../almacen.ts';
import { tareasDe } from '../borrador.ts';
import { tintaSobre } from '../iconos.tsx';

const r1 = (n: number): string => (Math.round(n * 10) / 10).toString();

export function trazo(puntos: readonly Punto[], cerrar: boolean): string {
  if (puntos.length === 0) return '';
  let d = `M${r1(puntos[0]!.x)} ${r1(puntos[0]!.y)}`;
  for (let i = 1; i < puntos.length; i++) d += `L${r1(puntos[i]!.x)} ${r1(puntos[i]!.y)}`;
  return cerrar ? d + 'Z' : d;
}

/** Dueño (imperio) de cada región según los territorios de todas las ciudades. */
export function duenios(v: Vista): Map<RegionId, ImperioId> {
  const m = new Map<RegionId, ImperioId>();
  for (const c of [...v.ciudades, ...v.ciudadesRivales]) for (const r of c.territorio) m.set(r, c.imperio);
  return m;
}

/** Posición de los marcadores, en píxeles de pantalla respecto del ancla. */
const POS = {
  bien: { x: 0, y: -3 },
  bienConCiudad: { x: 15, y: 10 },
  poblador: { x: 13, y: -12 },
  pobladorConCiudad: { x: -15, y: 10 },
  rinde: { x: 0, y: 13 },
  rindeConCiudad: { x: 15, y: 24 },
};

// ---------- Capa fija ----------

interface PropsFija {
  dibujo: DibujoMapa;
  mapa: Mapa;
}

/** Mar, tierras por bien, fronteras finas y costa. Se dibuja una vez por partida. */
export function CapaFija({ dibujo, mapa }: PropsFija) {
  const fronteras = dibujo.fronteras.map((f) => trazo(f.puntos, false)).join('');
  const costa = dibujo.costa.map((c) => trazo(c.puntos, false)).join('');
  const W = mapa.ancho;
  const H = mapa.alto;
  return (
    <g class="capa-fija">
      <rect x="0" y="0" width={W} height={H} fill={PALETA.mar} />
      <g class="tierras">
        {dibujo.regiones.map((pts, i) => (
          <path key={i} d={trazo(pts, true)} fill={COLOR_BIEN[mapa.regiones[i]!.bien]} />
        ))}
      </g>
      <path class="fronteras" d={fronteras} />
      <path class="costa" d={costa} />
    </g>
  );
}

// ---------- Bienes y calidad ----------

function Calidad({ n, tinta, x, y }: { n: number; tinta: string; x: number; y: number }) {
  const sep = 6;
  return (
    <g>
      {Array.from({ length: n }, (_, k) => (
        <circle key={k} cx={x + (k - (n - 1) / 2) * sep} cy={y} r="2.3" fill={tinta} />
      ))}
    </g>
  );
}

export function CapaBienes({ dibujo, mapa }: PropsFija) {
  const v = vista.value;
  const conCiudad = new Set<RegionId>();
  if (v) for (const c of [...v.ciudades, ...v.ciudadesRivales]) conCiudad.add(c.region);
  return (
    <g class="capa-bienes">
      {dibujo.anclas.map((a, i) => {
        const r = mapa.regiones[i]!;
        const fondo = COLOR_BIEN[r.bien];
        const tinta = tintaSobre(fondo);
        const ciudad = conCiudad.has(i);
        const p = ciudad ? POS.bienConCiudad : POS.bien;
        const tam = ciudad ? 14 : 18;
        return (
          <g key={i} transform={`translate(${r1(a.x)} ${r1(a.y)})`}>
            <g class="m">
              <use href={`#i-${r.bien}`} x={p.x - tam / 2} y={p.y - tam / 2} width={tam} height={tam} style={`color:${tinta}`} />
              {!ciudad && <Calidad n={r.calidad} tinta={tinta} x={p.x} y={p.y + 14} />}
              {ciudad && <Calidad n={r.calidad} tinta={tinta} x={p.x} y={p.y + 11} />}
            </g>
          </g>
        );
      })}
    </g>
  );
}

// ---------- Territorios ----------

/** Límite del territorio de cada imperio: banda de su color por dentro del borde. */
export function CapaTerritorios({ dibujo }: { dibujo: DibujoMapa }) {
  const v = vista.value;
  if (v === null) return null;
  const dueno = duenios(v);
  const imperios = [v.yo, ...v.rivales.map((r) => r.id)].sort((a, b) => a - b);
  return (
    <g class="capa-territorios">
      {imperios.map((imp) => {
        const regiones = [...dueno.entries()].filter(([, i]) => i === imp).map(([r]) => r);
        if (regiones.length === 0) return null;
        const set = new Set(regiones);
        let borde = '';
        for (const f of dibujo.fronteras) {
          if (set.has(f.a) !== set.has(f.b)) borde += trazo(f.puntos, false);
        }
        for (const c of dibujo.costa) if (set.has(c.region)) borde += trazo(c.puntos, false);
        for (const b of dibujo.bordeMapa) if (set.has(b.region)) borde += trazo(b.puntos, false);
        const zona = regiones.map((r) => trazo(dibujo.regiones[r]!, true)).join('');
        const id = IDENTIDADES[imp]!;
        return (
          <g key={imp}>
            <clipPath id={`terr-${imp}`}>
              <path d={zona} />
            </clipPath>
            <g clip-path={`url(#terr-${imp})`}>
              {/* Filo de tinta a los dos lados de la banda: se lee sobre cualquier tierra y junto al mar. */}
              <path class="terr-filo" d={borde} stroke={id.tinta} />
              <path class="terr-banda" d={borde} stroke={id.color} />
              <path class="terr-filo-borde" d={borde} stroke={id.tinta} />
            </g>
          </g>
        );
      })}
    </g>
  );
}

// ---------- Dónde puedo fundar ----------

/**
 * Con "ver dónde puedo fundar": en verde lo que se puede pagar hoy, rayado lo que está al
 * alcance pero no se puede pagar hoy. Con una región libre seleccionada, además, el
 * territorio que tendría la colonia.
 */
export function CapaFundar({ dibujo }: { dibujo: DibujoMapa }) {
  const v = vista.value;
  if (v === null) return null;
  const sel = seleccion.value;
  const ops = opcionesFundar(v);
  const elegida = sel.tipo === 'region' ? ops.find((o) => o.region === sel.region) : undefined;
  if (!mostrarFundar.value && !elegida) return null;
  return (
    <g class="capa-fundar">
      {mostrarFundar.value &&
        ops.map((o) => <path key={o.region} class={o.rechazo === null ? 'fundar-si' : 'fundar-no'} d={trazo(dibujo.regiones[o.region]!, true)} />)}
      {elegida && <path class="fundar-territorio" d={elegida.territorio.map((r) => trazo(dibujo.regiones[r]!, true)).join(' ')} />}
    </g>
  );
}

// ---------- Selección ----------

export function CapaSeleccion({ dibujo }: { dibujo: DibujoMapa }) {
  const v = vista.value;
  const s = seleccion.value;
  if (v === null || s.tipo === 'nada') return null;
  let region: RegionId | null = null;
  if (s.tipo === 'region') region = s.region;
  else {
    const c = v.ciudades.find((x) => x.id === s.ciudad) ?? v.ciudadesRivales.find((x) => x.id === s.ciudad);
    region = c?.region ?? null;
  }
  if (region === null || dibujo.regiones[region] === undefined) return null;
  const d = trazo(dibujo.regiones[region]!, true);
  return (
    <g class="capa-seleccion">
      <path class="sel-casco" d={d} />
      <path class="sel-linea" d={d} />
    </g>
  );
}

// ---------- Modo "pobladores": atenúa lo ajeno y muestra el rinde ----------

export function CapaAsignar({ dibujo }: { dibujo: DibujoMapa }) {
  const v = vista.value;
  const id = ciudadAsignando.value;
  if (v === null || id === null) return null;
  const c = v.ciudades.find((x) => x.id === id);
  if (!c) return null;
  const terr = new Set(c.territorio);
  const fuera = dibujo.regiones
    .map((pts, i) => (terr.has(i) ? '' : trazo(pts, true)))
    .join('');
  const trabajadas = new Set(tareasDe(v, borrador.value, id).flatMap((t) => (t.tarea === 'region' ? [t.region] : [])));
  return (
    <g class="capa-asignar">
      <path class="atenuar" d={fuera} />
      {c.territorio.map((r) => {
        const a = dibujo.anclas[r]!;
        const p = r === c.region ? POS.rindeConCiudad : POS.rinde;
        const on = trabajadas.has(r);
        const rinde = rindeRegion(v, r);
        return (
          <g key={r} transform={`translate(${r1(a.x)} ${r1(a.y)})`}>
            <g class="m">
              <rect class={on ? 'rinde rinde-on' : 'rinde'} x={p.x - 13} y={p.y - 9} width="26" height="18" rx="9" />
              <text class={on ? 'rinde-txt rinde-txt-on' : 'rinde-txt'} x={p.x} y={p.y + 4.5} text-anchor="middle">
                {`+${rinde}`}
              </text>
            </g>
          </g>
        );
      })}
    </g>
  );
}

// ---------- Pobladores trabajando ----------

export function CapaPobladores({ dibujo }: { dibujo: DibujoMapa }) {
  const v = vista.value;
  if (v === null) return null;
  const b = borrador.value;
  const marcas: { region: RegionId; conCiudad: boolean }[] = [];
  const conCiudad = new Set(v.ciudades.map((c) => c.region));
  for (const c of v.ciudades) {
    for (const t of tareasDe(v, b, c.id)) if (t.tarea === 'region') marcas.push({ region: t.region, conCiudad: conCiudad.has(t.region) });
  }
  return (
    <g class="capa-pobladores">
      {marcas.map(({ region, conCiudad: cc }) => {
        const a = dibujo.anclas[region]!;
        const p = cc ? POS.pobladorConCiudad : POS.poblador;
        return (
          <g key={region} transform={`translate(${r1(a.x)} ${r1(a.y)})`}>
            <g class="m">
              <circle class="pob-disco" cx={p.x} cy={p.y} r="8" />
              <use href="#i-poblador" x={p.x - 5.5} y={p.y - 5.5} width="11" height="11" style={`color:${PALETA.negro}`} />
            </g>
          </g>
        );
      })}
    </g>
  );
}

// ---------- Ciudades ----------

export function CapaCiudades({ dibujo }: { dibujo: DibujoMapa }) {
  const v = vista.value;
  if (v === null) return null;
  const todas = [...v.ciudades, ...v.ciudadesRivales].sort((a, b) => a.id - b.id);
  return (
    <g class="capa-ciudades">
      {todas.map((c) => {
        const a = dibujo.anclas[c.region]!;
        const id = IDENTIDADES[c.imperio]!;
        const f = c.nivel === 1 ? 1 : c.nivel === 2 ? 1.3 : 1.55;
        const guia = objetivoGuia.value === 'mapa-capital' && c.id === v.ciudades[0]?.id;
        return (
          <g key={c.id} transform={`translate(${r1(a.x)} ${r1(a.y)})`}>
            <g class="m">
              {/* Guía: anillo que late sobre la capital (sin animación si se pide menos movimiento). */}
              {guia && <circle class="guia-anillo-mapa" r="26" />}
              <g transform={`scale(${f})`}>
                <rect class="casa" x="-7" y="-4" width="14" height="10" />
                <path class="techo" d="M-9.5 -3.5 0 -11.5 9.5 -3.5Z" />
                <rect class="puerta" x="-1.6" y="1" width="3.2" height="5" />
              </g>
              <circle cx={-12 * f} cy={-12 * f} r="8" fill={id.color} class="bandera" />
              <use href={`#i-${id.emblema}`} x={-12 * f - 6} y={-12 * f - 6} width="12" height="12" style={`color:${id.tinta}`} />
            </g>
          </g>
        );
      })}
    </g>
  );
}

// ---------- Cierre de ronda (animación breve) ----------

/**
 * Mientras se resuelve: sobre cada región trabajada sube lo que produjo, y un anillo marca lo
 * nuevo (colonia fundada, obra terminada). Solo transform y opacity en CSS; sin filtros.
 */
export function CapaCierre({ dibujo }: { dibujo: DibujoMapa }) {
  const v = vista.value;
  if (v === null || fase.value !== 'resolviendo') return null;
  const ev = sesion.value?.ultimaRonda?.eventos ?? [];
  const nuevas = new Set<RegionId>();
  for (const e of ev) {
    if ((e.tipo === 'fundacion' || e.tipo === 'obraTerminada') && e.imperio === v.yo) {
      const c = v.ciudades.find((x) => x.id === e.ciudad);
      if (c) nuevas.add(c.region);
    }
  }
  return (
    <g class="capa-cierre" aria-hidden="true">
      {[...nuevas].map((r) => {
        const a = dibujo.anclas[r]!;
        return (
          <g key={`n${r}`} transform={`translate(${r1(a.x)} ${r1(a.y)})`}>
            <g class="m">
              <circle class="cierre-anillo" r="22" />
            </g>
          </g>
        );
      })}
      {animacion.value.map(({ region, cantidad }, i) => {
        const a = dibujo.anclas[region]!;
        const bien = v.mapa.regiones[region]!.bien;
        const fondo = COLOR_BIEN[bien];
        return (
          <g key={region} transform={`translate(${r1(a.x)} ${r1(a.y)})`}>
            <g class="m">
              <g class="cierre-sube" style={`animation-delay:${Math.min(i * 40, 400)}ms`}>
                <rect x="-21" y="-30" width="42" height="20" rx="10" fill={fondo} stroke={PALETA.negro} stroke-width="1.5" />
                <text x="-5" y="-15.5" text-anchor="middle" class="cierre-texto" fill={tintaSobre(fondo)}>
                  +{cantidad}
                </text>
                <use href={`#i-${bien}`} x="4" y="-27" width="14" height="14" style={`color:${tintaSobre(fondo)}`} />
              </g>
            </g>
          </g>
        );
      })}
    </g>
  );
}
