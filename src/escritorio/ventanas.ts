import { sfx } from '../style-kit/sfx';

/**
 * Las ventanas del escritorio. En la compu se arrastran y se enciman; en el celular cada una
 * ocupa toda la pantalla (eso lo hace el CSS) y el "atrás" del teléfono la cierra. Cada ventana
 * tiene su dirección (#/sets), así se puede compartir.
 */
export interface Programa {
  id: string;
  titulo: string;
  icono: string;
  w: number;
  h: number;
  /** Arma el contenido. Lo que devuelve corre al cerrar. `resto` es lo que sigue en la dirección (#/raro/<resto>). */
  abrir(cuerpo: HTMLElement, v: Ventana, resto: string): (() => void) | void;
}
export interface Ventana {
  titulo(t: string): void;
  cerrar(): void;
}
interface Abierta extends Ventana {
  p: Programa;
  marco: HTMLElement;
  boton: HTMLElement;
  resto: string;
  fin: (() => void) | void;
}

export function h<K extends keyof HTMLElementTagNameMap>(tag: K, props: Record<string, unknown> = {}, ...hijos: (Node | string | null)[]): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k in e && k !== 'list') (e as unknown as Record<string, unknown>)[k] = v;
    else e.setAttribute(k, String(v));
  }
  e.append(...hijos.filter((x): x is Node | string => x !== null));
  return e;
}
export const img = (n: string, props: Record<string, unknown> = {}) => h('img', { src: `/escritorio/${n}.webp`, alt: '', draggable: false, ...props });

const abiertas = new Map<string, Abierta>();
const programas = new Map<string, Programa>();
export const capa = h('div', { className: 'ventanas' });
export const tareas = h('div', { className: 'tareas' });
let z = 10, corrida = 0;
export const esCelu = () => window.matchMedia('(max-width: 700px), (max-height: 480px)').matches;

const ruta = () => location.hash.replace(/^#\/?/, '');
/** Abre un programa (o lo trae al frente). */
export const ir = (r: string) => {
  if (ruta() === r) atender();
  else location.hash = `#/${r}`;
};

function traer(a: Abierta) {
  a.marco.hidden = false;
  a.marco.style.zIndex = String(++z);
  for (const o of abiertas.values()) {
    o.marco.classList.toggle('activa', o === a);
    o.boton.classList.toggle('on', o === a);
  }
}
function limpiarRuta() {
  if (ruta()) history.replaceState(null, '', location.pathname);
}
function minimizar(a: Abierta) {
  a.marco.hidden = true;
  a.boton.classList.remove('on');
  limpiarRuta();
}
function cerrar(a: Abierta) {
  if (!abiertas.delete(a.p.id)) return;
  a.fin?.();
  a.marco.remove();
  a.boton.remove();
  if (ruta().split('/')[0] === a.p.id) limpiarRuta();
}

function crear(p: Programa, resto: string): Abierta {
  sfx.open();
  const txt = h('span', { className: 'txt' }, p.titulo);
  const mini = (cls: string, label: string, run: () => void) => h('button', { type: 'button', className: `ctl ${cls}`, 'aria-label': label, onclick: () => { (cls === 'x' ? sfx.close : sfx.back)(); run(); } });
  const barra = h('header', { className: 'barra' }, img(p.icono), txt,
    mini('min', 'Minimizar', () => minimizar(a)), mini('max', 'Maximizar', () => marco.classList.toggle('grande')), mini('x', 'Cerrar', () => cerrar(a)));
  const cuerpo = h('div', { className: `cuerpo p-${p.id}` });
  const marco = h('section', { className: 'ventana', role: 'dialog', 'aria-label': p.titulo }, barra, cuerpo);
  const btxt = h('span', {}, p.titulo);
  const boton = h('button', { type: 'button', className: 'tarea', title: p.titulo, onclick: () => (marco.hidden || !marco.classList.contains('activa') ? ir(a.resto ? `${p.id}/${a.resto}` : p.id) : minimizar(a)) }, img(p.icono), btxt);
  const W = innerWidth, H = innerHeight - 40, w = Math.min(p.w, W - 24), alto = Math.min(p.h, H - 24);
  corrida = (corrida + 1) % 6;
  Object.assign(marco.style, { width: `${w}px`, height: `${alto}px`, left: `${Math.max(8, Math.min(W - w - 8, (W - w) / 2 + (corrida - 2) * 26))}px`, top: `${Math.max(6, Math.min(H - alto - 6, (H - alto) / 2 + (corrida - 2) * 20))}px` });
  const a: Abierta = {
    p, marco, boton, resto, fin: undefined,
    titulo(t) { txt.textContent = btxt.textContent = t; },
    cerrar: () => cerrar(a),
  };
  marco.addEventListener('pointerdown', () => { if (!marco.classList.contains('activa')) traer(a); });
  barra.addEventListener('dblclick', (e) => { if (!(e.target as Element).closest('button')) marco.classList.toggle('grande'); });
  barra.addEventListener('pointerdown', (e) => {
    if ((e.target as Element).closest('button') || esCelu() || marco.classList.contains('grande')) return;
    const dx = e.clientX - marco.offsetLeft, dy = e.clientY - marco.offsetTop;
    barra.setPointerCapture(e.pointerId);
    document.documentElement.classList.add('arrastrando');
    const mover = (m: PointerEvent) => {
      marco.style.left = `${Math.max(80 - marco.offsetWidth, Math.min(innerWidth - 80, m.clientX - dx))}px`;
      marco.style.top = `${Math.max(0, Math.min(innerHeight - 74, m.clientY - dy))}px`;
    };
    const soltar = () => {
      barra.removeEventListener('pointermove', mover);
      document.documentElement.classList.remove('arrastrando');
    };
    barra.addEventListener('pointermove', mover);
    barra.addEventListener('pointerup', soltar, { once: true });
    barra.addEventListener('pointercancel', soltar, { once: true });
  });
  capa.append(marco);
  tareas.append(boton);
  abiertas.set(p.id, a);
  a.fin = p.abrir(cuerpo, a, resto);
  return a;
}

/** Lleva la pantalla a lo que dice la dirección. */
function atender() {
  const [id, ...mas] = ruta().split('/');
  const resto = mas.join('/');
  const p = programas.get(id);
  if (!p) {
    // El "atrás" del celular vuelve al escritorio.
    if (esCelu()) [...abiertas.values()].filter((a) => !a.marco.hidden).forEach(cerrar);
    return;
  }
  let a = abiertas.get(id);
  if (a && a.resto !== resto) {
    a.fin?.();
    const cuerpo = a.marco.querySelector<HTMLElement>('.cuerpo')!;
    cuerpo.replaceChildren();
    cuerpo.scrollTop = 0;
    a.resto = resto;
    a.fin = p.abrir(cuerpo, a, resto);
  }
  a ??= crear(p, resto);
  traer(a);
}

export function arrancar(lista: Programa[]) {
  lista.forEach((p) => programas.set(p.id, p));
  addEventListener('hashchange', atender);
  addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    const top = [...abiertas.values()].find((a) => a.marco.classList.contains('activa') && !a.marco.hidden);
    if (top) cerrar(top);
  });
  if (ruta()) atender();
}
