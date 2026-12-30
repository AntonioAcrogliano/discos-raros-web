import { audioLive, audioNow, gameSound, loadSounds, unlockAudio } from '../../style-kit/sfx';
import { type Ventana, h } from '../ventanas';
import { type Actor, alFrente, cartel, esMia, final, reparto, tuRecord } from './comun';
import { Mesa, PASO, type Bola } from './mesa';
import M from './mesa.json';
import { Escena, type Vista } from './pinball-escena';
import { Tema } from './tema';

/**
 * El pinball. Un jefe tapa la puerta del boliche: hay que voltearlo a bolazos, meter la bola y
 * bancarse la fiesta con tres bolas; después viene otro, más duro. La rampa sube el multiplicador
 * (se pierde con la bola) y las letras R-A-R-O-S traen a los patovas que salvan los costados.
 * La física está en mesa.ts y lo que se ve, en pinball-escena.ts.
 */
const IZQ = ['ArrowLeft', 'a', 'A', 'z', 'Z'], DER = ['ArrowRight', 'd', 'D', '/', '-'], TIRA = [' ', 'ArrowDown', 's', 'S', 'Enter'];
/** Segundos en los que la bola que se va enseguida vuelve. */
const GRACIA = 5, FIESTA = 22;
/** Los tres jefes: cuántos golpes aguantan, qué dicen y con qué voz. */
const JEFES = [
  { golpes: 4, voz: 0.62, dice: ['¡NO ENTRÁS!', 'ZAPATILLAS NO', '¿Y VOS QUIÉN SOS?', 'ESTÁ LLENO'] },
  { golpes: 5, voz: 1.5, dice: ['¡BAJEN ESO!', '¡SON LAS 4!', 'LLAMO A LA CANA', '¡MIS PLANTAS!'] },
  { golpes: 6, voz: 1.05, dice: ['JI JI JI', 'TODO BIEN', 'MIRAME FIJO', 'QUEDATE'] },
];

