import * as THREE from 'three';
import { type Look, type Raro } from '../../../shared/look';
import { makePSXMaterial } from '../../style-kit';
import { ACC_TOP, AFRO, C, HAND_Y, HIP_Y, NECK_Y, PARADO, PLATFORM, PROPS, PUAS, R, RODETES, SHIN, SHOE, SHOULDER_Y, THIGH, UPPER, W, Y, bx, merge } from './piezas';
import { DOBLE, PLATAFORMAS, type Prenda, claveDe, geoDe, matDe, seSuelta, vestir } from './ropa';
import { ARM, BANO, BARRA, CLUB, ESCALERA, LOUNGE, PALCO, PASILLO, SOTANO, floorAt, inBack } from './club';
import { ACTION_SECONDS, AGUA, EN_LA_FILA, PUCHO as FUMAR, SALTO, SALUDO, action, dance, hype, makePose, sipReach, sipTip, stride } from './dances';

/**
 * La pista: hasta MAX personajes dibujados con instancing (una malla instanciada por parte del
 * cuerpo y por cada cara, peinado, estampa, prenda y accesorio). Las mallas que nadie usa no se
 * dibujan, así que 150 bailarines son unas decenas de draw calls.
 * Las poses se calculan en CPU cada frame: son un par de miles de matrices, no pesa nada.
 *
 * Cada tipo de cuerpo cambia las medidas de las partes (ancho del torso, grosor de brazos y
 * piernas, tamaño de la cabeza) y la altura total. Nunca se estira el personaje entero de
 * forma despareja: eso deforma los brazos al girarlos y achata la cabeza.
 */

export const MAX_DANCERS = 260;

/** Medidas por cada opción de LOOK.cuerpo. */
interface Build {
  /** Altura total (escala pareja de todo el personaje). */
  h: number;
  /** Ancho y fondo del torso. */
  w: number;
  d: number;
  /** Grosor de brazos y piernas. */
  limb: number;
  /** Tamaño de la cabeza. */
  head: number;
}
const BUILDS: Build[] = [
  { h: 1, w: 1, d: 1, limb: 1, head: 1 },
  { h: 1.03, w: 0.76, d: 0.8, limb: 0.74, head: 0.94 },
  { h: 1.05, w: 1.42, d: 1.55, limb: 1.32, head: 1.04 },
  { h: 0.8, w: 1.08, d: 1.1, limb: 1.1, head: 1.18 },
  { h: 1.2, w: 0.88, d: 0.9, limb: 0.84, head: 0.9 },
  { h: 0.94, w: 0.95, d: 1, limb: 0.95, head: 1.55 },
  { h: 1.34, w: 1.1, d: 1.12, limb: 1.08, head: 0.9 },
];

/** Una prenda (con su estampa) dibujada para todos los que la llevan puesta. */
interface Pieza {
  malla: THREE.InstancedMesh;
  n: number;
}
/** Una prenda de alguien: la malla en la que va, dónde y si se esconde cuando tiene las manos ocupadas. */
type Puesta = Prenda & { p: Pieza; suelta: boolean };

interface Dancer {
  x: number;
  z: number;
  yaw: number;
  phase: number;
  look: Look;
  /** Lo que lleva puesto (lo arma `paint` a partir del look). */
  ropa: Puesta[];
  /** Variación de altura propia (para que dos iguales no queden clavados a la misma altura). */
  vary: number;
  name: string;
  /** Lo que dice cuando lo tocan ('' = nada). */
  phrase: string;
  /** Altura de la cabeza en el último frame (para los cartelitos). */
  headY: number;
  id: string;
  /** Paseo por la pista (ver `Crowd.roam`): adónde va y cuánto falta para que elija otro lado. */
  tx: number;
  tz: number;
  wait: number;
  /** Con quién fue a bailar (su lugar en la lista; -1 = solo): parado al lado, lo mira. */
  buddy: number;
  /** La ronda en la que está bailando (null = ninguna): mira al centro y no se va hasta que se desarma. */
  group: Group | null;
  /** Cada uno a su manera: para dónde tuerce el cuerpo cuando mira a la cabina y qué tan inquieto es. */
  bias: number;
  pace: number;
  /** Caminar: cuánto del cuerpo va caminando en vez de bailando (0–1) y por dónde va el ciclo de pasos. */
  walk: number;
  stride: number;
  /** Por dónde tiene que pasar para llegar adonde va (la escalera, la esquina del palco...). */
  path: Spot[];
  /** Cuánto hace que quiere caminar y no avanza (para que no se quede empujando una pared). */
  stall: number;
  /** Lo que está haciendo además de bailar (ver `action` en dances.ts; 0 = nada) y hace cuánto. */
  act: number;
  actT: number;
  /** Cuánto falta para que le pinte hacer algo por su cuenta. */
  mood: number;
  /** El lugar con dueño al que fue (un asiento, la barra, el espejo del baño), o null. */
  place: Place | null;
  /** Lo que va a hacer cuando llegue (ver `Place.then`; 0 = nada). */
  then: number;
}

/**
 * Lugares para uno solo: los asientos de los sillones, la barra, el espejo del baño, las mesas
 * altas y las paredes del pasillo. Se va, se mira para donde dice `yaw` y, al llegar, se hace
 * `then` (tomar algo, fumar). `stay` multiplica el rato que se queda.
 */
interface Place {
  x: number;
  z: number;
  yaw: number;
  sit: boolean;
  then: number;
  stay: number;
  kind: 'barra' | 'sillon' | 'mesa' | 'bano' | 'pasillo' | 'sotano';
  who: Dancer | null;
}

type Spot = { x: number; z: number };

/** Un grupito bailando en ronda: dónde está el centro, cuánto le queda y quiénes son. */
interface Group extends Spot {
  left: number;
  members: Dancer[];
}
/** Qué parte de la pista anda en grupitos, cada cuánto se intenta armar uno y cuánto duran (segundos). */
const GROUPED = 0.33, GROUP_EVERY = 1.2, GROUP_SECONDS: [number, number] = [18, 40];
/** Radio de la ronda según cuántos son: que entren hombro con hombro, sin pisarse. */
const ringRadius = (n: number) => 0.5 / Math.sin(Math.PI / n) + 0.12;

/** A qué velocidad camina el raro que maneja el visitante (m/s): bastante más rápido que los que pasean. */
const MY_SPEED = 2.3;
/** Largo de un paso (metros): el del visitante camina de verdad, los que pasean van arrastrando los pies. */
const MY_STEP = 0.66, STEP = 0.42;

/** Diferencia entre dos ángulos por el lado más corto. */
const turnTo = (from: number, to: number) => Math.atan2(Math.sin(to - from), Math.cos(to - from));

/**
 * Por dónde se puede andar: todo el boliche menos la cabina (con sus parlantes). Abajo queda la
 * pista de atrás, los dos pasillos de los costados y el frente de la cabina; arriba, los palcos
 * de los costados.
 * `end` es hasta dónde llegan solos hacia la entrada, y `far` hasta dónde se puede ir (ahí
 * arrancan las escaleras).
 */
const FLOOR = { halfW: CLUB.halfW - 0.55, back: CLUB.backZ + 0.45, front: -0.45, aisle: 4.4, boothFront: 3.2, end: 4.9, far: 6.7 };
/** Hasta dónde se puede arrimar uno a la cabina desde la pista: justo atrás de los DJs, con lugar para que bailen. */
const BOOTH_BACK = CLUB.djZ - 0.75;
/** Bordes de los palcos: de `SIDE` para afuera y de `REAR` para atrás, el piso está arriba. */
const SIDE = CLUB.halfW - ARM, REAR = CLUB.backZ + PALCO.deep;
/** Hasta dónde llega a lo ancho el palco del fondo (de pared a pared, con las esquinas). */
const REAR_HALF = CLUB.halfW - 1.0;
/** La pista de abajo, entre los palcos. */
const PIT = { halfW: SIDE - 0.5, back: REAR + 0.5 };
/** El escalón más alto que se sube caminando: del piso al palco solo se pasa por la escalera. */
const STEP_UP = 0.3;
/** Cuánto se queda uno antes de un borde (el del palco, con su baranda, o la pared del palco desde abajo): así no lo atraviesa. */
const EDGE = 0.3;
/**
 * ¿Puede pararse ahí viniendo de la altura `h`? El paso no puede ser más alto que un escalón, y
 * el cuerpo entero tiene que quedar sobre el mismo piso (sin colgar de un borde). Lo del cuerpo
 * se mide contra el piso de ahí, no contra el de antes: en una escalera, con un cuadro lento (un
 * celu), el paso sale largo y si no lo tomaría por un borde.
 */
