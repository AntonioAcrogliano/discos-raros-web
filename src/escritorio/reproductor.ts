import type { SetInfo } from '../../shared/look';
import { Luces } from '../scenes/boiler/luces';
import { sfx, sonido } from '../style-kit/sfx';
import { type YTPlayer, anotarSigue, bpmDe, entradaDe, loadApi, queSigue } from '../youtube';
import { sets } from './datos';
import { musica } from './musica';
import { esCelu, h, img } from './ventanas';

/**
 * El reproductor: arranca solo con el último set, directo en la música. El navegador no deja
 * sonar nada hasta el primer toque, así que mientras tanto va mudo; al primer toque en cualquier
 * lado se le da sonido y el volumen sube de cero. (En iPhone el volumen no se maneja: entra de una.)
 * El video tiene que quedar a la vista: es el player de YouTube de verdad.
 */
const VOL = 'dr-volumen', FUERA = 'dr-sin-musica', SUBE = 4000;
const BARRAS = 18;
const guardar = (k: string, v: string, s = localStorage) => { try { s.setItem(k, v); } catch { /* sin memoria */ } };
const leer = (k: string, s = localStorage) => { try { return s.getItem(k); } catch { return null; } };
const reloj = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

export function montarReproductor() {
  const raiz = document.documentElement;
  const video = h('div', { className: 'wmp-video' }), titulo = h('b'), dice = h('small'), dibujo = h('canvas', { width: 72, height: 20 });
  const boton = (cls: string, label: string, run: () => void) => h('button', { type: 'button', className: `wmp-b ${cls}`, 'aria-label': label, onclick: run }, h('i'));
  const play = boton('play', 'Play', () => (activo() ? pausar() : tocar()));
  /** Le toca sonar a él (no está en pausa ni le cedió el lugar a otro). */
  const activo = () => quiere && !musica.ocupada;
  const largo = h('input', { type: 'range', className: 'wmp-largo', min: '0', max: '1000', value: '0', 'aria-label': 'Por dónde va', oninput: () => { if (player) player.seekTo((Number(largo.value) / 1000) * player.getDuration(), true); } });
  const volumen = h('input', { type: 'range', className: 'wmp-vol', min: '0', max: '100', 'aria-label': 'Volumen', oninput: () => { vol = Number(volumen.value); guardar(VOL, String(vol)); subida = 0; mandar(); } });
  const barra = h('header', { className: 'barra' }, img('sets'), h('span', { className: 'txt' }, 'Reproductor'),
    h('button', { type: 'button', className: 'ctl min', 'aria-label': 'Minimizar', onclick: () => { sfx.min(); esconder(true); } }),
    h('button', { type: 'button', className: 'ctl x', 'aria-label': 'Cerrar', onclick: () => { sfx.close(); pausar(); esconder(true); guardar(FUERA, '1', sessionStorage); } }));
  const caja = h('section', { className: 'wmp', 'aria-label': 'Reproductor' }, barra, video,
    h('div', { className: 'wmp-lcd' }, h('div', { className: 'wmp-txt' }, titulo), dice, dibujo), largo,
    h('div', { className: 'wmp-mando' }, boton('ant', 'Anterior', () => pasar(-1)), play, boton('sig', 'Siguiente', () => pasar(1)), volumen));
  /** Con el reproductor guardado, queda la notita en la barra. */
  const nota = h('button', { type: 'button', className: 'notita', 'aria-label': 'Reproductor', hidden: true, onclick: () => { sfx.up(); esconder(false); if (!quiere) tocar(); } }, '♪');
  caja.hidden = true;

  let player: YTPlayer | null = null, lista: SetInfo[] = [], actual: SetInfo | null = null, desde = 0, quiere = true, conSonido = false, sonando = false, armado = false, fallas = 0;
  let vol = Math.max(0, Math.min(100, Number(leer(VOL) ?? 100) || 0)), subida = 0, mandado = -1;
  const luces = new Luces();
  volumen.value = String(vol);

  const ver = () => {
    play.classList.toggle('sonando', activo());
    play.setAttribute('aria-label', activo() ? 'Pausa' : 'Play');
    caja.classList.toggle('mudo', quiere && !conSonido);
    titulo.textContent = actual ? `#${actual.number} ${actual.name}` : '';
    if (quiere && sonando && conSonido && actual) {
      // Discos, Raros y los sueltos bailan al tempo del set (de 150 para arriba, a medio tiempo).
      const b = bpmDe(actual);
      raiz.style.setProperty('--set', `${120 / (b > 150 ? b / 2 : b)}s`);
    }
  };
  const esconder = (si: boolean) => {
    caja.classList.toggle('oculto', si);
    nota.hidden = !si;
    raiz.classList.toggle('con-wmp', !si);
    if (!si) guardar(FUERA, '', sessionStorage);
  };
  const mandar = () => {
    if (!player) return;
    const k = subida ? Math.min(1, (performance.now() - subida) / SUBE) : 1, v = Math.round(vol * k * k);
    if (k >= 1) subida = 0;
    if (v !== mandado) player.setVolume((mandado = v));
  };
  /** Pone a andar lo que haya que poner, con o sin sonido según se pueda. */
  const andar = () => {
    if (!player || !quiere || musica.ocupada) return;
    if (conSonido && !sonido.mudo) {
      if (player.isMuted() || !sonando) subida = performance.now();
      mandar();
      player.unMute();
    } else player.mute();
    player.playVideo();
  };
  const tocar = () => { conSonido = true; quiere = true; musica.tomar(); andar(); ver(); };
  const pausar = () => { quiere = false; player?.pauseVideo(); ver(); };
  const poner = (s: SetInfo, t = entradaDe(s.id)) => {
    actual = s;
    desde = t;
    luces.load(s.id);
    if (player) { subida = performance.now(); mandar(); player.loadVideoById({ videoId: s.id, startSeconds: t }); if (!quiere) player.pauseVideo(); }
    ver();
  };
  const pasar = (d: number) => {
    if (!lista.length || !actual) return;
    const i = lista.findIndex((s) => s.id === actual!.id);
    quiere = conSonido = true;
    musica.tomar();
    poner(lista[(i + d + lista.length) % lista.length]);
    andar();
  };
  musica.conectar({ pausa: () => { player?.pauseVideo(); ver(); }, sigue: () => { subida = performance.now(); andar(); ver(); }, suena: () => sonando && conSonido && !sonido.mudo });

  // El primer toque en cualquier lado prende la música. Hay navegadores que no lo dejan a la primera: se insiste.
  const despertar = (e: Event) => {
    if (caja.contains(e.target as Node) && (e.target as Element).closest('button, input')) return;
    if (!conSonido) { conSonido = true; ver(); andar(); }
    else if (quiere && !musica.ocupada && player && !sonido.mudo && (!sonando || player.isMuted())) andar();
    else if (sonando) for (const t of TOQUES) removeEventListener(t, despertar, true);
  };
  const TOQUES = ['pointerup', 'click', 'keydown'] as const;
  for (const t of TOQUES) addEventListener(t, despertar, true);

  const armar = async () => {
    if (armado || !actual) return;
    armado = true;
    const YT = await loadApi();
    const donde = h('div');
    video.append(donde);
    const p = new YT.Player(donde, {
      width: '320', height: '180', videoId: actual.id,
      playerVars: { autoplay: 1, mute: 1, playsinline: 1, rel: 0, start: Math.floor(desde) },
      events: {
        onReady: () => { player = p; mandado = -1; if (quiere && !musica.ocupada) andar(); else player.pauseVideo(); },
        onStateChange: (e: { data: number }) => {
          const antes = sonando;
          sonando = e.data === 1;
          if (sonando) {
            fallas = 0;
            // Lo pausaron o le dieron play desde el propio video.
            if (musica.ocupada) return void p.pauseVideo();
            if (!quiere) { quiere = true; conSonido ||= !p.isMuted(); }
          } else if (e.data === 2 && antes && !musica.ocupada && conSonido && quiere) {
            setTimeout(() => { if (p.getPlayerState() === 2 && !musica.ocupada) { quiere = false; ver(); } }, 300);
          }
          if (e.data === 0) pasar(1);
          ver();
        },
        onError: () => { if (++fallas < 4) pasar(1); },
      },
    });
  };

  // Lo que se mueve: trabado, a 10 cuadros. Las barras siguen la música de verdad (el mismo análisis que las luces).
  const g = dibujo.getContext('2d')!, alto = new Float32Array(BARRAS);
  let vuelta = 0;
  setInterval(() => {
    if (!player) return;
    if (subida) mandar();
    if (document.hidden) { if (++vuelta % 10 === 0 && sonando && actual) anotarSigue(actual.id, player.getCurrentTime()); return; }
    vuelta++;
    const t = player.getCurrentTime?.() ?? 0, m = sonando ? luces.follow(0.1, t, 1) : null;
    g.clearRect(0, 0, 72, 20);
    for (let i = 0; i < BARRAS; i++) {
      const x = i / (BARRAS - 1), base = m ? m.kick * Math.max(0, 1 - x * 2.4) + m.loud * 0.8 * (1 - Math.abs(x - 0.45) * 1.5) + m.high * Math.max(0, x - 0.35) : sonando ? 0.4 : 0;
      const v = Math.max(0, Math.min(1, base * (0.6 + Math.random() * 0.6)));
      alto[i] = Math.max(v, alto[i] - 0.18);
      for (let k = 0; k < Math.round(alto[i] * 7); k++) { g.fillStyle = k > 5 ? '#ff4a3a' : k > 3 ? '#ffe600' : '#5dff6a'; g.fillRect(i * 4, 18 - k * 3, 3, 2); }
    }
    if (vuelta % 5) return;
    const total = player.getDuration?.() || 0;
    if (total && document.activeElement !== largo) largo.value = String(Math.round((1000 * t) / total));
    dice.textContent = quiere && !conSonido ? 'Tocá para escuchar' : reloj(t);
    if (sonando && conSonido && actual && vuelta % 10 === 0) anotarSigue(actual.id, t);
  }, 100);
  addEventListener('pagehide', () => { if (actual && player && quiere && conSonido) anotarSigue(actual.id, player.getCurrentTime()); });

  if (!esCelu()) barra.addEventListener('pointerdown', (e) => {
    if ((e.target as Element).closest('button') || esCelu()) return;
    const dx = e.clientX - caja.offsetLeft, dy = e.clientY - caja.offsetTop;
    barra.setPointerCapture(e.pointerId);
    raiz.classList.add('arrastrando');
    const mover = (m: PointerEvent) => Object.assign(caja.style, { right: 'auto', left: `${Math.max(0, Math.min(innerWidth - caja.offsetWidth, m.clientX - dx))}px`, top: `${Math.max(0, Math.min(innerHeight - 90, m.clientY - dy))}px` });
    const soltar = () => { barra.removeEventListener('pointermove', mover); raiz.classList.remove('arrastrando'); };
    barra.addEventListener('pointermove', mover);
    barra.addEventListener('pointerup', soltar, { once: true });
    barra.addEventListener('pointercancel', soltar, { once: true });
  });

  void sets().then(async (l) => {
    lista = l.filter((s) => !s.startsAt || Date.parse(s.startsAt) < Date.now());
    if (!lista.length) return;
    const fuera = leer(FUERA, sessionStorage) === '1', venia = queSigue(), s = lista.find((x) => x.id === venia?.id);
    if (fuera) quiere = false;
    // Si ya se tocó algo en el sitio (volvió del boliche), el navegador deja sonar de una.
    if (navigator.userActivation?.hasBeenActive) conSonido = true;
    poner(s ?? lista[0], s ? venia!.t : undefined);
    caja.hidden = false;
    esconder(fuera);
    await armar();
  }).catch(() => { caja.hidden = true; raiz.classList.remove('con-wmp'); });

  return { caja, nota, mudo: () => { mandado = -1; if (sonido.mudo) player?.mute(); else { conSonido = true; andar(); } ver(); }, apagar: () => player?.pauseVideo(), prender: andar };
}