export function abrirPinball(cuerpo: HTMLElement, _v: Ventana) {
  const lienzo = h('canvas'), cuantos = h('b', {}, '0'), veces = h('span', { className: 'veces' }), mejor = h('span'), vidas = h('span', { className: 'vidas' });
  const pista = h('div', { className: 'pistita' }, lienzo, h('p', { className: 'cargando' }, 'Cargando...')), barra = h('i'), vida = h('div', { className: 'vida-jefe', hidden: true }, barra);
  const escena = new Escena(lienzo), tema = new Tema();
  let elenco: Actor[] = [], cerrado = false, cuadro = 0, mesa = new Mesa(), estado: 'espera' | 'juega' | 'fin' = 'espera';
  let puntos = 0, quedan = 3, por = 1, tiempo = 0, resto = 0, gracia = 0, avisado = false, carga = -1, seguidas = 0, ultima = -9;
  let tiros: number[] = [], letras = M.letras.map(() => false), fiesta = 0, frena = 0, lenta = 0, ataque = 0, pega = 0, mareo = 0, habla = 0;
  let jefe: Vista['jefe'] = { n: 0, vida: 0, de: 1, gesto: 'normal', desde: -9, estado: 'nada' }, gestoHasta = 0;
  const golpe = { tarima: [-9, -9, -9], honda: [-9, -9], parlante: [-9, -9], patova: [-9, -9], puerta: -9, jefe: -9, rampa: -9 };
  let beat = 0, bpm = 124, relojAntes = 0, conAudio = false;
  const dedos = new Map<number, number>(), teclas = new Set<string>();

  const quien = () => JEFES[jefe.n % 3], enFiesta = () => tiempo < fiesta;
  const sumar = (n: number, x?: number, y?: number, color = '#ffffff', alto = 12) => {
    const da = n * por * (enFiesta() ? 2 : 1);
    puntos += da;
    cuantos.textContent = puntos.toLocaleString('es-AR');
    if (x !== undefined && y !== undefined) escena.puntos(da.toLocaleString('es-AR'), x, y, color, alto);
  };
  const verPor = () => { veces.textContent = por > 1 ? `x${por}` : ''; };
  const verVidas = () => { vidas.textContent = '●'.repeat(quedan); vidas.ariaLabel = `Bolas: ${quedan}`; };
  const verJefe = () => { vida.hidden = jefe.estado !== 'pelea' && jefe.estado !== 'entra'; mejor.hidden = true; barra.style.width = `${(100 * jefe.vida) / jefe.de}%`; };
  const gesto = (g: Vista['jefe']['gesto'], dura: number) => { jefe.gesto = g; gestoHasta = tiempo + dura; };
  const hablar = () => {
    const j = quien();
    escena.hablar(j.dice[Math.floor(Math.random() * j.dice.length)]);
    gameSound('jefeHabla', 1, j.voz);
    gesto('habla', 1.2);
  };
  const entraJefe = (n: number) => {
    const de = JEFES[n % 3].golpes + 2 * Math.floor(n / 3);
    jefe = { n, vida: de, de, gesto: 'burla', desde: tiempo, estado: 'entra' };
    gestoHasta = tiempo + 1.6;
    Object.assign(mesa.jefe, { x: M.jefe.x, vx: 0, vivo: true });
    // Cada noche la mesa cae un poco más.
    mesa.gravedad = 150 + Math.min(60, n * 9);
    mesa.disco = (n % 2 ? -1 : 1) * (5 + n * 0.6);
    ataque = tiempo + 9;
    habla = tiempo + 2.2;
    pega = 0;
    escena.decir(`jefe${n % 3}`, 1.8, 0.88, 0.02);
    escena.sacudir(1);
    gameSound('ataque');
    verJefe();
  };

  const arrancar = () => {
    unlockAudio();
    void loadSounds('juegos');
    mesa = new Mesa();
    puntos = 0; quedan = 3; por = 1; tiempo = 10; resto = gracia = fiesta = frena = lenta = mareo = 0; ultima = -9;
    letras = letras.map(() => false);
    tiros = []; carga = -1; avisado = false;
    for (const l of [golpe.tarima, golpe.honda, golpe.parlante, golpe.patova]) l.fill(-9);
    golpe.puerta = golpe.jefe = golpe.rampa = -9;
    beat = relojAntes = 0;
    bpm = Math.max(122, Math.min(150, tema.nuevo()));
    cuantos.textContent = '0';
    mejor.textContent = tuRecord('pinball');
    verVidas(); verPor();
    mesa.nueva();
    escena.callar();
    estado = 'juega';
    entraJefe(0);
  };
  const tirar = (b: Bola, fuerza: number) => { mesa.lanzar(b, fuerza); gameSound('lanza', 0.6 + 0.4 * fuerza); escena.sacudir(0.25); };

  const seFue = () => {
    if (mesa.bolas.length || tiros.length || estado !== 'juega') return;
    if (tiempo < gracia) { gracia = 0; escena.decir('segui', 1.1, 0.7); tiros = [tiempo + 0.8]; gameSound('pasa'); return; }
    quedan--;
    por = 1;
    verVidas(); verPor();
    escena.sacudir(1);
    escena.decir('chau', 1.3, 0.75);
    navigator.vibrate?.(70);
    if (jefe.estado === 'pelea') gesto('burla', 2);
    if (quedan) { gameSound('afuera'); mesa.nueva(); avisado = false; fiesta = 0; return; }
    estado = 'fin';
    soltarTodo();
    tema.callar();
    gameSound('pierde', 0.8);
    vida.hidden = true; mejor.hidden = false;
    setTimeout(() => { if (!cerrado) pista.append(final('pinball', puntos, puntos.toLocaleString('es-AR'), arrancar)); }, 1400);
  };
  const cayoJefe = () => {
    jefe.estado = 'cae';
    jefe.desde = tiempo;
    gesto('ko', 99);
    mesa.jefe.vivo = false;
    mesa.macetas = [];
    mesa.viento = 0; mareo = 0;
    lenta = 1.1;
    escena.decir('ko', 1.5, 0.72);
    escena.sacudir(2);
    gameSound('jefeCae');
    navigator.vibrate?.([40, 40, 90]);
    sumar(5000, M.jefe.x, M.jefe.y + 22, '#ffe600', 5);
    verJefe();
  };
  const arrancaFiesta = () => {
    fiesta = tiempo + FIESTA;
    escena.decir('drop', 1.7, 0.86);
    escena.sacudir(2);
    gameSound('drop');
    sumar(10000, M.puerta.x, M.puerta.y + 10, '#ffe600', 16);
    tiros = [tiempo + 1.3, tiempo + 2.1];
    gracia = tiempo + 9;
  };
  const pegar = (dano: number, b?: Bola) => {
    if (jefe.estado !== 'pelea' || tiempo - golpe.jefe < 0.22) return;
    golpe.jefe = tiempo;
    jefe.vida = Math.max(0, jefe.vida - dano);
    frena = 0.07;
    escena.sacudir(1.1);
    escena.golpear(b?.x ?? mesa.jefe.x, (b?.y ?? M.jefe.y) + 2, 15, '#ffe600', 34);
    sumar(500, mesa.jefe.x, M.jefe.y + 17, '#ffe600', 5);
    navigator.vibrate?.(25);
    verJefe();
    if (!jefe.vida) return cayoJefe();
    gesto('duele', 0.6);
    gameSound('jefeDuele', 1, [0.85, 1.35, 1.1][jefe.n % 3]);
  };
  /** Lo que hace cada uno cuando se enoja: el patova empuja, la vecina tira macetas y la carita marea la mesa. */
  const atacar = () => {
    const b = mesa.bolas.filter((x) => x.suelta && !x.riel && !x.adentro);
    escena.sacudir(1.4);
    gameSound('ataque');
    if (jefe.n % 3 === 0) {
      for (const x of b) { const dx = x.x - mesa.jefe.x, dy = Math.max(12, x.y - M.jefe.y), d = Math.hypot(dx, dy); x.vx += (dx / d) * 95 + (Math.random() - 0.5) * 50; x.vy += (dy / d) * 110; }
      escena.golpear(mesa.jefe.x, M.jefe.y + 18, 4, '#ff004a', 62);
    } else if (jefe.n % 3 === 1) {
      const nuevas = [[30, 104], [62, 92], [45, 142], [58, 74], [36, 62]].sort(() => Math.random() - 0.5).slice(0, 3);
      mesa.macetas = nuevas.map(([x, y]) => ({ x, y, r: 3.6 }));
      for (const m of mesa.macetas) escena.golpear(m.x, m.y, 5, '#ff8a3a', 20);
    } else {
      mesa.viento = Math.random() < 0.5 ? -95 : 95;
      mareo = tiempo + 4;
    }
  };

  const pasoAlgo = () => {
    for (const s of mesa.sucesos) {
      const b = mesa.bolas[0];
      if (s.que === 'tarima') {
        seguidas = tiempo - ultima < 1.2 ? seguidas + 1 : 0;
        ultima = golpe.tarima[s.i] = tiempo;
        const t = M.tarimas[s.i];
        sumar(100, t.x, t.y - 4, '#ffffff', 24);
        escena.golpear(t.x, t.y + 5, 6, ['#ff004a', '#ffe600', '#39d5ff'][s.i], 20);
        escena.sacudir(0.35);
        // Varias seguidas suben por la escala.
        gameSound('tarima', 1, 2 ** (([0, 3, 5, 7, 10][seguidas % 5] + 12 * Math.min(1, Math.floor(seguidas / 5))) / 12));
        navigator.vibrate?.(10);
      } else if (s.que === 'honda') { golpe.honda[s.i] = tiempo; sumar(20); escena.sacudir(0.4); gameSound('honda'); }
      else if (s.que === 'parlante') { golpe.parlante[s.i] = tiempo; sumar(30); gameSound('parlante'); }
      else if (s.que === 'jefe') pegar(1, b);
      else if (s.que === 'roce') gameSound('pique', 0.4);
      else if (s.que === 'maceta') { sumar(300); escena.golpear(b?.x ?? 45, b?.y ?? 100, 6, '#ff8a3a', 26); gameSound('macetazo'); }
      else if (s.que === 'sube') { golpe.rampa = tiempo; gameSound('rampa'); }
      else if (s.que === 'rampa') {
        por = Math.min(5, por + 1);
        verPor();
        sumar(1000, 20, 132, '#39d5ff');
        escena.decir(`x${por}`, 0.8, 0.3, -0.04);
        gameSound('letra', 1, 2 ** (por / 6));
      } else if (s.que === 'letra') {
        if (letras[s.i]) { sumar(10); continue; }
        letras[s.i] = true;
        sumar(200, M.letras[s.i].x, M.letras[s.i].y - 4);
        gameSound('letra', 1, 2 ** ([0, 3, 7, 10, 12][letras.filter(Boolean).length - 1] / 12));
        if (letras.every(Boolean)) {
          letras = letras.map(() => false);
          mesa.patovas = [true, true];
          golpe.patova.fill(tiempo);
          sumar(3000);
          escena.decir('raros', 1.4, 0.8);
          gameSound('multibola');
        }
      } else if (s.que === 'puerta') { golpe.puerta = tiempo; if (jefe.estado === 'cae') { jefe.estado = 'nada'; arrancaFiesta(); } else { sumar(2000, M.puerta.x, M.puerta.y + 8, '#ffe600'); gameSound('pasa'); } }
      else if (s.que === 'patova') { golpe.patova[s.i] = tiempo; gameSound('silbato', 0.8); escena.golpear(M.patovas[s.i].x, M.patovas[s.i].y, 8, '#7dff6a', 22); }
      else if (s.que === 'pared') gameSound('pique', 0.12 + 0.35 * s.fuerza);
      else if (s.que === 'paleta') gameSound('pique', 0.3 * s.fuerza);
      else if (s.que === 'pierde') seFue();
    }
    mesa.sucesos.length = 0;
  };

  /** Lo del jefe que no es física: moverse, hablar, amagar y atacar. */
  const vivirJefe = (dt: number) => {
    if (tiempo > gestoHasta && jefe.estado !== 'cae') jefe.gesto = 'normal';
    if (mareo && tiempo > mareo) { mareo = 0; mesa.viento = 0; }
    if (jefe.estado === 'entra' && tiempo - jefe.desde > 1.1) jefe.estado = 'pelea';
    if (jefe.estado === 'nada' && tiempo > fiesta && mesa.bolas.length <= 1 && !tiros.length) return entraJefe(jefe.n + 1);
    if (jefe.estado !== 'pelea') return;
    const va = jefe.n ? Math.min(15, 9 + jefe.n * 1.5) : 0, x = M.jefe.x + Math.sin((tiempo - jefe.desde) * (0.8 + jefe.n * 0.08)) * va;
    if (dt) mesa.jefe.vx = (x - mesa.jefe.x) / dt;
    mesa.jefe.x = x;
    const hay = mesa.bolas.some((b) => b.suelta);
    if (pega && tiempo > pega) { pega = 0; atacar(); ataque = tiempo + Math.max(5, 9 - jefe.n * 0.5) + Math.random() * 3; }
    else if (!pega && hay && tiempo > ataque) { pega = tiempo + 0.9; gesto('ataca', 1.25); gameSound('jefeHabla', 1, quien().voz * 0.8); }
    else if (!pega && tiempo > habla) { habla = tiempo + 9 + Math.random() * 6; if (jefe.gesto === 'normal') hablar(); }
  };
  const jugar = (dt: number) => {
    // Se clava un instante en cada golpe al jefe, y va en cámara lenta cuando cae.
    if (frena > 0) { frena -= dt; return; }
    if (lenta > 0) { lenta -= dt; dt *= 0.28; }
    vivirJefe(dt);
    resto += dt;
    while (resto >= PASO && estado === 'juega') {
      resto -= PASO;
      tiempo += PASO;
      if (tiros.length && tiempo >= tiros[0]) { tiros.shift(); tirar(mesa.nueva(), 0.3 + Math.random() * 0.7); }
      mesa.paso();
      if (mesa.sucesos.length) pasoAlgo();
      if (frena > 0) { resto = 0; break; }
    }
    if (carga >= 0) carga = Math.min(1, carga + dt * 1.4);
  };

  const vuelta = (t: number) => {
    cuadro = requestAnimationFrame(vuelta);
    if (!alFrente(cuerpo)) { if (relojAntes) soltarTodo(); return void (relojAntes = 0); }
    const vivo = audioLive(), ya = vivo ? audioNow() : t / 1000;
    if (vivo !== conAudio) { conAudio = vivo; relojAntes = 0; }
    const dt = relojAntes ? Math.max(0, Math.min(0.05, ya - relojAntes)) : 0;
    relojAntes = ya;
    beat += (dt * bpm) / 60;
    if (estado === 'juega') {
      jugar(dt);
      if (vivo && estado === 'juega') tema.tocar(beat, bpm, enFiesta() ? 8 : jefe.estado === 'cae' ? 2 : Math.min(7, 3 + Math.floor((4 * (jefe.de - jefe.vida)) / jefe.de)));
    } else if (estado === 'fin') tiempo += dt;
    escena.dibujar({ mesa, tiempo, beat, jugando: estado === 'juega', carga: Math.max(0, carga), letras, fiesta: enFiesta() && estado === 'juega', jefe, golpe }, dt, elenco);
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
  const medir = () => { if (pista.clientWidth && pista.clientHeight) escena.medir(pista.clientWidth, pista.clientHeight); };
  const ojo = new ResizeObserver(medir);
  ojo.observe(pista);

  cuerpo.append(h('div', { className: 'marcador' }, cuantos, veces, vida, mejor, vidas), pista);
  mejor.textContent = tuRecord('pinball');
  verVidas();
  let roto = false;
  void Promise.all([reparto(), escena.cargar()]).then(([l]) => {
    if (cerrado) return;
    elenco = l;
    pista.querySelector('.cargando')?.remove();
    medir();
    const c = cartel('', matchMedia('(pointer: coarse)').matches ? 'Un pulgar de cada lado' : 'Con ← y →', 'Jugar', arrancar);
    c.classList.add('abajo');
    c.querySelector('b')!.remove();
    pista.append(c);
    escena.decir('pinball', 1e9, 0.9, 0.2);
    cuadro = requestAnimationFrame(vuelta);
  }).catch(() => { roto = true; if (!cerrado) pista.querySelector('.cargando')!.textContent = 'No cargó. Cerrá y abrí de nuevo.'; });
  return () => {
    cerrado = true;
    cancelAnimationFrame(cuadro);
    ojo.disconnect();
    if (!roto) tema.callar();
    escena.cerrar();
    removeEventListener('keydown', tecla);
    removeEventListener('keyup', tecla);
    removeEventListener('blur', soltarTodo);
  };
}
