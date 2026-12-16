/**
 * API PÚBLICA DEL NÚCLEO — Hito 1
 *
 * Lo único que mapa, ia, sim y ui pueden importar del núcleo es este archivo,
 * tipos.ts y azar.ts. La implementación va en archivos aparte dentro de src/nucleo/
 * y se reexporta desde acá.
 *
 * =====================================================================
 * CÓMO SE RESUELVE UNA RONDA (resolverRonda)
 * =====================================================================
 * Entrada: el Estado de la ronda R y un Plan por imperio (planes[i] es el del imperio i).
 * Salida: el Estado de la ronda R+1 (o el final) y la lista de Eventos. No modifica la entrada.
 * Si estado.terminado es true, lanza un error.
 *
 * Paso 0 — Clima. Evento 'clima' con el clima real de la ronda R.
 *
 * Paso 1 — Órdenes inmediatas. Se recorre a los imperios en orden de id y, dentro de cada
 *   plan, las órdenes en el orden dado. Cada orden se valida con validarOrden contra el
 *   estado tal como quedó después de las órdenes anteriores. Si no es válida: evento
 *   'rechazo' con el motivo, y se sigue con la próxima.
 *   - asignar: reemplaza trabajo y enObra de la ciudad.
 *   - construir / mejorar: descuenta el costo del depósito y crea la obra con hecho = 0.
 *   - fundar: descuenta costo y moneda, crea la ciudad (nivel 1, población inicial de reglas,
 *     sin asignar). Su territorio es su región más las regiones vecinas que no estén en el
 *     territorio de ninguna otra ciudad. Evento 'fundacion'.
 *   - crecer: queda anotado para el paso 6.
 *   - mercado: queda anotada para el paso 3.
 *   Dos imperios no pueden fundar en la misma región ni en regiones cuyo territorio se pise:
 *   como se resuelve en orden de id, el segundo recibe 'rechazo'. Para que eso no favorezca
 *   siempre al mismo, el orden de los imperios en este paso ROTA: en la ronda R empieza el
 *   imperio (R − 1) mod cantidad.
 *
 * Paso 2 — Producción. Por cada ciudad: sus pobladores hambrientos no trabajan. Se quitan
 *   primero de la obra y después del final de la lista `trabajo` (solo para el cálculo de
 *   esta ronda; la asignación guardada no cambia). Cada región trabajada rinde
 *   max(0, calidad + efecto del clima sobre ese bien). Va al depósito del imperio.
 *   Un evento 'produccion' por imperio y bien (solo si la cantidad es mayor que 0).
 *
 * Paso 3 — Mercado. Todas las órdenes se ejecutan al precio de apertura (mercado.precio).
 *   Por imperio, en el orden de su plan, hasta agotar su cupo (cupoMercado). Cada orden se
 *   recorta a lo posible: cupo restante; en una venta, lo que hay en depósito; en una compra,
 *   lo que alcanza a pagar. Si después del recorte queda en 0, no hay evento.
 *   - Compra de n: paga ceil(n × precio).
 *   - Venta de n: cobra floor(n × precio × (1 − diferencial)).
 *   Evento 'mercado' por operación (cantidad con signo; moneda con signo: negativa si pagó).
 *   Después, por cada bien, con N = neto comprado entre todos (compras − ventas):
 *     p1 = precio × (1 + sensibilidad × N)
 *     p2 = p1 + reversion × (base − p1)
 *     nuevo = limitar(p2, base × pisoFactor, base × techoFactor), redondeado a 2 decimales
 *   precioAnterior pasa a ser el precio de apertura de R. Evento 'precio' si cambió.
 *
 * Paso 4 — Obras. Por cada ciudad con obra: hecho += pobladores en obra que no están
 *   hambrientos. Si hecho >= total: se aplica (se suma el edificio, o sube el nivel), la
 *   obra pasa a null, enObra pasa a 0 y se emite 'obraTerminada'.
 *
 * Paso 5 — Alimentación. Por imperio: necesita (población total × grano por poblador).
 *   Come lo que haya. Evento 'consumo'. Si falta, los pobladores sin comer se reparten de a
 *   uno entre sus ciudades, empezando por la de mayor población (desempate: menor id) y
 *   dando vueltas, sin pasar la población de cada una. Eso define `hambrientos` de cada
 *   ciudad para la ronda siguiente (evento 'hambre' por ciudad afectada). Si no falta,
 *   hambrientos = 0 en todas.
 *
 * Paso 6 — Crecimiento. Por cada orden 'crecer' anotada, en orden: se cumple si el imperio
 *   no tuvo hambre en esta ronda, la ciudad está por debajo de su tope y el depósito tiene
 *   el grano que cuesta (factor × población actual). Descuenta, población += 1 (queda
 *   ocioso). Evento 'crecimiento'. Si no se cumple, se ignora sin evento.
 *
 * Paso 7 — Depósito. Por imperio y bien: lo que supere el tope (topeDeposito) se pierde.
 *   Evento 'desperdicio'.
 *
 * Paso 8 — Cierre. Si algún imperio llegó a PRESTIGIO_META, o R === RONDAS_MAX: terminado.
 *   Gana el de mayor prestigio; desempata la mayor moneda; después, el menor id. Evento 'fin'.
 *   Si no terminó: ronda = R + 1.
 *
 * =====================================================================
 * CUÁNDO UNA ORDEN ES VÁLIDA (validarOrden)
 * =====================================================================
 * Devuelve null si es válida, o un motivo corto en castellano si no.
 * - Común: la ciudad existe y es del imperio.
 * - asignar: todas las regiones están en el territorio de la ciudad, sin repetir;
 *   enObra >= 0 y entero; enObra > 0 solo si hay obra; trabajo.length + enObra <= población.
 * - construir: no hay obra en curso; la ciudad no tiene ya ese edificio; hay espacio
 *   (edificios < espacios del nivel); el depósito cubre el costo.
 * - mejorar: no hay obra en curso; existe la mejora al nivel siguiente en reglas;
 *   población >= mínima; el depósito cubre el costo.
 * - crecer: la ciudad está por debajo de su tope. (El grano se verifica en el paso 6.)
 * - fundar: la región no está en el territorio de ninguna ciudad; está a distancia por
 *   tierra <= FUNDAR.distanciaTierra de la región de alguna ciudad propia, O es costera y
 *   el imperio tiene alguna ciudad en región costera (en ese caso se suma el recargo);
 *   el depósito cubre el costo y la moneda alcanza. Si valen las dos vías, no hay recargo.
 * - mercado: cantidad entera distinta de 0. (Los recortes son del paso 3.)
 */