const fits = (x: number, z: number, h: number) => {
  const here = floorAt(x, z);
  return Math.abs(here - h) <= STEP_UP && [[EDGE, 0], [-EDGE, 0], [0, EDGE], [0, -EDGE]].every(([dx, dz]) => Math.abs(floorAt(x + dx, z + dz) - here) <= STEP_UP);
};
/** Aire que se dejan entre ellos, además del ancho de cada uno: no se pisan ni con los brazos. */
const GAP = 0.2;
/** Lo que ocupa medio cuerpo, para no meterse en las paredes ni en los muebles. */
const BODY = 0.4;
/** Muebles macizos (x0, x1, z0, z1): la barra, los cubículos y las piletas del baño, las mesas altas. */
const BLOCKS: [number, number, number, number][] = [
  [BARRA.x0 - 0.1, BARRA.x1 + 0.1, CLUB.backZ, BARRA.front + 0.05],
  [BANO.x0, BANO.stalls, BANO.back, PASILLO.end],
  [BANO.sinks.x0, BANO.sinks.x1, BANO.back, BANO.back + BANO.sinks.deep],
  // Las tarimas de los caños del sótano.
  ...SOTANO.poles.map(([x, z]): [number, number, number, number] => [x - 0.75, x + 0.75, z - 0.75, z + 0.75]),
  ...LOUNGE.tables.flatMap((z) => [-1, 1].map((s): [number, number, number, number] => [s * LOUNGE.tableX - LOUNGE.tableR, s * LOUNGE.tableX + LOUNGE.tableR, z - LOUNGE.tableR, z + LOUNGE.tableR])),
];
/** Los sillones: macizos para los que pasan, no para el que va a sentarse. */
const SOFAS: [number, number, number, number][] = LOUNGE.sofas.flatMap((z) =>
  [-1, 1].map((s): [number, number, number, number] => {
    const a = s * (CLUB.halfW - 1.1), b = s * CLUB.halfW;
    return [Math.min(a, b), Math.max(a, b), z - LOUNGE.sofaLen / 2, z + LOUNGE.sofaLen / 2];
  }),
);
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
/** Del pasillo y el baño no se sale por las paredes: se queda en el lugar permitido más cercano. */
/**
 * Lo que se camina atrás de la pared del fondo (x0, x1, z0, z1), ya con el medio cuerpo de margin:
 * el pasillo, el baño, la escalera del sótano y el sótano. Se tocan solo en las puertas.
 */
const BACK_AREAS: [number, number, number, number][] = [
  [PASILLO.x - PASILLO.halfW + BODY, PASILLO.x + PASILLO.halfW - BODY, PASILLO.end - BODY, CLUB.backZ + 1],
  [BANO.x0 + BODY, BANO.x1 - BODY, BANO.back + BODY, PASILLO.end - BODY],
  [PASILLO.x - PASILLO.halfW + BODY, SOTANO.x0 + BODY, ESCALERA.z0 + BODY, ESCALERA.z1 - BODY],
  [SOTANO.x0 + BODY, SOTANO.x1 - BODY, SOTANO.z0 + BODY, SOTANO.z1 - BODY],
];
/** Atrás no se sale por las paredes: si quedó afuera de todo, va al lugar permitido más cercano (o vuelve al salón). */
function inWalls(p: Spot) {
  if (p.z >= FLOOR.back) return;
  if (BACK_AREAS.some(([x0, x1, z0, z1]) => p.x >= x0 && p.x <= x1 && p.z >= z0 && p.z <= z1)) return;
  let best = { x: clamp(p.x, -FLOOR.halfW, FLOOR.halfW), z: FLOOR.back }, far = Math.hypot(best.x - p.x, best.z - p.z);
  for (const [x0, x1, z0, z1] of BACK_AREAS) {
    const q = { x: clamp(p.x, x0, x1), z: clamp(p.z, z0, z1) }, d = Math.hypot(q.x - p.x, q.z - p.z);
    if (d < far) [best, far] = [q, d];
  }
  p.x = best.x;
  p.z = best.z;
}
/** Saca un punto de adentro de un mueble, al borde que tenga más cerca (`seat`: el que va a sentarse pasa por los sillones). */
function offBlocks(p: Spot, seat = false) {
  for (const [x0, x1, z0, z1] of seat ? BLOCKS : [...BLOCKS, ...SOFAS]) {
    if (p.x <= x0 - BODY * 0.7 || p.x >= x1 + BODY * 0.7 || p.z <= z0 - BODY * 0.7 || p.z >= z1 + BODY * 0.7) continue;
    const l = p.x - (x0 - BODY * 0.7), r = x1 + BODY * 0.7 - p.x, b = p.z - (z0 - BODY * 0.7), f = z1 + BODY * 0.7 - p.z;
    const m = Math.min(l, r, b, f);
    if (m === l) p.x -= l;
    else if (m === r) p.x += r;
    else if (m === b) p.z -= b;
    else p.z += f;
  }
}
/** Saca un punto de adentro de la cabina (al borde que tenga más cerca), de los muebles y de afuera del boliche. */
function offBooth(p: Spot, seat = false) {
  p.x = Math.max(-FLOOR.halfW, Math.min(FLOOR.halfW, p.x));
  p.z = Math.max(Math.min(BANO.back, SOTANO.z0) + BODY, Math.min(FLOOR.far, p.z));
  inWalls(p);
  offBlocks(p, seat);
  inWalls(p);
  if (p.z <= BOOTH_BACK || p.z >= FLOOR.boothFront || Math.abs(p.x) >= FLOOR.aisle) return;
  const toBack = p.z - BOOTH_BACK, toFront = FLOOR.boothFront - p.z, toSide = FLOOR.aisle - Math.abs(p.x);
  if (toSide <= toBack && toSide <= toFront) p.x = Math.sign(p.x || 1) * FLOOR.aisle;
  else p.z = toBack < toFront ? BOOTH_BACK : FLOOR.boothFront;
}

// --- Caminos: cómo se llega de un lugar a otro cuando hay que subir o bajar ---------------
/** ¿Está arriba, en un palco? (En la escalera cuenta desde la mitad para arriba.) */
const high = (p: Spot) => floorAt(p.x, p.z) > PALCO.h / 2;
/** En qué parte del palco: -1 o 1 = el brazo de ese lado, 0 = el fondo. */
const arm = (p: Spot) => (p.z <= REAR ? 0 : Math.sign(p.x));
const stairTop = (s: number): Spot => ({ x: s * (SIDE + PALCO.deep / 2), z: PALCO.frontZ - 0.5 });
const stairFoot = (s: number): Spot => ({ x: s * (SIDE + PALCO.deep / 2), z: PALCO.frontZ + PALCO.stairs + 0.5 });
const corner = (s: number): Spot => ({ x: s * (SIDE + PALCO.deep / 2), z: REAR - PALCO.deep / 2 });
/** El pasillo de al lado de la cabina: frente al pie de la escalera (se la encara de frente, no por el costado) y a la altura de la pista. */
const aisleFront = (s: number): Spot => ({ x: s * (SIDE - 1.4), z: PALCO.frontZ + PALCO.stairs + 0.2 });
const aisleBack = (s: number): Spot => ({ x: s * 6.6, z: -0.3 });

/** Hasta dónde se queda parada la gente en los palcos de los costados: de ahí a la escalera es lugar de paso. */
const ARM_STAY = PALCO.frontZ - 1.0;

/**
 * ¿Está `p` al lado de la cabina o adelante, del lado contrario a `s`? De un costado al otro se
 * cruza por atrás de la cabina, no por adelante: ahí está la cámara y le pasarían por la cara.
 */
const across = (s: number, p: Spot) => p.z >= FLOOR.front && p.x * s < -1;

/** La puerta del pasillo (del lado del palco y del lado de adentro) y la entrada del baño. */
const DOOR_OUT: Spot = { x: PASILLO.x, z: CLUB.backZ + 0.55 };
const DOOR_IN: Spot = { x: PASILLO.x, z: CLUB.backZ - 0.3 };
const HALL: Spot = { x: PASILLO.x, z: PASILLO.end - 0.6 };
/** Arriba y abajo de la escalera del sótano. */
const STAIR_TOP: Spot = { x: PASILLO.x + 0.4, z: (ESCALERA.z0 + ESCALERA.z1) / 2 };
const STAIR_BOTTOM: Spot = { x: SOTANO.x0 + 1.2, z: (ESCALERA.z0 + ESCALERA.z1) / 2 };
/** Zonas de atrás, en fila: 0 = baño, 1 = pasillo, 2 = sótano (con su escalera). Para ir de una a otra se pasa por las del medio. */
const zone = (p: Spot) => (p.x > ESCALERA.x0 ? 2 : p.z < PASILLO.end ? 0 : 1);
/** Las puertas entre una zona y la siguiente: del baño al pasillo, y del pasillo al sótano (arriba y abajo de la escalera). */
const GATES: Spot[][] = [[HALL], [STAIR_TOP, STAIR_BOTTOM]];
function backPath(from: Spot, to: Spot): Spot[] {
  const a = zone(from), b = zone(to), out: Spot[] = [];
  for (let k = a; k < b; k++) out.push(...GATES[k]);
  for (let k = a - 1; k >= b; k--) out.push(...[...GATES[k]].reverse());
  return [...out, to];
}

