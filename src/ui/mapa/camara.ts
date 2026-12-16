/**
 * CÁMARA DEL MAPA: mover y hacer zoom (contrato §6, al pie de la letra).
 *
 * - Durante el gesto solo cambia un `transform` CSS sobre el lienzo (un div que envuelve al
 *   SVG), puesto a mano en un requestAnimationFrame. Preact no se entera.
 * - Al soltar, el zoom pasa al transform del grupo raíz del SVG, se quita will-change y la
 *   variable CSS --inv (escala inversa, acotada) hace que los marcadores conserven su tamaño.
 * - Pointer Events con setPointerCapture: un dedo mueve, dos dedos hacen zoom sobre el punto
 *   medio. Sin doble toque. pointercancel se trata igual que soltar.
 * - Un toque: menos de 10 px de movimiento y menos de 300 ms, con un solo dedo en todo el gesto.
 *
 * No depende de Preact: recibe los elementos y avisa los toques por un callback.
 */
import { registrarCuadro, empezarMedicion, terminarMedicion } from './fluidez.ts';

export interface Encuadre {
  /** Píxeles de pantalla por unidad del mapa. */
  s: number;
  tx: number;
  ty: number;
}

export interface Punto2 {
  x: number;
  y: number;
}

const TOQUE_PX = 10;
const TOQUE_MS = 300;

export class Camara {
  /** Encuadre ya pasado al SVG (nítido). */
  private fijo: Encuadre = { s: 1, tx: 0, ty: 0 };
  /** Encuadre que se ve ahora (durante un gesto, distinto del fijo). */
  private actual: Encuadre = { s: 1, tx: 0, ty: 0 };
  private ancho = 0;
  private alto = 0;
  /** Alto de la franja de mapa que se ve (menos que `alto` si el panel está abierto). */
  private altoVisible = 0;
  private sAjuste = 1;
  private punteros = new Map<number, Punto2>();
  private inicio: { encuadre: Encuadre; p: Punto2; d: number } | null = null;
  private toque: { x: number; y: number; t: number; valido: boolean } | null = null;
  private enGesto = false;
  private cuadroPedido = 0;
  private ultimoCuadro = 0;
  private animacion: { desde: Encuadre; hasta: Encuadre; t0: number; dur: number } | null = null;
  private ruedaFin = 0;
  private observador: ResizeObserver;
  private ajustado = false;
  /** Si una prueba automática está en curso, los dedos no cuentan. */
  private probando = false;

  private readonly contenedor: HTMLElement;
  private readonly lienzo: HTMLElement;
  private readonly svg: SVGSVGElement;
  private readonly raiz: SVGGElement;
  private readonly mundo: { ancho: number; alto: number };
  private readonly alToque: (pantalla: Punto2, mapa: Punto2, escala: number) => void;

  constructor(
    contenedor: HTMLElement,
    lienzo: HTMLElement,
    svg: SVGSVGElement,
    raiz: SVGGElement,
    mundo: { ancho: number; alto: number },
    alToque: (pantalla: Punto2, mapa: Punto2, escala: number) => void,
  ) {
    this.contenedor = contenedor;
    this.lienzo = lienzo;
    this.svg = svg;
    this.raiz = raiz;
    this.mundo = { ancho: mundo.ancho, alto: mundo.alto };
    this.alToque = alToque;
    contenedor.addEventListener('pointerdown', this.bajar);
    contenedor.addEventListener('pointermove', this.mover);
    contenedor.addEventListener('pointerup', this.soltar);
    contenedor.addEventListener('pointercancel', this.soltar);
    contenedor.addEventListener('wheel', this.rueda, { passive: false });
    this.observador = new ResizeObserver(() => this.medir());
    this.observador.observe(contenedor);
    this.medir();
  }

  destruir(): void {
    this.contenedor.removeEventListener('pointerdown', this.bajar);
    this.contenedor.removeEventListener('pointermove', this.mover);
    this.contenedor.removeEventListener('pointerup', this.soltar);
    this.contenedor.removeEventListener('pointercancel', this.soltar);
    this.contenedor.removeEventListener('wheel', this.rueda);
    this.observador.disconnect();
    cancelAnimationFrame(this.cuadroPedido);
    window.clearTimeout(this.ruedaFin);
  }

