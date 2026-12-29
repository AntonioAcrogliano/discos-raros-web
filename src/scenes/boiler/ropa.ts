import * as THREE from 'three';
import { LOOK, type Look } from '../../../shared/look';
import { make3DGlassesTexture, makeCanvas, makeFaceTexture, makeHeartGlassesTexture, makePSXMaterial, makePrintTexture, PRINT_AROUND, toPSXTexture } from '../../style-kit';
import {
  ACC_COLOR, ACC_GEOS, AFRO, ALAS_ANGEL, BOLA, BOTH_HANDS, CABEZONES, CELU, type Cel, type Corte, type Estampado, FORE, G, GLASSES_COLOR, GLASSES_GEOS,
  HAIR_GEOS, HAND_COLOR, HAND_GEOS, HAND_Y, HIP_Y, K, MOUTH_GEOS, NECK_Y, OVER_COLOR, OVER_GEOS, P, PLATFORM, PUCHO, R, SHIN, SHOE, T0, T1, T2, T3,
  TELE, THIGH, UPPER, W, Y, bx, hairIndex, headGeo, merge, pair, tint, tubo, turned,
} from './piezas';

/**
 * La ropa de los raros. `vestir` traduce un look a una lista de prendas; cada prenda es una pieza
 * de PIEZAS puesta en una parte del cuerpo (se mueve con ella) y con un color. La pista dibuja una
 * malla instanciada por pieza y estampa, y solo de las que alguien lleva puestas.
 */

// Índices de las opciones que cambian cómo se arma el cuerpo (ver shared/look.ts).
const MUSCULOSA = 1, BUZO = 2, TOP = 3, EN_CUERO = 4, ARNES = 5, CHALECO = 6, VESTIDO = 7, REMERON = 8, INFLABLE = 9, CAMISA = 10, SACO = 11, PELUCHE = 12, PONCHO = 13, PILOTO = 14, RED = 15;
const LARGO = 0, SHORT = 1, POLLERA = 2, ANCHO = 3, TUTU = 4, CARGO = 5, OXFORD = 6, CALZAS = 7, JARDINERO = 8, POLAINAS = 9;
export const PLATAFORMAS = 1;
const BOTAS = 2, DESCALZO = 3, OJOTAS = 4, PATINES = 5, PANTUFLAS = 6, ZAPATONES = 7;
/** De LOOK.dibujo a la estampa de tela (la franja y los rotos no son estampas: van aparte). */
const FRANJA = 1, ROTO = 2;
const TELAS = [0, 0, 0, 15, 7, 16, 19, 13, 18, 20];
const OREJAS_ELFA = 15, GUANTES = 5, CAJA = 6, PULSERAS = 4;
/** La red de las medias y las mangas (no está en el menú de estampas). */
const TEXTURA_RED = 25;

/** Dónde va cada prenda. `mano` es solo la derecha; las de brazos y piernas van de los dos lados. */
export type Donde = 'torso' | 'cabeza' | 'brazo' | 'antebrazo' | 'muslo' | 'canilla' | 'mano';
export interface Prenda {
  pieza: string;
  en: Donde;
  color: string;
  /** Casillero de la lámina con su estampa (0 = lisa) o su cara. */
  estampa: number;
}
export const DOBLE: Record<Donde, boolean> = { torso: false, cabeza: false, brazo: true, antebrazo: true, muslo: true, canilla: true, mano: false };

type Geo = THREE.BufferGeometry;
const H = HIP_Y, A = NECK_Y;
/** Mangas y piernas: dos cortes por cada rollo de una campera inflable. */
const rollos = (y0: number, y1: number, n: number, w: number, d: number, fino = 0.8): Corte[] =>
  Array.from({ length: n }, (_, k) => {
    const a = y0 + ((y1 - y0) * k) / n, l = (y1 - y0) / n;
    return [[a, w * fino, d * fino], [a + l * 0.28, w, d], [a + l * 0.72, w, d]] as Corte[];
  }).flat().concat([[y1, w * fino, d * fino]]);
/** Mechones de peluche alrededor de un aro. */
const mechones = (n: number, y: number, rx: number, rz: number, largo: number, cel: (k: number) => Cel) =>
  Array.from({ length: n }, (_, k) => {
    const a = ((k + 0.5) / n) * Math.PI * 2;
    return tint(new THREE.ConeGeometry(Math.max(rx, rz) * (3.4 / n), largo, 4).rotateX(Math.PI - 0.35).rotateY(a).translate(Math.sin(a) * rx, y, Math.cos(a) * rz), cel(k));
  });
const TORSO_CORTES: Corte[] = [[A, 0.33, 0.19], [A - 0.045, 0.4, 0.22], [H + 0.4, 0.4, 0.22], [H + 0.2, 0.366, 0.21], [H, 0.39, 0.215]];
/** La cintura del pantalón. */
const cadera = (e: Estampado) => tubo([[H + 0.075, 0.392, 0.226], [H, 0.412, 0.244], [H - 0.075, 0.37, 0.225]], { estampa: e });
/** Solapa de saco o de camisa. */
const solapas = (cel: Cel, y = A - 0.11, z = 0.137) => [1, -1].map((l) => turned(new THREE.BoxGeometry(0.055, 0.2, 0.015), 0, 0, l * 0.36, l * 0.085, y, z, cel));
const capucha = () => tubo([[A + 0.075, 0.2, 0.06, 0, -0.17], [A + 0.05, 0.3, 0.15, 0, -0.13], [A - 0.03, 0.32, 0.17, 0, -0.12], [A - 0.12, 0.2, 0.07, 0, -0.13]], { cel: [T1, T1, T0], tapas: [T3, T1] });
const suela = (alto: number, cel: Cel, w = 0.15, d = 0.27, z = 0.045) => bx(w, alto, d, 0, -SHIN - SHOE + alto / 2, z, cel);

