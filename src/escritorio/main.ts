import { CHAT_MAX, type SetInfo } from '../../shared/look';
import { chat } from '../chat';
import { REDES } from '../redes';
import { sfx, sonido, unlockAudio } from '../style-kit/sfx';
import { alCambiar, datos, pista, sets } from './datos';
import './escritorio.css';
import { FOTOS } from './fotos';
import { montarPaint } from './paint';
import { abrirPerfil, abrirRaros } from './raros';
import { musica } from './musica';
import { montarReproductor } from './reproductor';
import { abrirRitmos } from './ritmos';
import { abrirRecords } from './records';
import { soltarRaros } from './sueltos';
import { type Programa, arrancar, capa, h, img, ir, noAnda, tareas } from './ventanas';

/**
 * El escritorio: la portada del sitio, una compu de 2001 desde donde se va a todos lados.
 * Es liviana a propósito (HTML y dibujos hechos en Blender): el 3D se baja recién al armar tu
 * raro, al mirar perfiles o al entrar al boliche (boliche.html).
 */

// Los links viejos a los juegos y a la foto del raro siguen andando: eso vive en el boliche.
const vieja = /^#\/(pelea|futbol|compartir)$/.exec(location.hash);
if (vieja) location.replace(`/boliche.html${vieja[1] === 'compartir' ? '' : '?directo'}${location.hash}`);

const aBoliche = (extra = '') => {
  sfx.open();
  document.documentElement.classList.add('saliendo');
  setTimeout(() => location.assign(`/boliche.html${extra}`), 420);
};
// Volver con el "atrás" del navegador trae la página como quedó: sin el telón.
addEventListener('pageshow', () => document.documentElement.classList.remove('saliendo'));
addEventListener('pointerdown', unlockAudio, { once: true });

const deRed = (n: string) => (n === 'YOUTUBE' ? 'YouTube' : n.charAt(0) + n.slice(1).toLowerCase());
const externo = (href: string, cls: string, ...hijos: (Node | string)[]) => h('a', { href, className: cls, target: '_blank', rel: 'noopener' }, ...hijos);

// --- Sets -------------------------------------------------------------------------------------
function abrirSets(cuerpo: HTMLElement, _v: unknown, cual: string) {
  const pantalla = h('div', { className: 'pantalla' }), titulo = h('strong'), yt = externo('https://www.youtube.com/@discosraros', 'xp', 'YouTube');
  const lista = h('div', { className: 'lista' }, h('p', { className: 'cargando' }, 'Cargando...')), genero = h('select', { 'aria-label': 'Género' });
  let todos: SetInfo[] = [], cerrado = false;
  const poner = (s: SetInfo, sonar: boolean) => {
    titulo.textContent = `#${s.number} ${s.name}`;
    yt.href = s.url;
    lista.querySelectorAll<HTMLElement>('.set').forEach((b) => b.classList.toggle('on', b.dataset.id === s.id));
    if (sonar) musica.ceder('sets', () => poner(s, false));
    if (sonar) pantalla.replaceChildren(h('iframe', { src: `https://www.youtube.com/embed/${s.id}?autoplay=1&playsinline=1&rel=0`, title: s.title, allow: 'autoplay; encrypted-media; picture-in-picture; fullscreen', allowFullscreen: true }));
    else pantalla.replaceChildren(h('button', { type: 'button', className: 'play', 'aria-label': `Poner ${s.name}`, onclick: () => poner(s, true) }, h('img', { src: s.thumb.replace(/\/(mq|sd)default/, '/hqdefault'), alt: '' }), h('i')));
  };
  const pintar = () => {
    const sel = genero.value, ahora = lista.querySelector<HTMLElement>('.set.on')?.dataset.id;
    lista.replaceChildren(...todos.filter((s) => !sel || s.genre === sel).map((s) => h('button', { type: 'button', className: `set${s.id === ahora ? ' on' : ''}`, 'data-id': s.id, onclick: () => { sfx.select(); poner(s, true); } },
      h('img', { src: s.thumb, alt: '', loading: 'lazy' }), h('span', {}, h('b', {}, s.name), h('small', {}, `#${s.number}${s.genre ? ` · ${s.genre}` : ''}`)))));
  };
  genero.addEventListener('change', pintar);
  const azar = h('button', { type: 'button', className: 'xp', onclick: () => { const s = todos[Math.floor(Math.random() * todos.length)]; if (s) poner(s, true); } }, 'Al azar');
  cuerpo.append(h('div', { className: 'reproductor' }, pantalla, h('div', { className: 'mando' }, titulo, azar, yt)), h('div', { className: 'biblioteca' }, genero, lista));
  genero.hidden = true;
  const llegaron = (l: SetInfo[]) => {
    if (cerrado) return;
    const habia = todos.length > 0, sel = genero.value;
    todos = l;
    if (!l.length) return lista.replaceChildren(h('p', { className: 'cargando' }, 'No cargaron.'));
    const g = [...new Set(l.map((s) => s.genre).filter(Boolean))].sort();
    genero.hidden = false;
    genero.replaceChildren(h('option', { value: '' }, 'Todos'), ...g.map((x) => h('option', { value: x }, x)));
    if (g.includes(sel)) genero.value = sel;
    pintar();
    // Llegaron los nuevos y ya había algo puesto: no se lo corta.
    if (habia && pantalla.querySelector('iframe')) return;
    const pedido = l.find((s) => s.id === cual);
    poner(pedido ?? l.find((s) => !s.startsAt || Date.parse(s.startsAt) < Date.now()) ?? l[0], Boolean(pedido));
  };
  void sets(llegaron).then(llegaron);
  return () => { cerrado = true; musica.devolver('sets'); };
}