/** Los puntos por los que hay que pasar para ir de `from` a `to` (el último es `to`). */
function route(from: Spot, to: Spot): Spot[] {
  // Al pasillo y al baño se entra por la puerta del palco del fondo (y al baño, derecho por el pasillo).
  const backFrom = inBack(from.z), backTo = inBack(to.z);
  if (backFrom && backTo) return backPath(from, to);
  if (backFrom) return [...backPath(from, DOOR_IN), DOOR_OUT, ...route(DOOR_OUT, to)];
  if (backTo) return [...route(from, DOOR_OUT), DOOR_IN, ...backPath(DOOR_IN, to)];
  const up = high(from), goesUp = high(to);
  const out: Spot[] = [];
  if (up && goesUp) {
    // Por arriba: de un brazo al fondo o al otro brazo se dobla en las esquinas.
    const a = arm(from), b = arm(to);
    if (a !== b) {
      if (a) out.push(corner(a));
      if (b) out.push(corner(b));
    }
  } else if (up) {
    // Bajar: por la escalera del lado que quede más a mano.
    const s = arm(from) || Math.sign(to.x || from.x || 1);
    if (!arm(from)) out.push(corner(s));
    out.push(stairTop(s), stairFoot(s), aisleFront(s));
    if (to.z < FLOOR.front) out.push(aisleBack(s));
    else if (across(s, to)) out.push(aisleBack(s), aisleBack(-s));
  } else if (goesUp) {
    const s = arm(to) || Math.sign(from.x || to.x || 1);
    if (across(s, from)) out.push(aisleBack(-s), aisleBack(s));
    else if (from.z < FLOOR.front) out.push(aisleBack(s));
    out.push(aisleFront(s), stairFoot(s), stairTop(s));
    if (!arm(to)) out.push(corner(s));
  } else if (from.z >= FLOOR.front && across(Math.sign(from.x), to)) {
    out.push(aisleBack(Math.sign(from.x)), aisleBack(Math.sign(to.x)));
  }
  out.push(to);
  return out;
}

/** Separación entre lugares: a lo ancho y entre filas (van intercaladas). */
const SLOT_X = 0.88, SLOT_Z = 0.72;

/** Lugares del boliche, del más visible (centro de la pista, adelante) al menos. */
function makeSlots(): Spot[] {
  let seed = 11;
  const r = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  const slots: { x: number; z: number; score: number }[] = [];
  const rows = Math.floor((-0.55 - PIT.back) / SLOT_Z) + 1, wide = Math.floor(PIT.halfW / SLOT_X);
  for (let row = 0; row < rows; row++) {
    const z = -0.55 - row * SLOT_Z;
    const n = row % 2 ? wide - 0.5 : wide;
    for (let i = -n; i <= n; i++) {
      const x = i * SLOT_X;
      const first = row === 0 && i === 0;
      slots.push({ x: first ? 0 : x + (r() - 0.5) * 0.12, z: first ? z : z + (r() - 0.5) * 0.1, score: Math.abs(x) * 0.55 + row * 0.62 });
    }
  }
  // A los costados de la cabina.
  for (const z of [0.35, 1.2, 2.05, 2.9]) {
    for (let i = 0; i < 6; i++) {
      for (const side of [1, -1]) slots.push({ x: side * (4.55 + i * SLOT_X + (r() - 0.5) * 0.1), z: z + (r() - 0.5) * 0.1, score: 3 + i * 0.6 + z * 0.3 });
    }
  }
  // Arriba: el fondo y los dos brazos.
  for (let row = 0; row < 3; row++) {
    for (let x = -REAR_HALF; x <= REAR_HALF; x += 0.92) slots.push({ x: x + (r() - 0.5) * 0.1, z: FLOOR.back + 0.2 + row * 0.8, score: 9 + row * 0.3 + Math.abs(x) * 0.1 });
  }
  for (let col = 0; col < 3; col++) {
    for (let z = REAR + 0.5; z <= ARM_STAY; z += 0.85) {
      for (const side of [1, -1]) slots.push({ x: side * (SIDE + 0.6 + col * 0.85), z: z + (r() - 0.5) * 0.1, score: 11 + col * 0.3 + z * 0.1 });
    }
  }
  // (Ninguno adentro de un mueble.)
  return slots
    .filter((p) => {
      const q = { ...p };
      offBlocks(q);
      return q.x === p.x && q.z === p.z;
    })
    .sort((a, b) => a.score - b.score);
}

/** Los lugares para uno solo (ver `Place`). */
function makePlaces(): Place[] {
  const out: Place[] = [];
  const add = (kind: Place['kind'], x: number, z: number, yaw: number, then = 0, stay = 1, sit = false) => out.push({ kind, x, z, yaw, then, stay, sit, who: null });
  // En la barra, acodados, tomando algo.
  for (let x = BARRA.x0 + 0.45; x <= BARRA.x1 - 0.4; x += 0.8) add('barra', x, BARRA.front + 0.5, Math.PI, AGUA, 1.2);
  for (const s of [-1, 1]) {
    // Sentados en los sillones de los palcos, mirando para la pista.
    for (const z of LOUNGE.sofas) for (const o of [-0.72, 0, 0.72]) add('sillon', s * LOUNGE.seatX, z + o, (-s * Math.PI) / 2, 0, 3, true);
    // Parados alrededor de las mesas altas: uno del lado de la pared y otro del lado de la entrada.
    for (const z of LOUNGE.tables) {
      for (const [x, zz] of [[s * (LOUNGE.tableX + 0.66), z], [s * LOUNGE.tableX, z + 0.64]]) {
        add('mesa', x, zz, Math.atan2(s * LOUNGE.tableX - x, z - zz), AGUA, 1.6);
      }
    }
  }
  // En el baño, frente al espejo (se saludan solos).
  const sinkW = (BANO.sinks.x1 - BANO.sinks.x0) / 3;
  for (let k = 0; k < 3; k++) add('bano', BANO.sinks.x0 + sinkW * (k + 0.5), BANO.back + BANO.sinks.deep + 0.4, Math.PI, SALUDO, 0.6);
  // En el sótano, mirando los caños de cerca (y alentando).
  for (const [px, pz] of SOTANO.poles) {
    for (const a of [-1.1, -0.35, 0.35, 1.1]) {
      const x = px + Math.sin(a) * 1.7, z = pz + Math.cos(a) * 1.7;
      add('sotano', x, z, Math.atan2(px - x, pz - z), SALUDO, 1.4);
    }
  }
  // Y en el pasillo, contra la pared, fumando a escondidas.
  for (let z = CLUB.backZ - 1.1; z > PASILLO.end + 0.6; z -= 1.3) {
    for (const e of [-1, 1]) add('pasillo', PASILLO.x + e * (PASILLO.halfW - BODY - 0.05), z, (-e * Math.PI) / 2, FUMAR, 1.2);
  }
  return out;
}

/** Pasos que se bailan con los brazos abiertos: necesitan más lugar. */
const WIDE_DANCES = new Set([9, 11]);

/** Medio ancho que ocupa un raro en la pista (hombros y brazos, según el cuerpo y el paso). */
function reach(l: Look) {
  const b = BUILDS[l.cuerpo] ?? BUILDS[0];
  return (0.2 * b.w + 0.11 * b.limb + 0.04 + (WIDE_DANCES.has(l.baile) ? 0.2 : 0)) * b.h;
}

/**
 * Separa a los que quedaron encimados (los anchos, los de brazos abiertos): se empujan de a
 * pares, sin alejarse mucho de su lugar. El primero no se mueve: es el del visitante.
 */
function spread(dancers: Dancer[], slots: { x: number; z: number }[]) {
  const MAX = 0.26;
  const radius = dancers.map((d) => reach(d.look));
  for (let pass = 0; pass < 10; pass++) {
    for (let i = 0; i < dancers.length; i++) {
      for (let j = i + 1; j < dancers.length; j++) {
        const a = dancers[i], b = dancers[j];
        const dx = b.x - a.x, dz = b.z - a.z;
        const min = radius[i] + radius[j];
        const dist = Math.hypot(dx, dz);
        if (dist >= min || dist === 0) continue;
        // Los cuerpos son chatos: adelante y atrás alcanza con menos lugar que a los costados.
        const push = (min - dist) / dist, ka = i === 0 ? 0 : 0.5, kb = i === 0 ? 1 : 0.5;
        a.x -= dx * push * ka;
        a.z -= dz * push * ka * 0.5;
        b.x += dx * push * kb;
        b.z += dz * push * kb * 0.5;
      }
    }
    dancers.forEach((d, i) => {
      d.x = Math.max(slots[i].x - MAX, Math.min(slots[i].x + MAX, d.x));
      d.z = Math.max(slots[i].z - MAX, Math.min(slots[i].z + MAX, d.z));
    });
  }
}

