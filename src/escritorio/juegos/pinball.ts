import { audioLive, audioNow, gameSound, loadSounds, unlockAudio } from '../../style-kit/sfx';
import { type Ventana, h } from '../ventanas';
import { type Actor, alFrente, cartel, esMia, final, pintarRaro, reparto, tuRecord } from './comun';
import { Mesa, PASO, type Bola } from './mesa';
import M from './mesa.json';
import { Tema } from './tema';

/**
 * El pinball: la mesa es el boliche visto de arriba, la bola es la de espejos y las paletas son los
 * brazos de Discos y de Raros. Con las letras R-A-R-O-S prendidas, entrar al boliche suelta tres bolas.
 * La física está en mesa.ts, y el dibujo de la mesa sale de Blender (scripts/blender/pinball.py).
 */
const IZQ = ['ArrowLeft', 'a', 'A', 'z', 'Z'], DER = ['ArrowRight', 'd', 'D', '/', '-'], TIRA = [' ', 'ArrowDown', 's', 'S', 'Enter'];
const NEON = ['#ff004a', '#ffe600', '#39d5ff'];
/** Cuántos segundos después de tirarla se devuelve la bola que se va enseguida. */
const GRACIA = 9;
const foto = (n: string) => { const i = new Image(); i.src = `/escritorio/pinball-${n}.webp`; return i; };