// --- Fotos ------------------------------------------------------------------------------------
/** Por dónde iba el álbum, para volver al mismo lugar. */
let album = 0;
// Cada foto tiene su dirección (#/fotos/3): el "atrás" del celu vuelve al álbum. Pasar de una a otra no suma pasos.
function abrirFotos(cuerpo: HTMLElement, _v: unknown, cual: string) {
  const grilla = h('div', { className: 'album' });
  const ver = (i: number) => {
    const n = (i + FOTOS.length) % FOTOS.length, f = FOTOS[n];
    const otra = (d: number) => () => { sfx.move(); history.replaceState(history.state, '', `#/fotos/${((n + d + FOTOS.length) % FOTOS.length) + 1}`); ver(n + d); };
    cuerpo.replaceChildren(h('div', { className: 'visor' }, h('img', { src: `/escritorio/fotos/${f.foto}.webp`, alt: f.de, onclick: otra(1) }),
      h('div', { className: 'mando' }, h('button', { type: 'button', className: 'xp', onclick: () => (Number(history.state?.dr) > 1 ? history.back() : ir('fotos')) }, 'Volver'), h('span', {}, f.de), h('button', { type: 'button', className: 'xp', 'aria-label': 'Anterior', onclick: otra(-1) }, '◄'), h('button', { type: 'button', className: 'xp', 'aria-label': 'Siguiente', onclick: otra(1) }, '►'))));
  };
  grilla.append(...FOTOS.map((f, i) => h('button', { type: 'button', onclick: () => { sfx.select(); album = cuerpo.scrollTop; ir(`fotos/${i + 1}`); } }, h('img', { src: `/escritorio/fotos/${f.foto}-c.webp`, alt: '', loading: 'lazy' }), h('span', {}, f.de))));
  const n = Number(cual);
  if (n >= 1 && n <= FOTOS.length) return ver(n - 1);
  cuerpo.append(grilla);
  cuerpo.scrollTop = album;
}

