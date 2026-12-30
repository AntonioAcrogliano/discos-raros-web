import M from './mesa.json';

/**
 * La física del pinball, sin nada de dibujo: así se pueden simular partidas con Node para ajustarla.
 * Las medidas de la mesa están en mesa.json, que también lee Blender (scripts/blender/pinball.py):
 * si se cambia una, hay que volver a dibujarla. La y crece para abajo.
 */
export interface Bola { x: number; y: number; vx: number; vy: number; giro: number; /** Ya salió del carril. */ suelta: boolean; quieta: number; /** Segundos que le quedan adentro del boliche. */ adentro: number }
export type Suceso = { que: 'tarima' | 'honda' | 'parlante' | 'letra' | 'puerta' | 'sale' | 'pared' | 'pierde' | 'paleta' | 'patova'; i: number; fuerza: number };
interface Tramo { ax: number; ay: number; bx: number; by: number; que: 'pared' | 'honda' | 'parlante'; i: number }

export const PASO = 1 / 480;
const GRAVEDAD = 92, TOPE = 235, R = M.radio;
const tramos: Tramo[] = [];
const sumar = (pts: number[][], que: Tramo['que'] = 'pared', i = 0) => pts.slice(1).forEach((p, k) => tramos.push({ ax: pts[k][0], ay: pts[k][1], bx: p[0], by: p[1], que, i }));
sumar(Array.from({ length: 41 }, (_, k) => { const a = Math.PI + (Math.PI * k) / 40; return [M.arco.x + Math.cos(a) * M.arco.r, M.arco.y + Math.sin(a) * M.arco.r]; }));
M.muros.forEach((m) => sumar(m));
sumar(M.casa);
M.hondas.forEach(([a, b, c], i) => { sumar([a, b, c]); sumar([a, c], 'honda', i); });
M.parlantes.forEach((p, i) => sumar(p, 'parlante', i));

export class Mesa {
  bolas: Bola[] = [];
  sucesos: Suceso[] = [];
  /** Ángulo de cada paleta (la derecha, espejada) y a qué velocidad va. */
  paletas = [{ a: M.paletas.baja, w: 0 }, { a: M.paletas.baja, w: 0 }];
  apretadas = [false, false];
  /** Los patovas de los costados: cada uno devuelve la bola una vez. */
  patovas = [true, true];
  /** En qué letra está parada cada bola, para no contarla dos veces. */
  private encima = new Map<Bola, number>();

  nueva(): Bola {
    const b: Bola = { x: M.lanza.x, y: M.lanza.y, vx: 0, vy: 0, giro: 0, suelta: false, quieta: 0, adentro: 0 };
    this.bolas.push(b);
    return b;
  }
  /** La bola que espera en el resorte, si hay. */
  get lista() { return this.bolas.find((b) => !b.suelta && b.y >= M.lanza.y - 0.5 && Math.abs(b.vy) < 1); }
  lanzar(b: Bola, fuerza: number) { b.vy = -(182 + 50 * fuerza); }

  paso() {
    for (const [k, p] of this.paletas.entries()) {
      const meta = this.apretadas[k] ? M.paletas.sube : M.paletas.baja, antes = p.a, v = this.apretadas[k] ? 15 : 9;
      p.a += Math.max(-v * PASO, Math.min(v * PASO, meta - p.a));
      p.w = (p.a - antes) / PASO;
    }
    for (const b of [...this.bolas]) this.mover(b);
    // Con varias bolas, se chocan entre ellas.
    for (let i = 0; i < this.bolas.length; i++) for (let j = i + 1; j < this.bolas.length; j++) {
      const a = this.bolas[i], b = this.bolas[j], dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy);
      if (!d || d >= 2 * R || a.adentro || b.adentro) continue;
      const nx = dx / d, ny = dy / d, v = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny, k = (2 * R - d) / 2;
      a.x -= nx * k; a.y -= ny * k; b.x += nx * k; b.y += ny * k;
      if (v > 0) { a.vx -= v * nx * 0.95; a.vy -= v * ny * 0.95; b.vx += v * nx * 0.95; b.vy += v * ny * 0.95; }
    }
  }

  private mover(b: Bola) {
    if (b.adentro > 0) {
      b.adentro -= PASO;
      if (b.adentro > 0) return;
      b.adentro = 0;
      Object.assign(b, { x: M.puerta.x, y: M.puerta.y + 4.5, vx: (Math.random() - 0.5) * 90, vy: 50 + Math.random() * 25 });
      this.sucesos.push({ que: 'sale', i: 0, fuerza: 1 });
    }
    b.vy += GRAVEDAD * PASO;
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
      if (t.que === 'honda' && f > 14) { b.vx += n.x * 78; b.vy += n.y * 78; this.sucesos.push({ que: 'honda', i: t.i, fuerza: 1 }); }
      else if (t.que === 'parlante' && f > 8) { b.vx += n.x * 40; this.sucesos.push({ que: 'parlante', i: t.i, fuerza: 1 }); }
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
      const sale = Math.max(85, -va * 0.8);
      b.vx += (nx / d) * (sale - va); b.vy += (ny / d) * (sale - va);
      this.sucesos.push({ que: 'tarima', i, fuerza: 1 });
    });
    for (const k of [0, 1]) this.paleta(b, k);
    const letra = M.letras.findIndex((l) => Math.hypot(l.x - b.x, l.y - b.y) < 3.6);
    if (letra !== (this.encima.get(b) ?? -1)) { this.encima.set(b, letra); if (letra >= 0) this.sucesos.push({ que: 'letra', i: letra, fuerza: 1 }); }
    if (Math.abs(b.x - M.puerta.x) < M.puerta.ancho / 2 && b.y < M.puerta.y + 1 && b.y > M.puerta.y - 9) {
      Object.assign(b, { x: M.puerta.x, y: M.puerta.y - 4, vx: 0, vy: 0, adentro: 1.1 });
      this.sucesos.push({ que: 'puerta', i: 0, fuerza: 1 });
    }
    M.patovas.forEach((p, i) => {
      if (!this.patovas[i] || !b.suelta || b.vy < 0 || Math.abs(b.x - p.x) > 4 || b.y < p.y - 2 || b.y > p.y + 4) return;
      this.patovas[i] = false;
      b.vy = -205; b.vx = 0;
      this.sucesos.push({ que: 'patova', i, fuerza: 1 });
    });
    // Trabada en algún rincón: un empujoncito.
    b.quieta = b.suelta && Math.hypot(b.vx, b.vy) < 5 && !this.apretadas[0] && !this.apretadas[1] ? b.quieta + PASO : 0;
    if (b.quieta > 1.5) { b.vx = (Math.random() - 0.5) * 80; b.vy = -50; b.quieta = 0; }
    if (b.y > M.alto + 5) {
      this.bolas.splice(this.bolas.indexOf(b), 1);
      this.encima.delete(b);
      this.sucesos.push({ que: 'pierde', i: 0, fuerza: 1 });
    }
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
    const e = v > -10 ? 0 : p.w < 0 ? 0.35 : 0.3;
    b.vx -= (1 + e) * v * x; b.vy -= (1 + e) * v * y;
    if (-v > 40) this.sucesos.push({ que: 'paleta', i: k, fuerza: Math.min(1, -v / 200) });
  }
}
