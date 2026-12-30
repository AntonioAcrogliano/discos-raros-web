/**
 * Lo que en el pinball va dibujado a mano (2D) arriba de lo modelado: las caras de los jefes, los
 * globitos, los golpes de historieta. Va trabado: pocos cuadros por segundo y el trazo que tiembla.
 */
type G = CanvasRenderingContext2D;
type P = [number, number];
export type Gesto = 'normal' | 'habla' | 'ataca' | 'duele' | 'ko' | 'burla';
export const LETRA = "'Letra DR', 'Arial Black', sans-serif";
void new FontFace('Letra DR', 'url(/escritorio/letra.woff2)').load().then((f) => document.fonts.add(f)).catch(() => { /* va la de repuesto */ });

const TINTA = '#120a1c';
let semilla = 1;
const azar = () => (semilla = (semilla * 16807) % 2147483647) / 2147483647;
/** Un contorno cerrado y redondeado, que tiembla distinto según el cuadro. */
function forma(g: G, pts: P[], relleno: string | null, ancho = 7, tiembla = 2.6, borde = TINTA) {
  const p = pts.map(([x, y]) => [x + (azar() - 0.5) * tiembla * 2, y + (azar() - 0.5) * tiembla * 2] as P), n = p.length;
  const medio = (a: P, b: P): P => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  g.beginPath();
  g.moveTo(...medio(p[n - 1], p[0]));
  for (let i = 0; i < n; i++) g.quadraticCurveTo(...p[i], ...medio(p[i], p[(i + 1) % n]));
  g.closePath();
  if (relleno) { g.fillStyle = relleno; g.fill(); }
  if (ancho) { g.strokeStyle = borde; g.lineWidth = ancho; g.lineJoin = 'round'; g.stroke(); }
}
function raya(g: G, pts: P[], ancho: number, color = TINTA, tiembla = 2) {
  const p = pts.map(([x, y]) => [x + (azar() - 0.5) * tiembla * 2, y + (azar() - 0.5) * tiembla * 2] as P);
  g.beginPath();
  g.moveTo(...p[0]);
  for (let i = 1; i < p.length - 1; i++) g.quadraticCurveTo(...p[i], (p[i][0] + p[i + 1][0]) / 2, (p[i][1] + p[i + 1][1]) / 2);
  g.lineTo(...p[p.length - 1]);
  g.strokeStyle = color; g.lineWidth = ancho; g.lineCap = g.lineJoin = 'round';
  g.stroke();
}
const ovalo = (x: number, y: number, rx: number, ry: number, n = 10): P[] => Array.from({ length: n }, (_, i) => [x + Math.cos((i / n) * 6.283) * rx * 1.06, y + Math.sin((i / n) * 6.283) * ry * 1.06]);
/** Ojo saltón: mira para (mx, my), de -1 a 1. */
function ojo(g: G, x: number, y: number, r: number, mx: number, my: number, pupila = 0.26, blanco = '#fffbe8') {
  forma(g, ovalo(x, y, r, r * 1.12), blanco);
  forma(g, ovalo(x + mx * r * 0.52, y + my * r * 0.52, r * pupila, r * pupila * 1.1, 7), TINTA, 0, 1.2);
}
const cruz = (g: G, x: number, y: number, r: number) => { raya(g, [[x - r, y - r], [x, y], [x + r, y + r]], 13); raya(g, [[x + r, y - r], [x, y], [x - r, y + r]], 13); };
function espiral(g: G, x: number, y: number, r: number, giro: number) {
  raya(g, Array.from({ length: 26 }, (_, i) => [x + Math.cos(i * 0.62 + giro) * r * (i / 25), y + Math.sin(i * 0.62 + giro) * r * (i / 25)] as P), 7, TINTA, 1);
}
/** Una boca abierta, con dientes torcidos y lengua. */
function bocaza(g: G, x: number, y: number, rx: number, ry: number, dientes = 5, lengua = '#ff4f8b') {
  const pts = ovalo(x, y, rx, ry, 12);
  forma(g, pts, '#3a0614', 0, 0);
  g.save();
  g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, 7); g.clip();
  forma(g, ovalo(x, y + ry * 0.85, rx * 0.62, ry * 0.55), lengua, 5);
  for (let i = 0; i < dientes; i++) { const w = (rx * 1.9) / dientes, a = x - rx * 0.95 + i * w, l = ry * (0.45 + 0.18 * ((i * 7) % 3)); forma(g, [[a, y - ry - 6], [a + w, y - ry - 6], [a + w * 0.92, y - ry + l], [a + w * 0.5, y - ry + l + 5], [a + w * 0.08, y - ry + l]], i === 1 ? '#ffc21f' : '#fffbe8', 4, 1.4); }
  g.restore();
  forma(g, pts, null, 8);
}