/** Todas las piezas. `e`: si la estampa va adelante (1), da la vuelta (2) o no hay (0). */
const PIEZAS: Record<string, (e: Estampado) => Geo> = {
  // --- El cuerpo
  torso: (e) => tubo(TORSO_CORTES, { estampa: e }),
  brazo: () => tubo([[0.03, 0.07, 0.07], [0.005, 0.115, 0.115], [-0.1, 0.118, 0.118], [-UPPER, 0.096, 0.096]]),
  antebrazo: () => tubo([[0.02, 0.09, 0.09], [-0.08, 0.104, 0.104], [-FORE, 0.078, 0.078]]),
  muslo: () => tubo([[0.02, 0.15, 0.17], [-0.12, 0.155, 0.175], [-THIGH, 0.124, 0.14]]),
  canilla: () => tubo([[0.02, 0.12, 0.135], [-0.11, 0.128, 0.15], [-SHIN, 0.096, 0.112]]),
  mano: () => merge(tubo([[HAND_Y + 0.05, 0.075, 0.08], [HAND_Y + 0.01, 0.092, 0.1], [HAND_Y - 0.05, 0.078, 0.088]]), bx(0.035, 0.05, 0.04, 0, HAND_Y + 0.015, 0.065, T1)),
  cadera,
  // --- Arriba
  faldon: (e) => tubo([[H + 0.17, 0.384, 0.222], [H + 0.02, 0.424, 0.258], [H - 0.05, 0.436, 0.268]], { estampa: e === 2 ? 2 : 0 }),
  cuello: () => tubo([[A + 0.018, 0.18, 0.18], [A - 0.012, 0.24, 0.2]], { cel: T1 }),
  escote: () => merge(...pair(0.075, 0.13, 0.226, 0.178, A - 0.058, 0), ...pair(0.05, 0.05, 0.2, 0.14, A - 0.018, 0), bx(0.13, 0.075, 0.03, 0, A - 0.032, 0.099)),
  panza: () => merge(tubo([[H + 0.215, 0.376, 0.224], [H + 0.02, 0.396, 0.226]]), bx(0.022, 0.03, 0.008, 0, H + 0.11, 0.113, T2)),
  mangaCorta: (e) => tubo([[0.045, 0.09, 0.1], [0.01, 0.142, 0.144], [-0.17, 0.158, 0.16], [-0.195, 0.158, 0.16]], { cel: [T0, T0, T1], estampa: e }),
  mangaAncha: (e) => tubo([[0.045, 0.1, 0.11], [0.0, 0.16, 0.165], [-0.28, 0.205, 0.215], [-0.305, 0.205, 0.215]], { cel: [T0, T0, T1], estampa: e }),
  mangaLarga: (e) => tubo([[0.045, 0.09, 0.1], [0.005, 0.146, 0.148], [-0.16, 0.146, 0.148], [-UPPER - 0.015, 0.126, 0.13]], { estampa: e }),
  puno: (e) => merge(tubo([[0.03, 0.12, 0.124], [-0.13, 0.132, 0.136], [-0.2, 0.142, 0.142], [-0.222, 0.108, 0.108]], { estampa: e }), tubo([[-0.215, 0.11, 0.11], [-0.262, 0.1, 0.1]], { cel: T2 })),
  punoRecto: (e) => tubo([[0.03, 0.12, 0.124], [-0.21, 0.124, 0.124], [-0.25, 0.128, 0.128]], { cel: [T0, T1], estampa: e }),
  buzo: () => merge(capucha(), bx(0.24, 0.12, 0.025, 0, H + 0.12, 0.125, T1), tubo([[H + 0.005, 0.43, 0.264], [H - 0.055, 0.4, 0.246]], { cel: T2 }), ...pair(0.012, 0.13, 0.012, 0.045, A - 0.08, 0.116, W)),
  arnes: () => merge(bx(0.42, 0.045, 0.24, 0, H + 0.35, 0), ...pair(0.045, 0.2, 0.24, 0.1, H + 0.445, 0), bx(0.09, 0.09, 0.02, 0, H + 0.35, 0.127, G), bx(0.045, 0.045, 0.022, 0, H + 0.35, 0.128, K), ...pair(0.035, 0.32, 0.02, 0.07, H + 0.17, 0.118, T1), ...pair(0.03, 0.03, 0.03, 0.18, H + 0.35, 0.122, G)),
  chaleco: () => merge(tubo([[A + 0.012, 0.3, 0.2], [A - 0.045, 0.44, 0.262], [H + 0.03, 0.44, 0.27]], { abre: [0.1, 0.12] }), ...[0.12, 0.23].flatMap((y) => [tubo([[H + y + 0.022, 0.448, 0.276], [H + y - 0.022, 0.448, 0.276]], { cel: G, abre: [0.12, 0.12] })]), ...pair(0.036, 0.26, 0.012, 0.135, H + 0.38, 0.134, G)),
  vestido: (e) => merge(tubo([[H + 0.24, 0.38, 0.222], [H + 0.02, 0.42, 0.26], [H - 0.17, 0.56, 0.4], [H - 0.34, 0.66, 0.5]], { estampa: e === 2 ? 2 : 0 }), tubo([[H - 0.32, 0.655, 0.495], [H - 0.375, 0.69, 0.53]], { cel: T2 })),
  remeron: (e) => tubo([[A + 0.01, 0.3, 0.2], [A - 0.06, 0.47, 0.26], [H + 0.2, 0.5, 0.3], [H - 0.17, 0.53, 0.33], [H - 0.2, 0.53, 0.33]], { cel: [T0, T0, T0, T1], estampa: e }),
  inflable: (e) => merge(tubo([[A + 0.01, 0.3, 0.24] as Corte, ...rollos(A - 0.03, H - 0.03, 4, 0.52, 0.38, 0.86)], { estampa: e }), tubo([[A + 0.1, 0.27, 0.27], [A + 0.05, 0.32, 0.31], [A - 0.02, 0.29, 0.27]], { cel: T1, tapas: [T3, null] }), bx(0.018, 0.5, 0.016, 0, H + 0.27, 0.193, K), tubo([[H - 0.02, 0.45, 0.33], [H - 0.06, 0.43, 0.31]], { cel: T2 })),
  mangaInflable: (e) => tubo([[0.07, 0.1, 0.12] as Corte, ...rollos(0.04, -UPPER - 0.01, 2, 0.21, 0.22, 0.8)], { estampa: e }),
  punoInflable: (e) => merge(tubo(rollos(0.03, -0.215, 2, 0.19, 0.195, 0.8), { estampa: e }), tubo([[-0.21, 0.11, 0.11], [-0.25, 0.105, 0.105]], { cel: K })),
  camisa: (e) => merge(tubo([[A + 0.01, 0.3, 0.2], [A - 0.05, 0.43, 0.254], [H + 0.2, 0.43, 0.262], [H - 0.09, 0.47, 0.3]], { estampa: e, abre: [0.08, 0.2] }), ...solapas(T1, A - 0.05, 0.128)),
  saco: (e) => merge(tubo([[A + 0.012, 0.32, 0.21], [A - 0.035, 0.5, 0.27], [H + 0.16, 0.45, 0.27], [H - 0.15, 0.5, 0.33]], { estampa: e, abre: [0.14, 0.05] }), ...solapas(T2, A - 0.13, 0.145), bx(0.1, 0.03, 0.02, 0.13, H + 0.06, 0.142, T2), bx(0.1, 0.03, 0.02, -0.13, H + 0.06, 0.142, T2), bx(0.06, 0.035, 0.016, 0.13, H + 0.36, 0.14, W)),
  corbata: () => merge(bx(0.05, 0.045, 0.03, 0, A - 0.04, 0.115), tubo([[A - 0.055, 0.035, 0.02, 0, 0.122], [H + 0.2, 0.075, 0.02, 0, 0.122], [H + 0.15, 0.02, 0.02, 0, 0.122]])),
  hombreras: (e) => tubo([[0.075, 0.13, 0.13], [0.035, 0.19, 0.175], [-0.12, 0.158, 0.158], [-UPPER - 0.015, 0.136, 0.138]], { estampa: e }),
  peluche: (e) => merge(tubo([[A + 0.02, 0.3, 0.24], [A - 0.05, 0.5, 0.33], [H + 0.2, 0.5, 0.35], [H - 0.2, 0.58, 0.42]], { estampa: e, abre: [0.05, 0.1] }), ...mechones(12, A + 0.015, 0.17, 0.14, 0.13, (k) => (k % 2 ? T0 : T1)), ...mechones(14, H - 0.2, 0.28, 0.2, 0.13, (k) => (k % 2 ? T1 : T2)), ...mechones(12, H + 0.14, 0.255, 0.175, 0.1, (k) => (k % 2 ? T0 : T1))),
  mangaPeluche: (e) => merge(tubo([[0.07, 0.12, 0.13], [0.02, 0.2, 0.2], [-UPPER, 0.19, 0.19]], { estampa: e }), ...mechones(8, -UPPER + 0.06, 0.09, 0.09, 0.1, (k) => (k % 2 ? T0 : T1))),
  punoPeluche: (e) => merge(tubo([[0.03, 0.17, 0.17], [-0.2, 0.19, 0.19]], { estampa: e }), ...mechones(8, -0.2, 0.088, 0.088, 0.1, (k) => (k % 2 ? T1 : T2))),
  poncho: (e) => merge(
    tubo([[A + 0.03, 0.24, 0.22], [A - 0.03, 0.42, 0.28], [A - 0.13, 0.62, 0.38]], { estampa: e }),
    tubo([[A - 0.13, 0.62, 0.38], [A - 0.18, 0.67, 0.42]], { cel: Y }),
    tubo([[A - 0.18, 0.67, 0.42], [H + 0.27, 0.72, 0.47]], { cel: T2 }),
    tubo([[H + 0.27, 0.72, 0.47], [H + 0.08, 0.78, 0.54]], { estampa: e }),
    tubo([[H + 0.08, 0.78, 0.54], [H + 0.03, 0.8, 0.56]], { cel: Y }),
    tubo([[H + 0.03, 0.8, 0.56], [H - 0.02, 0.81, 0.57]], { cel: T2 }),
    ...Array.from({ length: 22 }, (_, k) => { const a = (k / 22) * Math.PI * 2; return bx(0.022, 0.07, 0.022, Math.sin(a) * 0.385, H - 0.05, Math.cos(a) * 0.27, W); }),
  ),
  piloto: (e) => merge(tubo([[A + 0.01, 0.32, 0.23], [A - 0.05, 0.47, 0.28], [H + 0.2, 0.47, 0.3], [H - 0.31, 0.62, 0.45], [H - 0.34, 0.62, 0.45]], { cel: [T0, T0, T0, T2], estampa: e }), capucha(), bx(0.05, 0.62, 0.016, 0, H + 0.2, 0.152, T1), ...[0.42, 0.27, 0.12].map((y) => bx(0.05, 0.035, 0.03, 0, H + y, 0.158, K)), ...pair(0.12, 0.03, 0.03, 0.15, H + 0.02, 0.17, T2)),
  mangaRed: (e) => tubo([[0.035, 0.08, 0.08], [0.005, 0.121, 0.121], [-0.1, 0.123, 0.123], [-UPPER - 0.005, 0.101, 0.101]], { estampa: e }),
  punoRed: (e) => tubo([[0.02, 0.096, 0.096], [-0.08, 0.11, 0.11], [-FORE, 0.084, 0.084]], { estampa: e }),
  pechera: (e) => merge(tubo([[H + 0.36, 0.25, 0.03, 0, 0.112], [H + 0.03, 0.33, 0.034, 0, 0.114]], { estampa: e }), bx(0.12, 0.09, 0.012, 0, H + 0.26, 0.134, T1), ...pair(0.045, 0.2, 0.02, 0.105, H + 0.45, 0.115, T1), ...pair(0.045, 0.02, 0.23, 0.105, A + 0.004, 0, T1), ...pair(0.045, 0.52, 0.02, 0.105, H + 0.28, -0.118, T1), ...pair(0.036, 0.036, 0.014, 0.105, H + 0.36, 0.131, Y)),
  // --- Abajo
  pierna: (e) => tubo([[0.045, 0.14, 0.17], [0, 0.178, 0.198], [-0.2, 0.17, 0.19], [-THIGH - 0.015, 0.146, 0.164]], { estampa: e }),
  botamanga: (e) => tubo([[0.025, 0.14, 0.158], [-0.12, 0.148, 0.168], [-0.29, 0.14, 0.158], [-0.325, 0.146, 0.164]], { cel: [T0, T0, T2], estampa: e }),
  short: (e) => tubo([[0.045, 0.14, 0.17], [0, 0.182, 0.202], [-0.29, 0.196, 0.22], [-0.325, 0.198, 0.222]], { cel: [T0, T0, T2], estampa: e }),
  ancho: (e) => tubo([[0.045, 0.14, 0.18], [0, 0.186, 0.214], [-THIGH - 0.02, 0.215, 0.25]], { estampa: e }),
  bajoAncho: (e) => tubo([[0.03, 0.208, 0.242], [-0.3, 0.25, 0.3, 0, 0.01], [-0.375, 0.258, 0.32, 0, 0.02]], { cel: [T0, T1], estampa: e }),
  bajoOxford: (e) => tubo([[0.025, 0.138, 0.156], [-0.08, 0.14, 0.16], [-0.24, 0.2, 0.25, 0, 0.01], [-0.375, 0.27, 0.36, 0, 0.03]], { cel: [T0, T0, T1], estampa: e }),
  cargo: () => merge(...[1, -1].flatMap((l) => [bx(0.035, 0.15, 0.13, l * 0.095, -0.24, 0, T1), bx(0.04, 0.035, 0.135, l * 0.096, -0.17, 0, T2), bx(0.012, 0.02, 0.02, l * 0.118, -0.18, 0, G)])),
  cargoBajo: () => merge(tubo([[-0.24, 0.158, 0.18], [-0.265, 0.158, 0.18]], { cel: K }), bx(0.025, 0.12, 0.012, 0.04, -0.3, 0.088, K)),
  calza: (e) => tubo([[0.03, 0.14, 0.16], [0, 0.163, 0.183], [-0.12, 0.163, 0.183], [-THIGH - 0.01, 0.131, 0.147]], { estampa: e }),
  bajoCalza: (e) => tubo([[0.022, 0.126, 0.141], [-0.11, 0.135, 0.157], [-SHIN, 0.103, 0.119]], { estampa: e }),
  polaina: () => merge(tubo([[-0.03, 0.16, 0.18], [-0.09, 0.2, 0.22], [-0.3, 0.25, 0.29, 0, 0.01], [-0.36, 0.26, 0.31, 0, 0.02]], { cel: [T0, T0, T1] }), ...mechones(9, -0.06, 0.09, 0.1, 0.1, (k) => (k % 2 ? T0 : T1)), ...mechones(10, -0.33, 0.125, 0.15, 0.12, (k) => (k % 2 ? T1 : T2)), ...mechones(10, -0.19, 0.11, 0.128, 0.1, (k) => (k % 2 ? T0 : T1))),
  pollera: (e) => merge(tubo([[H + 0.08, 0.392, 0.228], [H + 0.03, 0.42, 0.25]], { cel: T2 }), tubo([[H + 0.03, 0.42, 0.25], [H - 0.09, 0.52, 0.36], [H - 0.21, 0.6, 0.44]], { estampa: e }), ...[-2, -1, 0, 1, 2].flatMap((k) => [bx(0.012, 0.2, 0.012, k * 0.085, H - 0.1, 0.19 - Math.abs(k) * 0.008, T2)].map((g) => g.translate(0, 0.1 - H, 0).rotateX(-0.36).translate(0, H - 0.1, 0.006)))),
  tutu: () => merge(tubo([[H + 0.08, 0.392, 0.228], [H + 0.01, 0.42, 0.26]], { cel: T2 }), ...[[0.0, 0.66, 0.5, T0], [-0.045, 0.8, 0.64, T1], [-0.09, 0.68, 0.52, T0]].map(([y, w, d, c], i) => tubo([[H + (y as number) + 0.03, 0.4, 0.26], [H + (y as number), w as number, d as number], [H + (y as number) - 0.018, w as number, d as number]], { cel: [c as Cel, T2], tapas: [null, i === 2 ? T3 : T1] })), ...[0.3, 1.3, 2.4, 3.6, 4.6, 5.6].map((a) => bx(0.03, 0.012, 0.03, Math.sin(a) * 0.3, H - 0.025, Math.cos(a) * 0.23, W))),
  cinturon: () => merge(tubo([[H + 0.072, 0.4, 0.236], [H + 0.03, 0.412, 0.246]], { cel: K }), bx(0.06, 0.05, 0.02, 0, H + 0.05, 0.126, Y)),
  franja: () => merge(...pair(0.012, THIGH, 0.045, 0.086, -THIGH / 2 + 0.005, 0, W)),
  franjaBaja: () => merge(...pair(0.012, 0.32, 0.04, 0.072, -0.155, 0, W)),
  franjaAncha: () => merge(...[1, -1].map((l) => turned(new THREE.BoxGeometry(0.014, THIGH, 0.05), 0, 0, l * 0.035, l * 0.102, -THIGH / 2, 0, W))),
  franjaAnchaBaja: () => merge(...[1, -1].map((l) => turned(new THREE.BoxGeometry(0.014, 0.38, 0.05), 0, 0, l * 0.065, l * 0.119, -0.18, 0.005, W))),
  roto: () => merge(bx(0.085, 0.05, 0.012, 0.01, -0.34, 0.083), bx(0.06, 0.03, 0.012, -0.02, -0.22, 0.09)),
  rotoBajo: () => merge(bx(0.08, 0.05, 0.012, 0, -0.05, 0.08)),
  // --- Calzado
  zapa: () => merge(tubo([[-SHIN + 0.035, 0.115, 0.13], [-SHIN - 0.01, 0.13, 0.17, 0, 0.015], [-SHIN - 0.045, 0.142, 0.262, 0, 0.05]]), suela(0.028, W, 0.152, 0.275, 0.05), bx(0.12, 0.028, 0.055, 0, -SHIN - 0.034, 0.158, W), ...[0.05, 0.085].map((z) => bx(0.085, 0.012, 0.016, 0, -SHIN - 0.004 - (z - 0.05) * 0.4, z + 0.015, W)), ...pair(0.012, 0.022, 0.09, 0.07, -SHIN - 0.022, 0.03, T2)),
  plataforma: () => merge(tubo([[-SHIN + 0.05, 0.12, 0.135], [-SHIN - 0.02, 0.14, 0.2, 0, 0.02], [-SHIN - 0.06, 0.148, 0.26, 0, 0.045]]), bx(0.16, SHOE + PLATFORM - 0.06, 0.28, 0, -SHIN - 0.06 - (SHOE + PLATFORM - 0.06) / 2, 0.045, K), bx(0.164, 0.02, 0.284, 0, -SHIN - 0.1, 0.045, W), bx(0.125, 0.018, 0.02, 0, -SHIN + 0.01, 0.075, K)),
  bota: () => merge(tubo([[-0.02, 0.165, 0.185], [-0.05, 0.17, 0.19], [-0.2, 0.152, 0.17], [-SHIN - 0.01, 0.142, 0.18, 0, 0.012], [-SHIN - 0.045, 0.15, 0.27, 0, 0.05]], { cel: [T2, T0, T0, T0] }), suela(0.035, K, 0.158, 0.285, 0.05), bx(0.158, 0.02, 0.176, 0, -0.27, 0, T2), bx(0.035, 0.035, 0.016, 0, -0.27, 0.09, Y)),
  pie: () => merge(tubo([[-SHIN + 0.02, 0.095, 0.11], [-SHIN - 0.02, 0.11, 0.17, 0, 0.02], [-SHIN - SHOE, 0.125, 0.22, 0, 0.045]]), ...[-0.04, -0.012, 0.014, 0.038].map((x, i) => bx(0.022, 0.026 - i * 0.002, 0.03, x, -SHIN - SHOE + 0.015, 0.16 - i * 0.008, T1))),
  ojota: () => merge(suela(0.022, T0, 0.145, 0.27, 0.05), ...[1, -1].map((l) => turned(new THREE.BoxGeometry(0.022, 0.016, 0.11), 0.25, l * 0.5, 0, l * 0.03, -SHIN - 0.028, 0.105, T2))),
  patin: () => merge(tubo([[-0.13, 0.15, 0.17], [-0.2, 0.146, 0.165], [-SHIN + 0.01, 0.142, 0.18, 0, 0.012], [-SHIN - 0.03, 0.15, 0.27, 0, 0.05]], { cel: [T2, T0, T0] }), suela(0.018, K, 0.12, 0.27, 0.05).translate(0, 0.036, 0), ...[-0.045, 0.145].flatMap((z) => [1, -1].map((l) => turned(new THREE.CylinderGeometry(0.036, 0.036, 0.04, 7), 0, 0, Math.PI / 2, l * 0.055, -SHIN - SHOE + 0.03, z, Y))), bx(0.05, 0.03, 0.03, 0, -SHIN - 0.045, 0.2, R), ...[0, 1, 2].map((k) => bx(0.09, 0.012, 0.012, 0, -0.22 - k * 0.04, 0.09 + k * 0.004, W))),
  pantufla: () => merge(tubo([[-SHIN + 0.04, 0.15, 0.17], [-SHIN - 0.02, 0.18, 0.28, 0, 0.05], [-SHIN - SHOE, 0.18, 0.31, 0, 0.06]]), ...pair(0.04, 0.12, 0.03, 0.045, -SHIN + 0.055, 0.12), ...pair(0.02, 0.08, 0.01, 0.045, -SHIN + 0.055, 0.137, P), ...pair(0.02, 0.022, 0.012, 0.04, -SHIN - 0.015, 0.195, K), bx(0.026, 0.02, 0.02, 0, -SHIN - 0.035, 0.212, P), bx(0.07, 0.07, 0.06, 0, -SHIN - 0.03, -0.11, W)),
  zapaton: () => merge(tubo([[-SHIN + 0.06, 0.14, 0.15], [-SHIN, 0.165, 0.21, 0, 0.02], [-SHIN - 0.035, 0.19, 0.34, 0, 0.07]], { cel: [T1, T0] }), suela(0.045, W, 0.196, 0.35, 0.072), suela(0.014, R, 0.2, 0.354, 0.072).translate(0, 0.014, 0), bx(0.1, 0.05, 0.03, 0, -SHIN + 0.03, 0.09, W), ...[0, 1].map((k) => bx(0.11, 0.016, 0.02, 0, -SHIN + 0.0 - k * 0.012, 0.125 + k * 0.035, W))),
};
// Las que ya existían, una por opción (o nada).
const lista = (nombre: string, geos: (Geo | null)[]) => geos.forEach((g, i) => g && (PIEZAS[nombre + i] = () => g));
lista('pelo', HAIR_GEOS);
lista('acc', ACC_GEOS);
lista('ant', GLASSES_GEOS);
lista('boca', MOUTH_GEOS);
lista('encima', OVER_GEOS);
lista('mano', HAND_GEOS);
PIEZAS.cara = () => {
  const g = headGeo(), n = g.attributes.position.count;
  return g.setAttribute('tela', new THREE.Float32BufferAttribute(Array.from({ length: n * 4 }, (_, i) => (i % 4 === 3 ? 0.25 : 1)), 4));
};
// Las mismas piezas corridas, para cuando lo de abajo abulta: en la punta del afro, asomando de una prenda larga, arriba del inflable.
[4, 5, 8, 9, 11].forEach((i) => (PIEZAS[`acc${i}afro`] = () => ACC_GEOS[i]!.clone().scale(1.3, 1, 1.3).translate(0, 0.25, 0)));
PIEZAS.tutuBajo = (e) => PIEZAS.tutu(e).clone().translate(0, -0.17, 0);
PIEZAS.tutuLargo = (e) => PIEZAS.tutu(e).clone().translate(0, -0.33, 0);
PIEZAS.encima1gorda = () => OVER_GEOS[1]!.clone().translate(0, 0, 0.09);
const hay = (k: string) => k in PIEZAS;

