/**
 * Azar con semilla (mulberry32). Todo el azar del juego pasa por acá:
 * misma semilla, misma partida. Prohibido usar Math.random en nucleo, mapa, ia y sim.
 */
export class Azar {
  private s: number;

  constructor(semilla: number) {
    this.s = semilla >>> 0;
  }

  /** Estado interno, para guardarlo en el Estado de la partida y retomarlo. */
  estado(): number {
    return this.s;
  }

  /** Número en [0, 1). */
  sig(): number {
    this.s = (this.s + 0x6d2b79f5) >>> 0;
    let t = this.s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  /** Entero en [min, max], ambos incluidos. */
  entero(min: number, max: number): number {
    return min + Math.floor(this.sig() * (max - min + 1));
  }

  /** true con probabilidad p. */
  chance(p: number): boolean {
    return this.sig() < p;
  }

  /** Elige un elemento. La lista no puede estar vacía. */
  elegir<T>(lista: readonly T[]): T {
    if (lista.length === 0) throw new Error('Azar.elegir: lista vacía');
    return lista[Math.floor(this.sig() * lista.length)] as T;
  }

  /** Elige según pesos (no negativos, suma mayor que cero). */
  elegirPonderado<T>(opciones: readonly { valor: T; peso: number }[]): T {
    const total = opciones.reduce((a, o) => a + o.peso, 0);
    if (total <= 0) throw new Error('Azar.elegirPonderado: pesos inválidos');
    let r = this.sig() * total;
    for (const o of opciones) {
      r -= o.peso;
      if (r < 0) return o.valor;
    }
    return (opciones[opciones.length - 1] as { valor: T }).valor;
  }

  /** Copia mezclada (Fisher-Yates). No modifica la original. */
  mezclar<T>(lista: readonly T[]): T[] {
    const a = lista.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(this.sig() * (i + 1));
      const tmp = a[i] as T;
      a[i] = a[j] as T;
      a[j] = tmp;
    }
    return a;
  }

  /** Deriva un generador independiente (para no acoplar subsistemas). */
  derivar(etiqueta: number): Azar {
    return new Azar((this.entero(0, 0x7fffffff) ^ Math.imul(etiqueta, 0x9e3779b1)) >>> 0);
  }
}
