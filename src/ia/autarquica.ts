/**
 * IA autarquica: igual que la basica en todo, pero NUNCA usa el mercado (ni ordenes de
 * compra o venta, ni edificio Mercado). Es el control para medir cuanto vale comerciar.
 */
import type { Decisor } from '../nucleo/index.ts';
import { crearDecisor } from './comun.ts';

export const iaAutarquica: Decisor = crearDecisor({ usarMercado: false });
