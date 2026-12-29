import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Look } from '../../../shared/look';
import { DR } from '../../style-kit';

// Medidas del cuerpo base (metros).
export const THIGH = 0.42, SHIN = 0.34, SHOE = 0.07, HIP_Y = THIGH + SHIN + SHOE;
export const TORSO = 0.54, SHOULDER_Y = HIP_Y + TORSO - 0.06, NECK_Y = HIP_Y + TORSO;
export const UPPER = 0.3, FORE = 0.26;
/** Cuánto levanta la suela de las plataformas. */
export const PLATFORM = 0.1;

// --- Piezas -------------------------------------------------------------------------------
// Los raros son mallas de pocos lados. Cada vértice trae en el atributo `tela` su tono (T0 el más
// claro… T3) o un color fijo (W blanco, K negro, G gris, Y amarillo, R rojo, C celeste, P rosa,
// B azul, N naranja): así una zapatilla tiene la suela blanca y un buzo sus pliegues sin sumar mallas.

/** [r, g, b, qué es]: 0 = tono liso, 0.25 = cara, 0.4 y 0.5 = lleva la estampa (adelante, o dando la vuelta), 1 = color fijo. */
export type Cel = readonly [number, number, number, number];
const tono = (t: number): Cel => [t, t, t, 0];
const fijo = (hex: string): Cel => {
  const c = new THREE.Color(hex);
  return [c.r, c.g, c.b, 1];
};
export const T0 = tono(1), T1 = tono(0.8), T2 = tono(0.63), T3 = tono(0.45);
export const W = fijo(DR.crema), K = fijo('#1a1c24'), G = fijo('#8a8a9a'), Y = fijo(DR.amarillo), R = fijo(DR.rojo), C = fijo('#00e5ff'), P = fijo('#ff8ad8'), B = fijo('#2f6bb0'), N = fijo('#ff8a00');

/** Pinta una pieza entera de un tono, apenas más oscura hacia abajo (le da volumen gratis). */
export function tint<T extends THREE.BufferGeometry>(g: T, cell: Cel): T {
  const pos = g.attributes.position, n = pos.count, out = new Float32Array(n * 4);
  g.computeBoundingBox();
  const { min, max } = g.boundingBox!, alto = Math.max(1e-6, max.y - min.y);
  for (let i = 0; i < n; i++) {
    const k = 0.86 + 0.14 * ((pos.getY(i) - min.y) / alto);
    out.set([cell[0] * k, cell[1] * k, cell[2] * k, cell[3]], i * 4);
  }
  g.setAttribute('tela', new THREE.BufferAttribute(out, 4));
  return g;
}
export const at = (g: THREE.BufferGeometry, x: number, y: number, z: number) => g.translate(x, y, z);
export const merge = (...g: THREE.BufferGeometry[]) => mergeGeometries(g.map((x) => (x.index ? x.toNonIndexed() : x)))!;
export const bx = (w: number, h: number, d: number, x: number, y: number, z: number, cell: Cel = T0) => tint(at(new THREE.BoxGeometry(w, h, d), x, y, z), cell);
/** La misma caja de los dos lados (x y -x). */
export const pair = (w: number, h: number, d: number, x: number, y: number, z: number, cell: Cel = T0) => [bx(w, h, d, x, y, z, cell), bx(w, h, d, -x, y, z, cell)];
/** Caras planas (cada triángulo con su propia normal): se ven las facetas, como en la Play. */
export const faceted = (g: THREE.BufferGeometry) => {
  const out = g.index ? g.toNonIndexed() : g;
  out.computeVertexNormals();
  return out;
};
/** Un corte de un tubo: altura, ancho, fondo y corrimiento en x y z. */
export type Corte = [y: number, ancho: number, fondo: number, x?: number, z?: number];
/** Cómo se pega la estampa: nada, solo adelante, o dando toda la vuelta (y siguiendo en las mangas). */
export type Estampado = 0 | 1 | 2;
interface Tubo {
  /** Tono de cada tramo (uno solo = todos iguales). */
  cel?: Cel | Cel[];
  estampa?: Estampado;
  /** Abierto adelante: qué tan ancha es la abertura (arriba y abajo). */
  abre?: [number, number];
  /** Tapas de arriba y de abajo (T3 = se ve oscuro adentro). */
  tapas?: [Cel | null, Cel | null];
}
/**
 * La base de toda la ropa: une cortes de 8 lados, con las esquinas chanfleadas. La estampa va
 * proyectada, a escala del cuerpo: 40 cm de ancho por el alto del torso (desde la cadera).
 */