export class Crowd {
  readonly group = new THREE.Group();
  /** Hacia dónde mira el personaje cuando se lo muestra solo; null = gira despacio solo. */
  spin: number | null = null;
  /** Los bailarines pasean por la pista (solo el boliche: la fila de afuera y el exportador, no). */
  roam = false;
  /** El primero de la lista es el raro del visitante y lo maneja él (ver `walkTo`). */
  mine = false;
  /** El raro del visitante está caminando en este momento. */
  walking = false;
  private hadMine = false;
  /** Velocidad del raro del visitante: arranca y frena de a poco, no de golpe. */
  private vel = { x: 0, z: 0 };
  private radius: number[] = [];
  private slots = makeSlots();
  private dancers: Dancer[] = [];
  private solo = false;
  /** El drop (0–1): la pista levanta las manos y salta. Lo pone el boiler cuando el set está analizado. */
  hype = 0;
  private cigs: THREE.InstancedMesh;
  private bottles: THREE.InstancedMesh;
  private puffs: THREE.InstancedMesh;
  /** Una malla por cada prenda y estampa que alguien lleva puesta. */
  private piezas = new Map<string, Pieza>();
  private all: THREE.InstancedMesh[] = [];

  constructor(readonly capacity = MAX_DANCERS) {
    const plain = makePSXMaterial({ tela: true }), glow = makePSXMaterial({ tela: true, lit: false });
    const mesh = (geo: THREE.BufferGeometry, n: number, mat: THREE.Material) => this.malla(geo, n, mat);
    // Lo de las acciones: el pucho y la botella (para cualquiera, tenga lo que tenga en la mano) y el humo.
    // El pucho de fumar no es el que se lleva de adorno: va suelto, a lo largo de +z, con la brasa
    // atrás y el filtro adelante, y en cada frame se lo apunta de la mano a la boca (ver `update`).
    this.cigs = mesh(merge(bx(0.017, 0.017, 0.1, 0, 0, 0.045, W), bx(0.018, 0.018, 0.03, 0, 0, 0.11, Y), bx(0.021, 0.021, 0.022, 0, 0, -0.016, R)), PROPS, glow);
    // La botella también va suelta: el pico en el origen y el cuerpo hacia -z, y en cada frame se la
    // lleva de la mano a la boca y se la empina (ver `update`).
    this.bottles = mesh(merge(bx(0.06, 0.06, 0.17, 0, 0, -0.12, C), bx(0.064, 0.064, 0.05, 0, 0, -0.13, W), bx(0.03, 0.03, 0.036, 0, 0, -0.018, W)), PROPS, plain);
    this.puffs = mesh(new THREE.BoxGeometry(1, 1, 1), PROPS * 3, makePSXMaterial({ color: '#d9d2e6', lit: false, opacity: 0.5 }));
  }

  private malla(geo: THREE.BufferGeometry, n: number, mat: THREE.Material) {
    const m = new THREE.InstancedMesh(geo, mat, n);
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    m.frustumCulled = false;
    m.count = 0;
    // Crear ya el atributo de color: el shader se compila con color por instancia.
    m.setColorAt(0, new THREE.Color(1, 1, 1));
    this.group.add(m);
    this.all.push(m);
    return m;
  }

  /** La malla de una prenda; se hace la primera vez que alguien se la pone. */
  private pieza(p: Prenda): Pieza {
    const k = claveDe(p);
    let x = this.piezas.get(k);
    if (!x) this.piezas.set(k, (x = { malla: this.malla(geoDe(p), this.capacity * (DOBLE[p.en] ? 2 : 1), matDe(p)), n: 0 }));
    return x;
  }

  get count() {
    return this.dancers.length;
  }

  /** Quiénes bailan. El primero de la lista va al mejor lugar (ahí va el del visitante). */
  setDancers(list: Raro[]) {
    let seed = 99;
    const r = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
    const before = new Map(this.dancers.map((d) => [d.id, d]));
    for (const p of this.places) p.who = null;
    const first = this.dancers[0];
    this.dancers = list.slice(0, Math.min(this.capacity, this.slots.length)).map((raro, i) => {
      const bias = (r() - 0.5) * 0.5;
      return {
        x: this.slots[i].x,
        z: this.slots[i].z,
        yaw: bias,
        bias,
        pace: 0.7 + r() * 0.7,
        buddy: -1,
        group: null,
        walk: 0,
        stride: r() * 6,
        phase: r() * 10,
        look: raro.look,
        ropa: [],
        vary: 0.96 + r() * 0.08,
        name: raro.name,
        phrase: raro.phrase ?? '',
        headY: 1.7,
        id: raro.id,
        tx: this.slots[i].x,
        tz: this.slots[i].z,
        wait: r() * 8,
        path: [],
        stall: 0,
        act: 0,
        actT: 0,
        mood: 6 + r() * 80,
        place: null,
        then: 0,
      };
    });
    spread(this.dancers, this.slots);
    this.radius = this.dancers.map((d) => reach(d.look));
    if (this.roam) {
      this.dancers.forEach((d, i) => {
        if (i === 0) {
          // El del visitante sigue parado donde lo dejó (aunque le hayan cambiado la ropa).
          if (first && this.mine && this.hadMine) {
            Object.assign(d, { x: first.x, z: first.z, tx: first.x, tz: first.z, yaw: first.yaw, path: first.path });
            // (Si estaba sentado, sigue sentado.)
            if (first.place && !first.place.who) (d.place = first.place).who = d;
          }
          return;
        }
        const was = before.get(d.id);
        // Los que ya andaban paseando siguen donde estaban (si no, pegarían un salto a su lugar).
        if (was) {
          // (Con su lugar: el que estaba sentado sigue sentado.)
          Object.assign(d, { x: was.x, z: was.z, tx: was.tx, tz: was.tz, wait: was.wait, yaw: was.yaw, path: was.path, then: was.then });
          if (was.place && !was.place.who) (d.place = was.place).who = d;
          return;
        }
        // Los demás arrancan repartidos por todo el boliche, no formados en filas, y cada uno
        // sale a pasear a su tiempo.
        const at = this.pick(d, i, false);
        d.x = d.tx = at.x;
        d.z = d.tz = at.z;
        d.path = [];
        d.yaw = this.facing(d);
        d.wait = Math.random() * 14;
      });
      for (let pass = 0; pass < 12; pass++) this.separate(null, 0);
    }
    this.hadMine = this.mine;
    this.groups = [];
    this.paint();
  }

  /** Manda a un bailarín a un punto, pasando por donde haga falta (la escalera, la esquina del palco). */
  private send(d: Dancer, to: Spot) {
    // Al sillón se llega por adelante (si no, pegado a la pared, se choca con los otros sillones).
    // Y si ya anda contra la pared de ese lado, primero se despega.
    const p = d.place;
    if (p?.sit && to === p) {
      const front = { x: p.x - Math.sign(p.x) * 1.15, z: p.z };
      const out = Math.sign(d.x) === Math.sign(p.x) && Math.abs(d.x) > Math.abs(front.x) && high(d) ? [{ x: front.x, z: d.z }] : [];
      d.path = [...out, ...route(out[0] ?? d, front), p];
    } else d.path = route(d, to);
    const next = d.path.shift()!;
    d.tx = next.x;
    d.tz = next.z;
  }

  /** Manda al raro del visitante a caminar hasta un punto del boliche (lo más cerca que se pueda): sube y baja solo. */
  walkTo(x: number, z: number) {
    const d = this.dancers[0];
    if (!d || !this.mine) return;
    const p = { x, z };
    this.release(d);
    offBooth(p);
    this.send(d, p);
  }

  /** ¿El raro del visitante está sentado (o yendo a sentarse)? */
  get sitting() {
    return Boolean(this.mine && this.dancers[0]?.place);
  }

  /** Para dónde mira el raro del visitante si ya está sentado (null = no está sentado). */
  get seatYaw() {
    const d = this.dancers[0];
    return this.mine && d && this.seated(d) ? d.place!.yaw : null;
  }

  /**
   * Sentarse o pararse: si está sentado (o yendo), se para ahí nomás; si no, va al sillón libre
   * que tenga más cerca (aunque quede en un palco: sube solo) y se sienta.
   */
  sit() {
    const d = this.dancers[0];
    if (!d || !this.mine) return;
    if (d.place) {
      this.release(d);
      d.path = [];
      // Un paso para adelante, afuera del sillón.
      d.tx = d.x - Math.sign(d.x) * 0.9;
      d.tz = d.z;
      return;
    }
    let best: Place | null = null;
    for (const p of this.places) {
      if (p.sit && !p.who && (!best || Math.hypot(p.x - d.x, p.z - d.z) < Math.hypot(best.x - d.x, best.z - d.z))) best = p;
    }
    if (!best) return;
    best.who = d;
    d.place = best;
    this.send(d, best);
  }

