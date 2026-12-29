import { LOOK, LOOK_GROUPS, LOOK_HIDDEN, LOOK_LABELS, LOOK_NEEDS, type Look, type LookKey, NAME_MAX, PHRASE_MAX, cleanName, cleanPhrase, randomLook, validLook } from '../../shared/look';
import { saveRaro } from '../api';
import { OUTFIT_NAMES, outfit } from '../sections/outfits';
import { makeFaceTexture, makePrintTexture, sfx } from '../style-kit';
import { mountTurnstile } from '../turnstile';
import { datos, guardado, minus, pista } from './datos';
import { Estudio, type Vista, foto } from './estudio';
import { h, noAnda } from './ventanas';

/** El mismo borrador que usa el creador del boliche: lo que se arma en un lado sigue en el otro. */
const BORRADOR = 'dr-raro';

/** Armar tu raro: él bailando de un lado y las opciones del otro (en el celu, arriba y abajo). */
export function abrirCrear(cuerpo: HTMLElement, aBoliche: () => void): () => void {
  let cortar = () => {}, cerrado = false;
  const probar = () => {
    cuerpo.replaceChildren(h('p', { className: 'cargando' }, 'Cargando...'));
    void pista().then(() => {
      if (cerrado) return;
      // Sin saber si ya tiene raro no se arma otro: al guardarlo le pisaría el suyo.
      if (datos.fallo && !datos.mine) cuerpo.replaceChildren(noAnda(probar));
      else cortar = armar(cuerpo, aBoliche);
    });
  };
  probar();
  return () => {
    cerrado = true;
    cortar();
  };
}