export function tubo(cortes: Corte[], o: Tubo = {}): THREE.BufferGeometry {
  const pos: number[] = [], uv: number[] = [], tela: number[] = [];
  const base = cortes[0][0] > 0.5 ? HIP_Y : 0;
  const ys = cortes.map((c) => c[0]), hi = Math.max(...ys), lo = Math.min(...ys);
  const e1 = new THREE.Vector3(), e2 = new THREE.Vector3(), n = new THREE.Vector3();
  const tri = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, afuera: THREE.Vector3, cel: Cel) => {
    n.crossVectors(e1.subVectors(b, a), e2.subVectors(c, a));
    if (n.lengthSq() < 1e-12) return;
    n.normalize();
    if (n.dot(afuera) < 0) {
      [b, c] = [c, b];
      n.negate();
    }
    const liso = cel[3] !== 0;
    const lleva = !liso && (o.estampa === 2 || (o.estampa === 1 && n.z > 0.6));
    for (const p of [a, b, c]) {
      pos.push(p.x, p.y, p.z);
      const u = Math.abs(n.z) >= Math.abs(n.x) || o.estampa === 1 ? p.x * (n.z < 0 ? -1 : 1) : p.z * (n.x > 0 ? -1 : 1);
      uv.push((u + 0.2) / 0.4, (p.y - base) / TORSO);
      const k = 0.84 + 0.16 * ((p.y - lo) / Math.max(1e-6, hi - lo));
      tela.push(cel[0] * k, cel[1] * k, cel[2] * k, lleva ? (o.estampa === 2 ? 0.5 : 0.4) : cel[3]);
    }
  };
  const anillo = ([y, w, d, x = 0, z = 0]: Corte, i: number) => {
    const a = w / 2, b = d / 2, c = Math.min(w, d) * 0.28;
    const pts = [[a - c, b], [a, b - c], [a, c - b], [a - c, -b], [c - a, -b], [-a, c - b], [-a, b - c], [c - a, b]];
    if (o.abre) {
      const q = o.abre[0] + (o.abre[1] - o.abre[0]) * (i / Math.max(1, cortes.length - 1));
      pts.unshift([Math.min(q / 2, a - c), b]);
      pts.push([-Math.min(q / 2, a - c), b]);
    }
    return pts.map(([px, pz]) => new THREE.Vector3(px + x, y, pz + z));
  };
  const an = cortes.map(anillo), m = new THREE.Vector3();
  const cel = (i: number): Cel => (Array.isArray(o.cel?.[0]) ? ((o.cel as Cel[])[i] ?? T0) : ((o.cel as Cel) ?? T0));
  for (let i = 0; i + 1 < an.length; i++) {
    const a = an[i], b = an[i + 1], L = a.length;
    const cx = ((cortes[i][3] ?? 0) + (cortes[i + 1][3] ?? 0)) / 2, cz = ((cortes[i][4] ?? 0) + (cortes[i + 1][4] ?? 0)) / 2;
    for (let k = 0; k < (o.abre ? L - 1 : L); k++) {
      const s = (k + 1) % L;
      m.copy(a[k]).add(a[s]).add(b[k]).add(b[s]).multiplyScalar(0.25);
      m.set(m.x - cx, 0, m.z - cz);
      tri(a[k], a[s], b[s], m, cel(i));
      tri(a[k], b[s], b[k], m, cel(i));
    }
  }
  if (!o.abre) {
    const [t, u] = o.tapas ?? [T0, T3];
    [[0, t], [an.length - 1, u]].forEach(([i, c]) => {
      if (!c) return;
      const a = an[i as number], sube = (i === 0) === (cortes[0][0] > cortes[cortes.length - 1][0]);
      m.set(0, sube ? 1 : -1, 0);
      for (let k = 1; k < 7; k++) tri(a[0], a[k], a[k + 1], m, c as Cel);
    });
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  g.setAttribute('tela', new THREE.Float32BufferAttribute(tela, 4));
  return g;
}
/** Corre una pieza (y la espeja si hace falta) sin perder nada. */
export const espejo = (g: THREE.BufferGeometry) => {
  const e = g.clone().applyMatrix4(new THREE.Matrix4().makeScale(-1, 1, 1)), q = e.attributes;
  // Al espejar, los triángulos quedan al revés: se dan vuelta.
  for (const a of Object.values(q) as THREE.BufferAttribute[]) {
    const s = a.itemSize, d = a.array;
    for (let i = 0; i < a.count; i += 3) for (let k = 0; k < s; k++) [d[(i + 1) * s + k], d[(i + 2) * s + k]] = [d[(i + 2) * s + k], d[(i + 1) * s + k]];
  }
  return e;
};

/** Un corte del cuerpo a cierta altura: medio ancho, hasta dónde llega adelante y atrás, y el chanfle de las esquinas. */
export type Ring = [y: number, halfW: number, front: number, back: number, chamfer: number];
/**
 * Cuerpo "torneado": une cortes de 8 lados, uno arriba del otro, y lo tapa arriba y abajo.
 * En las caras que miran adelante la textura va proyectada de frente sobre el rectángulo
 * `face` (x, y, ancho, alto); las demás toman un píxel liso, como en faceBox.
 */
export function loft(rings: Ring[], face: [number, number, number, number]) {
  const cut = ([y, hw, zf, zb, c]: Ring) =>
    [[-hw + c, zf], [hw - c, zf], [hw, zf - c], [hw, zb + c], [hw - c, zb], [-hw + c, zb], [-hw, zb + c], [-hw, zf - c]].map(([x, z]) => new THREE.Vector3(x, y, z));
  const cuts = rings.map(cut);
  const tris: THREE.Vector3[][] = [];
  for (let i = 0; i + 1 < cuts.length; i++) {
    const a = cuts[i], b = cuts[i + 1];
    for (let k = 0; k < 8; k++) {
      const n = (k + 1) % 8;
      tris.push([a[k], a[n], b[n]], [a[k], b[n], b[k]]);
    }
  }
  for (const cap of [cuts[0], cuts[cuts.length - 1]]) for (let k = 1; k < 7; k++) tris.push([cap[0], cap[k], cap[k + 1]]);
  const mid = new THREE.Vector3(0, (rings[0][0] + rings[rings.length - 1][0]) / 2, 0);
  const pos: number[] = [], uv: number[] = [];
  const e1 = new THREE.Vector3(), e2 = new THREE.Vector3(), n = new THREE.Vector3(), c = new THREE.Vector3();
  for (const t of tris) {
    n.crossVectors(e1.subVectors(t[1], t[0]), e2.subVectors(t[2], t[0])).normalize();
    // Que todas las caras miren para afuera.
    c.copy(t[0]).add(t[1]).add(t[2]).divideScalar(3).sub(mid);
    if (n.dot(c) < 0) {
      [t[1], t[2]] = [t[2], t[1]];
      n.negate();
    }
    for (const p of t) {
      pos.push(p.x, p.y, p.z);
      if (n.z > 0.6) uv.push((p.x - face[0]) / face[2], (p.y - face[1]) / face[3]);
      else uv.push(0.03, 0.97);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  return g;
}
/** Tronco de pirámide de base cuadrada (radios de arriba y de abajo); con `top` = 0 es una punta. */
export const taper = (top: number, bottom: number, h: number, x: number, y: number, z: number, cell: Cel = T0) =>
  tint(at(new THREE.CylinderGeometry(top, bottom, h, 4, 1).rotateY(Math.PI / 4), x, y, z), cell);
export const cone = (r: number, h: number, x: number, y: number, z: number, cell: Cel = T0) => taper(0, r, h, x, y, z, cell);
/** Una pieza girada (primero se gira sobre su centro y después se ubica). */
export const turned = (g: THREE.BufferGeometry, rx: number, ry: number, rz: number, x: number, y: number, z: number, cell: Cel = T0) =>
  tint(at(g.rotateX(rx).rotateY(ry).rotateZ(rz), x, y, z), cell);

/** Caja con la textura solo en la cara de adelante (+z); las otras caras muestrean un píxel liso. */
export function faceBox(w: number, h: number, d: number) {
  const g = new THREE.BoxGeometry(w, h, d);
  const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) if (Math.floor(i / 4) !== 4) uv.setXY(i, 0.03, 0.97);
  return g;
}
/** Caja que toma un solo píxel de la textura de la cara (u, v). */
export function texel(w: number, h: number, d: number, x: number, y: number, z: number, u: number, v: number) {
  const g = at(new THREE.BoxGeometry(w, h, d), x, y, z);
  const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, u, v);
  return g;
}

// --- Cabeza -------------------------------------------------------------------------------
// Todo es relativo a la base del cuello. La cabeza va de y=0.02 a y=0.30 y entra justo en una
// caja con x y z entre -0.13 y 0.13 (por eso el pelo y los gorros, que son cajas, le calzan):
// esquinas chanfleadas, la pera más angosta y la coronilla redondeada. La cara mira a +z.
// Todo pelo sobresale 1 cm de la cabeza (nunca queda al ras: parpadea) y deja la cara libre.