  // ---------- Medidas y límites ----------

  private medir(): void {
    const r = this.contenedor.getBoundingClientRect();
    if (r.width === 0 || r.height === 0) return;
    const altoAntes = this.alto;
    this.ancho = r.width;
    this.alto = r.height;
    if (this.altoVisible === 0 || this.altoVisible === altoAntes) this.altoVisible = r.height;
    this.altoVisible = Math.min(this.altoVisible, r.height);
    this.sAjuste = Math.min(this.ancho / this.mundo.ancho, this.alto / this.mundo.alto);
    if (!this.ajustado) {
      this.ajustado = true;
      this.fijar(this.encuadreAjustado());
    } else {
      this.fijar(this.limitar(this.fijo));
    }
  }

  /** Todo el mapa a la vista, centrado. */
  encuadreAjustado(): Encuadre {
    const s = this.sAjuste;
    return { s, tx: (this.ancho - this.mundo.ancho * s) / 2, ty: (this.alto - this.mundo.alto * s) / 2 };
  }

  get escalaMin(): number {
    return this.sAjuste * 0.9;
  }

  get escalaMax(): number {
    return Math.max(2.4, this.sAjuste * 5);
  }

  /** Escala inversa de los marcadores: constante en pantalla, acotada. */
  private inversa(s: number): number {
    return 1 / Math.min(Math.max(s, this.sAjuste * 0.9), this.escalaMax);
  }

  /** El mapa nunca se pierde de vista: siempre cubre el centro de la franja visible. */
  private limitar(e: Encuadre): Encuadre {
    const s = Math.min(Math.max(e.s, this.escalaMin), this.escalaMax);
    const w = this.mundo.ancho * s;
    const h = this.mundo.alto * s;
    const cx = this.ancho / 2;
    const cy = this.altoVisible / 2;
    const tx = Math.min(Math.max(e.tx, cx - w), cx);
    const ty = Math.min(Math.max(e.ty, cy - h), cy);
    return { s, tx, ty };
  }

  /** Avisa qué parte del mapa queda visible (el panel tapa el resto). */
  fijarAltoVisible(px: number): void {
    this.altoVisible = Math.max(80, Math.min(px, this.alto || px));
  }

  pantallaAMapa(p: Punto2, e: Encuadre = this.fijo): Punto2 {
    return { x: (p.x - e.tx) / e.s, y: (p.y - e.ty) / e.s };
  }

  get escala(): number {
    return this.fijo.s;
  }

  // ---------- Aplicar ----------

  /** Pasa el encuadre al SVG (nítido) y quita el transform del gesto. */
  private fijar(e: Encuadre): void {
    this.fijo = e;
    this.actual = e;
    this.raiz.setAttribute('transform', `matrix(${e.s} 0 0 ${e.s} ${e.tx} ${e.ty})`);
    this.svg.style.setProperty('--inv', String(this.inversa(e.s)));
    this.lienzo.style.transform = '';
    this.lienzo.style.willChange = '';
  }

  /** Durante el gesto: solo el transform CSS del lienzo, relativo al encuadre fijo. */
  private pintarGesto(): void {
    const f = this.fijo;
    const a = this.actual;
    const k = a.s / f.s;
    const dx = a.tx - k * f.tx;
    const dy = a.ty - k * f.ty;
    this.lienzo.style.transform = `translate3d(${dx}px, ${dy}px, 0) scale(${k})`;
  }

  private pedirCuadro(): void {
    if (this.cuadroPedido !== 0) return;
    this.cuadroPedido = requestAnimationFrame(this.cuadro);
  }

