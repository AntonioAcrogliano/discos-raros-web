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

const SETS = 'dr-sets';
/**
 * Los sets. YouTube a veces tarda: mientras contesta, a los dos segundos van los de la última visita (o los
 * que vienen con el sitio), y `alLlegar` avisa cuando están los de verdad.
 */
export async function sets(alLlegar?: (l: SetInfo[]) => void): Promise<SetInfo[]> {
  const deVerdad = fetchSets().then((l) => {
    try { localStorage.setItem(SETS, JSON.stringify(l)); } catch { /* sin lugar */ }
    return l;
  });
  const pronto = await Promise.race([deVerdad.catch(() => null), new Promise<null>((r) => setTimeout(() => r(null), 2000))]);
  if (pronto?.length) return pronto;
  deVerdad.then((l) => l.length && alLlegar?.(l)).catch(() => { /* quedan los guardados */ });
  try {
    const g = JSON.parse(localStorage.getItem(SETS) ?? '[]') as SetInfo[];
    if (g.length && g.every((s) => s.id && s.name && s.thumb)) return g;
  } catch { /* se usan los del sitio */ }
  return import('../../server/sets').then((m) => m.snapshot()).catch(() => []);
}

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