/** Cabeza con cuello, orejas y nariz en relieve (la nariz toma su color del dibujo de la cara). */
export const headGeo = () =>
  merge(
    loft(
      [
        [0.02, 0.085, 0.112, -0.09, 0.03],
        [0.085, 0.125, 0.13, -0.122, 0.04],
        [0.24, 0.13, 0.13, -0.13, 0.04],
        [0.3, 0.1, 0.105, -0.1, 0.035],
      ],
      [-0.13, 0.02, 0.26, 0.28],
    ),
    texel(0.11, 0.07, 0.11, 0, 0, 0, 0.03, 0.97),
    texel(0.03, 0.075, 0.055, 0.142, 0.155, -0.005, 0.03, 0.97),
    texel(0.03, 0.075, 0.055, -0.142, 0.155, -0.005, 0.03, 0.97),
    texel(0.045, 0.055, 0.03, 0, 0.132, 0.142, 0.5, 0.41),
  );

/** Casco de pelo: tapa de arriba, nuca y patillas. `back` es hasta dónde baja atrás. */
export const helmet = (back = 0.1, sides = 0.15) => [
  tubo([[0.352, 0.17, 0.17, 0, -0.01], [0.33, 0.25, 0.25], [0.27, 0.284, 0.284]]),
  // Atrás y a los costados, en gajos: la nuca, un tono más oscura.
  tubo([[0.275, 0.27, 0.12, 0, -0.084], [(0.27 + back) / 2, 0.285, 0.14, 0, -0.082], [back, 0.24, 0.1, 0, -0.082]], { cel: [T0, T1] }),
  ...pair(0.03, 0.29 - sides, 0.17, 0.132, (0.29 + sides) / 2, -0.02),
];
/** Rulos sin la parte de arriba (lo que asoma por debajo de un gorro). */
export const curlsSides = () => [
  ...pair(0.09, 0.12, 0.16, 0.17, 0.24, -0.01, T1),
  ...pair(0.08, 0.12, 0.15, 0.165, 0.13, -0.06),
  bx(0.3, 0.14, 0.09, 0, 0.23, -0.17, T1),
  bx(0.26, 0.12, 0.08, 0, 0.11, -0.165),
];
export const DREADS: [number, number, Cel][] = [[-0.11, 0.3, Y], [-0.055, 0.38, R], [0, 0.33, C], [0.055, 0.4, Y], [0.11, 0.28, R]];
export const SPIKES: [number, number, number][] = [[0, 0.02, 0.2], [-0.09, 0.08, 0.15], [0.09, 0.08, 0.15], [-0.09, -0.07, 0.16], [0.09, -0.07, 0.16], [0, -0.1, 0.18], [0, 0.115, 0.12]];
/** Una malla por opción de LOOK.pelo, más las internas del final. */
export const HAIR_GEOS: (THREE.BufferGeometry | null)[] = [
  // CORTO: con dos mechones sobre la frente.
  merge(...helmet(), bx(0.1, 0.035, 0.03, -0.07, 0.275, 0.137, T1), bx(0.08, 0.03, 0.03, 0.06, 0.28, 0.137, T1)),
  // LARGO: la nuca y los costados bajan hasta los hombros, con dos mechones adelante.
  merge(...helmet(0, 0.05), ...pair(0.05, 0.2, 0.03, 0.11, -0.05, 0.127, T1), bx(0.26, 0.14, 0.03, 0, -0.05, -0.14, T1)),
  // CRESTA: los costados rapados y la cresta en escalones.
  merge(bx(0.268, 0.02, 0.268, 0, 0.305, 0, T3), bx(0.06, 0.1, 0.1, 0, 0.35, 0.1), bx(0.06, 0.18, 0.12, 0, 0.39, 0, T1), bx(0.06, 0.12, 0.1, 0, 0.36, -0.1), bx(0.06, 0.1, 0.05, 0, 0.25, -0.15, T1)),
  // RULOS: bochas de distinto tamaño (dejan la frente y los ojos a la vista).
  merge(bx(0.2, 0.14, 0.2, -0.08, 0.36, 0.03), bx(0.2, 0.16, 0.2, 0.09, 0.37, -0.02, T1), bx(0.24, 0.14, 0.18, 0, 0.35, -0.12), bx(0.14, 0.08, 0.06, 0.03, 0.33, 0.13, T1), ...curlsSides()),
  // PELADO
  null,
  // FLEQUILLO: en tres mechones, de costado.
  merge(...helmet(), bx(0.1, 0.09, 0.03, -0.09, 0.245, 0.145), bx(0.1, 0.07, 0.03, 0, 0.255, 0.147, T1), bx(0.09, 0.05, 0.03, 0.09, 0.265, 0.145)),
  // COLITA: gomita roja y cola que se afina.
  merge(...helmet(), bx(0.075, 0.05, 0.06, 0, 0.27, -0.175, R), bx(0.09, 0.12, 0.08, 0, 0.22, -0.215), bx(0.075, 0.12, 0.07, 0, 0.11, -0.225, T1), bx(0.05, 0.08, 0.05, 0, 0.02, -0.22)),
  // RODETES: dos bollitos arriba.
  merge(...helmet(), ...pair(0.07, 0.03, 0.07, 0.095, 0.345, -0.03, T2), ...pair(0.12, 0.1, 0.12, 0.095, 0.4, -0.03), ...pair(0.08, 0.03, 0.08, 0.095, 0.46, -0.03, T1)),
  // DOS COLITAS: una a cada lado, con gomita.
  merge(...helmet(), ...pair(0.05, 0.05, 0.06, 0.16, 0.25, -0.04, R), ...pair(0.08, 0.12, 0.08, 0.2, 0.2, -0.04), ...pair(0.07, 0.12, 0.07, 0.205, 0.09, -0.04, T1), ...pair(0.045, 0.07, 0.045, 0.205, 0, -0.04)),
  // AFRO: en escalones, para que quede redondo.
  merge(tubo([[0.6, 0.16, 0.16, 0, -0.02], [0.55, 0.38, 0.38, 0, -0.03], [0.43, 0.54, 0.5, 0, -0.04], [0.3, 0.55, 0.42, 0, -0.07], [0.27, 0.5, 0.34, 0, -0.1]], { cel: [T0, T0, T0, T1] }), tubo([[0.33, 0.53, 0.3, 0, -0.13], [0.14, 0.5, 0.3, 0, -0.13], [0.03, 0.32, 0.2, 0, -0.14]], { cel: [T0, T1] })),
  // RASTAS: mechones de distinto largo con una cuenta de color en la punta.
  merge(
    ...helmet(),
    ...DREADS.flatMap(([x, len, bead], i) => [bx(0.045, len, 0.045, x, 0.1 - len / 2, -0.155, i % 2 ? T1 : T0), bx(0.055, 0.035, 0.055, x, 0.1 - len, -0.155, bead)]),
    ...pair(0.045, 0.3, 0.045, 0.158, 0.03, -0.04, T1),
    ...pair(0.045, 0.22, 0.045, 0.158, 0.07, 0.02),
  ),
  // PUAS
  merge(...helmet(), ...SPIKES.map(([x, z, h], i) => cone(0.055, h, x, 0.33 + h / 2, z, i % 2 ? T1 : T0))),
  // MULLET: corto adelante, melena atrás.
  merge(...helmet(0.06, 0.17), bx(0.2, 0.04, 0.03, 0, 0.272, 0.137, T1), tubo([[0.1, 0.27, 0.09, 0, -0.13], [-0.02, 0.3, 0.1, 0, -0.155], [-0.14, 0.2, 0.05, 0, -0.17]], { cel: [T0, T1] })),
  // TAZA: un casco parejo hasta las cejas.
  merge(tubo([[0.375, 0.16, 0.16], [0.345, 0.27, 0.27], [0.27, 0.32, 0.32], [0.232, 0.325, 0.325]], { cel: [T0, T0, T1] }), tubo([[0.24, 0.32, 0.17, 0, -0.075], [0.13, 0.3, 0.15, 0, -0.08]], { cel: T1 })),
  // TRENZAS: dos, largas, hacia adelante, con moño.
  merge(...helmet(), ...[1, -1].flatMap((l) => [0, 1, 2, 3].map((k) => bx(0.062 - k * 0.006, 0.075, 0.062, l * (0.165 + k * 0.006), 0.13 - k * 0.075, 0.03 + k * 0.022, k % 2 ? T1 : T0))), ...pair(0.09, 0.035, 0.05, 0.185, -0.155, 0.11, R)),
  // PARADO: para arriba, como un fuego.
  merge(...helmet(), ...([[0, 0.05, 0.22, 0], [-0.075, 0.02, 0.2, 0.3], [0.075, 0.02, 0.2, -0.3], [-0.04, -0.07, 0.24, 0.15], [0.05, -0.07, 0.22, -0.2], [0, 0.1, 0.16, 0]] as const).map(([x, z, a, rz], i) => turned(new THREE.ConeGeometry(0.075, a, 5), z * 1.6, 0, rz, x * 1.25, 0.33 + a / 2, z, i % 2 ? T1 : T0))),
  // (interno) costados de RULOS y AFRO con gorro puesto
  merge(...curlsSides()),
];
export const CORTO = 0, CRESTA = 2, RULOS = 3, RODETES = 7, AFRO = 9, PUAS = 11, MULLET = 12, TAZA = 13, TRENZAS = 14, PARADO = 15, COSTADOS = 16;
/** Accesorios que tapan la parte de arriba de la cabeza. */
export const HATS = new Set([1, 2, 7, 13, 14, 16, 17, 19, 21, 22]);
/** Los que van en lugar de la cabeza: no se ven ni pelo, ni anteojos, ni boca. */
export const CABEZONES = new Set([6, 18, 20]);
/** El pasamontañas tapa todo el pelo. */
const PASAMONTANAS = 21;

