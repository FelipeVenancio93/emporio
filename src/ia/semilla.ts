/**
 * AZAR DE LOS DECISORES.
 *
 * Cada rival recibe, en cada ronda, un Azar propio: new Azar(semillaDecisor(semilla, imperio, ronda)).
 * Es determinista e independiente del orden en que se llame a los rivales y de lo que hagan
 * los demas. Lo usan el simulador y la sesion de juego: tienen que usar la MISMA formula
 * para que una partida jugada en pantalla se pueda reproducir sin pantalla.
 *
 *    h = semilla >>> 0
 *    h = imul(h ^ (h >>> 16), 0x85ebca6b) ^ imul(imperio + 1, 0x9e3779b1)
 *    h = imul(h ^ (h >>> 13), 0xc2b2ae35) ^ imul(ronda, 0x27d4eb2f)
 *    h = (h ^ (h >>> 16)) >>> 0
 * (imul = Math.imul, multiplicacion entera de 32 bits.)
 */
export function semillaDecisor(semilla: number, imperio: number, ronda: number): number {
  let h = semilla >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b) ^ Math.imul(imperio + 1, 0x9e3779b1);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35) ^ Math.imul(ronda, 0x27d4eb2f);
  return (h ^ (h >>> 16)) >>> 0;
}
