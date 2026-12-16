/**
 * IA basica: juega con sentido comun y usa el mercado central.
 * Toda la logica esta en comun.ts (compartida con la autarquica).
 */
import type { Decisor } from '../nucleo/index.ts';
import { crearDecisor } from './comun.ts';

export const iaBasica: Decisor = crearDecisor({ usarMercado: true });