// --- Chat -------------------------------------------------------------------------------------
function abrirChat(cuerpo: HTMLElement) {
  const lista = h('div', { className: 'mensajes', role: 'log', 'aria-live': 'polite' }), pie = h('div', { className: 'escribir' }), gente = h('div', { className: 'gentechat' });
  let ultimo = '';
  const pintar = () => {
    gente.textContent = chat.online ? `${chat.online} en línea` : 'Discos Raros';
    const m = chat.messages, fin = m[m.length - 1]?.id ?? (chat.failed ? '!' : chat.loaded ? '-' : '');
    if (fin && fin === ultimo) return;
    if (ultimo.length > 1 && m[m.length - 1]?.raro !== datos.mine?.id) sfx.message();
    const abajo = !ultimo || lista.scrollHeight - lista.scrollTop - lista.clientHeight < 40;
    ultimo = fin;
    lista.replaceChildren(...(m.length ? m.map((x) => h('p', { className: x.raro === datos.mine?.id ? 'mio' : '' }, h('button', { type: 'button', onclick: () => ir(`raro/${x.raro}`) }, x.name), h('span', {}, x.text))) : [h('p', { className: 'cargando' }, chat.failed ? 'No hay conexión.' : chat.loaded ? 'Nadie escribió todavía.' : 'Cargando...')]));
    if (abajo) lista.scrollTop = lista.scrollHeight;
  };
  const armarPie = () => {
    if (pie.querySelector('input') && datos.mine) return;
    if (!datos.mine && (!datos.listo || datos.fallo)) return pie.replaceChildren();
    if (!datos.mine) return pie.replaceChildren(h('button', { type: 'button', className: 'xp fuerte', onclick: () => ir('crear') }, 'Armá tu raro para escribir'));
    const t = h('input', { maxLength: CHAT_MAX, placeholder: 'Mensaje', autocomplete: 'off', enterKeyHint: 'send', 'aria-label': 'Mensaje' }), b = h('button', { type: 'submit', className: 'xp fuerte' }, 'Enviar'), dice = h('small', { role: 'status' });
    const f = h('form', {}, t, b, dice);
    f.addEventListener('submit', (e) => {
      e.preventDefault();
      if (!t.value.trim() || b.disabled) return;
      b.disabled = true;
      dice.textContent = '';
      chat.send(t.value.trim()).then(() => { t.value = ''; lista.scrollTop = lista.scrollHeight; }).catch((x: Error) => (dice.textContent = x.message)).finally(() => { b.disabled = false; t.focus(); });
    });
    pie.replaceChildren(f);
  };
  cuerpo.append(gente, lista, pie);
  chat.start();
  chat.setOpen(true);
  const dejar = [chat.subscribe(pintar), alCambiar(() => { armarPie(); ultimo = ''; pintar(); })];
  armarPie();
  pintar();
  return () => {
    chat.setOpen(false);
    dejar.forEach((f) => f());
  };
}

// --- Juegos y quiénes somos ---------------------------------------------------------------------
function abrirJuegos(cuerpo: HTMLElement) {
  // Los dos primeros se juegan en el patio del boliche (3D); los demás, en su ventana.
  const juego = (id: string, n: string, run: () => void) => h('button', { type: 'button', className: 'juego', onclick: run }, h('img', { src: `/escritorio/juego-${id}.webp`, alt: '' }), h('b', {}, n));
  cuerpo.append(juego('pelea', 'Discos vs Raros', () => aBoliche('?directo#/pelea')), juego('futbol', 'Cabezazos', () => aBoliche('?directo#/futbol')), ...JUEGOS.map((j) => juego(j.id, j.titulo, () => ir(j.id))), h('button', { type: 'button', className: 'juego a-records', onclick: () => ir('records') }, img('records'), h('b', {}, 'Récords')));
}
function abrirInfo(cuerpo: HTMLElement) {
  cuerpo.append(h('div', { className: 'duo-info' }, h('i', { className: 'baila d', onclick: () => sfx.back() }, h('b')), h('i', { className: 'baila r', onclick: () => sfx.robot() }, h('b'))),
    h('div', { className: 'sobre' }, h('h2', {}, 'Discos y Raros'), h('p', {}, 'Dos DJs. Un set nuevo por semana.'),
      h('div', { className: 'botones' }, ...REDES.map((r) => externo(r.href, `xp ${r.cls}`, deRed(r.name))), externo('https://ig.me/m/discosraros.arg', 'xp fuerte', 'Escribinos'))));
}