/** Qué malla de pelo le toca (o -1 si no se ve): el gorro y la caja tapan lo de arriba. */
export function hairIndex(l: Look): number {
  if (CABEZONES.has(l.accesorio) || l.accesorio === PASAMONTANAS) return -1;
  if (!HATS.has(l.accesorio)) return l.pelo;
  if (l.pelo === CRESTA) return -1;
  if (l.pelo === RULOS || l.pelo === AFRO) return COSTADOS;
  if (l.pelo === RODETES || l.pelo === PUAS || l.pelo === PARADO || l.pelo === TAZA) return CORTO;
  return l.pelo;
}

/** Oreja en punta, hacia afuera y hacia arriba. */
export const elfEar = (side: 1 | -1) => turned(new THREE.ConeGeometry(0.04, 0.22, 4), 0, 0, -side * 1.05, side * 0.2, 0.21, -0.02);
export const horn = (side: 1 | -1) => [taper(0.03, 0.05, 0.09, side * 0.09, 0.34, 0), turned(new THREE.ConeGeometry(0.032, 0.13, 4), 0, 0, -side * 0.55, side * 0.118, 0.43, 0, T1)];
/** Una malla por opción de LOOK.accesorio. */
export const ACC_GEOS: (THREE.BufferGeometry | null)[] = [
  null,
  // GORRA: de camionero, con el frente blanco.
  merge(bx(0.3, 0.08, 0.3, 0, 0.31, 0), bx(0.26, 0.05, 0.27, 0, 0.375, -0.005), bx(0.2, 0.09, 0.02, 0, 0.335, 0.152, W), bx(0.26, 0.025, 0.17, 0, 0.285, 0.225, T1), bx(0.04, 0.02, 0.04, 0, 0.41, 0, T2)),
  // PILUSO: copa en dos escalones, cinta y ala caída.
  merge(bx(0.29, 0.07, 0.29, 0, 0.325, 0), bx(0.25, 0.05, 0.25, 0, 0.385, 0), bx(0.3, 0.025, 0.3, 0, 0.3, 0, T2), taper(0.21, 0.33, 0.06, 0, 0.26, 0, T1)),
  // LENTES (viejos: ahora van en ANTEOJOS)
  bx(0.28, 0.06, 0.04, 0, 0.2, 0.125),
  // CUERNOS: con la punta torcida hacia afuera.
  merge(...horn(1), ...horn(-1)),
  // AUREOLA
  tint(at(new THREE.TorusGeometry(0.12, 0.022, 4, 8).rotateX(Math.PI / 2), 0, 0.5, 0), T0),
  // CAJA EN LA CABEZA
  at(faceBox(0.38, 0.36, 0.38), 0, 0.17, 0),
  // GORRO DE LANA: doblez, raya y pompón blanco.
  merge(bx(0.315, 0.06, 0.315, 0, 0.275, 0, T1), bx(0.3, 0.05, 0.3, 0, 0.33, 0), bx(0.3, 0.04, 0.3, 0, 0.375, 0, T2), bx(0.26, 0.05, 0.26, 0, 0.42, 0), bx(0.1, 0.09, 0.1, 0, 0.49, 0, W)),
  // ANTENITAS: vincha negra, resortes y bolitas.
  merge(bx(0.275, 0.025, 0.05, 0, 0.35, 0, K), ...pair(0.02, 0.07, 0.02, 0.07, 0.39, 0, G), ...pair(0.02, 0.07, 0.02, 0.085, 0.45, 0, G), ...pair(0.075, 0.075, 0.075, 0.085, 0.52, 0)),
  // OREJITAS: de gato, rosas por dentro.
  merge(cone(0.065, 0.13, 0.085, 0.4, 0), cone(0.065, 0.13, -0.085, 0.4, 0), ...pair(0.04, 0.05, 0.02, 0.085, 0.385, 0.04, P)),
  // AURICULARES
  merge(bx(0.33, 0.03, 0.05, 0, 0.36, 0, K), ...pair(0.03, 0.2, 0.05, 0.165, 0.27, 0, K), ...pair(0.05, 0.14, 0.14, 0.175, 0.17, 0), ...pair(0.02, 0.1, 0.1, 0.205, 0.17, 0, T2)),
  // CORONA: con puntas y piedras.
  merge(
    bx(0.25, 0.05, 0.25, 0, 0.33, 0),
    ...[1, -1].flatMap((sx) => [1, -1].map((sz) => cone(0.035, 0.09, sx * 0.1, 0.4, sz * 0.1))),
    cone(0.04, 0.12, 0, 0.415, 0.105),
    bx(0.04, 0.04, 0.02, 0, 0.33, 0.13, R),
    ...pair(0.02, 0.04, 0.04, 0.13, 0.33, 0, C),
  ),
  // VINCHA: con una raya blanca.
  merge(bx(0.3, 0.05, 0.3, 0, 0.245, 0), bx(0.305, 0.016, 0.305, 0, 0.245, 0, W)),
  // CONO: de tránsito, con la banda blanca.
  merge(bx(0.38, 0.03, 0.38, 0, 0.3, 0, T1), taper(0.115, 0.16, 0.12, 0, 0.375, 0), taper(0.075, 0.115, 0.1, 0, 0.485, 0, W), taper(0.02, 0.075, 0.14, 0, 0.605, 0)),
  // CASCO: de obra.
  merge(bx(0.3, 0.08, 0.3, 0, 0.325, 0), bx(0.26, 0.05, 0.26, 0, 0.39, 0), bx(0.06, 0.03, 0.3, 0, 0.425, 0, T1), bx(0.34, 0.025, 0.4, 0, 0.285, 0.03, T1), bx(0.08, 0.05, 0.02, 0, 0.34, 0.152, W)),
  // OREJAS DE ELFA (del color de la piel)
  merge(elfEar(1), elfEar(-1)),
  // VAQUERO: el ala levantada a los costados.
  merge(tubo([[0.47, 0.13, 0.2], [0.45, 0.2, 0.26], [0.3, 0.3, 0.31]]), tubo([[0.335, 0.305, 0.315], [0.3, 0.312, 0.32]], { cel: K }), bx(0.3, 0.022, 0.52, 0, 0.29, 0, T1), ...[1, -1].flatMap((l) => [turned(new THREE.BoxGeometry(0.14, 0.022, 0.46), 0, 0, l * 0.55, l * 0.2, 0.322, 0), turned(new THREE.BoxGeometry(0.07, 0.022, 0.36), 0, 0, l * 1.1, l * 0.27, 0.385, 0, T1)])),
  // HONGO: rojo con lunares (o del color que sea).
  merge(tubo([[0.56, 0.14, 0.14], [0.52, 0.36, 0.36], [0.42, 0.56, 0.56], [0.32, 0.6, 0.6], [0.285, 0.5, 0.5]], { tapas: [T0, W] }), bx(0.12, 0.09, 0.03, 0.02, 0.42, 0.275, W), bx(0.09, 0.08, 0.03, -0.17, 0.35, 0.285, W), bx(0.09, 0.08, 0.03, 0.18, 0.345, 0.285, W), ...pair(0.03, 0.1, 0.13, 0.275, 0.42, 0, W), bx(0.13, 0.09, 0.03, 0.03, 0.42, -0.275, W), bx(0.13, 0.02, 0.12, -0.02, 0.56, 0.02, W)),
  // BOLA DE ESPEJOS: en lugar de la cabeza (los espejitos salen de una textura).
  new THREE.SphereGeometry(0.24, 12, 9).toNonIndexed().translate(0, 0.2, 0),
  // PATITO: de goma, sentado en la cabeza.
  merge(tubo([[0.45, 0.2, 0.26, 0, -0.01], [0.38, 0.27, 0.34, 0, -0.01], [0.32, 0.2, 0.26]]), tubo([[0.6, 0.1, 0.1, 0, 0.07], [0.56, 0.17, 0.17, 0, 0.07], [0.47, 0.17, 0.17, 0, 0.07], [0.43, 0.1, 0.1, 0, 0.07]]), bx(0.1, 0.03, 0.08, 0, 0.5, 0.18, N), ...pair(0.025, 0.035, 0.02, 0.05, 0.54, 0.152, K), turned(new THREE.ConeGeometry(0.06, 0.13, 4), -0.9, 0, 0, 0, 0.45, -0.18, T1), ...pair(0.03, 0.07, 0.17, 0.14, 0.4, -0.02, T1)),
  // TELE: en lugar de la cabeza (la pantalla sale de una textura).
  at(faceBox(0.46, 0.38, 0.36), 0, 0.2, 0),
  // PASAMONTAÑAS: tejido, con los agujeros de los ojos y la boca, y dos orejitas.
  merge(tubo([[0.36, 0.17, 0.17], [0.335, 0.26, 0.26], [0.225, 0.292, 0.3], ]), tubo([[0.14, 0.292, 0.3], [0.11, 0.285, 0.295], [0.02, 0.23, 0.26]], { cel: [T1, T0] }), tubo([[0.225, 0.292, 0.14, 0, -0.08], [0.14, 0.292, 0.14, 0, -0.08]]), bx(0.05, 0.09, 0.03, 0, 0.18, 0.145), bx(0.1, 0.035, 0.012, 0, 0.078, 0.148, K), ...pair(0.09, 0.09, 0.05, 0.1, 0.37, 0, T1)),
  // GALERA
  merge(tubo([[0.62, 0.32, 0.32], [0.36, 0.27, 0.27], [0.29, 0.28, 0.28]]), tubo([[0.37, 0.285, 0.285], [0.31, 0.295, 0.295]], { cel: R }), tubo([[0.31, 0.44, 0.44], [0.285, 0.44, 0.44]], { cel: T1 })),
];
export const BOLA = 18, TELE = 20;
/** Accesorios con color propio; el resto toma el COLOR DE LOS ACCESORIOS del personaje. */
export const ACC_COLOR: Record<number, string> = { 3: '#0f1217', 5: '#ffe600', 6: '#b08a5a', 11: '#ffe600', 13: '#ff7a3c', 14: '#ffe600', 16: '#8a5a34', 19: '#ffe600', 20: '#ffffff', 18: '#ffffff' };
/** Cuánto sobresale de la cabeza (para colgar el nombre arriba). */
export const ACC_TOP: Record<number, number> = { 5: 0.26, 8: 0.3, 13: 0.42, 15: 0.04, 16: 0.24, 17: 0.32, 18: 0.2, 19: 0.36, 20: 0.16, 21: 0.18, 22: 0.38 };

