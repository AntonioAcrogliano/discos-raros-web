import { sfx } from '../style-kit/sfx';
import { h, img } from './ventanas';

/**
 * Paint: se dibuja arriba del fondo del escritorio, y ahí queda (se guarda en esta compu, no lo
 * ve nadie más: así no hay nada que moderar). "Foto" baja el escritorio con el dibujo.
 * Los trazos se guardan medidos desde el medio de abajo, en altos de pantalla: si la ventana
 * cambia de tamaño, el dibujo sigue pegado al boliche.
 */
const COLORES = ['#15181f', '#ffffff', '#ff004a', '#ff8a1f', '#ffe600', '#2f9e44', '#4fd0ff', '#2a63e0', '#8a3ab0', '#ff8fd0'];
const SELLOS = ['chat', 'sets', 'boliche'];
const GUARDADO = 'dr-paint', TOPE = 14000;
/** c: color, 'goma' o el nombre de un sello. g: grosor. p: x, y, x, y… en milésimos de alto. */
interface Trazo { c: string; g: number; p: number[] }

export function montarPaint(fondo: HTMLElement) {
  const lienzo = h('canvas', { className: 'lienzo', 'aria-hidden': 'true' }), g = lienzo.getContext('2d')!;
  let trazos: Trazo[] = [], color = COLORES[2], grosor = 3, cual: string | null = null;
  try {
    const x = JSON.parse(localStorage.getItem(GUARDADO) ?? '[]');
    if (Array.isArray(x)) trazos = x.filter((t) => t && typeof t.c === 'string' && Array.isArray(t.p));
  } catch { /* nada guardado */ }
  const sellos = Object.fromEntries(SELLOS.map((n) => [n, img(n)]));
  const guardar = () => {
    let n = trazos.reduce((a, t) => a + t.p.length, 0);
    while (n > TOPE) n -= trazos.shift()!.p.length;
    try { localStorage.setItem(GUARDADO, JSON.stringify(trazos)); } catch { /* sin lugar */ }
  };

  // El lienzo va a la mitad de resolución y sin suavizar: pixelado, como el Paint.
  const aX = (x: number) => (x / 1000) * lienzo.height + lienzo.width / 2, aY = (y: number) => (y / 1000) * lienzo.height + lienzo.height;
  const mancha = (x: number, y: number, r: number) => {
    for (let dy = -r; dy <= r; dy++) {
      const w = Math.floor(Math.sqrt(r * r + r * 0.8 - dy * dy));
      g.fillRect(Math.round(x) - w, Math.round(y) + dy, w * 2 + 1, 1);
    }
  };
  const dibujar = (t: Trazo, desde = 0) => {
    if (SELLOS.includes(t.c)) {
      const s = sellos[t.c], l = Math.round(t.g * 9 + 14);
      g.imageSmoothingEnabled = false;
      for (let i = desde; i < t.p.length; i += 2) if (s.complete && s.naturalWidth) g.drawImage(s, Math.round(aX(t.p[i]) - l / 2), Math.round(aY(t.p[i + 1]) - l / 2), l, l);
      return;
    }
    g.globalCompositeOperation = t.c === 'goma' ? 'destination-out' : 'source-over';
    g.fillStyle = t.c === 'goma' ? '#000' : t.c;
    const r = t.c === 'goma' ? t.g * 2 : t.g;
    for (let i = Math.max(0, desde - 2); i < t.p.length; i += 2) {
      const x = aX(t.p[i]), y = aY(t.p[i + 1]), x0 = i ? aX(t.p[i - 2]) : x, y0 = i ? aY(t.p[i - 1]) : y;
      const n = Math.max(1, Math.ceil(Math.hypot(x - x0, y - y0) / Math.max(1, r * 0.6)));
      for (let k = i ? 1 : n; k <= n; k++) mancha(x0 + ((x - x0) * k) / n, y0 + ((y - y0) * k) / n, r);
    }
    g.globalCompositeOperation = 'source-over';
  };
  const todo = () => {
    lienzo.width = Math.round(fondo.clientWidth / 2);
    lienzo.height = Math.round(fondo.clientHeight / 2);
    trazos.forEach((t) => dibujar(t));
  };
  new ResizeObserver(todo).observe(fondo);
  Object.values(sellos).forEach((s) => s.addEventListener('load', () => trazos.some((t) => SELLOS.includes(t.c)) && todo()));

  let vivo: Trazo | null = null;
  const punto = (e: PointerEvent) => {
    const r = lienzo.getBoundingClientRect();
    return [Math.round(((e.clientX - r.left - r.width / 2) / r.height) * 1000), Math.round(((e.clientY - r.bottom) / r.height) * 1000)];
  };
  lienzo.addEventListener('pointerdown', (e) => {
    if (vivo) return;
    e.preventDefault();
    lienzo.setPointerCapture(e.pointerId);
    vivo = { c: cual ?? color, g: grosor, p: punto(e) };
    trazos.push(vivo);
    dibujar(vivo);
    (cual && cual !== 'goma' ? sfx.select : sfx.spray)();
  });
  lienzo.addEventListener('pointermove', (e) => {
    if (!vivo || !lienzo.hasPointerCapture(e.pointerId) || SELLOS.includes(vivo.c)) return;
    const [x, y] = punto(e), n = vivo.p.length;
    if (Math.hypot(x - vivo.p[n - 2], y - vivo.p[n - 1]) < 3) return;
    vivo.p.push(x, y);
    dibujar(vivo, n);
  });
  const levantar = (e: PointerEvent) => {
    if (!vivo || !lienzo.hasPointerCapture(e.pointerId)) return;
    vivo = null;
    guardar();
  };
  lienzo.addEventListener('pointerup', levantar);
  lienzo.addEventListener('pointercancel', levantar);

  /** El escritorio como se ve (sin íconos ni ventanas), con el dibujo arriba. */
  const foto = async () => {
    sfx.photo();
    const f = fondo.getBoundingClientRect(), k = Math.max(1, 1080 / f.width), c = h('canvas');
    c.width = Math.round(f.width * k);
    c.height = Math.round(f.height * k);
    const x = c.getContext('2d')!;
    const cargar = (src: string) => new Promise<HTMLImageElement>((ok, mal) => { const i = new Image(); i.onload = () => ok(i); i.onerror = mal; i.src = src; });
    const deCss = (e: Element) => getComputedStyle(e).backgroundImage.slice(5, -2);
    const cielo = await cargar(deCss(fondo)), z = Math.max(c.width / cielo.width, c.height / cielo.height);
    x.drawImage(cielo, (c.width - cielo.width * z) / 2, c.height - cielo.height * z, cielo.width * z, cielo.height * z);
    const poner = (o: CanvasImageSource, e: Element, sx: number, sy: number, sw: number, sh: number) => {
      const r = e.getBoundingClientRect();
      x.drawImage(o, sx, sy, sw, sh, (r.left - f.left) * k, (r.top - f.top) * k, r.width * k, r.height * k);
    };
    const local = fondo.querySelector<HTMLImageElement>('.boliche img')!;
    poner(local, local, 0, 0, local.naturalWidth, local.naturalHeight);
    x.imageSmoothingEnabled = false;
    x.drawImage(lienzo, 0, 0, c.width, c.height);
    for (const s of fondo.querySelectorAll('.suelto:not(.adentro) .cuadro')) poner(s.querySelector('canvas')!, s, 0, 0, 120, 150);
    for (const b of fondo.querySelectorAll('.duo .baila b')) poner(await cargar(deCss(b)), b, 0, 0, 420, 460);
    const blob = await new Promise<Blob | null>((ok) => c.toBlob(ok, 'image/png'));
    if (!blob) return;
    const archivo = new File([blob], 'discosraros.png', { type: 'image/png' });
    try {
      if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [archivo] })) return await navigator.share({ files: [archivo] });
    } catch { return; }
    const a = h('a', { href: URL.createObjectURL(blob), download: 'discosraros.png' });
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  };

  const elegir = (f: () => void) => () => { f(); sfx.move(); ver(); };
  const colores = COLORES.map((c) => { const b = h('button', { type: 'button', className: 'color', 'aria-label': `Color ${c}`, onclick: elegir(() => { color = c; cual = null; }) }); b.style.background = c; return b; });
  const grosores = [1, 3, 7].map((n) => { const b = h('button', { type: 'button', className: 'op grosor', 'aria-label': `Grosor ${n}`, onclick: elegir(() => (grosor = n)) }, h('i')); b.style.setProperty('--g', `${n * 2 + 3}px`); return b; });
  const goma = h('button', { type: 'button', className: 'op', onclick: elegir(() => (cual = 'goma')) }, 'Goma');
  const timbres = SELLOS.map((n, i) => h('button', { type: 'button', className: 'op sello', 'aria-label': `Sello ${['carita', 'disco', 'bola'][i]}`, onclick: elegir(() => (cual = n)) }, img(n)));
  const ver = () => {
    colores.forEach((b, i) => b.classList.toggle('on', !cual && COLORES[i] === color));
    grosores.forEach((b, i) => b.classList.toggle('on', [1, 3, 7][i] === grosor));
    goma.classList.toggle('on', cual === 'goma');
    timbres.forEach((b, i) => b.classList.toggle('on', cual === SELLOS[i]));
  };
  const herramientas = h('div', { className: 'paint', role: 'toolbar', 'aria-label': 'Paint', hidden: true },
    h('div', { className: 'colores' }, ...colores), h('div', { className: 'pinceles' }, ...grosores, goma, ...timbres),
    h('div', { className: 'pinceles' },
      h('button', { type: 'button', className: 'xp', onclick: () => { trazos.pop(); guardar(); todo(); sfx.back(); } }, 'Deshacer'),
      h('button', { type: 'button', className: 'xp', onclick: () => { trazos = []; guardar(); todo(); sfx.back(); } }, 'Borrar'),
      h('button', { type: 'button', className: 'xp', onclick: () => void foto() }, 'Foto'),
      h('button', { type: 'button', className: 'xp fuerte', onclick: () => { sfx.close(); if (history.state?.dr) return history.back(); history.replaceState(null, '', location.pathname); segun(); } }, 'Listo')));
  ver();
  const segun = () => {
    const si = location.hash === '#/paint';
    if (si && herramientas.hidden) sfx.open('paint');
    herramientas.hidden = !si;
    document.documentElement.classList.toggle('pintando', si);
  };
  addEventListener('hashchange', segun);
  segun();
  fondo.append(lienzo);
  return herramientas;
}