  /**
   * Lo lleva en una dirección (teclado o palanca): hay que llamarlo en cada frame mientras se aprieta.
   * @param power cuánto se lleva la palanca (0–1): a fondo camina a su paso; con menos, más despacio.
   */
  steer(dx: number, dz: number, power = 1) {
    const d = this.dancers[0], len = Math.hypot(dx, dz);
    if (!d || !len || !this.mine) return;
    // El destino va siempre un par de pasos adelante: así camina a velocidad pareja, también en
    // diagonal. Con las teclas va derecho: la escalera hay que encararla. Con la palanca a medias
    // el destino queda más cerca, y como al llegar afloja, va más lento.
    const ahead = power > 0.95 ? 1.6 : 0.55 * Math.max(0.35, power);
    const p = { x: d.x + (dx / len) * ahead, z: d.z + (dz / len) * ahead };
    // Caminar lo levanta del sillón.
    this.release(d);
    offBooth(p);
    d.path = [];
    d.tx = p.x;
    d.tz = p.z;
  }

  /** Se soltaron las teclas: frena ahí nomás (un pasito más, por el envión). */
  halt() {
    const d = this.dancers[0];
    if (!d) return;
    d.path = [];
    d.tx = d.x + this.vel.x * 0.12;
    d.tz = d.z + this.vel.z * 0.12;
  }

  /**
   * El bailarín `i` hace algo (fuma, toma agua, saluda, salta). Si el que saluda es el del
   * visitante, el que tenga más cerca se da vuelta y le devuelve el saludo.
   */
  act(i: number, kind: number) {
    const d = this.dancers[i];
    if (!d || !ACTION_SECONDS[kind]) return;
    d.act = kind;
    d.actT = 0;
    if (i !== 0 || !this.mine || kind !== SALUDO) return;
    let near = -1, best = 3.4;
    for (let j = 1; j < this.dancers.length; j++) {
      const o = this.dancers[j];
      const far = Math.hypot(o.x - d.x, o.z - d.z);
      if (far < best && Math.abs(floorAt(o.x, o.z) - floorAt(d.x, d.z)) < 0.7 && !o.act) {
        best = far;
        near = j;
      }
    }
    if (near < 0) return;
    const o = this.dancers[near];
    // Tarda un cachito en reaccionar; mientras tanto lo mira y se queda donde está.
    Object.assign(o, { act: SALUDO, actT: -0.7, buddy: 0, path: [], tx: o.x, tz: o.z, wait: Math.max(o.wait, 5) });
  }

  /** Dónde está parado el bailarín `i` (`y` = altura del piso ahí: 0 en la pista, más arriba en un palco). */
  spot(i = 0) {
    const d = this.dancers[i];
    return d ? { x: d.x, z: d.z, y: this.roam ? floorAt(d.x, d.z) : 0 } : null;
  }

  /**
   * Elige adónde va a ir y lo manda: a la pista, a un palco, a un costado, al frente de la cabina
   * o a bailar con alguien. Devuelve el lugar elegido.
   */
  private pick(d: Dancer, i: number, social = true): Spot {
    const ds = this.dancers;
    // Con poca gente no se desparraman por todo el boliche (quedaría desierto): se quedan en
    // la pista, cerca de la cabina, y recién cuando se va llenando ocupan el fondo y los palcos.
    const fill = Math.min(1, ds.length / 90), upstairs = 0.28 * fill * fill;
    const where = Math.random();
    const to = { x: 0, z: 0 };
    d.buddy = -1;
    this.leave(d);
    this.release(d);
    // A veces va a un lugar con dueño: la barra, el baño o el pasillo, los sillones o las mesas de arriba.
    const pr = Math.random();
    const kind: Place['kind'] | null =
      pr < 0.08 ? 'barra' : pr < 0.08 + 0.09 * fill ? (['bano', 'pasillo', 'sotano'] as const)[Math.floor(Math.random() * 3)] : pr < 0.15 + 0.35 * upstairs ? (Math.random() < 0.6 ? 'sillon' : 'mesa') : null;
    const free = kind ? this.places.filter((p) => p.kind === kind && !p.who) : [];
    if (free.length) {
      const place = free[Math.floor(Math.random() * free.length)];
      place.who = d;
      d.place = place;
      d.then = place.then;
      this.send(d, place);
      return place;
    }
    if (social && where < 0.2 && ds.length > 2) {
      // Se le para al lado a otro (puede ser el del visitante) y bailan enfrentados.
      let j = Math.floor(Math.random() * ds.length);
      if (j === i) j = (j + 1) % ds.length;
      const a = Math.random() * Math.PI * 2;
      d.buddy = j;
      to.x = ds[j].x + Math.cos(a) * 0.9;
      to.z = ds[j].z + Math.sin(a) * 0.9;
    } else if (where < 0.88 - upstairs) {
      to.x = (Math.random() * 2 - 1) * PIT.halfW * (0.38 + 0.62 * fill);
      to.z = FLOOR.front - Math.random() * (FLOOR.front - PIT.back) * (0.5 + 0.5 * fill);
    } else if (where < 0.88 - upstairs * 0.5) {
      // Arriba, al fondo: la tribuna de abajo de la tele.
      to.x = (Math.random() * 2 - 1) * REAR_HALF;
      to.z = FLOOR.back + Math.random() * (PALCO.deep - 1.1);
    } else if (where < 0.88) {
      // Arriba, en uno de los brazos (del lado de la baranda: contra la pared están los sillones).
      to.x = Math.sign(Math.random() - 0.5) * (SIDE + 0.5 + Math.random() * (ARM - 2.2));
      to.z = REAR + Math.random() * (ARM_STAY - REAR);
    } else if (where < 0.95) {
      to.x = Math.sign(Math.random() - 0.5) * (FLOOR.aisle + 0.2 + Math.random() * (PIT.halfW - FLOOR.aisle - 0.2));
      to.z = FLOOR.front + Math.random() * (FLOOR.boothFront - FLOOR.front);
    } else {
      // Al frente, pero no en el medio: ahí taparían la cabina, que es lo que se mira al entrar.
      to.x = Math.sign(Math.random() - 0.5) * (4.6 + Math.random() * (PIT.halfW - 4.6));
      to.z = FLOOR.boothFront + 0.2 + Math.random() * (FLOOR.end - FLOOR.boothFront - 0.2);
    }
    offBooth(to);
    this.send(d, to);
    return to;
  }

  private places = makePlaces();
  /** Deja libre el lugar con dueño que tenía. */
  private release(d: Dancer) {
    if (d.place?.who === d) d.place.who = null;
    d.place = null;
    d.then = 0;
  }
  /** ¿Va a sentarse y ya está llegando? (Puede pasar por el sillón.) */
  private toSeat(d: Dancer) {
    const p = d.place;
    return Boolean(p?.sit && Math.hypot(p.x - d.x, p.z - d.z) < 1.3);
  }
  /** ¿Está sentado en un sillón? (Ya llegó: no se lo empuja.) */
  private seated(d: Dancer) {
    const p = d.place;
    return Boolean(p?.sit && Math.hypot(p.x - d.x, p.z - d.z) < 0.25);
  }

  /** Para dónde mira parado: a su compañero de baile si lo tiene al lado; si no, a la cabina, cada uno un poco a su manera. */
  private facing(d: Dancer) {
    // En una ronda se mira al centro (cuando ya llegó).
    if (d.group && Math.hypot(d.group.x - d.x, d.group.z - d.z) < 2.6) return Math.atan2(d.group.x - d.x, d.group.z - d.z);
    // En la barra, sentado o en el baño, mira para donde va ese lugar.
    if (d.place && Math.hypot(d.place.x - d.x, d.place.z - d.z) < 0.6) return d.place.yaw;
    const b = d.buddy >= 0 ? this.dancers[d.buddy] : null;
    // (El que está devolviendo un saludo mira al que lo saludó aunque no lo tenga pegado.)
    if (b && Math.hypot(b.x - d.x, b.z - d.z) < (d.act === SALUDO ? 4 : 1.9)) return Math.atan2(b.x - d.x, b.z - d.z);
    return Math.atan2(-d.x * 0.5, CLUB.djZ - d.z) + d.bias;
  }

  private groups: Group[] = [];
  private groupIn = 4;
  /** Saca a un bailarín de su ronda (si se queda sola, se desarma). */
  private leave(d: Dancer) {
    const g = d.group;
    if (!g) return;
    d.group = null;
    g.members = g.members.filter((m) => m !== d);
    if (g.members.length < 2) g.left = 0;
  }