export const EYE_Y = 0.18, MOUTH_Y = 0.08;
/** Una malla por opción de LOOK.anteojos. */
export const GLASSES_GEOS: (THREE.BufferGeometry | null)[] = [
  null,
  // OSCUROS: dos vidrios, puente, patillas y un brillito.
  merge(...pair(0.11, 0.07, 0.03, 0.068, EYE_Y, 0.137), bx(0.04, 0.02, 0.03, 0, EYE_Y + 0.015, 0.137), ...pair(0.015, 0.02, 0.15, 0.138, EYE_Y + 0.015, 0.06), ...pair(0.03, 0.015, 0.01, 0.085, EYE_Y + 0.015, 0.15, W)),
  // RAVE: envolventes, con marco negro.
  merge(bx(0.29, 0.055, 0.035, 0, EYE_Y, 0.137), bx(0.29, 0.015, 0.04, 0, EYE_Y + 0.035, 0.137, K), ...pair(0.02, 0.035, 0.16, 0.142, EYE_Y + 0.01, 0.055, K), bx(0.06, 0.012, 0.01, -0.07, EYE_Y + 0.012, 0.156, W)),
  // 3D
  at(faceBox(0.29, 0.08, 0.03), 0, EYE_Y, 0.14),
  // CORAZONES (recortados de una textura)
  at(faceBox(0.32, 0.12, 0.012), 0, EYE_Y, 0.162),
  // ANTIPARRAS: marco de color, vidrio celeste y correa negra.
  merge(...pair(0.115, 0.1, 0.06, 0.068, EYE_Y, 0.145), ...pair(0.08, 0.065, 0.02, 0.068, EYE_Y, 0.18, C), bx(0.28, 0.04, 0.28, 0, EYE_Y, 0, K)),
  // FINITOS: una rayita negra, como los de las películas.
  merge(...pair(0.115, 0.034, 0.025, 0.066, EYE_Y, 0.14, K), bx(0.3, 0.012, 0.03, 0, EYE_Y + 0.018, 0.138), ...pair(0.014, 0.014, 0.16, 0.145, EYE_Y + 0.018, 0.06)),
  // REDONDOS
  merge(...[1, -1].flatMap((l) => [turned(new THREE.CylinderGeometry(0.06, 0.06, 0.02, 8), Math.PI / 2, 0, 0, l * 0.068, EYE_Y, 0.14, K), turned(new THREE.CylinderGeometry(0.046, 0.046, 0.026, 8), Math.PI / 2, 0, 0, l * 0.068, EYE_Y, 0.141)]), bx(0.03, 0.014, 0.02, 0, EYE_Y + 0.02, 0.14, K), ...pair(0.012, 0.014, 0.15, 0.14, EYE_Y + 0.015, 0.06, K)),
  // VISOR: una pantalla de lado a lado con barritas de colores.
  merge(tubo([[EYE_Y + 0.055, 0.3, 0.3, 0, 0.015], [EYE_Y - 0.05, 0.3, 0.3, 0, 0.015]], { cel: K }), ...[-4, -3, -2, -1, 0, 1, 2, 3, 4].map((k) => bx(0.016, 0.02 + 0.045 * Math.abs(Math.sin(k * 1.7 + 1)), 0.01, k * 0.022, EYE_Y, 0.167))),
  // PIXELADOS
  merge(bx(0.3, 0.025, 0.02, 0, EYE_Y + 0.035, 0.15, K), ...pair(0.11, 0.025, 0.02, 0.07, EYE_Y + 0.01, 0.15, K), ...pair(0.075, 0.025, 0.02, 0.07, EYE_Y - 0.015, 0.15, K), ...pair(0.022, 0.022, 0.012, 0.045, EYE_Y + 0.012, 0.158, W), ...pair(0.022, 0.022, 0.012, 0.067, EYE_Y - 0.01, 0.158, W), ...pair(0.014, 0.025, 0.16, 0.145, EYE_Y + 0.035, 0.07, K)),
];
export const GLASSES_COLOR: Record<number, string> = { 1: '#0f1217', 3: '#ffffff' };

