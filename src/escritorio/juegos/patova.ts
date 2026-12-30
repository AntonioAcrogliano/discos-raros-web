import { type Look, randomLook } from '../../../shared/look';
import { gameSound, loadSounds, sfx, unlockAudio } from '../../style-kit/sfx';
import { Estudio } from '../estudio';
import { type Ventana, h } from '../ventanas';
import { alFrente, cartel, esMia, final, record } from './comun';

/**
 * Sos el patova: a la derecha pasa, a la izquierda se vuelve a la casa. Una lista dice quién no
 * entra hoy, y va cambiando. Cada vez hay menos tiempo, y a la tercera que se le pifia se termina.
 */
interface Regla {
  texto: string;
  /** ¿Este no entra? */
  si(l: Look): boolean;
  /** Lo viste para que no entre, y que se note. */
  dar(l: Look): void;
  /** Le saca lo que lo dejaría afuera (o lo que se le parece demasiado). */
  sacar(l: Look): void;
}
const de = (...x: number[]) => x[Math.floor(Math.random() * x.length)];
/** Lo que se puede llevar en la cabeza sin tapar el pelo: cuernos, aureola, antenitas, orejitas, auriculares y vincha. */
const DESTAPA = [0, 4, 5, 8, 9, 10, 12];
const verPelo = (l: Look) => { if (!DESTAPA.includes(l.accesorio)) l.accesorio = 0; };
const REGLAS: Regla[] = [
  { texto: 'Gorros', si: (l) => l.accesorio !== 0, dar: (l) => { l.accesorio = de(1, 2, 7, 16, 22); }, sacar: (l) => { l.accesorio = 0; } },
  { texto: 'Anteojos', si: (l) => l.anteojos !== 0, dar: (l) => { l.anteojos = de(1, 2, 3, 4, 5, 8); l.accesorio = 0; }, sacar: (l) => { l.anteojos = 0; if ([14, 6, 20, 21].includes(l.accesorio)) l.accesorio = 0; } },
  { texto: 'Pelados', si: (l) => l.pelo === 4, dar: (l) => { l.pelo = 4; l.accesorio = 0; }, sacar: (l) => { if (l.pelo === 4) l.pelo = de(1, 3, 9); verPelo(l); } },
  { texto: 'Crestas', si: (l) => l.pelo === 2, dar: (l) => { l.pelo = 2; l.accesorio = 0; }, sacar: (l) => { if ([2, 11, 15].includes(l.pelo)) l.pelo = de(0, 1, 3, 9); verPelo(l); } },
  { texto: 'Piel verde', si: (l) => l.piel === 5, dar: (l) => { l.piel = 5; if (l.accesorio === 21) l.accesorio = 0; }, sacar: (l) => { if (l.piel === 5) l.piel = de(0, 2, 4, 7); } },
  { texto: 'Alas', si: (l) => l.encima === 4 || l.encima === 6, dar: (l) => { l.encima = 6; l.alas = de(0, 2, 3, 5); }, sacar: (l) => { if ([4, 5, 6].includes(l.encima)) l.encima = 0; } },
  { texto: 'Flotadores', si: (l) => l.encima === 10, dar: (l) => { l.encima = 10; }, sacar: (l) => { if (l.encima === 10) l.encima = 0; } },
  { texto: 'En cuero', si: (l) => l.arriba === 4, dar: (l) => { l.arriba = 4; l.encima = 0; l.abajo = de(0, 1, 3); }, sacar: (l) => { if ([1, 3, 4, 5, 10, 15].includes(l.arriba)) l.arriba = de(0, 2, 8, 9); } },
  { texto: 'Tutú', si: (l) => l.abajo === 4, dar: (l) => { l.abajo = 4; l.arriba = de(0, 1, 3); }, sacar: (l) => { if ([2, 4].includes(l.abajo)) l.abajo = 0; if (l.arriba === 7) l.arriba = 0; } },
  { texto: 'Peluches', si: (l) => l.arriba === 12, dar: (l) => { l.arriba = 12; l.encima = 0; }, sacar: (l) => { if (l.arriba === 12) l.arriba = 0; } },
  { texto: 'Barbijo', si: (l) => l.boca === 3, dar: (l) => { l.boca = 3; if ([6, 14, 20, 21].includes(l.accesorio)) l.accesorio = 0; }, sacar: (l) => { if (l.boca === 3) l.boca = 0; if (l.accesorio === 21) l.accesorio = 0; } },
  { texto: 'Patines', si: (l) => l.calzado === 5, dar: (l) => { l.calzado = 5; l.abajo = de(1, 7); }, sacar: (l) => { if (l.calzado === 5) l.calzado = 0; } },
];
const QUEJAS = ['Soy amigo del DJ.', 'Estoy en la lista.', 'Vengo todos los sábados.', 'Me espera mi prima adentro.', 'Es mi cumple.', 'Me lo saco, me lo saco.', 'Igual la fiesta es una porquería.', 'Yo a este lo conozco.'];
const VIDAS = 3;