/** Dibuja la cara del jefe en 256×256. `cuadro` avanza a los saltos; (mx, my) es para dónde mira. */
export function cara(g: G, jefe: number, gesto: Gesto, cuadro: number, mx: number, my: number) {
  semilla = 11 + (cuadro % 4) * 977 + jefe * 31;
  g.clearRect(0, 0, 256, 256);
  const abre = cuadro % 2;
  if (jefe === 0) {
    // El patova: anteojos negros, una sola ceja y cara de pocos amigos.
    if (gesto === 'duele' || gesto === 'ko') {
      if (gesto === 'ko') { cruz(g, 78, 96, 22); cruz(g, 178, 96, 22); } else { ojo(g, 76, 92, 32, -0.4, 0.5, 0.18); ojo(g, 182, 98, 27, 0.6, -0.3, 0.2); }
      raya(g, [[30, 40], [80, 58], [120, 44]], 15); raya(g, [[136, 50], [180, 40], [226, 60]], 15);
      g.save(); g.translate(150, 152); g.rotate(0.35);
      forma(g, [[-86, -16], [-14, -16], [-20, 16], [-48, 24], [-80, 14]], '#1c1830'); forma(g, [[14, -16], [86, -16], [80, 14], [48, 24], [20, 16]], '#1c1830'); raya(g, [[-14, -8], [0, -12], [14, -8]], 8);
      g.restore();
      bocaza(g, 122, 212, 34, 24, 4);
      return;
    }
    const b = gesto === 'ataca' ? 14 : 0;
    raya(g, [[28, 44 - b * 0.4], [90, 52 + b], [128, 62 + b], [166, 52 + b], [228, 44 - b * 0.4]], 19);
    forma(g, [[22, 74], [120, 78], [118, 112], [84, 136], [40, 126]], '#15121f'); forma(g, [[136, 78], [234, 74], [216, 126], [172, 136], [138, 112]], '#15121f');
    raya(g, [[116, 88], [128, 82], [140, 88]], 9);
    raya(g, [[44 + mx * 10, 92], [62 + mx * 10, 110]], 7, '#8d8fb0'); raya(g, [[158 + mx * 10, 92], [176 + mx * 10, 110]], 7, '#8d8fb0');
    raya(g, [[120, 142], [110, 160], [132, 164]], 7);
    if (gesto === 'ataca') { bocaza(g, 128, 204, 62, 38, 6); raya(g, [[214, 26], [222, 44], [210, 52], [226, 66]], 6, '#d0002e'); } else if (gesto === 'habla' && abre) bocaza(g, 128, 198, 38, 20, 4);
    else if (gesto === 'burla') { raya(g, [[74, 200], [120, 206], [176, 186]], 9); raya(g, [[176, 178], [182, 194]], 6); } else raya(g, [[84, 204], [128, 192], [172, 204]], 9);
    for (const [x, y] of [[92, 224], [112, 232], [134, 230], [158, 226], [178, 218], [74, 214]]) raya(g, [[x, y], [x + 2, y + 5]], 4, '#7a4a30');
  } else if (jefe === 1) {
    // La vecina: máscara de palta, ojeras, y los labios pintados afuera de la línea.
    forma(g, [[44, 60], [100, 24], [160, 26], [214, 62], [222, 130], [196, 190], [150, 204], [104, 202], [58, 184], [34, 128]], '#a6d66a', 6);
    for (const [x, y, r] of [[64, 158, 9], [190, 150, 7], [128, 44, 8]]) forma(g, ovalo(x, y, r, r * 0.8, 7), '#7fb546', 0);
    const malo = gesto === 'ataca';
    if (gesto === 'ko') { espiral(g, 86, 106, 30, cuadro); espiral(g, 172, 106, 30, -cuadro); } else {
      const r = gesto === 'duele' ? 40 : malo ? 38 : 32;
      ojo(g, 86, 106, r, mx, my, malo ? 0.14 : 0.24); ojo(g, 172, 104, r * 0.93, mx, my, malo ? 0.14 : 0.24);
      if (!malo && gesto !== 'duele') { forma(g, [[52, 100], [54, 72], [86, 64], [118, 72], [120, 100], [86, 94]], '#7fb546'); forma(g, [[140, 98], [142, 70], [172, 62], [204, 70], [206, 98], [172, 92]], '#7fb546'); } else for (const s of [0, 1, 2]) { raya(g, [[52 + s * 6, 140 + s * 5], [58 + s * 8, 150 + s * 5]], 4, '#d0002e'); raya(g, [[200 - s * 6, 138 + s * 5], [194 - s * 8, 148 + s * 5]], 4, '#d0002e'); }
    }
    const c = malo ? 12 : 0;
    raya(g, [[48, 48 - c / 2], [84, 38 + c], [116, 54 + c]], 8, '#7a2f0c'); raya(g, [[142, 54 + c], [174, 36 + c], [210, 48 - c / 2]], 8, '#7a2f0c');
    raya(g, [[126, 122], [114, 146], [134, 150]], 7);
    if (malo || gesto === 'duele' || gesto === 'ko' || (gesto === 'habla' && abre)) { const k = malo ? 1.35 : 0.9; forma(g, ovalo(128, 194, 48 * k, 28 * k), '#e0104f'); bocaza(g, 128, 194, 36 * k, 19 * k, 5); } else { forma(g, [[84, 186], [108, 172], [128, 180], [150, 172], [174, 186], [150, 204], [106, 204]], '#e0104f'); raya(g, [[92, 188], [128, 192], [166, 186]], 6); }
    forma(g, ovalo(200, 178, 5, 5, 6), '#5a2c0e', 0);
  } else {
    // La carita: siempre sonríe. Eso es lo malo.
    if (gesto === 'ataca') { espiral(g, 84, 92, 40, cuadro * 0.9); espiral(g, 172, 92, 40, -cuadro * 0.9); } else if (gesto === 'ko') { cruz(g, 84, 92, 28); cruz(g, 172, 92, 28); } else if (gesto === 'duele') { ojo(g, 82, 90, 42, 0.3, -0.4, 0.15); ojo(g, 176, 94, 34, -0.5, 0.4, 0.2); } else {
      forma(g, ovalo(86 + mx * 9, 88 + my * 7, 17, 37), TINTA, 0); forma(g, ovalo(170 + mx * 9, 88 + my * 7, 17, 37), TINTA, 0);
      for (const x of [82, 166]) forma(g, ovalo(x + mx * 12, 72 + my * 9, 5, 9, 7), '#ffffff', 0, 1);
    }
    if (gesto === 'normal') { raya(g, [[42, 148], [66, 192], [128, 214], [190, 192], [214, 146]], 13); raya(g, [[32, 152], [42, 144], [54, 142]], 9); raya(g, [[202, 140], [214, 142], [224, 150]], 9); } else if (gesto === 'duele' || gesto === 'ko') { raya(g, [[60, 196], [84, 176], [106, 200], [130, 178], [154, 200], [178, 176], [200, 194]], 12); if (gesto === 'ko') forma(g, [[136, 192], [176, 188], [178, 226], [158, 240], [140, 228]], '#ff4f8b'); } else bocaza(g, 128, 176, 78, 24 + 18 * abre, 9);
  }
}