export function abrirPinball(cuerpo: HTMLElement, _v: Ventana) {
  const lienzo = h('canvas'), g = lienzo.getContext('2d')!, cuantos = h('b', {}, '0'), mejor = h('span'), vidas = h('span', { className: 'vidas' });
  const pista = h('div', { className: 'pistita' }, lienzo);
  const fondo = foto('mesa'), espejos = foto('bola'), brazos = [foto('brazo-d'), foto('brazo-r')], patova = foto('patova');
  let elenco: Actor[] = [], cerrado = false, cuadro = 0, E = 3, camara = 0, altoVisto: number = M.alto;
  let mesa = new Mesa(), estado: 'espera' | 'juega' | 'fin' = 'espera', puntos = 0, quedan = 3, por = 1, tiempo = 0, resto = 0, gracia = 0, avisado = false;
  let letras = M.letras.map(() => false), carga = -1, tiros: number[] = [], seguidas = 0, ultima = 0;
  /** Cuándo se tocó cada cosa por última vez, para los fogonazos. */
  const golpe = { tarima: [-9, -9, -9], honda: [-9, -9], parlante: [-9, -9], patova: [-9, -9], puerta: -9, letras: -9 };
  let carteles: { t: string; x: number; y: number; desde: number; grande: boolean }[] = [];
  let beat = 0, bpm = 124, relojAntes = 0, conAudio = false;
  const tema = new Tema(), dedos = new Map<number, number>(), teclas = new Set<string>();

  const medir = () => {
    const w = pista.clientWidth, alto = pista.clientHeight, dpr = Math.min(2, devicePixelRatio || 1);
    if (!w || !alto) return;
    // Con el celu acostado la mesa entera quedaría chiquita: se agranda y la cámara sigue a la bola.
    const e = Math.min(w / M.ancho, Math.max(alto / M.alto, alto < 420 ? 2.9 : 0));
    altoVisto = Math.min(M.alto, alto / e);
    E = e * dpr;
    lienzo.width = Math.round(M.ancho * E);
    lienzo.height = Math.round(altoVisto * E);
    lienzo.style.width = `${lienzo.width / dpr}px`;
  };
  const decir = (t: string, x = 45.5, y = 98, grande = true) => {
    if (grande) carteles = carteles.filter((c) => !c.grande);
    carteles.push({ t, x, y, desde: tiempo, grande });
  };
  const sumar = (n: number, x?: number, y?: number) => {
    puntos += n * por;
    cuantos.textContent = puntos.toLocaleString('es-AR');
    if (x !== undefined && y !== undefined) decir(String(n * por), x, y, false);
  };
  const verVidas = () => { vidas.textContent = '●'.repeat(quedan); vidas.ariaLabel = `Bolas: ${quedan}`; };

  const arrancar = () => {
    unlockAudio();
    void loadSounds('juegos');
    mesa = new Mesa();
    puntos = 0; quedan = 3; por = 1; tiempo = resto = gracia = 0;
    letras = letras.map(() => false);
    carteles = []; tiros = []; carga = -1; avisado = false;
    for (const l of [golpe.tarima, golpe.honda, golpe.parlante, golpe.patova]) l.fill(-9);
    golpe.puerta = golpe.letras = -9;
    beat = relojAntes = 0;
    bpm = Math.max(118, Math.min(140, tema.nuevo()));
    cuantos.textContent = '0';
    mejor.textContent = tuRecord('pinball');
    verVidas();
    mesa.nueva();
    estado = 'juega';
  };
  const tirar = (b: Bola, fuerza: number) => {
    mesa.lanzar(b, fuerza);
    gameSound('lanza', 0.6 + 0.4 * fuerza);
  };
  const seFue = () => {
    if (mesa.bolas.length || tiros.length) return;
    mesa.patovas = [true, true];
    if (tiempo < gracia) { decir('¡Seguí!'); tiros = [tiempo + 0.7]; gameSound('pasa'); return; }
    quedan--;
    verVidas();
    navigator.vibrate?.(60);
    if (quedan) { gameSound('afuera'); mesa.nueva(); avisado = false; return; }
    estado = 'fin';
    soltarTodo();
    tema.callar();
    gameSound('pierde', 0.8);
    setTimeout(() => { if (!cerrado) pista.append(final('pinball', puntos, puntos.toLocaleString('es-AR'), arrancar)); }, 900);
  };
  const pasoAlgo = () => {
    for (const s of mesa.sucesos) {
      if (s.que === 'tarima') {
        // Varias seguidas suben por la escala.
        seguidas = tiempo - ultima < 1.2 ? seguidas + 1 : 0;
        ultima = golpe.tarima[s.i] = tiempo;
        const t = M.tarimas[s.i];
        sumar(100, t.x, t.y - 16);
        gameSound('tarima', 1, 2 ** (([0, 3, 5, 7, 10][seguidas % 5] + 12 * Math.min(1, Math.floor(seguidas / 5))) / 12));
        navigator.vibrate?.(10);
      } else if (s.que === 'honda') { golpe.honda[s.i] = tiempo; sumar(20); gameSound('honda'); }
      else if (s.que === 'parlante') { golpe.parlante[s.i] = tiempo; sumar(30); gameSound('parlante'); }
      else if (s.que === 'letra') {
        if (letras[s.i]) { sumar(10); continue; }
        letras[s.i] = true;
        sumar(200, M.letras[s.i].x, M.letras[s.i].y - 5);
        const n = letras.filter(Boolean).length;
        gameSound('letra', 1, 2 ** ([0, 3, 7, 10, 12][n - 1] / 12));
        if (n === letras.length) { golpe.letras = tiempo; decir('¡Al boliche!'); }
      } else if (s.que === 'puerta') {
        golpe.puerta = tiempo;
        sumar(1000, M.puerta.x, M.puerta.y + 8);
        if (letras.every(Boolean)) {
          letras = letras.map(() => false);
          por = Math.min(5, por + 1);
          decir(`Multibola x${por}`);
          gameSound('multibola');
          tiros = [tiempo + 0.9, tiempo + 1.7];
          gracia = Math.max(gracia, tiempo + GRACIA + 3);
        } else gameSound('pasa');
      } else if (s.que === 'patova') { golpe.patova[s.i] = tiempo; decir('¡Adentro!', M.patovas[s.i].x + (s.i ? -8 : 8), M.patovas[s.i].y - 14, false); gameSound('silbato', 0.8); }
      else if (s.que === 'pared') gameSound('pique', 0.15 + 0.4 * s.fuerza);
      else if (s.que === 'paleta') gameSound('pique', 0.3 * s.fuerza);
      else if (s.que === 'pierde') seFue();
    }
    mesa.sucesos.length = 0;
  };
  const jugar = (dt: number) => {
    resto += dt;
    while (resto >= PASO && estado === 'juega') {
      resto -= PASO;
      tiempo += PASO;
      if (tiros.length && tiempo >= tiros[0]) { tiros.shift(); tirar(mesa.nueva(), 0.5 + Math.random() * 0.5); gracia = Math.max(gracia, tiempo + 2); }
      mesa.paso();
      if (mesa.sucesos.length) pasoAlgo();
    }
    if (carga >= 0) carga = Math.min(1, carga + dt * 1.3);
  };

  // --- Dibujo ---
  const reciente = (t: number, dura: number) => Math.max(0, 1 - (tiempo - t) / dura);
  const brillo = (x: number, y: number, r: number, color: string, v: number) => {
    if (v <= 0.01) return;
    const d = g.createRadialGradient(x, y, r * 0.2, x, y, r);
    d.addColorStop(0, color);
    d.addColorStop(1, `${color}00`);
    g.globalAlpha = Math.min(1, v);
    g.globalCompositeOperation = 'lighter';
    g.fillStyle = d;
    g.fillRect(x - r, y - r, r * 2, r * 2);
    g.globalCompositeOperation = 'source-over';
    g.globalAlpha = 1;
  };
  const linea = (pts: number[][], ancho: number, color: string, v = 1) => {
    g.globalAlpha = v;
    g.strokeStyle = color;
    g.lineWidth = ancho;
    g.lineCap = 'round';
    g.beginPath();
    pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
    g.stroke();
    g.globalAlpha = 1;
  };
  const dibujar = (dt: number) => {
    const bajas = mesa.bolas.filter((b) => b.suelta).map((b) => b.y), mira = bajas.length ? Math.max(...bajas) : mesa.bolas[0]?.y ?? M.alto;
    const meta = Math.max(0, Math.min(M.alto - altoVisto, mira - altoVisto * 0.5));
    camara += (meta - camara) * Math.min(1, dt * 9);
    const late = Math.max(0, 1 - (beat % 1) * 2.2), listo = letras.every(Boolean);
    g.setTransform(E, 0, 0, E, 0, -camara * E);
    g.imageSmoothingEnabled = true;
    g.fillStyle = '#15102a';
    g.fillRect(0, 0, M.ancho, M.alto);
    if (fondo.complete && fondo.naturalWidth) g.drawImage(fondo, 0, 0, M.ancho, M.alto);
    // Las luces del piso y los neones, con el bombo.
    M.tarimas.forEach((t, i) => brillo(t.x, t.y, 15, NEON[i], 0.12 + 0.2 * late + 0.8 * reciente(golpe.tarima[i], 0.3)));
    brillo(45.5, 98, 26, '#8a3ab0', 0.18 * late);
    M.hondas.forEach(([a, , c], i) => linea([a, c], 2.4, '#ffffff', reciente(golpe.honda[i], 0.25)));
    M.parlantes.forEach(([a, b], i) => { for (const k of [0.25, 0.75]) brillo(a[0], a[1] + (b[1] - a[1]) * k, 7, '#7dff6a', 0.3 * late + reciente(golpe.parlante[i], 0.35)); });
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    M.letras.forEach((l, i) => {
      if (!letras[i] || (listo && beat % 1 > 0.6)) return;
      brillo(l.x, l.y, 8, '#ffe600', 0.5);
      g.fillStyle = '#ffe600';
      g.beginPath(); g.arc(l.x, l.y, 3.4, 0, 7); g.fill();
      g.fillStyle = '#15181f';
      g.font = "900 4.6px 'Arial Black', Arial, sans-serif";
      g.fillText(l.l, l.x, l.y + 0.3);
    });
    brillo(M.puerta.x, M.puerta.y + 3, listo ? 22 : 12, listo ? '#ffe600' : '#ff3b7a', reciente(golpe.puerta, 0.9) + (listo ? 0.35 + 0.55 * late : 0.15 * late));
    linea(M.compuerta, 0.9, '#ffe600');

    // El resorte.
    const tira = carga >= 0 ? carga * 3.6 : 0, L = M.lanza;
    linea([0, 1, 2, 3, 4, 5].map((k) => [L.x + (k % 2 ? 1.8 : -1.8), L.y + 3.6 + tira + ((5.6 - tira) * k) / 5]), 0.7, '#aab6cc');
    linea([[L.x - 2.4, L.y + 3 + tira], [L.x + 2.4, L.y + 3 + tira]], 1.4, '#ff004a');

    // Lo que está parado, de atrás para adelante, con las bolas en el medio.
    const cosas: { y: number; f: () => void }[] = M.tarimas.map((t, i) => ({ y: t.y, f: () => {
      const s = reciente(golpe.tarima[i], 0.35);
      g.imageSmoothingEnabled = false;
      if (elenco[i]) pintarRaro(g, elenco[i], beat + i, t.x, t.y + 3 - Math.sin(s * Math.PI) * 5, 19);
      g.imageSmoothingEnabled = true;
    } }));
    M.patovas.forEach((p, i) => {
      const s = reciente(golpe.patova[i], 0.7);
      if (!mesa.patovas[i] && !s) return;
      if (patova.complete && patova.naturalWidth) cosas.push({ y: p.y + 4, f: () => { g.globalAlpha = mesa.patovas[i] ? 1 : s; g.drawImage(patova, p.x - (i ? 5.6 : 3.6), p.y - 7 - Math.sin(s * Math.PI) * 4, 9, 13.5); g.globalAlpha = 1; } });
    });
    for (const b of mesa.bolas) if (!b.adentro) cosas.push({ y: b.y, f: () => {
      const r = M.radio, y = b.y + (mesa.lista === b ? tira : 0);
      g.fillStyle = '#0007';
      g.beginPath(); g.ellipse(b.x + 1, y + 1.4, r, r * 0.9, 0, 0, 7); g.fill();
      g.save();
      g.translate(b.x, y);
      g.rotate(b.giro);
      if (espejos.complete && espejos.naturalWidth) g.drawImage(espejos, -r, -r, 2 * r, 2 * r);
      else { g.fillStyle = '#dfe6f2'; g.beginPath(); g.arc(0, 0, r, 0, 7); g.fill(); }
      g.restore();
      // El brillo no gira: la luz viene siempre de arriba.
      g.fillStyle = '#fffc';
      g.beginPath(); g.arc(b.x - 0.8, y - 0.9, 0.55, 0, 7); g.fill();
      brillo(b.x, y, 6, '#dfe6f2', 0.25);
    } });
    mesa.paletas.forEach((p, k) => cosas.push({ y: 142, f: () => {
      const [x, y] = k ? M.paletas.der : M.paletas.izq;
      g.save();
      g.translate(x, y);
      if (k) g.scale(-1, 1);
      g.rotate(p.a);
      if (brazos[k].complete && brazos[k].naturalWidth) g.drawImage(brazos[k], -4, -4, 24, 8);
      else { g.fillStyle = NEON[k]; g.fillRect(0, -1.5, M.paletas.largo, 3); }
      g.restore();
    } }));
    cosas.sort((a, b) => a.y - b.y).forEach((c) => c.f());

    carteles = carteles.filter((c) => tiempo - c.desde < (c.grande ? 1.8 : 0.7));
    for (const c of carteles) {
      const e = tiempo - c.desde, tam = c.grande ? Math.min(10, 74 / (c.t.length * 0.62)) * (1 + 0.25 * Math.max(0, 1 - e * 6)) : 4.6;
      g.globalAlpha = Math.min(1, ((c.grande ? 1.8 : 0.7) - e) * 4);
      g.font = `900 ${tam}px 'Arial Black', Arial, sans-serif`;
      g.lineJoin = 'round';
      g.lineWidth = tam * 0.26;
      g.strokeStyle = '#15181f';
      g.fillStyle = c.grande ? '#ffe600' : '#ffffff';
      const y = c.y - (c.grande ? 0 : e * 8);
      g.strokeText(c.t, c.x, y);
      g.fillText(c.t, c.x, y);
      g.globalAlpha = 1;
    }
  };

  const vuelta = (t: number) => {
    cuadro = requestAnimationFrame(vuelta);
    if (!alFrente(cuerpo)) { if (relojAntes) soltarTodo(); return void (relojAntes = 0); }
    const vivo = audioLive(), ya = vivo ? audioNow() : t / 1000;
    if (vivo !== conAudio) { conAudio = vivo; relojAntes = 0; }
    const dt = relojAntes ? Math.max(0, Math.min(0.05, ya - relojAntes)) : 0;
    relojAntes = ya;
    if (estado !== 'fin') beat += (dt * bpm) / 60;
    if (estado === 'juega') {
      jugar(dt);
      if (vivo && estado === 'juega') tema.tocar(beat, bpm, mesa.bolas.length > 1 ? 8 : Math.min(8, 2 + letras.filter(Boolean).length));
    }
    dibujar(dt);
  };

  // --- Dedos y teclas: con la bola en el resorte se mantiene y se suelta; si no, son las paletas ---
  const mandos = () => {
    for (const k of [0, 1]) {
      const si = [...dedos.values()].includes(k) || (k ? DER : IZQ).some((t) => teclas.has(t));
      if (si && !mesa.apretadas[k] && estado === 'juega') gameSound('paleta');
      mesa.apretadas[k] = si;
    }
    const tira = estado === 'juega' && (dedos.size > 0 || teclas.size > 0), b = mesa.lista;
    if (tira && b && carga < 0) carga = 0;
    if (!tira && carga >= 0) {
      if (b) { tirar(b, carga); if (!avisado) { gracia = tiempo + GRACIA; avisado = true; } }
      carga = -1;
    }
  };
  const soltarTodo = () => { dedos.clear(); teclas.clear(); carga = -1; mesa.apretadas = [false, false]; };
  pista.addEventListener('pointerdown', (e) => {
    if ((e.target as Element).closest('button, .cartel') || estado !== 'juega') return;
    e.preventDefault();
    const r = pista.getBoundingClientRect();
    dedos.set(e.pointerId, e.clientX < r.left + r.width / 2 ? 0 : 1);
    pista.setPointerCapture(e.pointerId);
    mandos();
  });
  for (const t of ['pointerup', 'pointercancel'] as const) pista.addEventListener(t, (e) => { if (dedos.delete(e.pointerId)) mandos(); });
  pista.addEventListener('contextmenu', (e) => e.preventDefault());
  const tecla = (e: KeyboardEvent) => {
    if (![...IZQ, ...DER, ...TIRA].includes(e.key)) return;
    if (e.type === 'keyup') { if (teclas.delete(e.key)) mandos(); return; }
    // Con el cartel puesto, Enter y espacio son para su botón.
    if (estado !== 'juega' || !esMia(e, cuerpo)) return;
    e.preventDefault();
    if (e.repeat) return;
    teclas.add(e.key);
    mandos();
  };
  addEventListener('keydown', tecla);
  addEventListener('keyup', tecla);
  addEventListener('blur', soltarTodo);
  const ojo = new ResizeObserver(medir);
  ojo.observe(pista);

  cuerpo.append(h('div', { className: 'marcador' }, cuantos, mejor, vidas), pista);
  mejor.textContent = tuRecord('pinball');
  verVidas();
  void reparto().then((l) => {
    if (cerrado) return;
    elenco = l;
    pista.append(cartel('Pinball', matchMedia('(pointer: coarse)').matches ? 'Un pulgar de cada lado' : 'Con ← y →', 'Jugar', arrancar));
    cuadro = requestAnimationFrame(vuelta);
  });
  return () => {
    cerrado = true;
    cancelAnimationFrame(cuadro);
    ojo.disconnect();
    tema.callar();
    removeEventListener('keydown', tecla);
    removeEventListener('keyup', tecla);
    removeEventListener('blur', soltarTodo);
  };
}