  /**
   * Los grupitos: cada tanto, alguno junta a los que tiene cerca (en su mismo nivel) y bailan en
   * ronda, mirándose. Al rato la ronda se desarma, cada uno sigue paseando y se arman otras.
   */
  private mingle(dt: number) {
    const ds = this.dancers;
    this.groups = this.groups.filter((g) => {
      if ((g.left -= dt) > 0) return true;
      // Se van yendo de a uno, no todos juntos.
      for (const m of g.members) Object.assign(m, { group: null, wait: Math.random() * 6 });
      return false;
    });
    if ((this.groupIn -= dt) > 0 || ds.length < 8) return;
    this.groupIn = GROUP_EVERY * (0.6 + Math.random() * 0.8);
    const free = (d: Dancer, i: number) => !d.group && !d.act && !d.place && !(i === 0 && this.mine);
    if (ds.filter((d) => d.group).length > ds.length * GROUPED) return;
    const seed = ds[1 + Math.floor(Math.random() * (ds.length - 1))];
    if (!seed || !free(seed, 1)) return;
    const h = floorAt(seed.x, seed.z);
    // Los que tiene más cerca, sin escaleras de por medio.
    const near = ds
      .filter((d, i) => d !== seed && free(d, i) && Math.abs(floorAt(d.x, d.z) - h) < 0.05)
      .map((d) => ({ d, far: Math.hypot(d.x - seed.x, d.z - seed.z) }))
      .filter((o) => o.far < 7)
      .sort((a, b) => a.far - b.far)
      .slice(0, 2 + Math.floor(Math.random() * 4));
    if (near.length < 2) return;
    const members = [seed, ...near.map((o) => o.d)];
    const r = ringRadius(members.length), turn = Math.random() * Math.PI * 2;
    const spots = members.map((_, k) => {
      const a = turn + (k / members.length) * Math.PI * 2;
      return { x: seed.x + Math.sin(a) * r, z: seed.z + Math.cos(a) * r };
    });
    // La ronda tiene que entrar entera en ese piso: ni colgando de un borde ni adentro de la cabina.
    const fits = spots.every((p) => {
      const q = { ...p };
      offBooth(q);
      return Math.hypot(q.x - p.x, q.z - p.z) < 0.01 && Math.abs(floorAt(p.x, p.z) - h) < 0.05 && p.z < FLOOR.end;
    });
    if (!fits) return;
    const group: Group = { x: seed.x, z: seed.z, left: GROUP_SECONDS[0] + Math.random() * (GROUP_SECONDS[1] - GROUP_SECONDS[0]), members };
    // A cada uno, el lugar de la ronda que le queda más a mano.
    for (const d of members) {
      let best = 0;
      spots.forEach((p, k) => Math.hypot(p.x - d.x, p.z - d.z) < Math.hypot(spots[best].x - d.x, spots[best].z - d.z) && (best = k));
      const [p] = spots.splice(best, 1);
      Object.assign(d, { group, buddy: -1, path: [], tx: p.x, tz: p.z, stall: 0 });
    }
    this.groups.push(group);
  }

  private heights: number[] = [];
  /**
   * Nadie se mete adentro de nadie: los que se tocan se separan del todo (varias pasadas, porque
   * al correr a uno se lo puede arrimar a otro o a la cabina). Si alguno venía caminando, además
   * se rodean, siempre para el mismo lado: así dos que van de frente no quedan trabados.
   * Los de arriba y los de abajo no se molestan entre ellos.
   */
  private separate(moving: boolean[] | null, slide: number) {
    const ds = this.dancers, hs = this.heights;
    for (let i = 0; i < ds.length; i++) hs[i] = floorAt(ds[i].x, ds[i].z);
    for (let pass = 0; pass < 4; pass++) {
      for (let i = 0; i < ds.length; i++) {
        for (let j = i + 1; j < ds.length; j++) {
          const a = ds[i], b = ds[j];
          const dx = b.x - a.x, dz = b.z - a.z;
          if (Math.abs(dx) > 1.6 || Math.abs(dz) > 1.6 || Math.abs(hs[i] - hs[j]) > 0.7) continue;
          const min = this.radius[i] + this.radius[j] + GAP, dist = Math.hypot(dx, dz) || 0.001;
          if (dist >= min) continue;
          // El del visitante y los que están sentados no se mueven: los demás se corren.
          const fa = i === 0 || this.seated(a), fb = this.seated(b);
          if (fa && fb) continue;
          const ux = dx / dist, uz = dz / dist, push = min - dist, ka = fa ? 0 : fb ? 1 : 0.5, kb = 1 - ka;
          const around = pass === 0 && moving && (moving[i] || moving[j]) ? slide : 0;
          a.x -= (ux * push + -uz * around) * ka;
          a.z -= (uz * push + ux * around) * ka;
          b.x += (ux * push + -uz * around) * kb;
          b.z += (uz * push + ux * around) * kb;
        }
      }
      for (let i = 1; i < ds.length; i++) offBooth(ds[i], this.toSeat(ds[i]));
    }
  }

  /** Dónde estaba cada uno al empezar el frame (x, z) y cuánto quería caminar. */
  private prev: number[] = [];
  private wanted: number[] = [];
  /**
   * Nadie sube ni baja de un salto: si lo que se movió en este frame (caminando o empujado) lo
   * deja a otra altura, se queda con la parte del movimiento que no cambia de nivel. Así el
   * borde del palco y el costado de la escalera funcionan como paredes.
   */
  private keepLevel(dt: number) {
    const ds = this.dancers, prev = this.prev;
    ds.forEach((d, i) => {
      const x0 = prev[i * 2], z0 = prev[i * 2 + 1], h0 = floorAt(x0, z0);
      // (El que ya estaba arrimado a un borde puede moverse igual, mientras no cambie de nivel: si no, quedaría clavado.)
      const loose = !fits(x0, z0, h0);
      const ok = (x: number, z: number) => (loose ? Math.abs(floorAt(x, z) - h0) <= STEP_UP : fits(x, z, h0));
      if (!ok(d.x, d.z)) {
        if (ok(d.x, z0)) d.z = z0;
        else if (ok(x0, d.z)) d.x = x0;
        else {
          d.x = x0;
          d.z = z0;
        }
      }
      // El que pasea y no avanza (quedó contra un borde o trabado con otro) prueba con otro lado.
      if (i === 0 && this.mine) return;
      const want = this.wanted[i] ?? 0;
      d.stall = want > 0 && Math.hypot(d.x - x0, d.z - z0) < want * 0.3 ? d.stall + dt : 0;
      // (El que va de viaje, con escaleras por delante, aguanta más antes de cambiar de idea.)
      if (d.stall > (d.path.length ? 6 : 2.5)) {
        d.stall = 0;
        // Trabado cerca de un punto de paso (hay gente parada justo ahí): lo da por pasado y sigue viaje.
        // (En una escalera no: ahí el punto que sigue puede quedar del otro lado de un escalón.)
        const next = Math.hypot(d.tx - d.x, d.tz - d.z) < 1.5 && Math.abs(floorAt(d.tx, d.tz) - floorAt(d.x, d.z)) < 0.4 ? d.path.shift() : undefined;
        if (next) return void Object.assign(d, { tx: next.x, tz: next.z });
        d.path = [];
        d.tx = d.x;
        d.tz = d.z;
        // (El que está en una ronda se queda ahí, un poco corrido, hasta que se desarme.)
        if (!d.group) d.wait = 0;
      }
    });
  }

