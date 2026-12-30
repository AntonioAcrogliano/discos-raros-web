import { LOOK, type Look, randomLook } from '../../../shared/look';
import { TABLAS, type Tabla } from '../../../shared/records';
import { datos, pista } from '../datos';
import { anotar, miPuesto, mios, tabla } from '../records';
import { sfx } from '../../style-kit/sfx';
import { h, ir } from '../ventanas';

/** Lo que comparten los juegos que se juegan adentro del escritorio (Buscararos, Trencito, Patova y Pinball). */

/** "Récord: 12", o nada si todavía no hay. */
export const tuRecord = (t: Tabla) => (mios()[t] === undefined ? '' : `Récord: ${mios()[t]!.toLocaleString('es-AR')}${TABLAS[t].unidad}`);
/** Anota el resultado y lo sube. Devuelve qué decir; si entró en la tabla de todos, avisa el puesto por `puesto`. */
export function resultado(t: Tabla, puntos: number, puesto: (texto: string) => void) {
  const nuevo = anotar(t, puntos);
  if (nuevo) {
    void tabla().then((p) => { const n = miPuesto(p, t); if (n) puesto(`¡Récord! Puesto ${n}`); }).catch(() => { /* sin red: sube la próxima */ });
  }
  return nuevo ? '¡Récord!' : tuRecord(t);
}
export const aLaTabla = (t: () => Tabla) => h('button', { type: 'button', className: 'xp copa', 'aria-label': 'Tabla de récords', onclick: () => { sfx.select(); ir(`records/${t()}`); } }, h('img', { src: '/escritorio/records.webp', alt: '' }));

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

/** El cartel del final, con el récord y el acceso a la tabla. */
export function final(t: Tabla, puntos: number, texto: string, otra: () => void) {
  const abajo = h('span', { role: 'status' }), c = cartel(texto, '', 'Otra vez', otra);
  abajo.textContent = resultado(t, puntos, (x) => (abajo.textContent = x));
  if (abajo.textContent.startsWith('¡')) setTimeout(sfx.start, 700);
  c.querySelector('b')!.after(abajo);
  c.append(aLaTabla(() => t));
  return c;
}
