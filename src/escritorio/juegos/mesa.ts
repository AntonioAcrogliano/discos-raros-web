import M from './mesa.json';

/**
 * La física del pinball, sin nada de dibujo: así se pueden simular partidas con Node para ajustarla.
 * Las medidas de la mesa están en mesa.json, que también lee Blender (scripts/blender/pinball.py):
 * si se cambia una, hay que volver a dibujarla. La y crece para abajo.
 */
export interface Bola { x: number; y: number; vx: number; vy: number; giro: number; /** Ya salió del carril. */ suelta: boolean; quieta: number; /** Segundos que le quedan adentro del boliche. */ adentro: number; /** Altura sobre la mesa. */ z: number; /** Por dónde va de la rampa y a qué velocidad. */ riel: { s: number; v: number } | null }
export type Suceso = { que: 'tarima' | 'honda' | 'parlante' | 'letra' | 'puerta' | 'sale' | 'pared' | 'pierde' | 'paleta' | 'patova' | 'jefe' | 'roce' | 'sube' | 'rampa' | 'maceta'; i: number; fuerza: number };
interface Tramo { ax: number; ay: number; bx: number; by: number; que: 'pared' | 'honda' | 'parlante'; i: number }

export const PASO = 1 / 480;
const TOPE = 330, R = M.radio;
/** La rampa, en tramitos parejos: [x, y, altura]. Da toda la vuelta a la mesa por arriba. */
export const RIEL = (() => {
  const P = M.rampa.camino, out: number[][] = [];
  for (let i = 0; i < P.length - 1; i++) {
    const [a, b, c, d] = [P[Math.max(0, i - 1)], P[i], P[i + 1], P[Math.min(P.length - 1, i + 2)]];
    for (let k = 0; k < 8; k++) {
      const t = k / 8;
      out.push(b.map((_, j) => 0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t ** 3)));
    }
  }
  out.push(P[P.length - 1]);
  let s = 0;
  return out.map((p, i) => { if (i) s += Math.hypot(p[0] - out[i - 1][0], p[1] - out[i - 1][1], p[2] - out[i - 1][2]); return { x: p[0], y: p[1], z: Math.max(0, p[2]), s }; });
})();
const tramos: Tramo[] = [];
const sumar = (pts: number[][], que: Tramo['que'] = 'pared', i = 0) => pts.slice(1).forEach((p, k) => tramos.push({ ax: pts[k][0], ay: pts[k][1], bx: p[0], by: p[1], que, i }));
sumar(Array.from({ length: 41 }, (_, k) => { const a = Math.PI + (Math.PI * k) / 40; return [M.arco.x + Math.cos(a) * M.arco.r, M.arco.y + Math.sin(a) * M.arco.r]; }));
M.muros.forEach((m) => sumar(m));
sumar(M.casa);
M.hondas.forEach(([a, b, c], i) => { sumar([a, b, c]); sumar([a, c], 'honda', i); });
M.parlantes.forEach((p, i) => sumar(p, 'parlante', i));

export class Mesa {
  gravedad = 150;
  /** Para dónde tira la mesa de costado (cuando está mareada). */
  viento = 0;
  /** El jefe, que tapa la puerta: `vivo` es que está parado ahí. */
  jefe = { x: M.jefe.x, y: M.jefe.y, vx: 0, vivo: false };
  /** El vinilo del piso arrastra a la bola que le pasa por arriba (radianes por segundo). */
  disco = 5;
  /** Cosas que tiran los jefes: están un rato y se rompen de un golpe. */
  macetas: { x: number; y: number; r: number }[] = [];
  bolas: Bola[] = [];
  sucesos: Suceso[] = [];
  /** Ángulo de cada paleta (la derecha, espejada) y a qué velocidad va. */
  paletas = [{ a: M.paletas.baja, w: 0 }, { a: M.paletas.baja, w: 0 }];
  apretadas = [false, false];
  /** Los patovas de los costados: cada uno devuelve la bola una vez. */
  patovas = [false, false];
  /** En qué letra está parada cada bola, para no contarla dos veces. */
  private encima = new Map<Bola, number>();