function armar(cuerpo: HTMLElement, aBoliche: () => void) {
  let nombre = '', frase = '', look: Look | null = null;
  const mio = datos.mine;
  if (mio) [nombre, frase, look] = [mio.name, mio.phrase ?? '', validLook(mio.look)];
  else {
    try {
      const d = JSON.parse(localStorage.getItem(BORRADOR) ?? 'null');
      look = validLook(d?.look);
      if (look) [nombre, frase] = [String(d.name ?? ''), String(d.phrase ?? '')];
    } catch {
      /* sin almacenamiento */
    }
  }
  const l: Look = { ...(look ?? randomLook()) };
  const est = new Estudio(220, 300);
  const cortar = est.vivo();

  const iNombre = h('input', { value: nombre, maxLength: NAME_MAX, placeholder: 'Nombre', autocomplete: 'off', spellcheck: false, 'aria-label': 'Nombre' });
  const iFrase = h('input', { value: frase, maxLength: PHRASE_MAX, placeholder: 'Tu frase', autocomplete: 'off', spellcheck: false, 'aria-label': 'Tu frase' });
  const pintores: (() => void)[] = [];
  const cambio = () => {
    est.poner(l);
    pintores.forEach((f) => f());
    borrador();
  };
  const borrador = () => {
    try {
      localStorage.setItem(BORRADOR, JSON.stringify({ name: iNombre.value, look: l, phrase: iFrase.value }));
    } catch {
      /* sin almacenamiento */
    }
  };
  iNombre.addEventListener('input', borrador);
  iFrase.addEventListener('input', borrador);

  const fila = (key: LookKey) => {
    const ops = LOOK[key] as readonly string[], color = ops[0].startsWith('#'), dibujo = key === 'cara' || key === 'estampa';
    const botones = ops.map((o, i) => {
      if (LOOK_HIDDEN[key]?.includes(i)) return null;
      const b = h('button', { type: 'button', className: color ? 'color' : dibujo ? 'dibujo' : 'op', 'aria-label': color ? `${minus(LOOK_LABELS[key])} ${i + 1}` : minus(o), onclick: () => { l[key] = i; sfx.move(); cambio(); } });
      if (color) b.style.background = o;
      else if (!dibujo) b.textContent = minus(o);
      else {
        const c = h('canvas', { width: 16, height: 16 }), ctx = c.getContext('2d')!;
        const tx = key === 'cara' ? makeFaceTexture(i) : i ? makePrintTexture(i - 1) : null;
        b.append(c);
        pintores.push(() => {
          // La cara es blanca y se multiplica por la piel; la estampa va arriba del color de la remera.
          ctx.globalCompositeOperation = 'source-over';
          ctx.fillStyle = key === 'cara' ? LOOK.piel[l.piel] : LOOK.remera[l.remera];
          ctx.fillRect(0, 0, 16, 16);
          if (key === 'cara') ctx.globalCompositeOperation = 'multiply';
          if (tx) ctx.drawImage(tx.image as CanvasImageSource, 0, 0);
        });
      }
      pintores.push(() => {
        b.classList.toggle('on', l[key] === i);
        b.setAttribute('aria-pressed', String(l[key] === i));
      });
      return b;
    });
    const caja = h('fieldset', {}, h('legend', {}, minus(LOOK_LABELS[key])), ...botones), va = LOOK_NEEDS[key];
    if (va) pintores.push(() => (caja.hidden = l[va[0]] !== va[1]));
    return caja;
  };

  // Cada conjunto se ve puesto: una fotito en vez de una lista de nombres (se sacan al abrir la solapa).
  const sacar: (() => void)[] = [];
  const trajes = h('fieldset', { className: 'trajes' }, h('legend', {}, 'Conjunto'), ...OUTFIT_NAMES.map((n) => {
    const c = h('canvas', { width: 120, height: 150 });
    sacar.push(() => foto({ ...l, baile: 0, ...outfit(n) }, c));
    return h('button', { type: 'button', className: 'traje', onclick: () => { Object.assign(l, outfit(n)); sfx.select(); cambio(); } }, c, minus(n));
  }));
  const paginas: [string, Vista, HTMLElement[]][] = [['Conjuntos', 'todo', [trajes]], ...LOOK_GROUPS.map((g): [string, Vista, HTMLElement[]] => [minus(g.name), g.view, g.keys.map(fila)])];
  const hoja = h('div', { className: 'hoja' });
  const solapas = h('div', { className: 'solapas', role: 'tablist' });
  const ver = (i: number) => {
    hoja.replaceChildren(...paginas[i][2]);
    if (!i) sacar.splice(0).forEach((f) => f());
    hoja.scrollTop = 0;
    est.vista = paginas[i][1];
    [...solapas.children].forEach((b, j) => b.setAttribute('aria-selected', String(i === j)));
  };
  solapas.append(...paginas.map(([n], i) => h('button', { type: 'button', role: 'tab', onclick: () => { sfx.move(); ver(i); } }, n)));

  const estado = h('p', { className: 'estado', role: 'status' });
  const robot = h('div'), turno = mountTurnstile(robot);
  const guardar = h('button', { type: 'submit', className: 'xp fuerte' }, 'Guardar');
  const form = h('form', { className: 'crear' },
    h('div', { className: 'escena' }, est.canvas, h('button', { type: 'button', className: 'xp azar', onclick: () => { Object.assign(l, randomLook()); sfx.select(); cambio(); } }, 'Al azar')),
    h('div', { className: 'datos' }, iNombre, iFrase),
    h('div', { className: 'opciones' }, solapas, hoja),
    h('div', { className: 'pie' }, robot, estado, guardar));
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const n = cleanName(iNombre.value), f = cleanPhrase(iFrase.value);
    estado.textContent = !n ? (iNombre.value.trim() ? 'Ese nombre no va.' : 'Falta el nombre.') : f === null ? 'Esa frase no va.' : '';
    if (!n || f === null) {
      sfx.error();
      return (n ? iFrase : iNombre).focus();
    }
    guardar.disabled = true;
    try {
      const r = await saveRaro(n, l, f, turno.token());
      sfx.start();
      guardado(r.raro, r.total);
      estado.textContent = '¡Listo!';
      est.vista = 'todo';
      form.querySelector('.entrar')?.remove();
      guardar.before(h('button', { type: 'button', className: 'xp verde entrar', onclick: aBoliche }, 'Entrar al boliche'));
    } catch (err) {
      sfx.error();
      estado.textContent = (err as Error).message;
    }
    // Cada pase del control sirve una sola vez.
    turno.reset();
    guardar.disabled = false;
  });
  cuerpo.replaceChildren(form);
  ver(mio ? 1 : 0);
  cambio();
  return cortar;
}