  private cuadro = (t: number): void => {
    this.cuadroPedido = 0;
    if (this.ultimoCuadro !== 0) registrarCuadro(t - this.ultimoCuadro);
    this.ultimoCuadro = t;
    if (this.animacion) {
      const { desde, hasta, t0, dur } = this.animacion;
      const u = Math.min(1, (t - t0) / dur);
      const f = 1 - (1 - u) ** 3;
      this.actual = {
        s: desde.s + (hasta.s - desde.s) * f,
        tx: desde.tx + (hasta.tx - desde.tx) * f,
        ty: desde.ty + (hasta.ty - desde.ty) * f,
      };
      if (u >= 1) {
        this.animacion = null;
        this.terminarGesto();
        return;
      }
    }
    this.pintarGesto();
    // Mientras dura el gesto se sigue pidiendo cuadro: así se mide la fluidez real.
    if (this.enGesto || this.animacion) this.pedirCuadro();
  };

  private empezarGesto(): void {
    if (this.enGesto) return;
    this.enGesto = true;
    this.ultimoCuadro = 0;
    this.lienzo.style.willChange = 'transform';
    empezarMedicion();
    this.pedirCuadro();
  }

  private terminarGesto(): void {
    this.enGesto = false;
    this.ultimoCuadro = 0;
    cancelAnimationFrame(this.cuadroPedido);
    this.cuadroPedido = 0;
    terminarMedicion();
    this.fijar(this.limitar(this.actual));
  }

  // ---------- Punteros ----------

  private local(ev: PointerEvent | WheelEvent): Punto2 {
    const r = this.contenedor.getBoundingClientRect();
    return { x: ev.clientX - r.left, y: ev.clientY - r.top };
  }

  /** Reinicia la referencia del gesto con los dedos que quedan (sin saltos). */
  private rebasar(): void {
    const ps = [...this.punteros.values()];
    if (ps.length === 0) {
      this.inicio = null;
      return;
    }
    if (ps.length === 1) {
      this.inicio = { encuadre: { ...this.actual }, p: ps[0]!, d: 0 };
    } else {
      const a = ps[0]!;
      const b = ps[1]!;
      this.inicio = { encuadre: { ...this.actual }, p: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, d: Math.hypot(a.x - b.x, a.y - b.y) };
    }
  }

  private bajar = (ev: PointerEvent): void => {
    if (this.probando) return;
    if (ev.pointerType === 'mouse' && ev.button !== 0) return;
    try {
      this.contenedor.setPointerCapture(ev.pointerId);
    } catch {
      // Eventos sintéticos (pruebas): sin captura.
    }
    if (this.animacion) {
      this.animacion = null;
    }
    const p = this.local(ev);
    this.punteros.set(ev.pointerId, p);
    if (this.punteros.size === 1) this.toque = { x: p.x, y: p.y, t: performance.now(), valido: true };
    else if (this.toque) this.toque.valido = false;
    this.rebasar();
    this.empezarGesto();
  };

  private mover = (ev: PointerEvent): void => {
    if (!this.punteros.has(ev.pointerId) || this.inicio === null) return;
    const p = this.local(ev);
    this.punteros.set(ev.pointerId, p);
    if (this.toque && Math.hypot(p.x - this.toque.x, p.y - this.toque.y) >= TOQUE_PX) this.toque.valido = false;
    const ini = this.inicio;
    const ps = [...this.punteros.values()];
    if (ps.length === 1) {
      this.actual = this.limitar({ s: ini.encuadre.s, tx: ini.encuadre.tx + p.x - ini.p.x, ty: ini.encuadre.ty + p.y - ini.p.y });
    } else {
      const a = ps[0]!;
      const b = ps[1]!;
      const m = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      const s = Math.min(Math.max(ini.encuadre.s * (d / Math.max(ini.d, 1)), this.escalaMin), this.escalaMax);
      const q = this.pantallaAMapa(ini.p, ini.encuadre);
      this.actual = this.limitar({ s, tx: m.x - s * q.x, ty: m.y - s * q.y });
    }
    this.pedirCuadro();
  };

