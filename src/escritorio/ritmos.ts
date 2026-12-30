import { KITS } from './kits';
import { musica } from './musica';
import { audioNow, drum, loadSounds, unlockAudio } from '../style-kit/sfx';
import { type Ventana, h } from './ventanas';

/**
 * La caja de ritmos: 8 sonidos y 16 pasos, como las de verdad, con un kit por género. El bajo y los
 * acordes ya vienen con su melodía (cada paso tiene su nota y la armonía da una vuelta de cuatro
 * compases): se prenda lo que se prenda, suena a algo. El escritorio entero baila al tempo que se
 * le ponga, y el ritmo viaja en el link (#/ritmos/<código>): se pasa y le suena al otro.
 */
const COLORES = ['#ff004a', '#ffe600', '#4fd0ff', '#7dff6a', '#ff8fd0', '#ff8a1f', '#f9f2e8', '#b56bff'];
const BOMBO = 0, HAT = 3, ABIERTO = 4, BAJO = 5, ACORDE = 6, EFECTO = 7;
/** El hat va para un costado y el platillo y el efecto para el otro. */
const LADO = [0, 0, 0, 0.25, -0.3, 0, 0, 0.35];
/** El hat no pega siempre igual de fuerte. */
const ACENTO = [1, 0.55, 0.8, 0.55];
type Ritmo = { kit: number; bpm: number; pasos: number[] };
const deKit = (n: number): Ritmo => ({ kit: n, bpm: KITS[n].bpm, pasos: KITS[n].pasos.map((s) => [...s].reduce((a, c, i) => (c === 'x' ? a | (1 << i) : a), 0)) });
/** Dos cifras de tempo, cuatro por pista y una del kit (los links viejos no la traen: van con el primero). */
const aCodigo = (r: Ritmo) => r.bpm.toString(16).padStart(2, '0') + r.pasos.map((p) => p.toString(16).padStart(4, '0')).join('') + r.kit.toString(16);
const deCodigo = (s: string): Ritmo | null => (/^[0-9a-f]{34,35}$/.test(s) ? { kit: Math.min(KITS.length - 1, parseInt(s[34] ?? '0', 16)), bpm: Math.max(80, Math.min(200, parseInt(s.slice(0, 2), 16))), pasos: COLORES.map((_, i) => parseInt(s.slice(2 + i * 4, 6 + i * 4), 16)) } : null);

/** Todo lo que baila en el escritorio, a este tempo (sin nada, al de siempre). */
const pulso = (bpm: number | null) => {
  if (bpm) document.documentElement.style.setProperty('--pulso', `${120 / bpm}s`);
  else document.documentElement.style.removeProperty('--pulso');
};

