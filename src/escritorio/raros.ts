import { LOOK, type Raro, type SetInfo, validLook } from '../../shared/look';
import { fetchRaro, saveTema } from '../api';
import { chat } from '../chat';
import { alCambiar, datos, minus, pista, sets } from './datos';
import { type Ventana, h, ir, noAnda } from './ventanas';

const estudio = () => import('./estudio');
const cara = (r: Raro) => {
  const c = h('canvas', { width: 120, height: 150 }), look = validLook(r.look);
  // La foto se saca recién cuando la ficha entra en pantalla.
  const ojo = new IntersectionObserver((v) => {
    if (!v.some((x) => x.isIntersecting)) return;
    ojo.disconnect();
    if (look) void estudio().then((m) => m.foto(look, c));
  }, { rootMargin: '150px' });
  ojo.observe(c);
  return c;
};

/** Todos los raros: cada uno abre su perfil. */
export function abrirRaros(cuerpo: HTMLElement) {
  const buscar = h('input', { type: 'search', placeholder: 'Buscar', 'aria-label': 'Buscar un raro' }), grilla = h('div', { className: 'gente' });
  const mio = h('button', { type: 'button', className: 'xp', onclick: () => ir(datos.mine ? `raro/${datos.mine.id}` : 'crear') });
  const ficha = new Map<string, HTMLElement>();
  const pintar = () => {
    mio.textContent = datos.mine ? 'Mi perfil' : 'Armar mi raro';
    const q = buscar.value.trim().toUpperCase(), lista = datos.raros.filter((r) => r.name.includes(q));
    grilla.replaceChildren(...(lista.length ? lista.map((r) => {
      const clave = r.id + r.name + JSON.stringify(r.look);
      let f = ficha.get(clave);
      if (!f) ficha.set(clave, (f = h('button', { type: 'button', className: 'ficha', onclick: () => ir(`raro/${r.id}`) }, cara(r), h('span', {}, r.name))));
      return f;
    }) : [datos.fallo ? noAnda(() => void pista()) : h('p', { className: 'cargando' }, datos.listo ? 'Nadie.' : 'Cargando...')]));
  };
  buscar.addEventListener('input', pintar);
  cuerpo.append(h('div', { className: 'herramientas' }, mio, buscar), grilla);
  pintar();
  return alCambiar(pintar);
}

/** El perfil de un raro: bailando, su frase, su tema y lo que escribió en el chat. */
export function abrirPerfil(cuerpo: HTMLElement, v: Ventana, id: string) {
  let cerrado = false, cortar = () => {}, dejar = () => {}, vez = 0, visto: Raro | null = null;
  cuerpo.append(h('p', { className: 'cargando' }, 'Cargando...'));
  const mostrar = (r: Raro, lista: SetInfo[]) => {
    const look = validLook(r.look);
    if (!look) return;
    cortar();
    dejar();
    visto = r;
    const esta = ++vez;
    v.titulo(r.name);
    const mio = datos.mine?.id === r.id, tema = lista.find((s) => s.id === r.tema);
    const escena = h('div', { className: 'escena' });
    void estudio().then(({ Estudio }) => {
      if (cerrado || esta !== vez) return;
      const e = new Estudio(220, 300);
      e.poner(look);
      cortar = e.vivo();
      escena.append(e.canvas);
    });
    const suTema = h('div', { className: 'tema' });
    if (mio) {
      const sel = h('select', { 'aria-label': 'Tu set favorito' }, h('option', { value: '' }, 'Elegí tu set'), ...lista.map((s) => h('option', { value: s.id, selected: s.id === r.tema }, `#${s.number} ${s.name}`)));
      const dice = h('small', { role: 'status' });
      sel.addEventListener('change', () => {
        sel.disabled = true;
        dice.textContent = '';
        saveTema(sel.value)
          .then((x) => { datos.mine = visto = x.raro; datos.raros = datos.raros.map((y) => (y.id === x.raro.id ? x.raro : y)); dice.textContent = 'Guardado'; })
          .catch((e: Error) => (dice.textContent = e.message))
          .finally(() => (sel.disabled = false));
      });
      suTema.append(sel, dice);
    } else if (tema) suTema.append(h('button', { type: 'button', className: 'disco', onclick: () => ir(`sets/${tema.id}`) }, h('img', { src: tema.thumb, alt: '' }), h('span', {}, `#${tema.number} ${tema.name}`)));
    const muro = h('div', { className: 'muro' });
    const pintar = () => {
      const suyos = chat.messages.filter((m) => m.raro === r.id).slice(-6).reverse();
      muro.replaceChildren(...suyos.map((m) => h('p', {}, m.text)));
    };
    dejar = chat.subscribe(pintar);
    pintar();
    const pasar = h('button', { type: 'button', className: 'xp' }, 'Pasar perfil');
    pasar.addEventListener('click', () => {
      const url = `${location.origin}/#/raro/${r.id}`;
      if (navigator.share) void navigator.share({ title: r.name, url }).catch(() => {});
      else void navigator.clipboard?.writeText(url).then(() => (pasar.textContent = 'Link copiado'));
    });
    cuerpo.replaceChildren(h('div', { className: 'perfil' }, escena, h('div', { className: 'quien' },
      h('h2', {}, r.name),
      r.phrase ? h('p', { className: 'frase' }, r.phrase) : null,
      h('p', { className: 'su-baile' }, `Baila ${minus(LOOK.baile[look.baile]).toLowerCase()}`),
      suTema, muro,
      h('div', { className: 'botones' }, mio ? h('button', { type: 'button', className: 'xp', onclick: () => ir('crear') }, 'Cambiar') : null, pasar))));
  };
  chat.start();
  // Primero la pista: recién ahí se sabe si este raro es el tuyo.
  const lista = sets();
  pista()
    .then(() => Promise.all([datos.mine?.id === id ? datos.mine : (datos.raros.find((r) => r.id === id) ?? fetchRaro(id)), lista]))
    .then(([r, l]) => { if (!cerrado) mostrar(r, l); })
    .catch((e: Error) => { if (!cerrado) cuerpo.replaceChildren(h('p', { className: 'cargando' }, e.message)); });
  // Si se lo cambia en la otra ventana, el perfil abierto se entera.
  const soltar = alCambiar(() => { if (visto && datos.mine?.id === id && datos.mine !== visto) void lista.then((l) => { if (!cerrado && datos.mine) mostrar(datos.mine, l); }); });
  return () => {
    cerrado = true;
    soltar();
    cortar();
    dejar();
  };
}
