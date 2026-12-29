import type { Raro, SetInfo } from '../../shared/look';
import { type PistaData, fetchPista, fetchSets } from '../api';

/** Lo que comparten las ventanas del escritorio: la gente de la pista, tu raro y los sets. */
export const datos = { total: 0, raros: [] as Raro[], mine: null as Raro | null, listo: false, fallo: false };
const oyentes = new Set<() => void>();
const avisar = () => oyentes.forEach((f) => f());

export const alCambiar = (f: () => void) => {
  oyentes.add(f);
  return () => void oyentes.delete(f);
};

let pedido: Promise<void> | null = null;
/** La gente de la pista y tu raro. Se pide una vez; si falló, el próximo que la necesite prueba de nuevo. */
export const pista = (): Promise<void> => (pedido ??= fetchPista()
  .then((d: PistaData) => void Object.assign(datos, d, { fallo: false }))
  .catch(() => {
    datos.fallo = true;
    pedido = null;
  })
  .then(() => {
    datos.listo = true;
    avisar();
  }));
addEventListener('online', () => datos.fallo && void pista());

export const sets = (): Promise<SetInfo[]> => fetchSets().catch(() => []);

export function guardado(raro: Raro, total: number) {
  datos.mine = raro;
  datos.total = total;
  datos.raros = [raro, ...datos.raros.filter((r) => r.id !== raro.id)];
  avisar();
}

/** "MANOS ARRIBA" → "Manos arriba": en las ventanas no se grita. */
export const minus = (s: string) => TILDES[s] ?? s.charAt(0) + s.slice(1).toLocaleLowerCase('es');
/** Los nombres vienen sin tilde por la fuente del boliche; acá sí van. */
const TILDES: Record<string, string> = { ANGEL: 'Ángel', 'ALAS DE ANGEL': 'Alas de ángel', CABEZON: 'Cabezón', HELICOPTERO: 'Helicóptero', ARNES: 'Arnés', REMERON: 'Remerón', PUAS: 'Púas', CORAZON: 'Corazón', ESCOCES: 'Escocés', CHUPETIN: 'Chupetín', DR: 'DR', '3D': '3D' };