export function abrirRitmos(cuerpo: HTMLElement, _v: Ventana, resto: string) {
  const r = deCodigo(resto) ?? deKit(0);
  let cerrado = false, pedido = 0, elegida = 0, sonando = false, paso = 0, compas = 0, proximo = 0, reloj = 0;
  const colas = new Set<number>();

  const archivo = () => KITS[r.kit].archivo as `kit-${string}`;
  const pads = COLORES.map((c, i) => {
    const b = h('button', { type: 'button', className: 'pad' }, h('span'), h('i', { className: 'puntos' }));
    b.style.setProperty('--c', c);
    b.addEventListener('pointerdown', () => tocar(i));
    // (Con el teclado o un lector de pantalla no hay pointerdown.)
    b.addEventListener('click', (e) => { if (e.detail === 0) tocar(i); });
    return b;
  });
  const teclas = Array.from({ length: 16 }, (_, i) => h('button', { type: 'button', className: 'paso', 'aria-label': `Paso ${i + 1}`, onclick: () => { r.pasos[elegida] ^= 1 << i; ver(); } }));
  // Cambiar de género con el ritmo andando no lo corta: entra apenas baja el kit.
  const estilos = KITS.map((k, i) => h('button', { type: 'button', className: 'xp', onclick: async () => {
    unlockAudio();
    // Vale el último que se tocó, y solo si la ventana sigue abierta cuando termina de bajar.
    const este = ++pedido;
    await loadSounds(KITS[i].archivo as `kit-${string}`);
    if (cerrado || este !== pedido) return;
    Object.assign(r, deKit(i));
    ver();
    if (!sonando) void arrancar();
  } }, k.nombre));
  const play = h('button', { type: 'button', className: 'xp verde', onclick: () => (sonando ? parar() : arrancar()) });
  const bpm = h('input', { type: 'range', min: '80', max: '200', 'aria-label': 'Tempo', oninput: () => { r.bpm = Number(bpm.value); ver(); } });
  const cuanto = h('output');
  const pasar = h('button', { type: 'button', className: 'xp', onclick: async () => {
    const url = `${location.origin}/#/ritmos/${aCodigo(r)}`;
    try {
      if (navigator.share && matchMedia('(pointer: coarse)').matches) await navigator.share({ url });
      else {
        await navigator.clipboard.writeText(url);
        pasar.textContent = 'Copiado';
        setTimeout(() => (pasar.textContent = 'Pasar'), 1500);
      }
    } catch { /* se arrepintió */ }
  } }, 'Pasar');

  const ver = () => {
    pads.forEach((b, i) => {
      b.classList.toggle('on', i === elegida);
      b.setAttribute('aria-pressed', String(i === elegida));
      b.firstElementChild!.textContent = KITS[r.kit].nombres[i];
      b.querySelector('i')!.replaceChildren(...Array.from({ length: 16 }, (_, k) => h('u', { className: r.pasos[i] & (1 << k) ? 'on' : '' })));
    });
    teclas.forEach((b, k) => {
      b.style.setProperty('--c', COLORES[elegida]);
      b.classList.toggle('on', Boolean(r.pasos[elegida] & (1 << k)));
      b.setAttribute('aria-pressed', String(Boolean(r.pasos[elegida] & (1 << k))));
    });
    estilos.forEach((b, i) => b.setAttribute('aria-pressed', String(i === r.kit)));
    bpm.value = String(r.bpm);
    cuanto.textContent = `${r.bpm}`;
    play.textContent = sonando ? 'Parar' : 'Play';
    pulso(sonando ? r.bpm : null);
  };
  /** Lo último que sonó del platillo abierto y del bajo: el golpe siguiente los corta. */
  const cortes: Record<number, ((cuando: number) => void) | null> = {};
  const suena = (i: number, cuando: number, p: number, c: number) => {
    const k = KITS[r.kit], melodia = i === BAJO ? k.notas[p] : i === ACORDE || i === EFECTO ? k.tonos[p] : 0;
    if (i === HAT || i === ABIERTO) cortes[ABIERTO]?.(cuando);
    if (i === BAJO) cortes[BAJO]?.(cuando);
    const cortar = drum({ kit: archivo(), donde: k.donde[i], cuando, vol: k.vol[i] * (i === HAT ? ACENTO[p % 4] : 1), tono: melodia + (i === BAJO || i === ACORDE ? k.vuelta[c] : 0), lado: LADO[i], armonia: i >= BAJO, bombo: i === BOMBO });
    if (i === HAT || i === ABIERTO) cortes[ABIERTO] = i === ABIERTO ? cortar : null;
    if (i === BAJO) cortes[BAJO] = cortar;
  };
  const golpe = (i: number) => {
    pads[i].classList.remove('pega');
    void pads[i].offsetWidth;
    pads[i].classList.add('pega');
  };
  const tocar = (i: number) => {
    elegida = i;
    unlockAudio();
    void loadSounds(archivo()).then(() => suena(i, audioNow(), 0, compas));
    golpe(i);
    ver();
  };

  // Los golpes se anotan un poquito antes, con el reloj del audio: así no tropieza.
  const anotar = () => {
    const ya = audioNow();
    if (proximo < ya - 0.2) proximo = ya + 0.05;
    while (proximo < ya + 0.14) {
      const p = paso, suenan = COLORES.map((_, i) => i).filter((i) => r.pasos[i] & (1 << p));
      // Los pasos pares, un pelo tarde: es lo que hace que un UKG se mueva y un techno marche.
      for (const i of suenan) suena(i, proximo + (p % 2 ? (KITS[r.kit].swing * 15) / r.bpm : 0), p, compas);
      const id = window.setTimeout(() => {
        colas.delete(id);
        teclas.forEach((b, k) => b.classList.toggle('ahora', k === p));
        suenan.forEach(golpe);
      }, Math.max(0, (proximo - ya) * 1000));
      colas.add(id);
      proximo += 15 / r.bpm;
      paso = (paso + 1) % 16;
      if (!paso) compas = (compas + 1) % 4;
    }
  };
  const arrancar = async () => {
    unlockAudio();
    musica.ceder('ritmos', () => parar());
    sonando = true;
    ver();
    const bajo = await loadSounds(archivo());
    if (!sonando || reloj) return;
    if (!bajo) {
      parar();
      play.textContent = 'No cargó';
      return;
    }
    paso = compas = 0;
    proximo = audioNow() + 0.06;
    reloj = window.setInterval(anotar, 30);
  };
  const parar = () => {
    clearInterval(reloj);
    colas.forEach((id) => clearTimeout(id));
    colas.clear();
    reloj = 0;
    sonando = false;
    musica.devolver('ritmos');
    teclas.forEach((b) => b.classList.remove('ahora'));
    ver();
  };

  // En la compu: 1 a 8 tocan los pads y la barra espaciadora arranca y para.
  const tecla = (e: KeyboardEvent) => {
    if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || !cuerpo.closest('.ventana.activa:not([hidden])') || (e.target as Element).matches('input:not([type=range]), select, textarea')) return;
    const n = Number(e.key) - 1;
    if (n >= 0 && n < 8) tocar(n);
    else if (e.code === 'Space') { e.preventDefault(); play.click(); }
  };
  // Con la pestaña escondida el navegador frena los relojes y sonaría a los tropezones.
  const escondida = () => { if (document.hidden && sonando) parar(); };
  addEventListener('keydown', tecla);
  document.addEventListener('visibilitychange', escondida);

  cuerpo.append(
    h('div', { className: 'estilos' }, ...estilos),
    h('div', { className: 'pads' }, ...pads), h('div', { className: 'pasos' }, ...teclas),
    h('div', { className: 'mando' }, play, bpm, cuanto, h('button', { type: 'button', className: 'xp', onclick: () => { r.pasos.fill(0); ver(); } }, 'Borrar'), pasar));
  ver();
  void loadSounds(archivo());
  return () => {
    cerrado = true;
    parar();
    removeEventListener('keydown', tecla);
    document.removeEventListener('visibilitychange', escondida);
  };
}