/** Golpe de historieta: una estrella que se abre y se vacía, en tres cuadros. */
export function estrella(g: G, cuadro: number, color: string) {
  semilla = 5 + cuadro * 131;
  g.clearRect(0, 0, 128, 128);
  const r = [34, 58, 60][cuadro], pts: P[] = Array.from({ length: 18 }, (_, i) => { const a = (i / 18) * 6.283, k = (i % 2 ? 0.52 : 1) * r * (0.85 + azar() * 0.2); return [64 + Math.cos(a) * k, 64 + Math.sin(a) * k]; });
  const pinta = (k: number, c: string) => { g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo : g.moveTo).call(g, 64 + (x - 64) * k, 64 + (y - 64) * k)); g.closePath(); g.fillStyle = c; g.fill(); };
  if (cuadro === 2) { for (const [x, y] of pts.filter((_, i) => i % 2 === 0)) raya(g, [[64 + (x - 64) * 0.72, 64 + (y - 64) * 0.72], [x, y]], 7, color, 0); return; }
  pinta(1, TINTA); pinta(0.86, color); pinta(0.5, '#ffffff');
}

/** Letras a mano para puntajes y globitos. Devuelve el lienzo justo. */
export function cartelito(texto: string, color: string, globo: boolean) {
  const c = document.createElement('canvas'), g = c.getContext('2d')!, tam = 44;
  g.font = `${tam}px ${LETRA}`;
  const w = Math.ceil(g.measureText(texto).width) + (globo ? 56 : 24), alto = globo ? 104 : 64;
  c.width = w; c.height = alto;
  semilla = 3 + texto.length;
  if (globo) {
    const m = 50;
    forma(g, [[8, 10], [w * 0.3, 3], [w * 0.7, 6], [w - 7, 9], [w - 4, m - 14], [w - 8, 74], [w * 0.62, 78], [w * 0.5 + 12, 78], [w * 0.5 - 6, 100], [w * 0.5 - 12, 78], [w * 0.3, 76], [7, 74], [4, m - 12]], '#fffbe8', 5, 1.5);
  }
  let x = globo ? 28 : 12;
  g.font = `${tam}px ${LETRA}`; g.textBaseline = 'middle'; g.lineJoin = 'round';
  [...texto].forEach((l, i) => {
    g.save();
    const a = g.measureText(l).width;
    g.translate(x + a / 2, (globo ? 43 : alto / 2 + 2) + (i % 2 ? 2 : -2)); g.rotate((i % 2 ? 1 : -1) * 0.07); g.textAlign = 'center';
    if (!globo) { g.strokeStyle = TINTA; g.lineWidth = 12; g.strokeText(l, 0, 0); }
    g.fillStyle = globo ? TINTA : color; g.fillText(l, 0, 0);
    g.restore();
    x += a;
  });
  return c;
}
/** La letra prendida del piso. */
export function letraPrendida(l: string) {
  const c = document.createElement('canvas'), g = c.getContext('2d')!;
  c.width = c.height = 96;
  semilla = 9;
  forma(g, ovalo(48, 48, 38, 38, 12), '#ffe600', 7, 1.5);
  g.font = `56px ${LETRA}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = TINTA;
  g.fillText(l, 48, 51);
  return c;
}
/** El fondo de atrás de todo: rayos torcidos que giran a los saltos. */
export function rayos(colores: string[]) {
  const c = document.createElement('canvas'), g = c.getContext('2d')!, n = 24;
  c.width = c.height = 512;
  for (let k = 0; k < n; k++) {
    g.beginPath(); g.moveTo(256, 256);
    for (const [e, d] of [[k, 1], [k + 1, -1]]) for (let i = 0; i <= 20; i++) { const r = (d > 0 ? i : 20 - i) * 19, a = (e / n) * 6.2832 + 0.3 * Math.sin(r / 70); g.lineTo(256 + Math.cos(a) * r, 256 + Math.sin(a) * r); }
    g.fillStyle = colores[k % colores.length]; g.fill();
  }
  return c;
}
