import type { Raro } from '../../shared/look';
import { sfx } from '../style-kit/sfx';
import { datos, pista } from './datos';
import { esCelu, h, ir } from './ventanas';

/**
 * Los raros de la gente, sueltos por el pasto del escritorio, cada uno bailando lo suyo. Se los
 * agarra, se los revolea y, si se los suelta arriba del boliche, entran (y al rato salen por la
 * puerta). Un toque: dicen su frase. El 3D se baja con la página ya quieta y se usa una sola
 * vez, para sacarle a cada uno una tira de cuadros: después son dibujos y no gastan nada.
 */
const CUADROS = 16;
interface Suelto {
  raro: Raro;
  el: HTMLElement;
  globo: HTMLElement;
  /** Los pies, en píxeles desde arriba a la izquierda del fondo; `piso` es a qué altura del pasto anda. */
  x: number; y: number; piso: number;
  vx: number; vy: number;
  espera: number;
  estado: 'pasea' | 'mano' | 'cae' | 'adentro';
  giro: number;
}

export async function soltarRaros(fondo: HTMLElement, boliche: HTMLElement) {
  await pista();
  await new Promise<void>((r) => ('requestIdleCallback' in window ? requestIdleCallback(() => r(), { timeout: 4000 }) : setTimeout(r, 2000)));
  if (!datos.raros.length) return;
  const { tira } = await import('./estudio');
  const quieto = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const capa = h('div', { className: 'sueltos', 'aria-hidden': 'true' });
  fondo.append(capa);
  const gente: Suelto[] = [];
  const W = () => fondo.clientWidth, H = () => fondo.clientHeight;
  /** De dónde a dónde andan: en el celu parado, entre Discos y Raros (si no, quedan escondidos atrás). */
  const lado = () => (W() < 600 ? 0.3 : 0.04);
  /** La franja de pasto donde andan. */
  const pasto = () => H() * (0.86 + Math.random() * 0.1);

  const sumar = async (raro: Raro) => {
    const c = h('canvas');
    await tira(raro.look, c, CUADROS);
    const globo = h('span', { className: 'globo', hidden: true });
    const el = h('div', { className: 'suelto' }, h('div', { className: 'cuadro' }, c), globo);
    const piso = pasto();
    const s: Suelto = { raro, el, globo, x: W() * (lado() + Math.random() * (1 - 2 * lado())), y: quieto ? piso : -20 - Math.random() * 200, piso, vx: 0, vy: 0, espera: Math.random() * 4, estado: quieto ? 'pasea' : 'cae', giro: 0 };
    manos(s);
    gente.push(s);
    capa.append(el);
    if (quieto) poner(s);
  };

  const poner = (s: Suelto) => {
    s.el.style.transform = `translate(${s.x.toFixed(1)}px, ${s.y.toFixed(1)}px) rotate(${s.giro.toFixed(1)}deg)`;
    s.el.style.zIndex = String(s.estado === 'mano' ? 9999 : Math.round(s.piso));
  };

  const hablar = (s: Suelto) => {
    s.globo.replaceChildren(h('b', {}, s.raro.name), s.raro.phrase ?? '');
    s.globo.hidden = !s.globo.hidden;
    // Cerca de un borde, el globito se corre para adentro.
    s.globo.style.left = `${Math.max(85 - s.x, Math.min(W() - 85 - s.x, 0))}px`;
    s.espera = 4;
    sfx.select();
    gente.forEach((o) => o !== s && (o.globo.hidden = true));
  };

  const manos = (s: Suelto) => {
    s.globo.addEventListener('pointerdown', (e) => e.stopPropagation());
    s.globo.addEventListener('click', () => { s.globo.hidden = true; ir(`raro/${s.raro.id}`); });
    s.el.addEventListener('pointerdown', (e) => {
      if (s.estado === 'adentro') return;
      e.preventDefault();
      s.el.setPointerCapture(e.pointerId);
      const x0 = e.clientX, y0 = e.clientY, dx = s.x - x0, dy = s.y - y0;
      let agarrado = false, t = performance.now(), px = x0, py = y0;
      const mover = (m: PointerEvent) => {
        if (!agarrado) {
          if (Math.hypot(m.clientX - x0, m.clientY - y0) < 8) return;
          agarrado = true;
          s.estado = 'mano';
          s.globo.hidden = true;
          s.el.classList.add('alzado');
          sfx.grab();
        }
        const ya = performance.now(), dt = Math.max(8, ya - t) / 1000;
        s.vx += ((m.clientX - px) / dt - s.vx) * 0.4;
        s.vy += ((m.clientY - py) / dt - s.vy) * 0.4;
        t = ya; px = m.clientX; py = m.clientY;
        s.x = m.clientX + dx;
        s.y = m.clientY + dy;
        s.giro = Math.max(-40, Math.min(40, s.vx * 0.04));
        if (quieto) poner(s);
      };
      const soltar = () => {
        s.el.removeEventListener('pointermove', mover);
        s.el.removeEventListener('pointerup', soltar);
        s.el.removeEventListener('pointercancel', soltar);
        s.el.classList.remove('alzado');
        if (!agarrado) return hablar(s);
        // Lo dejó quieto un rato antes de soltar: cae derecho.
        if (performance.now() - t > 90) s.vx = s.vy = 0;
        const b = boliche.getBoundingClientRect(), alto = s.el.querySelector<HTMLElement>('.cuadro')!.offsetHeight;
        if (Math.abs(s.vx) < 700 && s.x > b.left + b.width * 0.15 && s.x < b.right - b.width * 0.15 && s.y - alto / 2 > b.top && s.y - alto / 2 < b.bottom) return entrar(s);
        s.piso = Math.max(H() * 0.86, Math.min(H() * 0.96, s.y));
        s.estado = quieto ? 'pasea' : 'cae';
        if (quieto) { s.y = s.piso; s.giro = 0; poner(s); }
        else if (Math.hypot(s.vx, s.vy) > 900) sfx.fling();
      };
      s.el.addEventListener('pointermove', mover);
      s.el.addEventListener('pointerup', soltar);
      s.el.addEventListener('pointercancel', soltar);
    });
  };

  /** Lo soltaron en el boliche: se mete y a los pocos segundos sale por la puerta. */
  const entrar = (s: Suelto) => {
    s.estado = 'adentro';
    s.el.classList.add('adentro');
    boliche.classList.add('late');
    sfx.open();
    setTimeout(() => boliche.classList.remove('late'), 400);
    setTimeout(() => {
      const b = boliche.getBoundingClientRect();
      Object.assign(s, { x: b.left + b.width * 0.47, y: b.bottom - b.height * 0.06, piso: pasto(), vx: (Math.random() - 0.5) * 160, vy: -120, giro: 0, espera: 1, estado: quieto ? 'pasea' : 'cae' });
      if (quieto) s.y = s.piso;
      s.el.classList.remove('adentro');
      poner(s);
    }, 5000);
  };

  let antes = 0;
  const paso = (t: number) => {
    requestAnimationFrame(paso);
    const dt = Math.min(0.05, (t - antes) / 1000);
    antes = t;
    // Con una ventana abierta en el celu no se ven: no se mueven.
    const tapado = esCelu() && document.querySelector('.ventana:not([hidden])') !== null;
    capa.classList.toggle('quietos', tapado);
    if (tapado) return;
    for (const s of gente) {
      if (s.estado === 'adentro') continue;
      if (s.estado === 'cae') {
        s.vy += 2600 * dt;
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        s.giro += s.vx * dt * 0.5;
        if (s.x < 20 || s.x > W() - 20) { s.x = Math.max(20, Math.min(W() - 20, s.x)); s.vx *= -0.6; }
        if (s.y >= s.piso && s.vy > 0) {
          s.y = s.piso;
          if (s.vy > 500) sfx.land(Math.min(1, s.vy / 2200));
          s.vy *= -0.38;
          s.vx *= 0.6;
          if (Math.abs(s.vy) < 90) { s.estado = 'pasea'; s.vx = 0; s.espera = 1 + Math.random() * 2; }
        }
      } else if (s.estado === 'pasea') {
        s.giro *= 0.85;
        s.espera -= dt;
        if (s.espera <= 0) {
          // Un rato baila en el lugar, un rato se va para otro lado.
          s.vx = s.vx ? 0 : (s.x < W() * (lado() + 0.08) ? 1 : s.x > W() * (0.92 - lado()) ? -1 : Math.random() < 0.5 ? 1 : -1) * (14 + Math.random() * 22);
          s.espera = s.vx ? 2 + Math.random() * 4 : 2 + Math.random() * 6;
          s.globo.hidden = true;
        }
        // (Si lo dejaron afuera de su zona, vuelve caminando.)
        if (s.globo.hidden && ((s.x + s.vx * dt > W() * lado() || s.vx > 0) && (s.x + s.vx * dt < W() * (1 - lado()) || s.vx < 0))) s.x += s.vx * dt;
        // Al cambiar el tamaño de la pantalla, el pasto se corre.
        s.piso = s.y = Math.max(H() * 0.86, Math.min(H() * 0.96, s.piso));
      }
      poner(s);
    }
  };

  // El tuyo primero (si tenés), y después unos cuantos al azar.
  const otros = datos.raros.filter((r) => r.id !== datos.mine?.id).sort(() => Math.random() - 0.5);
  const lista = [...(datos.mine ? [datos.mine] : []), ...otros].slice(0, esCelu() ? 6 : 12);
  if (!quieto) requestAnimationFrame(paso);
  for (const r of lista) await sumar(r);
}
