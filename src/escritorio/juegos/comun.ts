import { LOOK, type Look, randomLook } from '../../../shared/look';
import { datos, pista } from '../datos';
import { sfx } from '../../style-kit/sfx';
import { h } from '../ventanas';

/** Lo que comparten los juegos que se juegan adentro del escritorio (Buscararos, Trencito y Patova). */

const GUARDADO = 'dr-records';
const leer = (): Record<string, number> => {
  try { return JSON.parse(localStorage.getItem(GUARDADO) ?? '{}') ?? {}; } catch { return {}; }
};
export const record = (juego: string): number => Number(leer()[juego]) || 0;
/** Anota el puntaje si es el mejor (`menos`: gana el más bajo, como en un tiempo). Dice si fue récord. */
export function anotar(juego: string, puntos: number, menos = false) {
  const antes = record(juego);
  if (antes ? (menos ? puntos >= antes : puntos <= antes) : !puntos) return false;
  try { localStorage.setItem(GUARDADO, JSON.stringify({ ...leer(), [juego]: puntos })); } catch { /* sin lugar */ }
  return true;
}

/** El cartel del medio: para arrancar y para el final. */
export function cartel(titulo: string, abajo: string, boton: string, run: () => void) {
  const b = h('button', { type: 'button', className: 'xp verde', onclick: () => { c.remove(); run(); } }, boton);
  const c = h('div', { className: 'cartel', role: 'group' }, h('b', { role: 'status' }, titulo), abajo ? h('span', {}, abajo) : null, b);
  return c;
}

/** ¿La ventana del juego está a la vista y al frente? Si no, el juego espera. */
export const alFrente = (cuerpo: HTMLElement) => !document.hidden && cuerpo.closest('.ventana.activa:not([hidden])') !== null;
/** La tecla es para este juego (y no para escribir en otra ventana ni un atajo). */
export const esMia = (e: KeyboardEvent, cuerpo: HTMLElement) => !e.ctrlKey && !e.metaKey && !e.altKey && alFrente(cuerpo) && !(e.target as Element).matches('input, select, textarea');

const CUADROS = 16;
export interface Actor {
  nombre: string;
  frase: string;
  look: Look;
  /** Su baile, en una tira. Vacía hasta que se lo saca con el 3D: mientras, va un muñequito. */
  hoja: HTMLCanvasElement | null;
}
let actores: Actor[] | null = null;
/** Diez raros de la pista (el tuyo primero) para poner en los juegos. Se sacan una sola vez. */
export async function reparto(): Promise<Actor[]> {
  if (actores) return actores;
  await Promise.race([pista(), new Promise((r) => setTimeout(r, 2500))]);
  if (actores) return actores;
  const otros = datos.raros.filter((r) => r.id !== datos.mine?.id).sort(() => Math.random() - 0.5);
  const gente = [...(datos.mine ? [datos.mine] : []), ...otros].slice(0, 10);
  const lista: Actor[] = gente.map((r) => ({ nombre: r.name, frase: r.phrase ?? '', look: r.look, hoja: null }));
  while (lista.length < 10) lista.push({ nombre: '', frase: '', look: randomLook(), hoja: null });
  actores = lista;
  void import('../estudio').then(async ({ tira }) => {
    for (const a of lista) {
      const c = h('canvas');
      await tira(a.look, c, CUADROS);
      a.hoja = c;
    }
  }).catch(() => { /* sin 3D: quedan los muñequitos */ });
  return lista;
}

/** Dibuja un raro parado en (x, y). `tiempo` son beats: a los 4 da la vuelta. */
export function pintarRaro(g: CanvasRenderingContext2D, a: Actor, tiempo: number, x: number, y: number, alto: number) {
  const w = alto * 0.8;
  if (a.hoja) {
    const n = Math.floor((((tiempo % 4) + 4) % 4) * CUADROS / 4) % CUADROS;
    return g.drawImage(a.hoja, n * 120, 0, 120, 150, x - w / 2, y - alto * 0.93, w, alto);
  }
  const k = alto / 20, sube = Math.abs(Math.sin(tiempo * Math.PI)) * k;
  const caja = (c: string, px: number, py: number, an: number, al: number) => { g.fillStyle = c; g.fillRect(x + px * k, y + py * k - sube, an * k, al * k); };
  caja(LOOK.pantalon[a.look.pantalon], -2.5, -6, 2, 6);
  caja(LOOK.pantalon[a.look.pantalon], 0.5, -6, 2, 6);
  caja(LOOK.remera[a.look.remera], -3, -12, 6, 6);
  caja(LOOK.piel[a.look.piel], -2.5, -17, 5, 5);
  caja(LOOK.peloColor[a.look.peloColor], -2.5, -18, 5, 2);
}

/** Pasa el resultado al cartel del final. */
export function final(juego: string, puntos: number, texto: string, otra: () => void, menos = false, unidad = '') {
  const nuevo = anotar(juego, puntos, menos), mejor = record(juego);
  if (nuevo) setTimeout(sfx.start, 700);
  return cartel(texto, nuevo ? '¡Récord!' : mejor ? `Récord: ${mejor}${unidad}` : '', 'Otra vez', otra);
}
