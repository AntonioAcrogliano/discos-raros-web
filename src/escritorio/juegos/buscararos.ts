import { gameSound, loadSounds, sfx } from '../../style-kit/sfx';
import { type Ventana, h } from '../ventanas';
import { type Actor, aLaTabla, alFrente, pintarRaro, reparto, resultado } from './comun';

/**
 * El Buscaminas, con raros escondidos en vez de minas. Tocar destapa; mantener apretado (o el
 * botón derecho, o el modo bandera) marca. El primer toque nunca pierde y, si se pierde, salen
 * todos a bailar. Tocar un número con sus banderas puestas destapa lo de alrededor.
 */
const NIVELES = [
  { nombre: 'Fácil', parado: [9, 9], acostado: [12, 7], raros: 10 },
  { nombre: 'Difícil', parado: [9, 13], acostado: [16, 7], raros: 20 },
];
interface Casilla { b: HTMLButtonElement; raro: boolean; abierta: boolean; bandera: boolean; cerca: number }

export function abrirBuscararos(cuerpo: HTMLElement, _v: Ventana) {
  void loadSounds('juegos');
  let nivel = 0, W = 9, H = 9, casillas: Casilla[] = [], estado: 'nuevo' | 'juega' | 'gana' | 'pierde' = 'nuevo';
  let marcando = false, tiempo = 0, quedan = 0, elenco: Actor[] = [], cerrado = false, bailan: { c: HTMLCanvasElement; a: Actor }[] = [];
  const faltan = h('output', { 'aria-label': 'Raros sin marcar' }), reloj = h('output', { 'aria-label': 'Segundos' });
  const cara = h('button', { type: 'button', className: 'carita', 'aria-label': 'Empezar de nuevo', onclick: () => { sfx.select(); nuevo(); } });
  const bandera = h('button', { type: 'button', className: 'xp bandera', 'aria-label': 'Marcar', onclick: () => { marcando = !marcando; sfx.move(); ver(); } }, h('i'));
  const modos = NIVELES.map((n, i) => h('button', { type: 'button', className: 'xp', onclick: () => { nivel = i; sfx.select(); nuevo(); } }, n.nombre));
  const dice = h('p', { className: 'dice', role: 'status' }), campo = h('div', { className: 'campo' }), lugar = h('div', { className: 'lugar' }, campo);

  const laTabla = () => (nivel ? 'dificil' : 'facil') as 'facil' | 'dificil';
  const vecinos = (i: number) => {
    const x = i % W, y = Math.floor(i / W), r: number[] = [];
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if ((dx || dy) && x + dx >= 0 && x + dx < W && y + dy >= 0 && y + dy < H) r.push(i + dy * W + dx);
    return r;
  };
  const ver = () => {
    faltan.textContent = String(Math.max(-99, NIVELES[nivel].raros - casillas.filter((c) => c.bandera).length)).padStart(3, '0');
    reloj.textContent = String(Math.min(999, Math.floor(tiempo))).padStart(3, '0');
    cara.dataset.cara = estado;
    bandera.setAttribute('aria-pressed', String(marcando));
    modos.forEach((b, i) => b.setAttribute('aria-pressed', String(i === nivel)));
  };
  const nombrar = (c: Casilla, i: number) => c.b.setAttribute('aria-label', `Fila ${Math.floor(i / W) + 1}, columna ${(i % W) + 1}: ${c.abierta ? (c.raro ? 'raro' : c.cerca || 'vacía') : c.bandera ? 'marcada' : 'tapada'}`);

  const marcar = (i: number) => {
    const c = casillas[i];
    if (c.abierta || estado === 'gana' || estado === 'pierde') return;
    c.bandera = !c.bandera;
    c.b.classList.toggle('marcada', c.bandera);
    c.bandera ? gameSound('bandera') : sfx.back();
    nombrar(c, i);
    ver();
  };
  const esconder = (menos: number) => {
    const no = new Set([menos, ...vecinos(menos)]), libres = casillas.map((_, i) => i).filter((i) => !no.has(i));
    for (let n = 0; n < NIVELES[nivel].raros; n++) casillas[libres.splice(Math.floor(Math.random() * libres.length), 1)[0]].raro = true;
    casillas.forEach((c, i) => (c.cerca = vecinos(i).filter((v) => casillas[v].raro).length));
  };
  const destapar = (i: number) => {
    const c = casillas[i];
    if (estado === 'gana' || estado === 'pierde' || c.bandera) return;
    if (estado === 'nuevo') { esconder(i); estado = 'juega'; }
    let cola = [i];
    if (c.abierta) {
      const v = vecinos(i);
      if (!c.cerca || v.filter((x) => casillas[x].bandera).length !== c.cerca) return;
      cola = v.filter((x) => !casillas[x].bandera && !casillas[x].abierta);
      if (!cola.length) return;
    }
    const mal = cola.find((x) => casillas[x].raro);
    if (mal !== undefined) return perder(mal);
    const antes = quedan;
    while (cola.length) {
      const k = cola.pop()!, x = casillas[k];
      if (x.abierta || x.bandera) continue;
      x.abierta = true;
      quedan--;
      x.b.classList.add('abierta');
      if (x.cerca) { x.b.textContent = String(x.cerca); x.b.dataset.n = String(x.cerca); } else cola.push(...vecinos(k));
      nombrar(x, k);
    }
    if (!quedan) return ganar();
    // Uno solo hace "pop"; si se abre un claro, una tanda de burbujas.
    antes - quedan > 4 ? gameSound('oleada') : gameSound('revela', 1, 0.9 + Math.random() * 0.3);
    ver();
  };
  const ganar = () => {
    estado = 'gana';
    casillas.forEach((c) => c.raro && !c.bandera && (c.bandera = true, c.b.classList.add('marcada')));
    const s = Math.max(1, Math.floor(tiempo)), poner = (x: string) => { if (estado === 'gana') dice.textContent = `${s} s. ${x}`; };
    poner(resultado(laTabla(), s, poner));
    gameSound('gana', 0.8);
    ver();
  };
  const perder = (i: number) => {
    estado = 'pierde';
    marcando = false;
    let n = 0;
    casillas.forEach((c, k) => {
      if (!c.raro) return void c.b.classList.toggle('errada', c.bandera);
      const a = elenco[n++ % Math.max(1, elenco.length)];
      c.abierta = true;
      c.b.classList.remove('marcada');
      c.b.classList.add('abierta', 'conraro');
      c.b.classList.toggle('tocado', k === i);
      nombrar(c, k);
      if (!a) return;
      const lienzo = h('canvas', { width: 80, height: 100 });
      c.b.replaceChildren(lienzo);
      bailan.push({ c: lienzo, a });
      if (k === i) dice.textContent = a.nombre ? `${a.nombre}: "${a.frase || 'Me encontraste'}"` : '¡Me encontraste!';
    });
    gameSound('boom');
    ver();
  };

  const medir = () => {
    const w = lugar.clientWidth - 12, alto = lugar.clientHeight - 12;
    campo.style.setProperty('--lado', `${Math.max(20, Math.min(46, Math.floor(Math.min(w / W, alto / H))))}px`);
  };
  const nuevo = () => {
    const n = NIVELES[nivel], ancho = matchMedia('(max-height: 480px)').matches;
    [W, H] = ancho ? n.acostado : n.parado;
    estado = 'nuevo';
    marcando = false;
    tiempo = 0;
    bailan = [];
    quedan = W * H - n.raros;
    dice.textContent = '';
    casillas = Array.from({ length: W * H }, () => ({ b: h('button', { type: 'button' }), raro: false, abierta: false, bandera: false, cerca: 0 }));
    casillas.forEach((c, i) => nombrar(c, i));
    campo.style.setProperty('--w', String(W));
    campo.replaceChildren(...casillas.map((c) => c.b));
    medir();
    ver();
  };

  // --- Dedos y mouse: un toque destapa, mantener apretado marca ---
  const cual = (e: Event) => casillas.findIndex((c) => c.b === (e.target as Element).closest('.campo button'));
  let apretado = 0, largo = false, dedo = false, x0 = 0, y0 = 0;
  const soltar = () => { clearTimeout(apretado); apretado = 0; };
  campo.addEventListener('pointerdown', (e) => {
    const i = cual(e);
    largo = false;
    dedo = e.pointerType !== 'mouse';
    x0 = e.clientX; y0 = e.clientY;
    soltar();
    if (i < 0 || !dedo) return;
    apretado = window.setTimeout(() => { largo = true; marcar(i); navigator.vibrate?.(25); }, 330);
  });
  campo.addEventListener('pointermove', (e) => { if (Math.hypot(e.clientX - x0, e.clientY - y0) > 12) soltar(); });
  for (const t of ['pointerup', 'pointercancel', 'pointerleave']) campo.addEventListener(t, soltar);
  campo.addEventListener('contextmenu', (e) => { e.preventDefault(); const i = cual(e); if (i >= 0 && !dedo) marcar(i); });
  campo.addEventListener('click', (e) => {
    const i = cual(e);
    if (largo) return void (largo = false);
    if (i >= 0) marcando && !casillas[i].abierta ? marcar(i) : destapar(i);
  });
  campo.addEventListener('keydown', (e) => {
    const i = cual(e), d = ({ ArrowLeft: -1, ArrowRight: 1, ArrowUp: -W, ArrowDown: W } as Record<string, number>)[e.key];
    if (i < 0) return;
    if (d) { e.preventDefault(); if (Math.abs(d) > 1 || Math.floor((i + d) / W) === Math.floor(i / W)) casillas[i + d]?.b.focus(); }
    else if (e.key.toLowerCase() === 'b') marcar(i);
  });

  const id = window.setInterval(() => {
    if (!alFrente(cuerpo)) return;
    if (estado === 'juega') { tiempo += 0.1; ver(); }
    for (const x of bailan) {
      const g = x.c.getContext('2d')!;
      g.imageSmoothingEnabled = false;
      g.clearRect(0, 0, 80, 100);
      pintarRaro(g, x.a, performance.now() / 470, 40, 93, 100);
    }
  }, 100);
  const ojo = new ResizeObserver(medir);

  cuerpo.append(h('div', { className: 'mesada' }, h('div', { className: 'tablero' }, faltan, cara, reloj), h('div', { className: 'mando' }, ...modos, bandera, aLaTabla(laTabla)), dice), lugar);
  ojo.observe(lugar);
  nuevo();
  void reparto().then((l) => { if (!cerrado) elenco = l; });
  return () => {
    cerrado = true;
    clearInterval(id);
    soltar();
    ojo.disconnect();
  };
}
