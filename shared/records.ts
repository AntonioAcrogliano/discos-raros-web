import type { Raro } from './look.js';

/** Los juegos que tienen tabla. `menos`: gana el puntaje más bajo (un tiempo). Fuera de [min, max] no se anota: es trampa. */
export const TABLAS = {
  patova: { nombre: 'Patova', menos: false, min: 1, max: 600, unidad: '' },
  trencito: { nombre: 'Trencito', menos: false, min: 1, max: 300, unidad: '' },
  pinball: { nombre: 'Pinball', menos: false, min: 10, max: 50000000, unidad: '' },
  facil: { nombre: 'Buscararos fácil', menos: true, min: 2, max: 5999, unidad: ' s' },
  dificil: { nombre: 'Buscararos difícil', menos: true, min: 6, max: 5999, unidad: ' s' },
} as const;
export type Tabla = keyof typeof TABLAS;
export const TABLA_KEYS = Object.keys(TABLAS) as Tabla[];
/** Los mejores puntajes de un raro. `fuera`: lo sacaron de la tabla desde el admin, y no vuelve a entrar. */
export type Records = Partial<Record<Tabla, number>> & { fuera?: true };
/** Una fila de la tabla. */
export interface Puesto { raro: Raro; puntos: number }
export type Puestos = Record<Tabla, Puesto[]>;
export const PUESTOS = 10;

/** Lo que haya de válido en un pedido o en un guardado. */
export function limpiarRecords(x: unknown): Records {
  const out: Records = {};
  if (!x || typeof x !== 'object') return out;
  const o = x as Record<string, unknown>;
  if (o.fuera === true) return { fuera: true };
  for (const k of TABLA_KEYS) {
    const v = o[k];
    if (typeof v === 'number' && Number.isInteger(v) && v >= TABLAS[k].min && v <= TABLAS[k].max) out[k] = v;
  }
  return out;
}
/** Junta dos: de cada juego queda el mejor. */
export function mejores(a: Records, b: Records): Records {
  if (a.fuera) return a;
  const out: Records = { ...a };
  for (const k of TABLA_KEYS) {
    const v = b[k], w = out[k];
    if (v !== undefined && (w === undefined || (TABLAS[k].menos ? v < w : v > w))) out[k] = v;
  }
  return out;
}