/** Desde qué casillero de la lámina van las caras (antes, las estampas; el 0 queda vacío). */
const CARAS = 32;
/** Todas las estampas y las caras en una sola textura: así una prenda es una sola malla, lleve la estampa que lleve. */
function lamina() {
  const { canvas, ctx } = makeCanvas(128, 16 * Math.ceil((CARAS + LOOK.cara.length) / 8));
  const va = (t: THREE.Texture, n: number) => ctx.drawImage(t.image as CanvasImageSource, (n % 8) * 16, Math.floor(n / 8) * 16);
  for (let i = 1; i <= TEXTURA_RED; i++) va(makePrintTexture(i - 1), i);
  LOOK.cara.forEach((_, i) => va(makeFaceTexture(i), CARAS + i));
  return toPSXTexture(canvas);
}

/** Pantalla de la TELE y espejitos de la BOLA. */
function pantalla() {
  const { canvas, ctx } = makeCanvas(24, 20);
  ctx.fillStyle = '#6a4a34';
  ctx.fillRect(0, 0, 24, 20);
  ctx.fillStyle = '#1a1c24';
  ctx.fillRect(2, 2, 16, 16);
  ['#f9f2e8', '#ffe600', '#00e5ff', '#7dff6a', '#ff5ad0', '#ff004a', '#2f6bff'].forEach((c, i) => ((ctx.fillStyle = c), ctx.fillRect(3 + i * 2, 3, 2, 14)));
  // Los ojos y la boca, dibujados en las barras.
  ctx.fillStyle = '#1a1c24';
  for (const [x, y, w, h] of [[6, 6, 2, 3], [12, 6, 2, 3], [5, 12, 1, 1], [6, 13, 8, 1], [14, 12, 1, 1]]) ctx.fillRect(x, y, w, h);
  ctx.fillStyle = '#ffe600';
  ctx.fillRect(20, 4, 2, 2);
  ctx.fillStyle = '#f9f2e8';
  ctx.fillRect(20, 8, 2, 2);
  for (let y = 12; y < 18; y += 2) ctx.fillRect(20, y, 2, 1);
  return toPSXTexture(canvas);
}
function espejitos() {
  const { canvas, ctx } = makeCanvas(24, 12);
  const c = ['#d8dcf0', '#8a90b8', '#f9f2e8', '#5a6090', '#b8c0e0', '#ff8ad8', '#9aa0c8', '#00e5ff', '#7078a8', '#ffe600'];
  for (let y = 0; y < 12; y++) for (let x = 0; x < 24; x++) ((ctx.fillStyle = c[(x * 7 + y * 13 + ((x * y) % 5)) % c.length]), ctx.fillRect(x, y, 1, 1));
  return toPSXTexture(canvas);
}