import type {
  DesglosePrestigio,
  Estado,
  ImperioId,
  Mapa,
  Orden,
  Plan,
  ResultadoRonda,
  Vista,
} from './tipos.ts';

export type * from './tipos.ts';
export { BIENES, BIENES_BASICOS, BIENES_ELABORADOS } from './tipos.ts';
export { Azar } from './azar.ts';

/**
 * Arma el estado inicial. Cada imperio recibe INICIO (moneda, depósito) y una capital de
 * nivel 1 en mapa.inicios[i], con la población inicial sin asignar. El territorio de cada
 * capital se reclama en orden de id. Genera el clima de todas las rondas y sus pronósticos.
 */
export function crearPartida(_opciones: { semilla: number; mapa: Mapa }): Estado {
  throw new Error('no implementado');
}

export function validarOrden(_estado: Estado | Vista, _imperio: ImperioId, _orden: Orden): string | null {
  throw new Error('no implementado');
}

export function resolverRonda(_estado: Estado, _planes: readonly Plan[]): ResultadoRonda {
  throw new Error('no implementado');
}

export function prestigio(_estado: Estado, _imperio: ImperioId): DesglosePrestigio {
  throw new Error('no implementado');
}

/** Lo que el imperio puede ver. Es lo único que reciben la IA y la interfaz. */
export function vista(_estado: Estado, _imperio: ImperioId): Vista {
  throw new Error('no implementado');
}

/** Tope de depósito por bien del imperio (base + almacenes de todas sus ciudades). */
export function topeDeposito(_estado: Estado | Vista, _imperio: ImperioId): number {
  throw new Error('no implementado');
}

/** Unidades de mercado que el imperio puede operar por ronda. */
export function cupoMercado(_estado: Estado | Vista, _imperio: ImperioId): number {
  throw new Error('no implementado');
}
