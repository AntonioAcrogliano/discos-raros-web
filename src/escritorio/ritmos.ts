import { audioNow, drum, loadSounds, unlockAudio } from '../style-kit/sfx';
import { type Ventana, h } from './ventanas';

/**
 * La caja de ritmos: 8 sonidos y 16 pasos, como las de verdad. El escritorio entero baila al
 * tempo que se le ponga. El ritmo viaja en el link (#/ritmos/<código>): se pasa y le suena al otro.
 */
const PISTAS = ['bombo', 'caja', 'palmas', 'hat', 'platillo', 'bajo', 'acorde', 'scratch'] as const;
const COLORES = ['#ff004a', '#ffe600', '#4fd0ff', '#7dff6a', '#ff8fd0', '#ff8a1f', '#f9f2e8', '#b56bff'];
const NOMBRES = ['Bombo', 'Caja', 'Palmas', 'Hat', 'Platillo', 'Bajo', 'Acorde', 'Scratch'];
/** Un arranque por estilo de los sets. Cada pista son 16 pasos; 'x' suena. */
const ESTILOS: Record<string, [number, string[]]> = {
  Techno: [138, ['x...x...x...x...', '', '....x.......x...', '..x...x...x...x.', '', '..xx..xx..xx..xx', '......x.........', '']],
  House: [124, ['x...x...x...x...', '', '....x.......x...', 'x.x.x.x.x.x.x.x.', '..x...x...x...x.', '..x..x....x..x..', '...x..x....x....', '']],
  DnB: [174, ['x.........x.....', '....x.......x...', '', 'x.x.x.x.x.x.x.x.', '', 'x.....x...x.....', '', '..............x.']],
  UKG: [132, ['x.........x..x..', '', '....x.......x...', '..x..xx...x..xx.', '..x.......x.....', 'x..x......x..x..', '...x......x.....', '']],
  Hardcore: [180, ['x...x...x...x...', '........x.......', '....x.......x...', '', '..x...x...x...x.', '..x...x...x...x.', 'x.....x.....x...', '............x...']],
};
type Ritmo = { bpm: number; pasos: number[] };
const deEstilo = (n: string): Ritmo => ({ bpm: ESTILOS[n][0], pasos: ESTILOS[n][1].map((s) => [...s].reduce((a, c, i) => (c === 'x' ? a | (1 << i) : a), 0)) });
const aCodigo = (r: Ritmo) => r.bpm.toString(16).padStart(2, '0') + r.pasos.map((p) => p.toString(16).padStart(4, '0')).join('');
const deCodigo = (s: string): Ritmo | null => (/^[0-9a-f]{34}$/.test(s) ? { bpm: Math.max(80, Math.min(200, parseInt(s.slice(0, 2), 16))), pasos: PISTAS.map((_, i) => parseInt(s.slice(2 + i * 4, 6 + i * 4), 16)) } : null);

/** Todo lo que baila en el escritorio, a este tempo (sin nada, al de siempre). */
const pulso = (bpm: number | null) => {
  if (bpm) document.documentElement.style.setProperty('--pulso', `${120 / bpm}s`);
  else document.documentElement.style.removeProperty('--pulso');
};

export function abrirRitmos(cuerpo: HTMLElement, _v: Ventana, resto: string) {
  const r = deCodigo(resto) ?? deEstilo('Techno');
  let elegida = 0, sonando = false, paso = 0, proximo = 0, reloj = 0;
  const colas = new Set<number>();

  const pads = PISTAS.map((_, i) => {
    const b = h('button', { type: 'button', className: 'pad' }, h('span', {}, NOMBRES[i]), h('i', { className: 'puntos' }));
    b.style.setProperty('--c', COLORES[i]);
    b.addEventListener('pointerdown', () => tocar(i));
    // (Con el teclado o un lector de pantalla no hay pointerdown.)
    b.addEventListener('click', (e) => { if (e.detail === 0) tocar(i); });
    return b;
  });
  const teclas = Array.from({ length: 16 }, (_, i) => h('button', { type: 'button', className: 'paso', 'aria-label': `Paso ${i + 1}`, onclick: () => { r.pasos[elegida] ^= 1 << i; ver(); } }));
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
      b.querySelector('i')!.replaceChildren(...Array.from({ length: 16 }, (_, k) => h('u', { className: r.pasos[i] & (1 << k) ? 'on' : '' })));
    });
    teclas.forEach((b, k) => {
      b.style.setProperty('--c', COLORES[elegida]);
      b.classList.toggle('on', Boolean(r.pasos[elegida] & (1 << k)));
      b.setAttribute('aria-pressed', String(Boolean(r.pasos[elegida] & (1 << k))));
    });
    bpm.value = String(r.bpm);
    cuanto.textContent = `${r.bpm}`;
    play.textContent = sonando ? 'Parar' : 'Play';
    pulso(sonando ? r.bpm : null);
  };
  const golpe = (i: number) => {
    pads[i].classList.remove('pega');
    void pads[i].offsetWidth;
    pads[i].classList.add('pega');
  };
  const tocar = (i: number) => {
    elegida = i;
    unlockAudio();
    void loadSounds('ritmos').then(() => drum(PISTAS[i], 0));
    golpe(i);
    ver();
  };

  // Los golpes se anotan un poquito antes, con el reloj del audio: así no tropieza.
  const anotar = () => {
    const ya = audioNow();
    if (proximo < ya - 0.2) proximo = ya + 0.05;
    while (proximo < ya + 0.14) {
      const p = paso, suenan = PISTAS.map((_, i) => i).filter((i) => r.pasos[i] & (1 << p));
      for (const i of suenan) drum(PISTAS[i], proximo);
      const id = window.setTimeout(() => {
        colas.delete(id);
        teclas.forEach((b, k) => b.classList.toggle('ahora', k === p));
        suenan.forEach(golpe);
      }, Math.max(0, (proximo - ya) * 1000));
      colas.add(id);
      proximo += 15 / r.bpm;
      paso = (paso + 1) % 16;
    }
  };
  const arrancar = async () => {
    unlockAudio();
    sonando = true;
    ver();
    await loadSounds('ritmos');
    if (!sonando || reloj) return;
    paso = 0;
    proximo = audioNow() + 0.06;
    reloj = window.setInterval(anotar, 30);
  };
  const parar = () => {
    clearInterval(reloj);
    colas.forEach((id) => clearTimeout(id));
    colas.clear();
    reloj = 0;
    sonando = false;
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
    h('div', { className: 'estilos' }, ...Object.keys(ESTILOS).map((n) => h('button', { type: 'button', className: 'xp', onclick: () => { Object.assign(r, deEstilo(n)); ver(); if (!sonando) void arrancar(); } }, n))),
    h('div', { className: 'pads' }, ...pads), h('div', { className: 'pasos' }, ...teclas),
    h('div', { className: 'mando' }, play, bpm, cuanto, h('button', { type: 'button', className: 'xp', onclick: () => { r.pasos.fill(0); ver(); } }, 'Borrar'), pasar));
  ver();
  void loadSounds('ritmos');
  return () => {
    parar();
    removeEventListener('keydown', tecla);
    document.removeEventListener('visibilitychange', escondida);
  };
}