  private soltar = (ev: PointerEvent): void => {
    if (!this.punteros.has(ev.pointerId)) return;
    this.punteros.delete(ev.pointerId);
    if (this.contenedor.hasPointerCapture(ev.pointerId)) this.contenedor.releasePointerCapture(ev.pointerId);
    if (this.punteros.size > 0) {
      this.rebasar();
      return;
    }
    this.inicio = null;
    this.terminarGesto();
    const t = this.toque;
    this.toque = null;
    if (t && t.valido && ev.type === 'pointerup' && performance.now() - t.t < TOQUE_MS) {
      const p = this.local(ev);
      this.alToque(p, this.pantallaAMapa(p), this.fijo.s);
    }
  };

  private rueda = (ev: WheelEvent): void => {
    ev.preventDefault();
    if (this.probando) return;
    const p = this.local(ev);
    const base = this.actual;
    const s = Math.min(Math.max(base.s * Math.exp(-ev.deltaY * 0.0015), this.escalaMin), this.escalaMax);
    const q = this.pantallaAMapa(p, base);
    this.empezarGesto();
    this.actual = this.limitar({ s, tx: p.x - s * q.x, ty: p.y - s * q.y });
    this.pedirCuadro();
    window.clearTimeout(this.ruedaFin);
    this.ruedaFin = window.setTimeout(() => {
      if (this.punteros.size === 0) this.terminarGesto();
    }, 160);
  };

  // ---------- Movimientos programados ----------

  /**
   * Lleva un punto del mapa al centro de la franja visible, si no está ya cómodo adentro.
   * `acercar`: escala mínima a la que conviene verlo (no aleja nunca).
   */
  enfocar(p: Punto2, acercar = 0): void {
    if (this.punteros.size > 0 || this.probando) return;
    const e = this.fijo;
    const s = Math.max(e.s, Math.min(acercar, this.escalaMax));
    const enPantalla = { x: p.x * s + e.tx, y: p.y * s + e.ty };
    const margen = 56;
    const comodo =
      s === e.s && enPantalla.x > margen && enPantalla.x < this.ancho - margen && enPantalla.y > margen && enPantalla.y < this.altoVisible - margen;
    if (comodo) return;
    const hasta = this.limitar({ s, tx: this.ancho / 2 - p.x * s, ty: this.altoVisible / 2 - p.y * s });
    this.animar(hasta, 280);
  }

  private animar(hasta: Encuadre, dur: number): void {
    this.animacion = { desde: { ...this.actual }, hasta, t0: performance.now(), dur };
    this.enGesto = false;
    this.lienzo.style.willChange = 'transform';
    this.ultimoCuadro = 0;
    this.pedirCuadro();
  }

  /**
   * Prueba automática de fluidez: durante `ms` mueve y acerca el mapa solo (como un dedo),
   * soltando cada segundo para que también cuente el redibujo nítido. Devuelve los tiempos
   * entre cuadros, en ms.
   */
  pruebaAutomatica(ms = 5000): Promise<number[]> {
    return new Promise((resolver) => {
      this.probando = true;
      this.animacion = null;
      const origen = this.encuadreAjustado();
      this.fijar(origen);
      const tiempos: number[] = [];
      const t0 = performance.now();
      let anterior = 0;
      let ultimoSoltar = t0;
      const paso = (t: number): void => {
        if (anterior !== 0) tiempos.push(t - anterior);
        anterior = t;
        const u = (t - t0) / 1000;
        if (t - t0 >= ms) {
          this.fijar(origen);
          this.probando = false;
          resolver(tiempos);
          return;
        }
        // Acerca y aleja entre 1× y 3,5× el ajuste mientras recorre el mapa en un óvalo.
        const s = this.sAjuste * (2.25 - 1.25 * Math.cos(u * 1.6));
        const c = { x: this.mundo.ancho * (0.5 + 0.3 * Math.sin(u * 1.1)), y: this.mundo.alto * (0.5 + 0.3 * Math.cos(u * 0.9)) };
        this.actual = { s, tx: this.ancho / 2 - c.x * s, ty: this.alto / 2 - c.y * s };
        if (t - ultimoSoltar > 1000) {
          ultimoSoltar = t;
          this.fijar(this.actual);
        } else {
          this.lienzo.style.willChange = 'transform';
          this.pintarGesto();
        }
        requestAnimationFrame(paso);
      };
      requestAnimationFrame(paso);
    });
  }
}
