import { audioLive, audioNow, drum, gameSound, loadSounds, unlockAudio } from '../../style-kit/sfx';
import { KITS } from '../kits';
import { type Ventana, h } from '../ventanas';
import { type Actor, alFrente, cartel, esMia, final, pintarRaro, reparto, tuRecord } from './comun';

/**
 * El trencito: la viborita, con Discos o Raros adelante y la gente que se va colgando atrás. El
 * tren camina al tempo (dos pasos por beat) y arma el tema: cada dos raros entra un instrumento
 * del kit. Los bordes no matan (se sale de un lado y se entra por el otro); el tren y los parlantes, sí.
 */
type Punto = { x: number; y: number };
/** En qué orden entran las pistas del kit: bombo, hat, palmas, bajo, platillo, acorde, caja y efecto. */
const ENTRAN = [0, 3, 2, 5, 4, 6, 1, 7];
const LUCES = ['#ff004a', '#ffe600', '#00a860', '#ff8fd0', '#4fd0ff', '#8a3ab0'];
const FLECHAS: Record<string, Punto> = { ArrowUp: { x: 0, y: -1 }, ArrowDown: { x: 0, y: 1 }, ArrowLeft: { x: -1, y: 0 }, ArrowRight: { x: 1, y: 0 }, w: { x: 0, y: -1 }, s: { x: 0, y: 1 }, a: { x: -1, y: 0 }, d: { x: 1, y: 0 } };