/** Las piezas y los materiales se hacen una sola vez, cuando alguien se los pone. */
const geos = new Map<string, Geo>(), mats = new Map<string, THREE.Material>();
const una = <T>(m: Map<string, T>, k: string, f: () => T) => m.get(k) ?? (m.set(k, f()), m.get(k)!);
const modoDe = (p: Prenda): Estampado => (!p.estampa || p.estampa >= CARAS ? 0 : PRINT_AROUND.has(p.estampa - 1) ? 2 : 1);
export const claveDe = (p: Prenda) => p.pieza + modoDe(p);
export function geoDe(p: Prenda) {
  return una(geos, claveDe(p), () => PIEZAS[p.pieza](modoDe(p)));
}
export function matDe(p: Prenda) {
  const k = p.pieza;
  if (k === 'acc' + CAJA) return una(mats, k, () => makePSXMaterial({ map: makeFaceTexture(3) }));
  if (k === 'acc' + TELE) return una(mats, k, () => makePSXMaterial({ map: pantalla() }));
  if (k === 'acc' + BOLA) return una(mats, k, () => makePSXMaterial({ map: espejitos() }));
  if (k === 'ant3') return una(mats, k, () => makePSXMaterial({ map: make3DGlassesTexture() }));
  if (k === 'ant4') return una(mats, k, () => makePSXMaterial({ map: makeHeartGlassesTexture() }));
  // Los palitos de luz, el celu, el pucho y el visor no llevan sombra: brillan.
  if (k === 'mano1' || k === 'mano' + CELU || k === 'mano' + PUCHO || k === 'ant8') return una(mats, 'brillo', () => makePSXMaterial({ tela: true, lit: false }));
  return una(mats, 'tela', () => makePSXMaterial({ tela: true, map: lamina() }));
}