/** Uno para la fila: la mitad tiene algo que no va, y los que están bien lo están clarito. */
export function parala(reglas: Regla[], mal: boolean): Look {
  const l = randomLook();
  // Las piezas grandes que tapan todo, en la puerta no van.
  if ([13, 14].includes(l.arriba)) l.arriba = 0;
  reglas.forEach((r) => r.sacar(l));
  // Al sacarle una cosa se le puede haber puesto otra.
  reglas.forEach((r) => r.sacar(l));
  if (mal) reglas[Math.floor(Math.random() * reglas.length)].dar(l);
  return l;
}
export { REGLAS };

export function abrirPatova(cuerpo: HTMLElement, _v: Ventana) {
  const estudio = new Estudio(240, 300);
  estudio.aire = 1.2;
  estudio.giro = 0.25;
  const persona = h('div', { className: 'persona' }, estudio.canvas), globo = h('span', { className: 'globo', hidden: true });
  const lista = h('div', { className: 'nota', role: 'status' }), cuantos = h('b', {}, '0'), vidas = h('span', { className: 'vidas' }), tiempo = h('i', { className: 'tiempo' });
  const boton = (pasa: boolean) => h('button', { type: 'button', className: `xp ${pasa ? 'verde' : 'rojo'}`, onclick: () => decidir(pasa) }, pasa ? 'Pasa ►' : '◄ Afuera');
  const puerta = h('div', { className: 'puertita' }, h('i', { className: 'entrada' }), h('i', { className: 'soga' }), lista, persona, globo, tiempo);
  let reglas: Regla[] = [], look: Look | null = null, estado: 'espera' | 'llega' | 'mira' | 'se va' = 'espera', puntos = 0, pifias = 0, queda = 0, total = 5, desde = 0, antes = 0, cuadro = 0, cerrado = false, ultimos: boolean[] = [];
  let corrido = 0, dedo = -1, x0 = 0;
  const relojes = new Set<number>();
  const luego = (f: () => void, ms: number) => { const id = window.setTimeout(() => { relojes.delete(id); if (!cerrado) f(); }, ms); relojes.add(id); };

  const verLista = (cambio: boolean) => {
    lista.replaceChildren(h('b', {}, 'Hoy no entra:'), ...reglas.map((r) => h('span', {}, r.texto)));
    lista.classList.remove('cambio');
    if (cambio) { void lista.offsetWidth; lista.classList.add('cambio'); }
  };
  const verVidas = () => { vidas.textContent = '✖'.repeat(pifias) + '·'.repeat(VIDAS - pifias); vidas.setAttribute('aria-label', `${pifias} de ${VIDAS} errores`); };
  const sumarRegla = () => {
    // Las cosas de la cabeza se pisan entre sí: gorros con pelados o crestas en la misma noche, no.
    const pelo = ['Pelados', 'Crestas'], libres = REGLAS.filter((r) => !reglas.includes(r) && !(pelo.includes(r.texto) && reglas.some((o) => pelo.includes(o.texto))));
    if (reglas.length >= 3) reglas.shift();
    reglas.push(libres[Math.floor(Math.random() * libres.length)]);
  };
  const mover = (x: number, giro = 0, clase = '') => {
    persona.className = `persona ${clase}`;
    persona.style.transform = `translateX(${x}px) rotate(${giro}deg)`;
  };

  const siguiente = () => {
    // Cada seis en la fila cambia la lista, y ese primero se mira con más calma.
    const cambio = puntos > 0 && puntos % 6 === 0 && desde !== puntos;
    if (cambio) { desde = puntos; sumarRegla(); sfx.error(2); }
    verLista(cambio);
    // Nunca más de tres seguidos iguales.
    let mal = Math.random() < 0.5;
    if (ultimos.length === 3 && ultimos.every((x) => x === ultimos[0])) mal = !ultimos[0];
    ultimos = [...ultimos.slice(-2), mal];
    look = parala(reglas, mal);
    estudio.poner(look);
    globo.hidden = true;
    total = Math.max(1.7, 5 - puntos * 0.075) + (cambio ? 2 : 0);
    queda = total;
    corrido = 0;
    dedo = -1;
    estado = 'llega';
    mover(0, 0, 'llega');
    luego(() => { if (estado === 'llega') { estado = 'mira'; mover(0); } }, 230);
  };
  const decidir = (pasa: boolean | null) => {
    if (!look || (estado !== 'mira' && estado !== 'llega')) return;
    const culpa = reglas.find((r) => r.si(look!)), bien = pasa !== null && pasa === !culpa;
    estado = 'se va';
    if (bien) {
      cuantos.textContent = String(++puntos);
      pasa ? gameSound('vinilo', 0.5) : sfx.fling();
    } else {
      pifias++;
      verVidas();
      gameSound('silbato', 0.7);
      navigator.vibrate?.(80);
      puerta.classList.remove('mal');
      void puerta.offsetWidth;
      puerta.classList.add('mal');
      // Por qué estuvo mal: la regla que lo dejaba afuera, o que no tenía nada.
      if (culpa) [...lista.children].find((x) => x.textContent === culpa.texto)?.classList.add('esta');
      globo.textContent = pasa === null ? '¿Y? ¿Paso o no paso?' : culpa ? '¡Gracias, capo!' : '¿Y yo qué hice?';
      globo.hidden = false;
    }
    if (bien && !pasa && Math.random() < 0.6) { globo.textContent = QUEJAS[Math.floor(Math.random() * QUEJAS.length)]; globo.hidden = false; }
    const ancho = puerta.clientWidth * 0.75;
    mover(pasa === null ? 0 : pasa ? ancho : -ancho, pasa === null ? 0 : pasa ? 8 : -14, 'va');
    if (pifias >= VIDAS) luego(() => { estado = 'espera'; gameSound('pierde', 0.8); puerta.append(final('patova', puntos, puntos === 1 ? '1 bien' : `${puntos} bien`, arrancar)); }, 900);
    else luego(siguiente, bien ? 330 : 1100);
  };
  const arrancar = () => {
    unlockAudio();
    void loadSounds('juegos');
    reglas = [];
    ultimos = [];
    puntos = pifias = desde = 0;
    cuantos.textContent = '0';
    verVidas();
    // De entrada, una fácil de ver.
    reglas.push(REGLAS[de(0, 1, 5, 6, 7)]);
    persona.hidden = false;
    siguiente();
  };

  const vuelta = (t: number) => {
    cuadro = requestAnimationFrame(vuelta);
    if (!alFrente(cuerpo)) return void (antes = 0);
    if (antes && t - antes < 30) return;
    const dt = antes ? Math.min(0.1, (t - antes) / 1000) : 0;
    antes = t;
    if (look) estudio.dibujar(t / 470);
    if (estado === 'mira') {
      queda -= dt;
      if (queda <= 0) decidir(null);
    }
    tiempo.style.transform = `scaleX(${estado === 'espera' ? 0 : Math.max(0, Math.min(1, queda / total))})`;
  };

  persona.addEventListener('pointerdown', (e) => {
    if (estado !== 'mira' && estado !== 'llega') return;
    dedo = e.pointerId;
    x0 = e.clientX;
    corrido = 0;
    persona.setPointerCapture(dedo);
  });
  persona.addEventListener('pointermove', (e) => {
    if (e.pointerId !== dedo || (estado !== 'mira' && estado !== 'llega')) return;
    corrido = e.clientX - x0;
    mover(corrido, corrido * 0.05, 'mano');
  });
  const soltar = () => {
    if (dedo < 0) return;
    dedo = -1;
    if (estado !== 'mira' && estado !== 'llega') return;
    if (Math.abs(corrido) > 55) decidir(corrido > 0);
    else mover(0);
  };
  persona.addEventListener('pointerup', soltar);
  persona.addEventListener('pointercancel', () => { corrido = 0; soltar(); });
  const tecla = (e: KeyboardEvent) => {
    if ((e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') || e.repeat || !esMia(e, cuerpo)) return;
    e.preventDefault();
    decidir(e.key === 'ArrowRight');
  };
  addEventListener('keydown', tecla);

  cuerpo.append(h('div', { className: 'marcador' }, cuantos, h('span', {}, record('patova') ? `Récord: ${record('patova')}` : ''), vidas), puerta, h('div', { className: 'decide' }, boton(false), boton(true)));
  verVidas();
  persona.hidden = true;
  puerta.append(cartel('Patova', 'Mirá la lista y decidí', 'Jugar', arrancar));
  cuadro = requestAnimationFrame(vuelta);
  return () => {
    cerrado = true;
    cancelAnimationFrame(cuadro);
    relojes.forEach((id) => clearTimeout(id));
    removeEventListener('keydown', tecla);
    estudio.cerrar();
  };
}