/** Una malla por opción de LOOK.boca. */
export const MOUTH_GEOS: (THREE.BufferGeometry | null)[] = [
  null,
  // CHUPETE: con la manija blanca.
  merge(bx(0.12, 0.07, 0.02, 0, MOUTH_Y, 0.142), bx(0.05, 0.05, 0.03, 0, MOUTH_Y, 0.165, W), ...pair(0.012, 0.05, 0.012, 0.03, MOUTH_Y, 0.19, W), bx(0.07, 0.012, 0.012, 0, MOUTH_Y - 0.025, 0.19, W)),
  // SILBATO
  merge(bx(0.05, 0.04, 0.07, 0, MOUTH_Y, 0.165), bx(0.065, 0.065, 0.05, 0, MOUTH_Y + 0.005, 0.215), bx(0.025, 0.02, 0.025, 0, MOUTH_Y + 0.04, 0.215, K)),
  // BARBIJO: con pliegues y elásticos.
  merge(bx(0.275, 0.12, 0.04, 0, MOUTH_Y + 0.01, 0.145), bx(0.28, 0.012, 0.045, 0, MOUTH_Y + 0.035, 0.145, T1), bx(0.28, 0.012, 0.045, 0, MOUTH_Y - 0.01, 0.145, T1), ...pair(0.012, 0.02, 0.16, 0.14, MOUTH_Y + 0.04, 0.05, W)),
  // CHUPETIN: palito blanco y caramelo con el centro blanco.
  merge(bx(0.016, 0.016, 0.1, 0.03, MOUTH_Y, 0.17, W), bx(0.09, 0.09, 0.03, 0.03, MOUTH_Y, 0.235), bx(0.05, 0.05, 0.036, 0.03, MOUTH_Y, 0.235, W)),
];

// --- Torso --------------------------------------------------------------------------------
// Relativo al piso, con el personaje parado. El torso arranca en la cadera y entra en una caja
// de 0.40 × 0.54 × 0.22 (la ropa, que son cajas, se arma alrededor de esa medida): cintura un
// poco más angosta, esquinas chanfleadas y hombros caídos. El frente es plano: ahí va la estampa.
// Estas mallas usan su misma matriz (se ensanchan con el cuerpo).