export function abrirTrencito(cuerpo: HTMLElement, _v: Ventana) {
  const lienzo = h('canvas'), g = lienzo.getContext('2d')!, cuantos = h('b', {}, '0'), mejor = h('span');
  const pista = h('div', { className: 'pistita' }, lienzo);
  const djs = ['d', 'r'].map((n) => { const i = new Image(); i.src = `/escritorio/baile-${n}.webp`; return i; });
  let elenco: Actor[] = [], cerrado = false, cuadro = 0;
  let W = 10, H = 14, C = 40, aire = 40;
  let estado: 'espera' | 'juega' | 'choco' = 'espera', caida = 0, dj = djs[0];
  /** El tren, de adelante para atrás; `antes` es dónde estaba cada uno en el paso anterior. */
  let tren: Punto[] = [], antes: Punto[] = [], gente: Actor[] = [], dir: Punto = { x: 1, y: 0 }, cola: Punto[] = [];
  let espera: (Punto & { a: Actor }) | null = null, parlantes: (Punto & { desde: number })[] = [], salto = -9;
  // El reloj: todo va en beats. Con sonido lo manda el reloj del audio; si no, el de la pantalla.
  let beat = 0, pasos = 0, nota = 0, bpm = 120, kit = KITS[0], relojAntes = 0, conAudio = false, bajo: ((t: number) => void) | null = null;

  const medir = () => {
    const w = pista.clientWidth, alto = pista.clientHeight, dpr = Math.min(2, devicePixelRatio || 1);
    if (!w || !alto) return;
    // A mitad de partida la grilla no cambia: se achica o agranda el dibujo.
    if (estado !== 'juega') {
      const c = Math.max(32, Math.min(50, Math.min(w, alto) / 10));
      W = Math.max(7, Math.floor(w / c));
      H = Math.max(6, Math.floor(alto / c - 1.1));
    }
    const lado = Math.min(w / W, alto / (H + 1.1));
    C = Math.floor(lado * dpr);
    aire = Math.round(C * 1.1);
    lienzo.width = C * W;
    lienzo.height = C * H + aire;
    lienzo.style.width = `${(C * W) / dpr}px`;
    g.imageSmoothingEnabled = false;
  };

  const ocupado = (p: Punto) => [...tren, ...parlantes, ...(espera ? [espera] : [])].some((o) => o.x === p.x && o.y === p.y);
  /** Un lugar libre, lejos de la cabeza (y sin parlantes pegados, para no armar trampas). */
  const libre = (lejos: number, suelto = false): Punto | null => {
    for (let i = 0; i < 200; i++) {
      const p = { x: Math.floor(Math.random() * W), y: Math.floor(Math.random() * H) }, c = tren[0];
      const dx = Math.min(Math.abs(p.x - c.x), W - Math.abs(p.x - c.x)), dy = Math.min(Math.abs(p.y - c.y), H - Math.abs(p.y - c.y));
      if (ocupado(p) || dx + dy < lejos) continue;
      if (suelto && parlantes.some((o) => Math.abs(o.x - p.x) < 3 && Math.abs(o.y - p.y) < 3)) continue;
      return p;
    }
    return null;
  };
  const llega = () => {
    const p = libre(3);
    espera = p && { ...p, a: elenco[(gente.length + 1) % elenco.length] };
  };

  const arrancar = () => {
    unlockAudio();
    void loadSounds('juegos');
    estado = 'espera';
    medir();
    dj = djs[Math.floor(Math.random() * 2)];
    const y = Math.floor(H / 2);
    tren = [{ x: 2, y }, { x: 1, y }];
    antes = tren.map((p) => ({ ...p }));
    gente = [elenco[0]];
    dir = { x: 1, y: 0 };
    cola = [];
    parlantes = [];
    salto = -9;
    beat = pasos = nota = 0;
    kit = KITS[Math.floor(Math.random() * KITS.length)];
    // Arranca caminable en cualquier género; el DnB y el hardcore no salen disparados.
    bpm = Math.max(112, Math.min(140, kit.bpm));
    void loadSounds(kit.archivo as `kit-${string}`);
    llega();
    cuantos.textContent = '0';
    mejor.textContent = tuRecord('trencito');
    relojAntes = 0;
    estado = 'juega';
  };

  const chocar = () => {
    estado = 'choco';
    caida = performance.now();
    gameSound('choque');
    gameSound('pierde', 0.8);
    bajo?.(audioNow());
    const n = gente.length - 1;
    setTimeout(() => { if (!cerrado) pista.append(final('trencito', n, n === 1 ? '1 raro' : `${n} raros`, arrancar)); }, 900);
  };
  const paso = () => {
    const d = cola.shift();
    if (d && !(d.x === -dir.x && d.y === -dir.y)) dir = d;
    const c = { x: (tren[0].x + dir.x + W) % W, y: (tren[0].y + dir.y + H) % H };
    // La punta de la cola se corre en este mismo paso: ahí se puede pisar.
    const come = espera !== null && espera.x === c.x && espera.y === c.y;
    if (tren.slice(0, come ? undefined : -1).some((p) => p.x === c.x && p.y === c.y) || parlantes.some((p) => p.x === c.x && p.y === c.y && beat - p.desde > 4)) return chocar();
    antes = tren.map((p) => ({ ...p }));
    const ultimo = tren[tren.length - 1];
    tren = [c, ...tren.slice(0, -1)];
    if (!come) return;
    tren.push(ultimo);
    antes.push(ultimo);
    gente.push(espera!.a);
    salto = beat;
    const n = gente.length - 1;
    cuantos.textContent = String(n);
    // Cada raro que se sube suena un tono más arriba.
    gameSound('sube', 1, 2 ** ([0, 3, 5, 7, 10][n % 5] / 12));
    navigator.vibrate?.(15);
    bpm = Math.min(200, bpm + 1.6);
    if (n % 5 === 0 && parlantes.length < Math.floor((W * H) / 18)) {
      espera = null;
      const p = libre(5, true);
      if (p) { parlantes.push({ ...p, desde: beat }); gameSound('parlante'); }
    }
    llega();
  };

  /** Si ya hay música en el escritorio (un set o Ritmos), el tren baila eso y no pone la suya. */
  const yaSuena = () => document.querySelector('.p-sets iframe') !== null || document.documentElement.style.getPropertyValue('--pulso') !== '';
  /** Los golpes que vienen se anotan con el reloj del audio. */
  const musica = () => {
    const pistas = yaSuena() ? [] : ENTRAN.slice(0, 1 + Math.floor((gente.length - 1) / 2)), ya = audioNow();
    for (; nota / 4 < beat + (0.14 * bpm) / 60; nota++) {
      const p = nota % 16, c = Math.floor(nota / 16) % 4, cuando = ya + ((nota / 4 - beat) * 60) / bpm + (p % 2 ? (kit.swing * 15) / bpm : 0);
      if (cuando < ya - 0.05) continue;
      for (const i of pistas) {
        if (kit.pasos[i][p] !== 'x') continue;
        if (i === 5) bajo?.(cuando);
        const corte = drum({ kit: kit.archivo as `kit-${string}`, donde: kit.donde[i], cuando, vol: kit.vol[i] * 0.8, tono: (i === 5 ? kit.notas[p] : i > 5 ? kit.tonos[p] : 0) + (i === 5 || i === 6 ? kit.vuelta[c] : 0), armonia: i >= 5, bombo: i === 0 });
        if (i === 5) bajo = corte;
      }
    }
  };

  // --- Dibujo ---
  const raro = (i: number, x: number, y: number) => {
    const px = (x + 0.5) * C, py = aire + (y + 0.82) * C, alza = Math.max(0, 1 - Math.abs(beat - salto - i * 0.12) * 5) * C * 0.35;
    const cae = estado === 'choco' ? Math.max(0, Math.min(1, (performance.now() - caida - i * 60) / 260)) : 0;
    g.fillStyle = '#0006';
    g.beginPath();
    g.ellipse(px, py, C * 0.36, C * 0.13, 0, 0, 7);
    g.fill();
    g.save();
    g.translate(px, py - alza);
    g.rotate(cae * (i % 2 ? 1.5 : -1.5));
    if (i) pintarRaro(g, gente[i - 1], beat + i * 0.25, 0, 0, C * 2.1);
    else if (dj.complete && dj.naturalWidth) {
      const w = dj.naturalWidth / 16, al = C * 2.55, an = (al * w) / dj.naturalHeight;
      g.drawImage(dj, (Math.floor(beat * 8) % 16) * w, 0, w, dj.naturalHeight, -an / 2, -al * 0.95, an, al);
    }
    g.restore();
  };
  const parlante = (p: Punto & { desde: number }) => {
    const edad = beat - p.desde, x = p.x * C, y = aire + p.y * C, k = C / 10;
    // Recién puesto titila y todavía se puede pasar por arriba.
    if (estado === 'juega' && edad < 4 && Math.floor(edad * 4) % 2) return;
    const late = 1 + 0.12 * Math.max(0, 1 - (beat % 1) * 3);
    g.fillStyle = '#0006'; g.fillRect(x + k * 0.6, y + k * 7.5, k * 8.8, k * 2);
    g.fillStyle = '#15181f'; g.fillRect(x + k, y - k * 5, k * 8, k * 14);
    g.fillStyle = '#3a4150'; g.fillRect(x + k, y - k * 6, k * 8, k * 1.4);
    for (const [cy, r] of [[-1.6, 1.9], [4.2, 3]]) {
      for (const [c, m] of [['#5a6480', 1], ['#22283a', 0.78], ['#ff004a', 0.34]] as const) { g.fillStyle = c; g.beginPath(); g.arc(x + k * 5, y + k * cy, k * r * m * late, 0, 7); g.fill(); }
    }
  };
  const dibujar = () => {
    g.fillStyle = '#0f0a1d';
    g.fillRect(0, 0, lienzo.width, lienzo.height);
    const b = Math.floor(beat), luz = 0.55 - 0.3 * (beat % 1);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      g.fillStyle = (x + y) % 2 ? '#2a1f47' : '#231a3c';
      g.fillRect(x * C, aire + y * C, C, C);
      const s = (x * 7 + y * 13 + b * 5 + ((x * y + b) % 3)) % 11;
      if (s >= 2) continue;
      g.globalAlpha = luz;
      g.fillStyle = LUCES[(x + y * 2 + b) % LUCES.length];
      g.fillRect(x * C + 1, aire + y * C + 1, C - 2, C - 2);
      g.globalAlpha = 1;
    }
    // De atrás para adelante, así los de abajo tapan a los de arriba.
    const cosas: { y: number; f: () => void }[] = parlantes.map((p) => ({ y: p.y, f: () => parlante(p) }));
    if (espera) {
      const e = espera;
      cosas.push({ y: e.y, f: () => {
        const px = (e.x + 0.5) * C, py = aire + (e.y + 0.82) * C;
        g.strokeStyle = '#ffe600';
        g.lineWidth = Math.max(2, C * 0.07);
        g.beginPath();
        g.ellipse(px, py, C * (0.4 + 0.12 * (beat % 1)), C * (0.17 + 0.05 * (beat % 1)), 0, 0, 7);
        g.stroke();
        pintarRaro(g, e.a, beat, px, py, C * 2.1);
      } });
    }
    const t = estado === 'juega' ? Math.min(1, Math.max(0, beat * 2 - pasos + 1)) : 1;
    tren.forEach((p, i) => {
      const d = antes[i] ?? p;
      let dx = p.x - d.x, dy = p.y - d.y;
      // Salió por un borde: se lo dibuja yéndose de un lado y entrando por el otro.
      if (Math.abs(dx) > 1) dx = -Math.sign(dx);
      if (Math.abs(dy) > 1) dy = -Math.sign(dy);
      const x = p.x - dx * (1 - t), y = p.y - dy * (1 - t);
      cosas.push({ y, f: () => raro(i, x, y) });
      if (p.x - d.x !== dx || p.y - d.y !== dy) cosas.push({ y: d.y + dy * t, f: () => raro(i, d.x + dx * t, d.y + dy * t) });
    });
    cosas.sort((a, b) => a.y - b.y).forEach((c) => c.f());
  };

  const vuelta = (t: number) => {
    cuadro = requestAnimationFrame(vuelta);
    if (!alFrente(cuerpo)) return void (relojAntes = 0);
    const vivo = audioLive(), ya = vivo ? audioNow() : t / 1000;
    if (vivo !== conAudio) { conAudio = vivo; relojAntes = 0; }
    const dt = relojAntes ? Math.max(0, Math.min(0.1, ya - relojAntes)) : 0;
    relojAntes = ya;
    if (estado !== 'choco') beat += (dt * bpm) / 60;
    if (estado === 'juega') {
      while (beat * 2 >= pasos && estado === 'juega') { pasos++; paso(); }
      if (vivo && estado === 'juega') musica();
    }
    dibujar();
  };

  // --- Dedos y teclas ---
  const doblar = (d: Punto) => {
    const u = cola[cola.length - 1] ?? dir;
    if (estado !== 'juega' || cola.length > 1 || (u.x === d.x && u.y === d.y) || (u.x === -d.x && u.y === -d.y)) return;
    cola.push(d);
  };
  let x0 = 0, y0 = 0, dedo = -1;
  pista.addEventListener('pointerdown', (e) => {
    if ((e.target as Element).closest('button')) return;
    dedo = e.pointerId; x0 = e.clientX; y0 = e.clientY;
    pista.setPointerCapture(dedo);
  });
  // No hace falta levantar el dedo: cada vez que se corre un poco para un lado, el tren dobla.
  pista.addEventListener('pointermove', (e) => {
    if (e.pointerId !== dedo) return;
    const dx = e.clientX - x0, dy = e.clientY - y0;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 20) return;
    doblar(Math.abs(dx) > Math.abs(dy) ? { x: Math.sign(dx), y: 0 } : { x: 0, y: Math.sign(dy) });
    x0 = e.clientX; y0 = e.clientY;
  });
  for (const t of ['pointerup', 'pointercancel'] as const) pista.addEventListener(t, () => (dedo = -1));
  const tecla = (e: KeyboardEvent) => {
    const d = FLECHAS[e.key] ?? FLECHAS[e.key.toLowerCase()];
    if (!d || !esMia(e, cuerpo)) return;
    e.preventDefault();
    doblar(d);
  };
  addEventListener('keydown', tecla);
  const ojo = new ResizeObserver(() => { medir(); if (estado === 'espera') tren = []; });
  ojo.observe(pista);

  cuerpo.append(h('div', { className: 'marcador' }, cuantos, mejor), pista);
  mejor.textContent = tuRecord('trencito');
  void reparto().then((l) => {
    if (cerrado) return;
    elenco = l;
    pista.append(cartel('Trencito', matchMedia('(pointer: coarse)').matches ? 'Deslizá el dedo' : 'Con las flechas', 'Jugar', arrancar));
    cuadro = requestAnimationFrame(vuelta);
  });
  return () => {
    cerrado = true;
    cancelAnimationFrame(cuadro);
    ojo.disconnect();
    removeEventListener('keydown', tecla);
  };
}
