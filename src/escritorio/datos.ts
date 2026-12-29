import type { Raro, SetInfo } from '../../shared/look';
import { type PistaData, fetchPista, fetchSets } from '../api';

/** Lo que comparten las ventanas del escritorio: la gente de la pista, tu raro y los sets. */
export const datos = { total: 0, raros: [] as Raro[], mine: null as Raro | null, listo: false };
const oyentes = new Set<() => void>();
const avisar = () => oyentes.forEach((f) => f());

export const alCambiar = (f: () => void) => {
  oyentes.add(f);
  return () => void oyentes.delete(f);
};

export const pista: Promise<void> = fetchPista()
  .then((d: PistaData) => void Object.assign(datos, d))
  .catch(() => {})
  .then(() => {
    datos.listo = true;
    avisar();
  });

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
const TILDES: Record<string, string> = { ANGEL: 'Ángel', CABEZON: 'Cabezón', HELICOPTERO: 'Helicóptero', '3D': '3D' };