export const STRAP = 0.62;
export const strap = (z: number) => turned(new THREE.BoxGeometry(0.035, 0.66, 0.02), 0, 0, STRAP, 0, HIP_Y + 0.29, z, T2);
/** Ala de hada: dos lóbulos y una punta. */
export const fairyWing = (side: 1 | -1) => {
  const lobulo = (r: number, l: number, giro: number, x: number, y: number, cel: Cel, z = 0) =>
    tint(new THREE.CylinderGeometry(r, r, 0.014, 7).rotateX(Math.PI / 2).scale(1, l, 1).rotateZ(-side * giro).translate(side * x, y, z), cel);
  return [
    lobulo(0.17, 1.75, 0.95, 0.27, 0.2, T1), lobulo(0.12, 1.75, 0.95, 0.28, 0.21, T0, -0.006), lobulo(0.12, 1.75, 0.95, 0.28, 0.21, T0, 0.006),
    lobulo(0.12, 1.6, 2.2, 0.19, -0.13, T1), lobulo(0.08, 1.6, 2.2, 0.2, -0.14, W, -0.006), lobulo(0.08, 1.6, 2.2, 0.2, -0.14, W, 0.006),
  ].map((g) => at(g.rotateY(side * 0.5), side * 0.03, HIP_Y + 0.36, -0.13));
};
/** Ala de ángel: un hueso arriba y plumas de distinto largo colgando, en dos capas. */
export const FEATHERS = [0.3, 0.44, 0.54, 0.46, 0.34, 0.2];
export const angelWing = (side: 1 | -1) =>
  [
    tint(new THREE.BoxGeometry(0.62, 0.1, 0.04).translate(side * 0.31, 0.3, 0), T0),
    ...FEATHERS.map((len, k) => tint(new THREE.BoxGeometry(0.1, len, 0.025).translate(side * (0.06 + k * 0.1), 0.26 - len / 2, 0), k % 2 ? T1 : T0)),
    ...FEATHERS.slice(0, 5).map((len, k) => tint(new THREE.BoxGeometry(0.1, len * 0.5, 0.03).translate(side * (0.11 + k * 0.1), 0.26 - len * 0.25, 0.012), T2)),
  ].map((g) => at(g.rotateZ(side * 0.3).rotateY(side * 0.45), side * 0.04, HIP_Y + 0.3, -0.13));
/** Una malla por opción de LOOK.encima. */
export const OVER_GEOS: (THREE.BufferGeometry | null)[] = [
  null,
  // CADENA: con medallón.
  merge(...pair(0.03, 0.16, 0.02, 0.09, HIP_Y + 0.46, 0.118), bx(0.21, 0.03, 0.02, 0, HIP_Y + 0.37, 0.118, T1), bx(0.09, 0.09, 0.03, 0, HIP_Y + 0.3, 0.125), bx(0.04, 0.04, 0.035, 0, HIP_Y + 0.3, 0.127, R)),
  // RIÑONERA cruzada: correa oscura, cierre y hebilla.
  merge(
    strap(0.12),
    strap(-0.12),
    turned(new THREE.BoxGeometry(0.22, 0.11, 0.07), 0, 0, STRAP - Math.PI / 2, 0, HIP_Y + 0.29, 0.155),
    turned(new THREE.BoxGeometry(0.19, 0.014, 0.075), 0, 0, STRAP - Math.PI / 2, 0, HIP_Y + 0.29, 0.156, K),
    turned(new THREE.BoxGeometry(0.04, 0.05, 0.03), 0, 0, STRAP, -0.13, HIP_Y + 0.47, 0.125, G),
  ),
  // MOCHILA: con bolsillo, cierre y correas oscuras.
  merge(
    bx(0.3, 0.36, 0.13, 0, HIP_Y + 0.31, -0.18),
    bx(0.22, 0.14, 0.04, 0, HIP_Y + 0.22, -0.26, T1),
    bx(0.305, 0.02, 0.135, 0, HIP_Y + 0.42, -0.18, K),
    ...pair(0.05, 0.36, 0.02, 0.13, HIP_Y + 0.37, 0.118, T2),
    ...pair(0.05, 0.02, 0.24, 0.13, NECK_Y + 0.008, 0, T2),
  ),
  // ALAS (de hada)
  merge(...fairyWing(1), ...fairyWing(-1)),
  // CAPA: con cuello levantado, ruedo más oscuro y broche.
  merge(bx(0.44, 0.8, 0.02, 0, HIP_Y + 0.14, -0.135), bx(0.46, 0.06, 0.025, 0, HIP_Y - 0.23, -0.137, T1), bx(0.44, 0.04, 0.26, 0, NECK_Y - 0.02, 0), bx(0.3, 0.1, 0.03, 0, NECK_Y + 0.04, -0.13, T1), bx(0.05, 0.05, 0.02, 0, NECK_Y - 0.03, 0.135, Y)),
  // ALAS DE ANGEL (del color de LOOK.alas)
  merge(...angelWing(1), ...angelWing(-1)),
  // BUFANDA: dos vueltas y una punta colgando.
  merge(tubo([[NECK_Y + 0.075, 0.29, 0.29], [NECK_Y + 0.045, 0.34, 0.34], [NECK_Y + 0.01, 0.31, 0.31]]), tubo([[NECK_Y + 0.02, 0.33, 0.33], [NECK_Y - 0.02, 0.37, 0.34], [NECK_Y - 0.055, 0.32, 0.3]], { cel: T1 }), bx(0.1, 0.34, 0.035, 0.09, HIP_Y + 0.34, 0.155), bx(0.102, 0.035, 0.037, 0.09, HIP_Y + 0.24, 0.155, W), bx(0.102, 0.035, 0.037, 0.09, HIP_Y + 0.31, 0.155, W), bx(0.09, 0.04, 0.03, 0.09, HIP_Y + 0.155, 0.155, T2)),
  // FLORES: el collar de la playa.
  merge(...Array.from({ length: 12 }, (_, k) => {
    const a = (k / 12) * Math.PI * 2, f = 0.5 + 0.5 * Math.cos(a);
    return bx(0.085, 0.075, 0.085, Math.sin(a) * 0.17, NECK_Y + 0.01 - f * 0.15, Math.cos(a) * 0.125 + f * 0.02, [T0, Y, P, W][k % 4]);
  })),
  // PARLANTE: una caja en la espalda, con sus dos conos.
  merge(bx(0.38, 0.5, 0.2, 0, HIP_Y + 0.32, -0.22, K), bx(0.34, 0.46, 0.02, 0, HIP_Y + 0.32, -0.32, T1), turned(new THREE.CylinderGeometry(0.12, 0.12, 0.03, 8), Math.PI / 2, 0, 0, 0, HIP_Y + 0.23, -0.335, K), turned(new THREE.CylinderGeometry(0.05, 0.05, 0.05, 8), Math.PI / 2, 0, 0, 0, HIP_Y + 0.23, -0.34, G), turned(new THREE.CylinderGeometry(0.06, 0.06, 0.03, 8), Math.PI / 2, 0, 0, 0, HIP_Y + 0.44, -0.335, K), bx(0.2, 0.03, 0.05, 0, HIP_Y + 0.6, -0.22, G), ...pair(0.05, 0.4, 0.02, 0.13, HIP_Y + 0.35, 0.125, K), ...pair(0.05, 0.02, 0.24, 0.13, NECK_Y + 0.01, 0, K)),
  // FLOTADOR: de patito, en la cintura.
  merge(...Array.from({ length: 10 }, (_, k) => {
    const a = ((k + 0.5) / 10) * Math.PI * 2;
    return turned(new THREE.CylinderGeometry(0.115, 0.115, 0.265, 7), 0, 0, Math.PI / 2, 0, 0, 0, k % 2 ? T0 : W).rotateY(a).translate(Math.sin(a) * 0.35, HIP_Y + 0.1, Math.cos(a) * 0.3);
  }), tubo([[HIP_Y + 0.4, 0.09, 0.09, 0, 0.41], [HIP_Y + 0.37, 0.16, 0.16, 0, 0.41], [HIP_Y + 0.28, 0.16, 0.16, 0, 0.41], [HIP_Y + 0.12, 0.1, 0.1, 0, 0.38]]), bx(0.08, 0.03, 0.07, 0, HIP_Y + 0.31, 0.51, N), ...pair(0.022, 0.03, 0.02, 0.045, HIP_Y + 0.35, 0.487, K)),
  // COLA: de zorro, con la punta blanca.
  merge(tubo([[0.1, 0.09, 0.09], [0.0, 0.15, 0.15], [-0.2, 0.19, 0.19], [-0.34, 0.15, 0.15]], { cel: [T1, T0, T0] }), tubo([[-0.34, 0.15, 0.15], [-0.48, 0.03, 0.03]], { cel: W })).rotateX(0.75).translate(0, HIP_Y - 0.02, -0.17),
];
export const OVER_COLOR: Record<number, string> = { 1: '#ffe600' };
export const ALAS_ANGEL = 6;