  /**
   * Un paso del paseo: cada uno va bailando hasta algún lugar del boliche (mirando para donde
   * camina, subiendo o bajando por la escalera si hace falta), se queda un rato de cara a la
   * cabina o a quien fue a buscar, y elige otro. Cada tanto se juntan de a varios en una ronda (`mingle`). Los hay inquietos y los hay plantados. Se
   * esquivan entre ellos y no pisan la cabina. El primero, si es el del visitante, no pasea: va
   * adonde lo mandan, y los demás le abren paso.
   */
  wander(dt: number, energy: number) {
    if (!this.roam || this.solo) return;
    const ds = this.dancers;
    const speed = 1.0 * (0.25 + 0.75 * Math.min(1, energy));
    this.mingle(dt);
    const moving: boolean[] = [false];
    ds.forEach((d, i) => {
      this.prev[i * 2] = d.x;
      this.prev[i * 2 + 1] = d.z;
    });
    // Las acciones corren su tiempo; a los que pasean cada tanto les pinta hacer una, parados.
    ds.forEach((d, i) => {
      if (d.act) {
        d.actT += dt;
        if (d.actT >= ACTION_SECONDS[d.act]) d.act = 0;
      } else if (!(i === 0 && this.mine) && d.walk < 0.1 && (d.mood -= dt) <= 0) {
        const pick = Math.random();
        d.act = pick < 0.34 ? FUMAR : pick < 0.68 ? AGUA : pick < 0.8 ? SALUDO : SALTO;
        d.actT = 0;
        d.mood = 30 + Math.random() * 80;
      }
    });
    const me = ds[0];
    this.walking = false;
    if (this.mine && me) {
      const v = this.vel;
      let dx = me.tx - me.x, dz = me.tz - me.z, far = Math.hypot(dx, dz);
      // Llegó a un punto de paso: sigue al próximo sin frenar.
      if (far < 0.35 && me.path.length) {
        const next = me.path.shift()!;
        me.tx = next.x;
        me.tz = next.z;
        dx = me.tx - me.x;
        dz = me.tz - me.z;
        far = Math.hypot(dx, dz);
      }
      // Va hacia el destino acelerando de a poco, y al llegar afloja en vez de clavarse.
      const want = far > 0.04 ? MY_SPEED * (me.path.length ? 1 : Math.min(1, far / 0.55)) : 0;
      const k = Math.min(1, dt * 9);
      v.x += ((far ? dx / far : 0) * want - v.x) * k;
      v.z += ((far ? dz / far : 0) * want - v.z) * k;
      const speed = Math.hypot(v.x, v.z);
      if (speed > 0.05) {
        const step = speed * dt, x0 = me.x, z0 = me.z;
        me.x += v.x * dt;
        me.z += v.z * dt;
        offBooth(me, this.toSeat(me));
        // Trabado contra la cabina: la rodea por el costado que tiene más cerca.
        if (far > 0.3 && Math.hypot(me.x - x0, me.z - z0) < step * 0.3) me.x += Math.sign(me.x || me.tx || 1) * step;
        // Mira para donde va (cuando ya casi frenó, se queda como estaba).
        if (speed > 0.35) me.yaw += turnTo(me.yaw, Math.atan2(v.x, v.z)) * Math.min(1, dt * 11);
        // Llegando al sillón, se da vuelta para sentarse.
        if (me.place && far < 0.6) me.yaw += turnTo(me.yaw, me.place.yaw) * Math.min(1, dt * 8);
        me.stride += (step * Math.PI) / MY_STEP;
        this.walking = moving[0] = speed > 0.25;
      } else v.x = v.z = 0;
      me.walk += (Math.min(1, speed / 1.2) - me.walk) * Math.min(1, dt * 10);
    }
    for (let i = 1; i < ds.length; i++) {
      const d = ds[i];
      let dx = d.tx - d.x, dz = d.tz - d.z, far = Math.hypot(dx, dz);
      // (Los puntos de paso no hace falta pisarlos justo: con pasar cerca alcanza.)
      if (far < 0.6 && d.path.length) {
        const next = d.path.shift()!;
        d.tx = next.x;
        d.tz = next.z;
        dx = d.tx - d.x;
        dz = d.tz - d.z;
        far = Math.hypot(dx, dz);
      }
      // El rato que se queda bailando en un lugar corre recién cuando llega (subir a un palco lleva lo suyo).
      if (far <= 0.15 && !d.path.length && !d.group) {
        d.wait -= dt;
        // Llegó a la barra, al pasillo, al espejo: hace lo suyo.
        if (d.then && !d.act) Object.assign(d, { act: d.then, actT: 0, then: 0, mood: 20 + Math.random() * 30 });
      }
      if (d.wait <= 0 && !d.group) {
        // El que sube se queda un buen rato arriba: el viaje es largo, y si no los palcos quedan vacíos.
        const up = high(this.pick(d, i));
        d.wait = ((7 + Math.random() * 14) / d.pace) * (d.place ? d.place.stay : up ? 2 : 1);
        this.wanted[i] = 0;
        continue;
      }
      const go = far > 0.15 ? Math.min(speed * d.pace * dt, far) / far : 0;
      moving[i] = go > 0;
      this.wanted[i] = far * go;
      d.x += dx * go;
      d.z += dz * go;
      d.stride += (far * go * Math.PI) / STEP;
      d.walk += ((go ? 0.85 : 0) - d.walk) * Math.min(1, dt * 5);
      // Caminando mira para donde va; al llegar se acomoda de a poco.
      d.yaw += turnTo(d.yaw, go ? Math.atan2(dx, dz) : this.facing(d)) * Math.min(1, dt * (go ? 4 : 2));
    }
    this.separate(moving, speed * dt * 0.8);
    this.keepLevel(dt);
  }

  /** Cambia el look de un bailarín sin rearmar la pista (vista previa del creador). */
  setLook(i: number, look: Look, name?: string) {
    const d = this.dancers[i];
    if (!d) return;
    d.look = look;
    if (name !== undefined) d.name = name;
    this.radius[i] = reach(look);
    this.paint();
  }

  /** Mostrar solo al primero (mientras se arma el personaje, para verlo sin gente alrededor). */
  setSolo(solo: boolean) {
    this.solo = solo;
    this.paint();
  }

  /** Pone al bailarín `i` en un lugar exacto, mirando para donde se le diga (la fila de afuera). */
  place(i: number, x: number, z: number, yaw: number) {
    const d = this.dancers[i];
    if (d) Object.assign(d, { x, z, yaw });
  }

  /** Pone al bailarín `i` en un lugar exacto, de frente y sin variaciones (para exportarlo). */
  pin(i: number, x: number, z: number) {
    const d = this.dancers[i];
    if (d) Object.assign(d, { x, z, yaw: 0, phase: 0, vary: 1 });
  }

  /** Escala total del bailarín `i` (1 = cuerpo normal). */
  scaleOf(i: number) {
    const d = this.dancers[i];
    return d ? (BUILDS[d.look.cuerpo] ?? BUILDS[0]).h * d.vary : 1;
  }

  private shown() {
    return this.solo ? this.dancers.slice(0, 1) : this.dancers;
  }

  /** Colores y cantidades por malla (cuando cambia quién baila o cómo se ve). */
  private paint() {
    const c = new THREE.Color();
    for (const p of this.piezas.values()) p.n = 0;
    for (const d of this.shown()) {
      d.ropa = vestir(d.look).map((x) => ({ ...x, p: this.pieza(x), suelta: seSuelta(x) }));
      for (const x of d.ropa) {
        c.set(x.color);
        // El casillero de la estampa viaja sumado al rojo (ver TELA en psxMaterial.ts).
        if (x.estampa) c.r += x.estampa * 2;
        for (let k = DOBLE[x.en] ? 2 : 1; k; k--) x.p.malla.setColorAt(x.p.n++, c);
      }
    }
    // (Cuántas se dibujan de cada una; las de prendas que no lleva nadie quedan en cero.)
    for (const p of this.piezas.values()) p.malla.count = p.n;
    for (const m of this.all) if (m.instanceColor) m.instanceColor.needsUpdate = true;
  }

  // Temporales para no generar basura en cada frame.
  private pose = makePose();
  /** Matriz que no dibuja nada (para esconder una pieza sin correr de lugar a las demás). */
  private hidden = new THREE.Matrix4().makeScale(0, 0, 0);
  /** Para apuntar el pucho: dónde lo agarra la mano, dónde está la boca, y para dónde es arriba. */
  private grip = new THREE.Vector3();
  private lips = new THREE.Vector3();
  private up = new THREE.Vector3(0, 1, 0);
  /** Para la botella: los ejes de la cabeza y para dónde va el fondo. */
  private ax = new THREE.Vector3();
  private ay = new THREE.Vector3();
  private az = new THREE.Vector3();
  private dir = new THREE.Vector3();
  private root = new THREE.Matrix4();
  private joint = new THREE.Matrix4();
  private local = new THREE.Matrix4();
  private out = new THREE.Matrix4();
  private euler = new THREE.Euler();
  /** Primero el giro y después la inclinación: se inclina para donde mira. */
  private rootEuler = new THREE.Euler(0, 0, 0, 'YXZ');
  private pos = new THREE.Vector3();
  private quat = new THREE.Quaternion();
  private scale = new THREE.Vector3();

  /** joint = parent · traslación · rotación (una articulación, sin escala). */
  private bend(parent: THREE.Matrix4, x: number, y: number, z: number, rx: number, ry: number, rz: number) {
    this.local.makeRotationFromEuler(this.euler.set(rx, ry, rz));
    this.local.setPosition(x, y, z);
    return this.joint.multiplyMatrices(parent, this.local);
  }

  /** Matriz de la articulación actual con el grosor de la parte (la escala va al final: no deforma). */
  private sized(sx: number, sy: number, sz: number) {
    return this.out.copy(this.joint).scale(this.scale.set(sx, sy, sz));
  }

  /** Brazo o pierna: deja la matriz de la parte de arriba en `a` y la de abajo (con la mano o el pie) en `b`. */
  private limb(a: THREE.Matrix4, b: THREE.Matrix4, x: number, y: number, len: number, rx: number, rz: number, bendX: number, thick: number) {
    this.bend(this.root, x, y, 0, rx, 0, rz);
    a.copy(this.sized(thick, 1, thick));
    this.bend(this.out.copy(this.joint), 0, -len, 0, bendX, 0, 0);
    b.copy(this.sized(thick, 1, thick));
  }

  /** Las partes del cuerpo del que se está armando: [izquierda, derecha] o una sola. */
  private partes = {
    torso: [new THREE.Matrix4()],
    cabeza: [new THREE.Matrix4()],
    brazo: [new THREE.Matrix4(), new THREE.Matrix4()],
    antebrazo: [new THREE.Matrix4(), new THREE.Matrix4()],
    muslo: [new THREE.Matrix4(), new THREE.Matrix4()],
    canilla: [new THREE.Matrix4(), new THREE.Matrix4()],
    mano: [new THREE.Matrix4()],
  };