const p = (id: string, titulo: string, icono: string, w: number, alto: number, abrir: Programa['abrir']): Programa => ({ id, titulo, icono, w, h: alto, abrir });
/** Un programa que se baja recién al abrirlo. */
const aparte = (traer: () => Promise<Programa['abrir']>): Programa['abrir'] => (c, v, resto) => {
  let cortar: (() => void) | void, cerrado = false;
  const probar = () => {
    c.replaceChildren(h('p', { className: 'cargando' }, 'Cargando...'));
    traer().then((abrir) => { if (!cerrado) { c.replaceChildren(); cortar = abrir(c, v, resto); } }).catch(() => { if (!cerrado) c.replaceChildren(noAnda(probar)); });
  };
  probar();
  return () => { cerrado = true; cortar?.(); };
};
/** Los que traen su música: mientras están abiertos, el reproductor espera. */
const conMusica = (abrir: Programa['abrir']): Programa['abrir'] => (c, v, resto) => {
  musica.ceder('juego');
  const fin = abrir(c, v, resto);
  return () => { fin?.(); musica.devolver('juego'); };
};
const JUEGOS = [
  p('patova', 'Patova', 'patova', 420, 600, aparte(() => import('./juegos/patova').then((m) => m.abrirPatova))),
  p('trencito', 'Trencito', 'trencito', 640, 560, conMusica(aparte(() => import('./juegos/trencito').then((m) => m.abrirTrencito)))),
  p('pinball', 'Pinball', 'pinball', 430, 700, conMusica(aparte(() => import('./juegos/pinball').then((m) => m.abrirPinball)))),
  p('buscararos', 'Buscararos', 'buscararos', 420, 560, aparte(() => import('./juegos/buscararos').then((m) => m.abrirBuscararos))),
];
const PROGRAMAS = [
  { ...p('sets', 'Sets', 'sets', 860, 560, abrirSets), queda: true },
  { ...p('fotos', 'Fechas', 'fotos', 700, 520, abrirFotos), bloqueado: true },
  p('crear', 'Tu raro', 'raro', 780, 580, aparte(() => import('./crear').then((m) => (c) => m.abrirCrear(c, aBoliche)))),
  p('raros', 'Raros', 'perfil', 700, 540, abrirRaros),
  p('chat', 'Chat', 'chat', 420, 520, abrirChat),
  p('juegos', 'Juegos', 'juegos', 640, 530, abrirJuegos),
  { ...p('ritmos', 'Ritmos', 'ritmos', 520, 420, abrirRitmos), queda: true },
  p('info', 'Discos Raros', 'info', 480, 420, abrirInfo),
  p('raro', 'Perfil', 'perfil', 600, 440, abrirPerfil),
  ...JUEGOS,
  { ...p('records', 'Récords', 'records', 400, 520, abrirRecords), queda: true },
];
const VISIBLES = PROGRAMAS.filter((x) => x.id !== 'raro' && x.id !== 'records' && !JUEGOS.includes(x));
/** El Paint no es una ventana: se dibuja sobre el fondo (paint.ts), con su dirección (#/paint). */
const PAINT = { id: 'paint', titulo: 'Paint', icono: 'paint' };
// Las direcciones de antes, cuando todo vivía adentro del boliche.
const ANTES: Record<string, string> = { '#/jugar': '#/juegos', '#/contacto': '#/info' };
if (ANTES[location.hash]) history.replaceState(null, '', ANTES[location.hash]);

// --- No tocar -----------------------------------------------------------------------------------
const errores = h('div', { className: 'errores' });
/** Un cartel de error de los de antes. */
const cartelito = (barra: string, texto: string, cerrar: (e: Event) => void, ...botones: HTMLElement[]) => h('div', { className: 'error', role: 'alertdialog', 'aria-label': texto }, h('header', { className: 'barra' }, h('span', { className: 'txt' }, barra), h('button', { type: 'button', className: 'ctl x', 'aria-label': 'Cerrar', onclick: cerrar })),
  h('p', {}, h('i'), texto), h('div', {}, ...botones));
/** Lo que todavía no se puede abrir. */
function bloqueado(x: Programa) {
  sfx.error();
  errores.querySelector('.candado')?.remove();
  const cerrar = () => v.remove(), v = cartelito(x.titulo, 'Todavía está bloqueado.', cerrar, h('button', { type: 'button', className: 'xp', onclick: cerrar }, 'Aceptar'));
  v.classList.add('candado');
  v.style.left = 'calc(50% - 140px)';
  v.style.top = '34%';
  errores.append(v);
  v.querySelector<HTMLElement>('.xp')!.focus({ preventScroll: true });
}
const abrir = (x: { id: string }) => () => ((x as Programa).bloqueado ? bloqueado(x as Programa) : ir(x.id));
let toques = 0;
function noTocar() {
  const tanda = Math.min(12, 1 + toques * 3), x0 = Math.random() * 0.4, y0 = 0.08 + Math.random() * 0.2;
  toques++;
  for (let i = 0; i < tanda; i++) setTimeout(() => {
    sfx.error(i);
    const cerrar = (e: Event) => { e.stopPropagation(); toques > 4 ? (errores.replaceChildren(), (toques = 0)) : v.remove(); };
    const v = cartelito('discosraros.exe', 'DISCOS RAROS', cerrar, h('button', { type: 'button', className: 'xp', onclick: cerrar }, 'Discos'), h('button', { type: 'button', className: 'xp', onclick: noTocar }, 'Raros'));
    v.style.left = `min(${x0 * 100}vw + ${i * 16}px, 100vw - 292px)`;
    v.style.top = `min(${y0 * 100}vh + ${i * 22}px, 100vh - 190px)`;
    errores.append(v);
  }, i * 70);
}

