import { type Look, validLook } from '../../shared/look';
import { type Puestos, type Records, TABLAS, TABLA_KEYS, type Tabla, limpiarRecords } from '../../shared/records';
import { api, deviceId } from '../api';
import { sfx } from '../style-kit/sfx';
import { alCambiar, datos, pista } from './datos';
import { type Ventana, h, ir, noAnda } from './ventanas';

/**
 * Los récords. Los tuyos quedan en tu aparato aunque no tengas raro; el que tiene, además entra
 * en la tabla de todos. Si te armás el raro después, lo que ya habías hecho sube igual.
 */
const GUARDADO = 'dr-records';
export const mios = (): Records => {
  try { return limpiarRecords(JSON.parse(localStorage.getItem(GUARDADO) ?? '{}')); } catch { return {}; }
};
/** Anota el puntaje si es tu mejor. Dice si fue récord. */
export function anotar(t: Tabla, puntos: number) {
  const r = mios(), antes = r[t], v = Math.max(puntos, TABLAS[t].menos ? TABLAS[t].min : 0);
  if (!v || (antes !== undefined && (TABLAS[t].menos ? v >= antes : v <= antes))) return false;
  try { localStorage.setItem(GUARDADO, JSON.stringify({ ...r, [t]: v })); } catch { /* sin lugar */ }
  return true;
}

/** Trae la tabla; si tenés raro y récords, de paso los sube. */
export async function tabla(): Promise<Puestos> {
  await pista();
  const r = mios();
  const x = datos.mine && Object.keys(r).length
    ? await api<{ tabla: Puestos }>('/api/records', { method: 'POST', body: JSON.stringify({ device: deviceId(), records: r }) })
    : await api<{ tabla: Puestos }>('/api/records');
  return x.tabla;
}
/** En qué puesto de la tabla quedaste (0: no entraste). */
export const miPuesto = (p: Puestos, t: Tabla) => p[t].findIndex((x) => x.raro.id === datos.mine?.id) + 1;

export function abrirRecords(cuerpo: HTMLElement, _v: Ventana, resto: string) {
  let cual: Tabla = TABLA_KEYS.includes(resto as Tabla) ? (resto as Tabla) : 'patova', puestos: Puestos | null = null, cerrado = false, vez = 0;
  const lista = h('ol', { className: 'podio' }), pie = h('div', { className: 'pie-podio' });
  const solapas = TABLA_KEYS.map((k) => h('button', { type: 'button', role: 'tab', onclick: () => { cual = k; sfx.select(); history.replaceState(history.state, '', `#/records/${k}`); ver(); lista.scrollTop = 0; } }, TABLAS[k].nombre));
  const cara = (look: Look | null) => {
    const c = h('canvas', { width: 120, height: 150 });
    if (look) void import('./estudio').then((m) => m.foto(look, c)).catch(() => { /* sin 3D */ });
    return c;
  };
  const ver = () => {
    solapas.forEach((b, i) => b.setAttribute('aria-selected', String(TABLA_KEYS[i] === cual)));
    if (!puestos) return;
    const t = TABLAS[cual], filas = puestos[cual], mio = mios()[cual];
    lista.replaceChildren(...filas.map(({ raro, puntos }, i) => h('li', { className: raro.id === datos.mine?.id ? 'mio' : '' },
      h('button', { type: 'button', onclick: () => ir(`raro/${raro.id}`) }, h('i', {}, String(i + 1)), cara(validLook(raro.look)), h('span', {}, raro.name), h('b', {}, `${puntos.toLocaleString('es-AR')}${t.unidad}`)))));
    if (!filas.length) lista.append(h('li', { className: 'cargando' }, 'Todavía no jugó nadie.'));
    pie.replaceChildren(
      ...(mio !== undefined && !miPuesto(puestos, cual) ? [h('span', {}, `Lo tuyo: ${mio}${t.unidad}`)] : []),
      ...(!datos.mine && !datos.fallo ? [h('button', { type: 'button', className: 'xp fuerte', onclick: () => ir('crear') }, 'Armá tu raro para entrar')] : []),
      h('button', { type: 'button', className: 'xp verde', onclick: () => ir(cual === 'facil' || cual === 'dificil' ? 'buscararos' : cual) }, 'Jugar'));
  };
  const traer = () => {
    const esta = ++vez;
    if (!puestos) lista.replaceChildren(h('li', { className: 'cargando' }, 'Cargando...'));
    tabla().then((p) => { if (!cerrado && esta === vez) { puestos = p; ver(); } }).catch(() => { if (!cerrado && esta === vez && !puestos) lista.replaceChildren(h('li', {}, noAnda(traer))); });
  };
  cuerpo.append(h('div', { className: 'solapas', role: 'tablist' }, ...solapas), lista, pie);
  ver();
  traer();
  // Si se arma el raro con la tabla abierta, entra en el momento.
  let quien = datos.mine;
  const dejar = alCambiar(() => { if (datos.mine !== quien) { quien = datos.mine; traer(); } });
  // Al volver de jugar, la tabla se pone al día.
  const vuelve = () => { if (/^#\/records/.test(location.hash)) traer(); };
  addEventListener('hashchange', vuelve);
  return () => { cerrado = true; dejar(); removeEventListener('hashchange', vuelve); };
}