  nueva(): Bola {
    const b: Bola = { x: M.lanza.x, y: M.lanza.y, vx: 0, vy: 0, giro: 0, suelta: false, quieta: 0, adentro: 0, z: 0, riel: null };
    this.bolas.push(b);
    return b;
  }
  /** La bola que espera en el resorte, si hay. */
  get lista() { return this.bolas.find((b) => !b.suelta && b.y >= M.lanza.y - 0.5 && Math.abs(b.vy) < 1); }
  lanzar(b: Bola, fuerza: number) { b.vy = -(245 + 60 * fuerza); }

  paso() {
    for (const [k, p] of this.paletas.entries()) {
      const meta = this.apretadas[k] ? M.paletas.sube : M.paletas.baja, antes = p.a, v = this.apretadas[k] ? 18 : 11;
      p.a += Math.max(-v * PASO, Math.min(v * PASO, meta - p.a));
      p.w = (p.a - antes) / PASO;
    }
    for (const b of [...this.bolas]) this.mover(b);
    // Con varias bolas, se chocan entre ellas.
    for (let i = 0; i < this.bolas.length; i++) for (let j = i + 1; j < this.bolas.length; j++) {
      const a = this.bolas[i], b = this.bolas[j], dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy);
      if (!d || d >= 2 * R || a.adentro || b.adentro || a.riel || b.riel) continue;
      const nx = dx / d, ny = dy / d, v = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny, k = (2 * R - d) / 2;
      a.x -= nx * k; a.y -= ny * k; b.x += nx * k; b.y += ny * k;
      if (v > 0) { a.vx -= v * nx * 0.95; a.vy -= v * ny * 0.95; b.vx += v * nx * 0.95; b.vy += v * ny * 0.95; }
    }
  }

  private mover(b: Bola) {
    if (b.riel) return this.porRampa(b, b.riel);
    if (b.adentro > 0) {
      b.adentro -= PASO;
      if (b.adentro > 0) return;
      b.adentro = 0;
      Object.assign(b, { x: M.puerta.x, y: M.puerta.y + 4.5, vx: (Math.random() - 0.5) * 120, vy: 70 + Math.random() * 40 });
      this.sucesos.push({ que: 'sale', i: 0, fuerza: 1 });
    }
    b.vy += this.gravedad * PASO;
    b.vx += this.viento * PASO;
    const D = M.disco, rx = b.x - D.x, ry = b.y - D.y;
    if (Math.hypot(rx, ry) < D.r) { b.vx += (-ry * this.disco - b.vx) * 1.7 * PASO; b.vy += (rx * this.disco - b.vy) * 1.7 * PASO; }
    b.vx *= 0.99992; b.vy *= 0.99992;
    const v = Math.hypot(b.vx, b.vy);
    if (v > TOPE) { b.vx *= TOPE / v; b.vy *= TOPE / v; }
    b.x += b.vx * PASO; b.y += b.vy * PASO;
    b.giro += (b.vx * PASO) / R;
    if (!b.suelta) {
      if (b.y > M.lanza.y) { b.y = M.lanza.y; b.vy = b.vy > 25 ? -b.vy * 0.25 : 0; }
      if (b.x < 86) b.suelta = true;
    }
    for (const t of tramos) {
      const n = this.contra(b, t.ax, t.ay, t.bx, t.by, M.grosor);
      if (!n) continue;
      const f = this.rebotar(b, n, t.que === 'honda' ? 0.6 : 0.42);
      if (t.que === 'honda' && f > 14) { b.vx += n.x * 105; b.vy += n.y * 105; this.sucesos.push({ que: 'honda', i: t.i, fuerza: 1 }); }
      else if (t.que === 'parlante' && f > 8) { b.vx += n.x * 60; this.sucesos.push({ que: 'parlante', i: t.i, fuerza: 1 }); }
      else if (f > 45) this.sucesos.push({ que: 'pared', i: 0, fuerza: Math.min(1, f / 160) });
    }
    // La compuerta del carril: se sale, pero no se vuelve a entrar.
    const [[cx, cy], [dx, dy]] = M.compuerta;
    if ((dx - cx) * (b.y - cy) - (dy - cy) * (b.x - cx) < 0) { const n = this.contra(b, cx, cy, dx, dy, 0.4); if (n) this.rebotar(b, n, 0.3); }
    M.tarimas.forEach((t, i) => {
      const nx = b.x - t.x, ny = b.y - t.y, d = Math.hypot(nx, ny);
      if (d >= t.r + R || !d) return;
      b.x = t.x + (nx / d) * (t.r + R); b.y = t.y + (ny / d) * (t.r + R);
      const va = b.vx * nx / d + b.vy * ny / d;
      const sale = Math.max(125, -va * 0.8);
      b.vx += (nx / d) * (sale - va); b.vy += (ny / d) * (sale - va);
      this.sucesos.push({ que: 'tarima', i, fuerza: 1 });
    });
    // La puerta del boliche está cerrada mientras haya jefe, y el jefe devuelve la bola con ganas.
    const P = M.puerta, J = this.jefe;
    if (J.vivo) {
      const n = this.contra(b, P.x - P.ancho / 2, P.y, P.x + P.ancho / 2, P.y, M.grosor);
      if (n) this.rebotar(b, n, 0.4);
      const nx = b.x - J.x, ny = b.y - J.y, d = Math.hypot(nx, ny), m = M.jefe.r + R;
      if (d < m && d) {
        b.x = J.x + (nx / d) * m; b.y = J.y + (ny / d) * m;
        const va = ((b.vx - J.vx) * nx + b.vy * ny) / d;
        if (va < 0) {
          const sale = Math.max(60, -va * 0.75);
          b.vx += (nx / d) * (sale - va); b.vy += (ny / d) * (sale - va);
          this.sucesos.push({ que: va < -55 ? 'jefe' : 'roce', i: 0, fuerza: Math.min(1, -va / 250) });
        }
      }
    }
    this.macetas = this.macetas.filter((t, i) => {
      const nx = b.x - t.x, ny = b.y - t.y, d = Math.hypot(nx, ny);
      if (d >= t.r + R || !d) return true;
      const va = (b.vx * nx + b.vy * ny) / d;
      if (va < 0) { b.vx -= (1.7 * va * nx) / d; b.vy -= (1.7 * va * ny) / d; }
      this.sucesos.push({ que: 'maceta', i, fuerza: 1 });
      return false;
    });
    const Q = M.rampa;
    if (b.vy < -70 && Math.abs(b.x - Q.x) < Q.ancho / 2 && Math.abs(b.y - Q.y) < 2) {
      b.riel = { s: 0, v: -b.vy };
      this.sucesos.push({ que: 'sube', i: 0, fuerza: 1 });
      return;
    }
    for (const k of [0, 1]) this.paleta(b, k);
    const letra = M.letras.findIndex((l) => Math.hypot(l.x - b.x, l.y - b.y) < 3.6);
    if (letra !== (this.encima.get(b) ?? -1)) { this.encima.set(b, letra); if (letra >= 0) this.sucesos.push({ que: 'letra', i: letra, fuerza: 1 }); }
    if (!J.vivo && Math.abs(b.x - P.x) < P.ancho / 2 && b.y < P.y - 1 && b.y > P.y - 12) {
      Object.assign(b, { x: M.puerta.x, y: M.puerta.y - 6, vx: 0, vy: 0, adentro: 1.1 });
      this.sucesos.push({ que: 'puerta', i: 0, fuerza: 1 });
    }
    M.patovas.forEach((p, i) => {
      if (!this.patovas[i] || !b.suelta || b.vy < 0 || Math.abs(b.x - p.x) > 4 || b.y < p.y - 2 || b.y > p.y + 4) return;
      this.patovas[i] = false;
      b.vy = -270; b.vx = 0;
      this.sucesos.push({ que: 'patova', i, fuerza: 1 });
    });
    // Trabada en algún rincón: un empujoncito.
    b.quieta = b.suelta && Math.hypot(b.vx, b.vy) < 7 && !this.apretadas[0] && !this.apretadas[1] ? b.quieta + PASO : 0;
    if (b.quieta > 1.5) { b.vx = (Math.random() - 0.5) * 80; b.vy = -50; b.quieta = 0; }
    if (b.y > M.alto + 5) {
      this.bolas.splice(this.bolas.indexOf(b), 1);
      this.encima.delete(b);
      this.sucesos.push({ que: 'pierde', i: 0, fuerza: 1 });
    }
  }

  private porRampa(b: Bola, r: { s: number; v: number }) {
    r.s += r.v * PASO;
    const fin = RIEL[RIEL.length - 1];
    let i = 1;
    while (i < RIEL.length - 1 && RIEL[i].s < r.s) i++;
    const p = RIEL[i - 1], q = RIEL[i], t = Math.max(0, Math.min(1, (r.s - p.s) / (q.s - p.s))), sube = (q.z - p.z) / (q.s - p.s);
    // Si no llega a la parte alta, se vuelve por donde vino.
    r.v -= 400 * sube * PASO;
    if (r.v > 0) r.v = Math.max(r.v, sube < 0 ? 70 : 0);
    const x = p.x + (q.x - p.x) * t, y = p.y + (q.y - p.y) * t;
    b.vx = (x - b.x) / PASO; b.vy = (y - b.y) / PASO;
    b.x = x; b.y = y; b.z = p.z + (q.z - p.z) * t;
    b.giro += (b.vx * PASO) / R;
    if (r.s > 0 && r.s < fin.s) return;
    const llego = r.s >= fin.s;
    Object.assign(b, { z: 0, riel: null, vx: llego ? 0 : 6, vy: llego ? 70 : 45 });
    if (llego) this.sucesos.push({ que: 'rampa', i: 0, fuerza: 1 });
    else b.y = M.rampa.y + 2.5;
  }

  /** Si toca el tramo, la saca de adentro y devuelve para dónde empuja. */
  private contra(b: Bola, ax: number, ay: number, bx: number, by: number, g: number) {
    const ux = bx - ax, uy = by - ay, t = Math.max(0, Math.min(1, ((b.x - ax) * ux + (b.y - ay) * uy) / (ux * ux + uy * uy)));
    const nx = b.x - ax - ux * t, ny = b.y - ay - uy * t, d2 = nx * nx + ny * ny, m = R + g;
    if (d2 >= m * m || !d2) return null;
    const d = Math.sqrt(d2), n = { x: nx / d, y: ny / d };
    b.x += n.x * (m - d); b.y += n.y * (m - d);
    return n;
  }
  /** Devuelve con cuánta fuerza pegó. */
  private rebotar(b: Bola, n: { x: number; y: number }, e: number) {
    const v = b.vx * n.x + b.vy * n.y;
    if (v >= 0) return 0;
    // Apoyada rueda: no rebota chiquito para siempre.
    const k = v > -6 ? 1 : 1 + e;
    b.vx -= k * v * n.x; b.vy -= k * v * n.y;
    return -v;
  }
  private paleta(b: Bola, k: number) {
    const P = M.paletas, p = this.paletas[k], s = k ? -1 : 1, [px, py] = k ? P.der : P.izq;
    const ux = Math.cos(p.a) * s, uy = Math.sin(p.a), t = Math.max(0, Math.min(P.largo, (b.x - px) * ux + (b.y - py) * uy));
    const qx = px + ux * t, qy = py + uy * t, nx = b.x - qx, ny = b.y - qy, d = Math.hypot(nx, ny), m = R + P.base + ((P.punta - P.base) * t) / P.largo;
    if (d >= m || !d) return;
    const x = nx / d, y = ny / d;
    b.x = qx + x * m; b.y = qy + y * m;
    // La goma se mueve: cuenta la velocidad del punto donde toca.
    const w = p.w * s, sx = -(qy - py) * w, sy = (qx - px) * w, v = (b.vx - sx) * x + (b.vy - sy) * y;
    if (v >= 0) return;
    const e = v > -14 ? 0 : p.w < 0 ? 0.3 : 0.28;
    b.vx -= (1 + e) * v * x; b.vy -= (1 + e) * v * y;
    if (-v > 40) this.sucesos.push({ que: 'paleta', i: k, fuerza: Math.min(1, -v / 200) });
  }
}