// --- El escritorio --------------------------------------------------------------------------------
const icono = (n: string, dibujo: string, run: () => void, candado = false) => h('button', { type: 'button', className: `icono${candado ? ' con-candado' : ''}`, onclick: run }, img(dibujo), h('span', {}, n));
const cuantos = h('small');
const boliche = h('button', { type: 'button', className: 'boliche', onclick: () => aBoliche() }, img('local', { alt: '' }), h('span', {}, 'BOLICHE.EXE', cuantos));
const duo = h('button', { type: 'button', className: 'duo', 'aria-label': 'Quiénes son Discos y Raros', onclick: () => ir('info') }, h('i', { className: 'baila d' }, h('b')), h('i', { className: 'baila r' }, h('b')));

const menu = h('nav', { className: 'menu', hidden: true });
const quien = h('button', { type: 'button', className: 'quien-menu', onclick: () => ir(datos.mine ? `raro/${datos.mine.id}` : 'crear') });
const apagado = h('button', { type: 'button', className: 'apagado', 'aria-label': 'Prender', hidden: true, onclick: () => { sfx.on(); apagado.hidden = true; wmp.prender(); } }, 'Tocá para prender');
menu.append(quien, h('div', { className: 'menu-lista' }, h('button', { type: 'button', className: 'destacado', onclick: () => aBoliche() }, img('boliche'), 'Boliche'), ...[...VISIBLES, PAINT].map((x) => h('button', { type: 'button', className: 'bloqueado' in x ? 'con-candado' : '', onclick: abrir(x) }, img(x.icono), x.titulo))),
  h('footer', {}, ...REDES.map((r) => externo(r.href, r.cls, deRed(r.name))), h('button', { type: 'button', onclick: () => { sfx.off(); wmp.apagar(); apagado.hidden = false; } }, 'Apagar')));
const inicio = h('button', { type: 'button', className: 'inicio', 'aria-expanded': 'false', onclick: () => { sfx.select(); abrirMenu(Boolean(menu.hidden)); } }, h('img', { src: '/escritorio/chat.webp', alt: '' }), 'Inicio');
const abrirMenu = (si: boolean) => {
  menu.hidden = !si;
  inicio.setAttribute('aria-expanded', String(si));
};
document.addEventListener('click', (e) => { if (!inicio.contains(e.target as Node)) abrirMenu(false); });
const hora = h('time');
const wmp = montarReproductor();
const parlante = h('button', { type: 'button', className: 'parlante', onclick: () => { sonido.poner(!sonido.mudo); wmp.mudo(); verSonido(); sfx.select(); } });
const verSonido = () => {
  parlante.classList.toggle('mudo', sonido.mudo);
  parlante.setAttribute('aria-label', sonido.mudo ? 'Prender los sonidos' : 'Apagar los sonidos');
};
verSonido();
const reloj = () => { hora.textContent = new Date().toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit', hour12: false }); };
reloj();
setInterval(reloj, 5000);

const saludar = () => {
  quien.replaceChildren(img('raro'), datos.mine?.name ?? (datos.fallo ? 'Discos Raros' : 'Armá tu raro'));
  cuantos.textContent = datos.total ? `${datos.total.toLocaleString('es-AR')} raros adentro` : '';
};
alCambiar(saludar);
saludar();
void pista();

const fondo = h('main', { className: 'fondo' }, h('h1', {}, 'Discos Raros'), boliche, duo,
    h('div', { className: 'iconos' }, ...[...VISIBLES, PAINT].map((x) => icono(x.titulo, x.icono, abrir(x), 'bloqueado' in x)), icono('No tocar', 'notocar', noTocar)));
document.body.append(fondo, montarPaint(fondo), wmp.caja, capa, errores, menu, h('div', { className: 'taskbar' }, inicio, tareas, h('div', { className: 'bandeja' }, wmp.nota, parlante, hora)), apagado, h('div', { className: 'telon' }));
// El cartel del boliche no ataja los toques (abajo suele haber un raro): si no había nadie, entra.
fondo.addEventListener('click', (e) => {
  const c = boliche.querySelector('span')!.getBoundingClientRect();
  if (e.target === fondo && e.clientX > c.left && e.clientX < c.right && e.clientY > c.top && e.clientY < c.bottom) aBoliche();
});
arrancar(PROGRAMAS.filter((x) => !('bloqueado' in x)));
void soltarRaros(fondo, boliche);