/** Todo lo que lleva puesto un raro. */
export function vestir(l: Look): Prenda[] {
  const out: Prenda[] = [];
  const pon = (en: Donde, pieza: string, color: string, estampa = 0) => {
    if (hay(pieza)) out.push({ pieza, en, color, estampa });
  };
  const piel = LOOK.piel[l.piel], remera = LOOK.remera[l.remera], pantalon = LOOK.pantalon[l.pantalon], neon = LOOK.neon[l.neon];
  const zapas = LOOK.zapas[l.zapas], a = l.arriba, est = l.estampa;
  /** La estampa que sigue en mangas y faldones (las del pecho no). */
  const vuelta = est && PRINT_AROUND.has(est - 1) ? est : 0;
  const tela = TELAS[l.dibujo] ?? 0;

  // --- El cuerpo: piel abajo de todo.
  for (const p of ['brazo', 'antebrazo', 'muslo', 'canilla'] as const) pon(p, p, piel);
  pon('antebrazo', 'mano', l.mano === GUANTES ? '#f9f2e8' : piel);

  // --- Arriba
  const mangas = (hombro: string, codo?: string, color: string = remera, e = vuelta) => {
    pon('brazo', hombro, color, e);
    if (codo) pon('antebrazo', codo, color, e);
  };
  const enCuero = a === EN_CUERO || a === ARNES || a === CAMISA;
  // Con algo cerrado encima, el torso va liso: la estampa está en lo de afuera.
  const afuera = a === REMERON || a === INFLABLE || a === PELUCHE || a === PONCHO || a === PILOTO || a === CAMISA || a === SACO;
  // En cuero, la estampa queda de tatuaje.
  pon('torso', 'torso', enCuero || a === RED ? piel : a === SACO ? '#f9f2e8' : a === PELUCHE ? neon : remera, a === RED ? TEXTURA_RED : afuera ? 0 : est);
  if (a === 0 || a === BUZO || a === CHALECO) pon('torso', 'cuello', remera);
  if (a === 0 || a === CHALECO) {
    pon('torso', 'faldon', remera, vuelta);
    mangas('mangaCorta');
  }
  if (a === BUZO) {
    pon('torso', 'faldon', remera, vuelta);
    pon('torso', 'buzo', remera);
    mangas('mangaLarga', 'puno');
  }
  if (a === MUSCULOSA || a === TOP || a === VESTIDO) pon('torso', 'escote', piel);
  if (a === TOP) pon('torso', 'panza', piel);
  if (a === ARNES) pon('torso', 'arnes', neon);
  if (a === CHALECO) pon('torso', 'chaleco', neon);
  if (a === VESTIDO) pon('torso', 'vestido', remera, vuelta);
  if (a === REMERON) pon('torso', 'remeron', remera, est), pon('torso', 'cuello', remera), mangas('mangaAncha');
  if (a === INFLABLE) pon('torso', 'inflable', remera, vuelta), mangas('mangaInflable', 'punoInflable');
  if (a === CAMISA) pon('torso', 'camisa', remera, vuelta), mangas('mangaAncha');
  if (a === SACO) pon('torso', 'saco', remera, vuelta), pon('torso', 'corbata', neon), mangas('hombreras', 'punoRecto');
  if (a === PELUCHE) pon('torso', 'peluche', remera, vuelta), mangas('mangaPeluche', 'punoPeluche');
  if (a === PONCHO) pon('torso', 'poncho', remera, vuelta), mangas('mangaLarga', 'punoRecto', '#f9f2e8', 0);
  if (a === PILOTO) pon('torso', 'piloto', remera, vuelta), mangas('mangaLarga', 'punoRecto');
  if (a === RED) mangas('mangaRed', 'punoRed', piel, TEXTURA_RED);

  // --- Abajo
  const b = l.abajo, bota = l.calzado === BOTAS;
  if (b === POLLERA) pon('torso', 'pollera', pantalon, tela);
  else if (b === TUTU) pon('torso', a === REMERON || a === PELUCHE ? 'tutuBajo' : a === VESTIDO || a === PILOTO ? 'tutuLargo' : 'tutu', pantalon);
  else pon('torso', 'cadera', pantalon, tela);
  if (b === JARDINERO) pon('torso', 'pechera', pantalon, tela);
  else if ((enCuero || a === MUSCULOSA || a === TOP || a === RED) && b !== POLLERA && b !== TUTU && b !== CALZAS && b !== POLAINAS) pon('torso', 'cinturon', pantalon);
  const ancho = b === ANCHO, largo = b === LARGO || b === CARGO || b === JARDINERO || b === OXFORD;
  if (largo) pon('muslo', 'pierna', pantalon, tela);
  if (ancho) pon('muslo', 'ancho', pantalon, tela);
  if (b === SHORT || b === POLAINAS) pon('muslo', 'short', pantalon, tela);
  if (b === CALZAS) pon('muslo', 'calza', pantalon, tela), pon('canilla', 'bajoCalza', pantalon, tela);
  if (b === CARGO) pon('muslo', 'cargo', pantalon);
  // Las botas van por afuera del pantalón común, y por adentro de los anchos.
  if (b === OXFORD) pon('canilla', 'bajoOxford', pantalon, tela);
  else if (ancho) pon('canilla', 'bajoAncho', pantalon, tela);
  else if (largo && !bota) {
    pon('canilla', 'botamanga', pantalon, tela);
    if (b === CARGO) pon('canilla', 'cargoBajo', pantalon);
  }
  if (b === POLAINAS) pon('canilla', 'polaina', neon);
  if (l.dibujo === FRANJA && (largo || ancho || b === CALZAS)) {
    pon('muslo', ancho ? 'franjaAncha' : 'franja', pantalon);
    if (ancho) pon('canilla', 'franjaAnchaBaja', pantalon);
    else if (!bota && b !== OXFORD) pon('canilla', 'franjaBaja', pantalon);
  }
  if (l.dibujo === ROTO && largo) {
    pon('muslo', 'roto', piel);
    if (!bota) pon('canilla', 'rotoBajo', piel);
  }

  // --- Calzado
  const c = l.calzado;
  if (c === DESCALZO || c === OJOTAS) pon('canilla', 'pie', piel);
  if (c !== DESCALZO) pon('canilla', c === PLATAFORMAS ? 'plataforma' : bota ? 'bota' : c === OJOTAS ? 'ojota' : c === PATINES ? 'patin' : c === PANTUFLAS ? 'pantufla' : c === ZAPATONES ? 'zapaton' : 'zapa', zapas);

  // --- Cabeza
  const cabezon = CABEZONES.has(l.accesorio);
  if (!cabezon) pon('cabeza', 'cara', piel, CARAS + l.cara);
  const pelo = hairIndex(l);
  if (pelo >= 0) pon('cabeza', 'pelo' + pelo, LOOK.peloColor[l.peloColor]);
  const acc = 'acc' + l.accesorio;
  pon('cabeza', pelo === AFRO && hay(acc + 'afro') ? acc + 'afro' : acc, l.accesorio === OREJAS_ELFA ? piel : (ACC_COLOR[l.accesorio] ?? neon));
  if (!cabezon) {
    pon('cabeza', 'ant' + l.anteojos, GLASSES_COLOR[l.anteojos] ?? neon);
    pon('cabeza', 'boca' + l.boca, neon);
  }
  pon('torso', l.encima === 1 && (a === INFLABLE || a === PELUCHE) ? 'encima1gorda' : 'encima' + l.encima, l.encima === ALAS_ANGEL ? LOOK.alas[l.alas] : (OVER_COLOR[l.encima] ?? neon));
  // Lo de la mano va siempre último: se esconde mientras fuma o toma.
  pon(BOTH_HANDS.has(l.mano) ? 'antebrazo' : 'mano', 'mano' + l.mano, HAND_COLOR[l.mano] ?? neon);
  return out;
}
/** ¿Es algo que se suelta para agarrar el pucho o la botella? (las pulseras no) */
export const seSuelta = (p: Prenda) => p.pieza.startsWith('mano') && p.pieza !== 'mano' && p.pieza !== 'mano' + PULSERAS;