// --- Manos y pies -------------------------------------------------------------------------
// Relativo al codo o a la rodilla: la parte de abajo cuelga hacia -y, con la mano o el pie en la punta.
export const HAND_Y = -FORE - 0.045;
/** Una malla por opción de LOOK.mano. */
export const HAND_GEOS: (THREE.BufferGeometry | null)[] = [
  null,
  // PALITOS DE LUZ
  bx(0.03, 0.03, 0.36, 0, HAND_Y, 0.1),
  // ABANICO: cinco varillas abiertas.
  merge(...[-2, -1, 0, 1, 2].map((k) => tint(at(new THREE.BoxGeometry(0.075, 0.3, 0.015).translate(0, -0.15, 0).rotateZ(k * 0.3), 0, HAND_Y - 0.02, k * 0.004), k % 2 ? T1 : T0))),
  // AGUA: botellita con etiqueta y tapa azul.
  merge(bx(0.075, 0.2, 0.075, 0, HAND_Y + 0.02, 0.085), bx(0.08, 0.06, 0.08, 0, HAND_Y + 0.02, 0.085, W), bx(0.04, 0.04, 0.04, 0, HAND_Y + 0.14, 0.085, B)),
  // PULSERAS: de colores, una arriba de la otra.
  merge(bx(0.11, 0.025, 0.11, 0, -FORE + 0.02, 0), bx(0.11, 0.025, 0.11, 0, -FORE + 0.05, 0, Y), bx(0.11, 0.025, 0.11, 0, -FORE + 0.08, 0, C), bx(0.11, 0.025, 0.11, 0, -FORE + 0.11, 0, P)),
  // GUANTES (es solo el color de la mano)
  null,
  // VINILO
  merge(turned(new THREE.CylinderGeometry(0.17, 0.17, 0.014, 12), 0, 0, Math.PI / 2, 0.02, HAND_Y - 0.1, 0.03, K), turned(new THREE.CylinderGeometry(0.065, 0.065, 0.02, 8), 0, 0, Math.PI / 2, 0.02, HAND_Y - 0.1, 0.03), turned(new THREE.CylinderGeometry(0.014, 0.014, 0.026, 5), 0, 0, Math.PI / 2, 0.02, HAND_Y - 0.1, 0.03, W)),
  // PISTOLA DE AGUA
  merge(bx(0.045, 0.1, 0.055, 0, HAND_Y - 0.01, 0.02, N), bx(0.055, 0.075, 0.26, 0, HAND_Y + 0.05, 0.12), bx(0.07, 0.09, 0.12, 0, HAND_Y + 0.125, 0.08, C), bx(0.03, 0.03, 0.05, 0, HAND_Y + 0.05, 0.27, N)),
  // MARACAS
  merge(bx(0.025, 0.025, 0.16, 0, HAND_Y, 0.08, W), tubo([[HAND_Y + 0.07, 0.06, 0.07, 0, 0.2], [HAND_Y + 0.04, 0.12, 0.14, 0, 0.2], [HAND_Y - 0.04, 0.12, 0.14, 0, 0.2], [HAND_Y - 0.07, 0.06, 0.07, 0, 0.2]], { tapas: [T0, T1] }), tubo([[HAND_Y + 0.015, 0.128, 0.148, 0, 0.2], [HAND_Y - 0.015, 0.128, 0.148, 0, 0.2]], { cel: Y })),
];
/**
 * El celu de la gente de la fila: no es una opción del creador (va después de todas las de
 * LOOK.mano). La pantalla queda del lado de la cara cuando el brazo está doblado hacia arriba.
 */
export const CELU = HAND_GEOS.length;
HAND_GEOS.push(merge(bx(0.075, 0.15, 0.016, 0, HAND_Y - 0.035, 0.06, K), bx(0.06, 0.125, 0.006, 0, HAND_Y - 0.035, 0.07, W)));
/** El pucho del que fuma en la fila: blanco, con la brasa en la punta. */
export const PUCHO = HAND_GEOS.length;
/** Cuántos pueden estar fumando o tomando a la vez (los que sobran lo hacen igual, pero sin nada en la mano). */
export const PROPS = 40;
HAND_GEOS.push(merge(bx(0.016, 0.016, 0.075, 0.03, HAND_Y - 0.02, 0.085, W), bx(0.018, 0.018, 0.018, 0.03, HAND_Y - 0.02, 0.13, R)));
/** Lo que va en las dos manos; el resto, solo en la derecha. */
export const BOTH_HANDS = new Set([1, 4, 8]);
export const HAND_COLOR: Record<number, string> = { 3: '#9ad8ff' };