  /**
   * @param beats tiempo de baile en beats (avanza solo mientras suena la música)
   * @param energy 0 = parados meciéndose, 1 = bailando a full
   * @param t tiempo en segundos (para el vaivén cuando no hay música)
   */
  update(beats: number, energy: number, t: number) {
    const e = energy;
    const p = this.pose;
    for (const x of this.piezas.values()) x.n = 0;
    this.cigs.count = this.bottles.count = this.puffs.count = 0;
    this.shown().forEach((d, i) => {
      const l = d.look;
      const b = BUILDS[l.cuerpo] ?? BUILDS[0];
      // Los que bailan van casi a la par; los de la fila, cada uno a su tiempo.
      dance(l.baile, beats + d.phase * (l.baile >= EN_LA_FILA ? 1.7 : 0.012), e, p);
      // El que va caminando da pasos de verdad (el del visitante, más largos).
      // En el drop, manos arriba (el que va caminando o está en otra, no).
      if (this.hype > 0.01 && l.baile < EN_LA_FILA && !this.solo) hype(p, beats, this.hype * (1 - Math.min(1, d.walk)), d.phase);
      if (d.walk > 0.01 && !this.solo) stride(p, d.stride, d.walk, i === 0 && this.mine ? 0.62 : 0.36);
      const doing = this.solo || d.actT <= 0 ? 0 : d.act;
      if (doing) action(p, doing, d.actT);
      // Sentado en un sillón: las piernas para adelante y la cadera en el asiento; de la cintura para arriba sigue bailando.
      if (this.roam && !this.solo && this.seated(d)) {
        p.tL = p.tR = -1.45;
        p.kL = p.kR = 1.4;
        p.tLz = p.tRz = 0;
        p.hop = 0;
        p.lean = -0.12;
        p.sway *= 0.3;
        p.roll *= 0.3;
        p.yaw *= 0.4;
      }
      // En el creador gira despacio para verlo de todos lados (o mira para donde lo dejaron).
      const facing = this.solo ? (this.spin ?? Math.sin(t * 0.7) * 0.9) : d.yaw + Math.sin(t * 0.9 + d.phase) * 0.08 * (1 - e);
      const h = b.h * d.vary;
      // Al doblar las rodillas baja la cadera, así el pie que apoya no queda flotando.
      const footL = THIGH * Math.cos(p.tL) + (SHIN + SHOE) * Math.cos(p.tL + p.kL);
      const footR = THIGH * Math.cos(p.tR) + (SHIN + SHOE) * Math.cos(p.tR + p.kR);
      const lift = (l.calzado === PLATAFORMAS ? PLATFORM : 0) - (HIP_Y - Math.max(footL, footR));
      // En un palco (o subiendo la escalera) todo el raro va más arriba.
      const y = p.hop * h + lift * h + (this.roam ? floorAt(d.x, d.z) : 0);
      this.root.compose(this.pos.set(d.x + p.sway * h, y, d.z), this.quat.setFromEuler(this.rootEuler.set(p.lean, facing + p.yaw, p.roll)), this.scale.set(h, h, h));

      const hip = 0.1 * b.w, shoulder = 0.2 * b.w + 0.055 * b.limb;
      const q = this.partes, head = q.cabeza[0], hand = q.antebrazo[1];
      this.limb(q.muslo[0], q.canilla[0], hip, HIP_Y, THIGH, p.tL, p.tLz, p.kL, b.limb);
      this.limb(q.muslo[1], q.canilla[1], -hip, HIP_Y, THIGH, p.tR, p.tRz, p.kR, b.limb);
      this.limb(q.brazo[0], q.antebrazo[0], shoulder, SHOULDER_Y, UPPER, p.aLx, p.aLz, p.eL, b.limb);
      this.limb(q.brazo[1], q.antebrazo[1], -shoulder, SHOULDER_Y, UPPER, p.aRx, p.aRz, p.eR, b.limb);
      q.mano[0].copy(hand);
      // Fumando o tomando, en esa mano va el pucho o la botella (lo que llevaba se guarda un rato).
      const busy = doing === FUMAR || doing === AGUA;
      // De dónde sale el pucho: entre los dedos.
      if (doing === FUMAR) this.grip.set(0, HAND_Y - 0.04, 0.02).applyMatrix4(hand);
      if (doing === AGUA) this.grip.set(0, HAND_Y, 0.04).applyMatrix4(hand);
      q.torso[0].copy(this.root).scale(this.scale.set(b.w, 1, b.d));
      this.bend(this.root, 0, NECK_Y, 0, p.headRx, p.headRy, 0);
      head.copy(this.sized(b.head, b.head, b.head));
      for (const x of d.ropa) {
        const m = q[x.en];
        for (let k = 0; k < m.length; k++) x.p.malla.setMatrixAt(x.p.n++, busy && x.suelta && k === m.length - 1 ? this.hidden : m[k]);
      }
      d.headY = y + (NECK_Y + 0.3 * b.head) * h;
      // La boca, donde esté la cabeza de verdad: el baile lo puede tener girado, inclinado o corrido.
      if (doing === FUMAR || doing === AGUA) this.lips.set(0, 0.1, 0.16).applyMatrix4(head);
      if (doing === AGUA && this.bottles.count < PROPS) {
        // La botella sale parada en la mano, el pico va a la boca y el fondo se levanta a medida
        // que toma. Se arma con los ejes de la cabeza: así emboca aunque el baile la tenga torcida.
        const reach = sipReach(d.actT), k = reach * reach * (3 - 2 * reach), a = -0.15 + 0.5 * sipTip(d.actT);
        this.ax.setFromMatrixColumn(head, 0).normalize();
        this.ay.setFromMatrixColumn(head, 1).normalize();
        this.az.setFromMatrixColumn(head, 2).normalize();
        this.az.multiplyScalar(Math.cos(a)).addScaledVector(this.ay, Math.sin(a));
        this.dir.set(0, -1, 0).lerp(this.az, k).normalize();
        // El pico: a media botella de la mano, y de ahí a los labios.
        this.pos.copy(this.grip).addScaledVector(this.dir, -0.1 * h).lerp(this.lips, k);
        this.az.copy(this.dir).negate();
        this.ay.crossVectors(this.az, this.ax).normalize();
        this.ax.crossVectors(this.ay, this.az);
        // Aparece y se guarda de a poco, no de golpe.
        const s = h * Math.min(1, d.actT / 0.2, (ACTION_SECONDS[AGUA] - d.actT) / 0.2);
        this.out.makeBasis(this.ax, this.ay, this.az).scale(this.scale.set(s, s, s)).setPosition(this.pos);
        this.bottles.setMatrixAt(this.bottles.count++, this.out);
      }
      const mouthYaw = facing + p.yaw + p.headRy;
      if (doing === FUMAR && this.cigs.count < PROPS) {
        // El pucho apunta siempre de la mano a la boca: el filtro del lado de la cara y la brasa
        // del otro, esté el brazo como esté.
        this.out.lookAt(this.lips, this.grip, this.up).scale(this.scale.set(h, h, h)).setPosition(this.grip);
        this.cigs.setMatrixAt(this.cigs.count++, this.out);
      }
      // El humo: después de cada pitada salen tres bocanadas que suben y se agrandan.
      if (doing === FUMAR) {
        const u = ((d.actT % 2.6) / 2.6 - 0.5) / 0.45;
        for (let k = 0; k < 3 && u > 0 && u < 1 && this.puffs.count < PROPS * 3; k++) {
          const age = Math.min(1, u + k * 0.18), size = (0.05 + 0.13 * age) * (1 - 0.6 * Math.max(0, age - 0.7) / 0.3);
          const out = 0.04 + age * 0.35 + k * 0.05;
          this.out.makeScale(size, size, size).setPosition(this.lips.x + Math.sin(mouthYaw) * out, this.lips.y + 0.08 * h + age * 0.45 + k * 0.06, this.lips.z + Math.cos(mouthYaw) * out);
          this.puffs.setMatrixAt(this.puffs.count++, this.out);
        }
      }
    });
    for (const m of this.all) {
      if (m.count) m.instanceMatrix.needsUpdate = true;
      // Las prendas que no lleva nadie no se dibujan (vacías, igual costaban una llamada cada una).
      m.visible = m.count > 0;
    }
  }

  /** Posición de arriba de la cabeza del bailarín `i` (para colgarle el nombre). */
  headTop(i: number, out: THREE.Vector3) {
    const d = this.dancers[i];
    if (!d) return null;
    const l = d.look;
    const extra = l.accesorio ? (ACC_TOP[l.accesorio] ?? 0.16) : l.pelo === AFRO || l.pelo === RODETES || l.pelo === PUAS || l.pelo === PARADO ? 0.2 : 0.04;
    return out.set(d.x, d.headY + extra * (BUILDS[l.cuerpo] ?? BUILDS[0]).head, d.z);
  }

  /** En qué lugar de la pista está el raro con ese id (-1 = no está entre los que se ven). */
  indexOf(id: string) {
    return this.dancers.findIndex((d) => d.id === id);
  }

  nameOf(i: number) {
    return this.dancers[i]?.name ?? '';
  }

  phraseOf(i: number) {
    return this.dancers[i]?.phrase ?? '';
  }
}
