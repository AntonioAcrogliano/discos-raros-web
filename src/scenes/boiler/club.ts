import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Music } from './luces';
import {
  DR,
  DR_CYCLE,
  LOGO_ASPECT,
  type PSXMaterial,
  box,
  makeCanvas,
  makeLogoCanvas,
  makePSXMaterial,
  makeRecordTexture,
  psxUniforms,
  setPSXMap,
  toPSXTexture,
} from '../../style-kit';
import { type Modelo, cargarModelo } from '../../style-kit/modelo';

/** Medidas del club (metros). La cámara mira hacia -z: cabina adelante, pista atrás, tele al fondo. */
export const CLUB = {
  halfW: 16,
  backZ: -12.5,
  frontZ: 9.6,
  ceilY: 7.8,
  boothZ: 2.5,
  boothH: 1.0,
  djZ: 1.86,
  tele: { x: 0, y: 5.5, z: -12.32, w: 7.2, h: 4.05 },
};

/**
 * Los palcos: un nivel levantado en U, contra la pared del fondo y las dos de los costados, al
 * que se sube por una escalera en la punta de cada brazo (del lado de la entrada). Son macizos:
 * abajo no se camina, así que la altura del piso depende solo de dónde se está parado.
 */
export const PALCO = {
  /** Altura del piso de arriba. */
  h: 1.5,
  /** Cuánto se meten hacia adentro desde la pared (el del fondo y los de los costados). */
  deep: 4.2,
  /** Hasta dónde llegan los brazos (z); de ahí baja la escalera, hacia la entrada. */
  frontZ: 3.0,
  stairs: 2.8,
};

/** Ancho de cada brazo del palco, desde la pared. */
export const ARM = PALCO.deep;

/** La barra: en el palco del fondo, a la derecha de la tele, de frente a la pista. El barman atiende de espaldas a la pared. */
export const BARRA = { x0: 4.8, x1: 11.8, front: -10.95, h: 1.05, barmanZ: -12.0 };

/**
 * El pasillo del fondo: sale por la pared, a la izquierda de la tele, a la altura del palco, y
 * termina en el baño. `end` es donde arranca el baño. Ninguno de los dos se ve desde la pista:
 * hay que ir.
 */
export const PASILLO = { x: -8, halfW: 1.6, end: -17.5, ceil: PALCO.h + 3.5 };
/** El baño, al final del pasillo: los cubículos contra la pared de la izquierda (hasta `stalls`) y las piletas contra la del fondo. */
export const BANO = { x0: -12, x1: -4, back: -21.5, stalls: -10.8, sinks: { x0: -10.2, x1: -5.0, deep: 0.55 } };

/**
 * Sillones y mesas altas en los brazos del palco: los sillones contra la pared, entre las
 * pilastras; las mesas cerca de la baranda (z de cada uno).
 */
export const LOUNGE = { sofas: [-9.1, -5.9, -2.7], sofaLen: 2.4, seatX: CLUB.halfW - 0.65, tables: [-11.9, 0.9], tableX: CLUB.halfW - ARM + 0.9, tableR: 0.32 };

/**
 * El sótano: un cuarto abajo del fondo del boliche, con dos caños. Se baja por una escalera que
 * sale de la pared derecha del pasillo y va derecho hacia la derecha (`ESCALERA`).
 */
export const SOTANO = { x0: -0.4, x1: 11.6, z0: -22, z1: -14, y: -3.0, ceil: 0.6, poles: [[3.4, -18.8], [7.8, -18.8]] as [number, number][] };
export const ESCALERA = { x0: PASILLO.x + PASILLO.halfW, x1: SOTANO.x0, z0: -16.8, z1: -14.8 };

/** ¿Está atrás de la pared del fondo (en el pasillo, el baño o el sótano)? */
export const inBack = (z: number) => z < CLUB.backZ;
/** ¿Está en el sótano o en su escalera? */
export const inCellar = (x: number, z: number) => inBack(z) && x > ESCALERA.x0;

/**
 * La caja en la que está un punto (la cámara no sale de ahí): el salón, o el pasillo y el baño.
 * Desde el pasillo, la cámara puede quedar en el salón, mirando por la puerta.
 */
export function roomAt(x: number, z: number) {
  const { halfW, backZ, frontZ, ceilY } = CLUB;
  if (!inBack(z)) return { x0: -halfW, x1: halfW, z0: backZ, z1: frontZ, y1: ceilY };
  if (inCellar(x, z)) {
    // En la escalera, la cámara puede quedar arriba, en el pasillo; abajo, no sale del sótano.
    if (x < SOTANO.x0) return { x0: PASILLO.x - PASILLO.halfW, x1: SOTANO.x1, z0: ESCALERA.z0, z1: ESCALERA.z1, y1: PASILLO.ceil };
    return { x0: ESCALERA.x0, x1: SOTANO.x1, z0: SOTANO.z0, z1: SOTANO.z1, y1: SOTANO.ceil };
  }
  const door = Math.abs(x - PASILLO.x) < PASILLO.halfW;
  if (z > PASILLO.end) return { x0: PASILLO.x - PASILLO.halfW, x1: PASILLO.x + PASILLO.halfW, z0: BANO.back, z1: frontZ, y1: PASILLO.ceil };
  return { x0: BANO.x0, x1: BANO.x1, z0: BANO.back, z1: door ? frontZ : PASILLO.end, y1: PASILLO.ceil };
}

/** Altura del piso en un punto del boliche: 0 en la pista, `PALCO.h` arriba, y lo que toque en las escaleras. */
export function floorAt(x: number, z: number) {
  if (inBack(z)) {
    // Atrás: el sótano, su escalera (que baja derecho hacia la derecha) o, si no, la altura del palco.
    if (x >= SOTANO.x0 && x <= SOTANO.x1 && z >= SOTANO.z0 && z <= SOTANO.z1) return SOTANO.y;
    if (x > ESCALERA.x0 && x < ESCALERA.x1 && z >= ESCALERA.z0 && z <= ESCALERA.z1) return PALCO.h + ((SOTANO.y - PALCO.h) * (x - ESCALERA.x0)) / (ESCALERA.x1 - ESCALERA.x0);
    return PALCO.h;
  }
  if (z <= CLUB.backZ + PALCO.deep) return PALCO.h;
  if (Math.abs(x) >= CLUB.halfW - ARM) {
    if (z <= PALCO.frontZ) return PALCO.h;
    if (z < PALCO.frontZ + PALCO.stairs) return PALCO.h * (1 - (z - PALCO.frontZ) / PALCO.stairs);
  }
  return 0;
}

export interface Club {
  group: THREE.Group;
  /** Cabina y parlantes: se esconden mientras se crea un personaje, para verlo de cerca. */
  booth: THREE.Group;
  /** Haces, charcos de luz y brillitos de la bola: se apagan en el creador, que si no tiñen al personaje y no se ven los colores. */
  fx: THREE.Group;
  /** Pasillo y baño, y lo quieto del sótano: se prenden cuando se pueden ver. */
  atras: THREE.Group;
  sotano: THREE.Group;
  /** La luz del boliche: la violeta de siempre, que late un poco con el bombo. La aplica el boiler. */
  light: { ambient: THREE.Color; key: THREE.Color; fog: THREE.Color };
  /** ¿Ya bajó el modelo de Blender? (mientras tanto se ve una obra gruesa) */
  listo(): boolean;
  /**
   * @param beats tiempo de baile en beats · @param energy 0–1 · @param t segundos
   * @param music lo que suena de verdad, si el set está analizado (luces.ts): ahí el bombo y los platillos salen de la música.
   */
  update(beats: number, energy: number, t: number, music?: Music | null): void;
}

const TAU = Math.PI * 2;

/** Material de luz: no pinta, suma (haces, charcos en el piso, resplandor de los tubos). */
export function glow(color: THREE.ColorRepresentation, opacity: number, map?: THREE.Texture) {
  const m = makePSXMaterial({ color, map, lit: false, opacity, side: THREE.DoubleSide });
  m.blending = THREE.AdditiveBlending;
  return m;
}

let halo: THREE.Texture | null = null;
/** Un resplandor redondo, en escalones (como lo haría la Play): negro en el borde, que sumado no pinta. */
export function resplandor() {
  if (halo) return halo;
  const N = 32, { canvas, ctx } = makeCanvas(N, N);
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const r = Math.hypot(x + 0.5 - N / 2, y + 0.5 - N / 2) / (N / 2);
      const v = Math.round(255 * Math.min(1, Math.max(0, Math.round((1 - r) ** 2 * 14 + (((x + y) % 2) - 0.5) * 0.6) / 14)));
      ctx.fillStyle = `rgb(${v},${v},${v})`;
      ctx.fillRect(x, y, 1, 1);
    }
  }
  return (halo = toPSXTexture(canvas));
}

let rayo: THREE.Texture | null = null;
/** El degradé de un haz: fuerte arriba, donde sale del foco, y se pierde llegando al piso. */
export function haz() {
  if (rayo) return rayo;
  const N = 32, { canvas, ctx } = makeCanvas(2, N);
  for (let y = 0; y < N; y++) {
    const v = Math.round(255 * (0.14 + 0.86 * (1 - y / (N - 1)) ** 1.6));
    ctx.fillStyle = `rgb(${v},${v},${v})`;
    ctx.fillRect(0, y, 2, 1);
  }
  return (rayo = toPSXTexture(canvas));
}

/** Los espejitos de la bola. */
function espejitos() {
  const { canvas, ctx } = makeCanvas(64, 32);
  let seed = 11;
  const r = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  ctx.fillStyle = '#4a4a5c';
  ctx.fillRect(0, 0, 64, 32);
  for (let y = 0; y < 32; y += 4) {
    for (let x = 0; x < 64; x += 4) {
      ctx.fillStyle = ['#ffffff', '#c8d0e8', '#8f98b8', '#ffd0e4', '#fff0a0', '#a0e8c8', '#6a7090'][Math.floor(r() * 7)];
      ctx.fillRect(x, y, 3, 3);
    }
  }
  return toPSXTexture(canvas);
}

/**
 * Junta las mallas quietas de `parent` que comparten material en una sola: muchas menos llamadas
 * de dibujo (importa en el celu). Los colores que laten siguen andando: van en el material.
 * Quedan como están las de `keep` (las que se mueven o se prenden y apagan), los grupos, las de
 * varios materiales y los resplandores, que se dibujan en su orden.
 */
export function bake(parent: THREE.Object3D, keep: THREE.Object3D[] = []) {
  const byMat = new Map<THREE.Material, THREE.BufferGeometry[]>();
  for (const o of [...parent.children]) {
    const m = o as THREE.Mesh;
    if (!m.isMesh || Array.isArray(m.material) || m.renderOrder || keep.includes(m)) continue;
    m.updateMatrix();
    const g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
    byMat.set(m.material, [...(byMat.get(m.material) ?? []), g.applyMatrix4(m.matrix)]);
    parent.remove(m);
  }
  for (const [mat, geos] of byMat) parent.add(new THREE.Mesh(mergeGeometries(geos)!, mat));
  return parent;
}

export function buildClub(): Club {
  const group = new THREE.Group();
  const booth = new THREE.Group();
  const fx = new THREE.Group();
  const sotano = new THREE.Group();
  group.add(booth, fx);
  const updaters: ((beats: number, energy: number, t: number) => void)[] = [];
  const { halfW, backZ, frontZ, ceilY } = CLUB;
  const depth = frontZ - backZ;

  // El golpe del bombo, que comparten todas las luces, y la luz general que late con él.
  let kick = 0;
  let music: Music | null = null;
  const light = { ambient: new THREE.Color(), key: new THREE.Color(), fog: new THREE.Color('#120a1f') };
  /** El color que baña el boliche: cambia cada cuatro beats y tiñe la luz general, como los tachos de un boliche. */
  const wash = new THREE.Color(DR_CYCLE[0]), washTo = new THREE.Color();
  /** Las cegadoras de atrás de la pista (0–1): pegan con el bombo cuando el tema está arriba. */
  let blind = 0;
  updaters.push((beats, energy) => {
    kick = music ? music.kick : Math.max(0, 1 - (beats - Math.floor(beats)) * 2.5) * energy;
    wash.lerp(washTo.set(DR_CYCLE[Math.floor(beats / 4) % DR_CYCLE.length]), 0.12);
    // Con el tema arriba, o en la segunda mitad de cada frase de 16 si no se sabe qué suena.
    const up = music ? Math.max(0, Math.min(1, (music.loud - 0.62) * 5)) : energy > 0.8 && Math.floor(beats / 8) % 2 ? 1 : 0;
    blind = kick * kick * up;
    // Más oscuro entre golpe y golpe, y cada bombo prende el salón del color del momento.
    const dark = 1 - 0.3 * Math.min(1, energy), hit = 0.3 * kick + 0.1 * blind;
    light.ambient.setRGB(0.4 * dark + wash.r * hit, 0.36 * dark + wash.g * hit, 0.5 * dark + wash.b * hit);
    light.key.setRGB(0.62, 0.58, 0.56).multiplyScalar(dark + 0.35 * kick + 0.25 * blind);
    light.fog.set('#120a1f').lerp(wash, 0.07 * kick);
    psxUniforms.uHorneada.value = 0.92 + 0.16 * kick;
  });

  // --- Pista: baldosas que cambian de color con el beat ------------------------------
  // Una sola textura con 4×4 píxeles por baldosa, que se redibuja en cada beat.
  const TX = Math.round(halfW * 2), TZ = Math.round(depth), PX = 8;
  const floorCv = makeCanvas(TX * PX, TZ * PX);
  const floorTex = toPSXTexture(floorCv.canvas);
  const floorGeo = new THREE.PlaneGeometry(halfW * 2, depth, TX, TZ);
  const floor = new THREE.Mesh(floorGeo, makePSXMaterial({ map: floorTex, lit: false }));
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0, 0, (frontZ + backZ) / 2);
  group.add(floor);
  let lastBeat = NaN;
  /** Cada baldosa: vidrio con el borde oscuro y más luz en el medio. Se tiñe multiplicando. */
  const vidrio = makeCanvas(PX, PX);
  for (let y = 0; y < PX; y++) {
    for (let x = 0; x < PX; x++) {
      const d = Math.max(Math.abs(x - 3), Math.abs(y - 3));
      vidrio.ctx.fillStyle = x === PX - 1 || y === PX - 1 ? 'rgba(0,0,0,.92)' : `rgba(0,0,0,${[0, 0.08, 0.22, 0.42, 0.42][d]})`;
      vidrio.ctx.fillRect(x, y, 1, 1);
    }
  }
  const trama = floorCv.ctx.createPattern(vidrio.canvas, 'repeat')!;
  const tile = new THREE.Color();
  updaters.push((beats, energy) => {
    const beat = Math.floor(beats);
    if (beat === lastBeat) return;
    lastBeat = beat;
    const { ctx } = floorCv;
    for (let z = 0; z < TZ; z++) {
      for (let x = 0; x < TX; x++) {
        const i = x * 7 + z * 3 + 40;
        const on = (i + beat) % 3 === 0;
        tile.set(DR_CYCLE[(i + beat) % DR_CYCLE.length]).multiplyScalar(on ? 0.45 + 0.55 * energy : 0.13);
        ctx.fillStyle = `#${tile.getHexString()}`;
        ctx.fillRect(x * PX, z * PX, PX, PX);
      }
    }
    ctx.fillStyle = trama;
    ctx.fillRect(0, 0, TX * PX, TZ * PX);
    floorTex.needsUpdate = true;
  });

  // --- Lo quieto: hecho en Blender, con la luz horneada (scripts/blender/boliche.py) --------
  // Hasta que baja, la obra gruesa: paredes, techo y palcos lisos.
  const gruesa = new THREE.Group();
  {
    const muro = makePSXMaterial({ color: '#33244a', side: THREE.DoubleSide }), piso = makePSXMaterial({ color: '#3a2c50' });
    const plano = (w: number, h: number, x: number, y: number, z: number, ry: number, rx = 0) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h, Math.ceil(w / 2), Math.ceil(h / 2)), muro);
      m.position.set(x, y, z);
      m.rotation.set(rx, ry, 0);
      gruesa.add(m);
    };
    const cz = (frontZ + backZ) / 2;
    plano(halfW * 2, ceilY, 0, ceilY / 2, backZ, 0);
    for (const s of [-1, 1]) plano(depth, ceilY, s * halfW, ceilY / 2, cz, Math.PI / 2);
    plano(halfW * 2, depth, 0, ceilY, cz, 0, Math.PI / 2);
    gruesa.add(box(halfW * 2, PALCO.h, PALCO.deep, piso, 0, PALCO.h / 2, backZ + PALCO.deep / 2));
    const largo = PALCO.frontZ - backZ - PALCO.deep;
    for (const s of [-1, 1]) gruesa.add(box(ARM, PALCO.h, largo, piso, s * (halfW - ARM / 2), PALCO.h / 2, PALCO.frontZ - largo / 2));
    bake(gruesa);
  }
  group.add(gruesa);
  /** Lo de atrás de la pared del fondo (pasillo y baño): solo se dibuja si se puede ver. */
  const atras = new THREE.Group();
  group.add(atras);

  // Los tubos de neón de las pilastras: laten con el bombo.
  const tubes: { tube: PSXMaterial; halo: PSXMaterial; color: THREE.Color }[] = [];
  for (let i = 0; backZ + 1.8 + i * 3.2 < frontZ - 3; i++) {
    const z = backZ + 1.8 + i * 3.2;
    for (const s of [-1, 1]) {
      const color = new THREE.Color(DR_CYCLE[(i * 2 + (s > 0 ? 1 : 0)) % 4]);
      const tube = makePSXMaterial({ color, lit: false });
      const halo = glow(color, 0.1, resplandor());
      group.add(box(0.07, 1.9, 0.09, tube, s * (halfW - 0.42), 5.2, z));
      const h = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 3.4), halo);
      h.rotation.y = -s * (Math.PI / 2);
      h.position.set(s * (halfW - 0.47), 5.2, z);
      h.renderOrder = 1;
      group.add(h);
      tubes.push({ tube, halo, color });
    }
  }
  updaters.push((beats, energy) => {
    // Los de un lado laten con el bombo y los del otro a contratiempo (con los platillos, si se sabe qué suena).
    const off = music ? music.high : Math.max(0, 1 - (beats + 0.5 - Math.floor(beats + 0.5)) * 2.5) * energy;
    tubes.forEach(({ tube, halo, color }, i) => {
      const b = 0.35 + 0.65 * (i % 2 ? off : kick);
      tube.uniforms.uColor.value.copy(color).multiplyScalar(b);
      halo.uniforms.uOpacity.value = 0.02 + 0.12 * b;
    });
  });

  // --- Leds y carteles ------------------------------------------------------------------------
  /** Lo que no se mueve de acá para abajo: al final se junta por material. */
  const deco = new THREE.Group();
  const sideX = halfW - ARM, rearZ = backZ + PALCO.deep, armLen = PALCO.frontZ - rearZ;
  const edge = makeCanvas(32, 2);
  for (let i = 0; i < 32; i++) {
    edge.ctx.fillStyle = Math.floor(i / 2) % 2 ? DR.rojo : DR.amarillo;
    edge.ctx.fillRect(i, 0, 1, 2);
  }
  const edgeTex = toPSXTexture(edge.canvas);
  edgeTex.wrapS = THREE.RepeatWrapping;
  const edgeMat = makePSXMaterial({ map: edgeTex, lit: false });
  /** Franja de la marca en el canto de los palcos (como la de la cabina). */
  const trim = (len: number, x: number, z: number, turned: boolean) => {
    const geo = new THREE.PlaneGeometry(len, 0.09, Math.ceil(len / 2), 1);
    const uv = geo.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * len * 0.9);
    const m = new THREE.Mesh(geo, edgeMat);
    m.position.set(x, PALCO.h - 0.06, z);
    if (turned) m.rotation.y = x > 0 ? -Math.PI / 2 : Math.PI / 2;
    deco.add(m);
  };
  /** Los leds de los escalones: uno por escalón, compartido por todas las escaleras (el 1 es el de más arriba). */
  const STEPS = 9;
  const stepLeds = Array.from({ length: STEPS }, () => makePSXMaterial({ color: DR.amarillo, lit: false }));
  updaters.push((beats, energy) => {
    // Con cada bombo una ola de luz sube la escalera, del primer escalón al último.
    const color = DR_CYCLE[Math.floor(beats / 8) % DR_CYCLE.length];
    stepLeds.forEach((m, k) => {
      const ph = beats - (STEPS - k) / 18;
      const b = 0.22 + 0.78 * Math.pow(1 - (ph - Math.floor(ph)), 3) * Math.min(1, energy + 0.2);
      m.uniforms.uColor.value.set(color).multiplyScalar(b);
    });
  });
  trim(sideX * 2, 0, rearZ + 0.015, false);
  for (const s of [-1, 1]) {
    trim(armLen, s * (sideX - 0.015), rearZ + armLen / 2, true);
    // Una tira de led en el filo de cada escalón.
    for (let k = 0; k < STEPS; k++) {
      deco.add(box(ARM - 0.1, 0.03, 0.03, stepLeds[k], s * (halfW - ARM / 2), PALCO.h * (1 - (k + 0.5) / STEPS) - 0.03, PALCO.frontZ + (PALCO.stairs * (k + 1)) / STEPS + 0.03));
    }
  }

  /** Un cartel de neón de Blender: el resplandor de atrás y las letras, que comparten el titileo. */
  const neon = (m: Modelo, pieza: string, color: string, w: number, h: number, seed: number) => {
    const letras = m.pieza(pieza);
    const mat = makePSXMaterial({ color, lit: false }), halo = glow(color, 0.2, resplandor());
    letras.traverse((o) => (o as THREE.Mesh).isMesh && ((o as THREE.Mesh).material = mat));
    const brillo = new THREE.Mesh(new THREE.PlaneGeometry(w, h), halo);
    brillo.position.z = -0.03;
    brillo.renderOrder = 1;
    letras.add(brillo);
    flicker(mat, halo, seed, color);
    return letras;
  };
  /** Un neón que titila a veces (como los de verdad) y late un poco con el bombo. */
  const flicker = (mat: PSXMaterial, halo: PSXMaterial, seed: number, color: string) =>
    updaters.push((_b, _e, t) => {
const off = Math.sin(t * 0.37 + seed) > 0.985 && Math.sin(t * 31 + seed) > 0;
      const b = off ? 0.4 : 0.85 + 0.15 * kick;
      mat.uniforms.uColor.value.set(color).multiplyScalar(b);
      halo.uniforms.uOpacity.value = off ? 0.08 : 0.42 + 0.2 * kick;
    });

  // --- La barra: en el palco del fondo, de frente a la pista --------------------------------
  {
    const { x0, x1, front, h } = BARRA;
    const cx = (x0 + x1) / 2, len = x1 - x0, top = PALCO.h + h, cz = front - 0.275;
    const barLed = makePSXMaterial({ color: DR.rojo, lit: false });
    deco.add(box(len - 0.1, 0.04, 0.02, barLed, cx, PALCO.h + 0.05, front + 0.02));
    const barGlow = glow(DR.rojo, 0.1);
    const pool = new THREE.Mesh(new THREE.PlaneGeometry(len, 0.8), barGlow);
    pool.rotation.x = -Math.PI / 2;
    pool.position.set(cx, PALCO.h + 0.02, front + 0.4);
    pool.renderOrder = 1;
    fx.add(pool);
    const ledColor = new THREE.Color(DR.rojo);
    updaters.push(() => {
      barLed.uniforms.uColor.value.copy(ledColor).multiplyScalar(0.45 + 0.55 * kick);
      barGlow.uniforms.uOpacity.value = 0.04 + 0.1 * kick;
    });
    // Los conos de luz de las lámparas que cuelgan sobre la barra.
    for (const lx of [cx - 2.4, cx, cx + 2.4]) {
      const cone = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.62, 1.4, 8, 1, true).translate(0, -0.7, 0), glow('#ffc060', 0.2, haz()));
      cone.position.set(lx, top + 1.48, cz);
      cone.renderOrder = 2;
      fx.add(cone);
    }
  }

  // La velita de cada mesa alta.
  for (const s of [-1, 1]) {
    for (const z of LOUNGE.tables) {
      const halo = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 0.8), glow('#ffb040', 0.35, resplandor()));
      halo.position.set(s * LOUNGE.tableX, PALCO.h + 1.18, z);
      halo.rotation.y = s > 0 ? -Math.PI / 2 : Math.PI / 2;
      halo.renderOrder = 1;
      fx.add(halo);
    }
  }

  // El tubo del pasillo, que anda mal: titila todo el tiempo.
  {
    const { x: px, halfW: hw, end, ceil } = PASILLO;
    const len = backZ - end;
    const tube = makePSXMaterial({ color: DR.crema, lit: false }), charco = glow('#cfe8ff', 0.1, resplandor());
    const m = box(0.1, 0.05, 1.5, tube, px, ceil - 0.12, backZ - len * 0.55);
    const pool = new THREE.Mesh(new THREE.PlaneGeometry(hw * 2, 3), charco);
    pool.rotation.x = -Math.PI / 2;
    pool.position.set(px, PALCO.h + 0.02, backZ - len * 0.55);
    pool.renderOrder = 1;
    atras.add(m, pool);
    updaters.push((_b, _e, t) => {
      const on = Math.sin(t * 23) > -0.6 || Math.sin(t * 2.1) > 0.3 ? 1 : 0.15;
      tube.uniforms.uColor.value.set(DR.crema).multiplyScalar(on);
      charco.uniforms.uOpacity.value = 0.22 * on;
    });
  }

  group.add(bake(deco));

  // --- Tele del fondo: la pantalla "apagada" con el logo --------------------
  const { tele } = CLUB;
  const screenMat = makePSXMaterial({ color: '#141021', lit: false });
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(tele.w, tele.h), screenMat);
  screen.position.set(tele.x, tele.y, tele.z + 0.03);
  group.add(screen);
  const teleLogo = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 2.6 / LOGO_ASPECT), makePSXMaterial({ lit: false }));
  teleLogo.position.set(tele.x, tele.y, tele.z + 0.05);
  teleLogo.visible = false;
  group.add(teleLogo);

  // --- Luces: truss, haces que barren la pista y bola de espejos -----------------------
  const TRUSS = [1.2, -2.2, -6.5];
  // Haces que barren la pista: llegan justo hasta el piso y dejan su charco de luz.
  const beams: { beam: THREE.Mesh; pool: THREE.Mesh; mat: PSXMaterial; poolMat: PSXMaterial }[] = [];
  const beamColors = [DR.rojo, DR.amarillo, DR.verdeClaro, DR.rosa, DR.amarillo, DR.rojo];
  for (let i = 0; i < 9; i++) {
    const color = beamColors[i % beamColors.length];
    const geo = new THREE.CylinderGeometry(0.1, 0.55, 1, 8, 1, true);
    geo.translate(0, -0.5, 0);
    const mat = glow(color, 0.1, haz()), poolMat = glow(color, 0.1, resplandor());
    const beam = new THREE.Mesh(geo, mat);
    beam.position.set(-8 + i * 2, ceilY - 1.02, TRUSS[i % 3]);
    beam.renderOrder = 2;
    const pool = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 2.6), poolMat);
    pool.rotation.x = -Math.PI / 2;
    pool.renderOrder = 1;
    fx.add(beam, pool);
    beams.push({ beam, pool, mat, poolMat });
  }
  updaters.push((beats, energy) => {
    const pulse = music ? music.kick : 1 - (beats - Math.floor(beats));
    const bar = Math.floor(beats / 4);
    beams.forEach(({ beam, pool, mat, poolMat }, i) => {
      const o = beam.position;
      // Cada cuatro beats los colores se corren un lugar.
      mat.uniforms.uColor.value.set(beamColors[(i + bar) % beamColors.length]);
      poolMat.uniforms.uColor.value.copy(mat.uniforms.uColor.value);
      const rz = -o.x * 0.05 + 0.62 * Math.sin(TAU * beats * 0.0625 + i * 1.7);
      const rx = (i % 2 ? 0.25 : 0) + 0.5 * Math.sin(TAU * beats * 0.03125 + i);
      beam.rotation.set(rx, 0, rz);
      // Para dónde apunta (el haz cuelga hacia -y) y a qué distancia toca el piso.
      const len = Math.min(11, o.y / (Math.cos(rz) * Math.cos(rx)));
      beam.scale.y = len;
      const px = o.x + Math.sin(rz) * len, pz = o.z - Math.cos(rz) * Math.sin(rx) * len;
      // Si cae en un palco, el charco queda arriba, no enterrado.
      pool.position.set(px, floorAt(px, pz) + 0.03, pz);
      const a = 0.03 + (0.07 + 0.2 * pulse) * energy;
      mat.uniforms.uOpacity.value = a * 1.5;
      poolMat.uniforms.uOpacity.value = a * 2.4;
    });
  });

  // Cegadoras: una fila de focos en el truss de atrás, mirando a la pista. No encandilan la
  // pantalla entera: prenden ellas y su resplandor, y le suman un poco a la luz del salón.
  const lampMat = makePSXMaterial({ color: '#000', lit: false });
  const flare = glow(DR.crema, 0, resplandor());
  for (const x of [-3, -1.8, 1.8, 3]) {
    group.add(box(0.44, 0.26, 0.04, lampMat, x, ceilY - 0.75, -2.0));
    const f = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 1.8), flare);
    f.position.set(x, ceilY - 0.75, -1.95);
    f.renderOrder = 2;
    fx.add(f);
  }
  const lampOn = new THREE.Color(DR.crema);
  updaters.push(() => {
    lampMat.uniforms.uColor.value.copy(lampOn).multiplyScalar(0.06 + 0.94 * blind);
    flare.uniforms.uOpacity.value = 0.6 * blind;
  });

  // Láseres: un abanico verde desde el truss de atrás, por arriba de las cabezas, cuando el tema está arriba.
  const laserMat = glow(DR.verdeClaro, 0);
  const lasers: THREE.Mesh[] = [];
  for (let i = 0; i < 7; i++) {
    const l = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.025, 1).translate(0, 0, 0.5), laserMat);
    l.position.set(0, ceilY - 0.75, -2.1);
    l.scale.z = 13;
    l.renderOrder = 2;
    fx.add(l);
    lasers.push(l);
  }
  let laserOn = 0;
  updaters.push((beats) => {
    const up = music ? Math.max(0, Math.min(1, (music.loud - 0.76) * 6)) : 0;
    laserOn += (up - laserOn) * 0.08;
    laserMat.uniforms.uOpacity.value = laserOn * (0.2 + 0.3 * kick);
    // El abanico se abre y se cierra cada ocho beats, y sube y baja más despacio.
    const spread = 0.13 + 0.09 * Math.sin(TAU * beats * 0.125), tilt = 0.3 + 0.16 * Math.sin(TAU * beats * 0.0625);
    lasers.forEach((l, i) => l.rotation.set(tilt, (i - 3) * spread, 0));
  });

  // Chorros de humo a los costados de la cabina: salen para arriba cuando cae el drop.
  const jetMat = glow(DR.crema, 0);
  const jets = [-2.5, 2.5].map((x) => {
    const j = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.07, 1, 6, 1, true).translate(0, 0.5, 0), jetMat);
    j.position.set(x, 0.05, CLUB.boothZ + 0.2);
    j.renderOrder = 2;
    j.visible = false;
    fx.add(j);
    return j;
  });
  let jetAt = -9, wasDrop = 0;
  updaters.push((_b, _e, t) => {
    const drop = music ? music.drop : 0;
    if (drop > 0.6 && wasDrop <= 0.6 && t - jetAt > 8) jetAt = t;
    wasDrop = drop;
    const u = (t - jetAt) / 1.8;
    for (const j of jets) {
      j.visible = u < 1;
      j.scale.set(0.6 + 1.1 * u, 4.6 * (1 - Math.pow(1 - Math.min(1, u * 2.2), 3)), 0.6 + 1.1 * u);
    }
    jetMat.uniforms.uOpacity.value = u < 1 ? 0.5 * (1 - u) * (1 - u) : 0;
  });

  // Barras de led en el techo: una ola de colores que viene del fondo hacia la cabina en cada beat.
  const bars: PSXMaterial[] = [];
  for (let i = 0; i < 9; i++) {
    const m = makePSXMaterial({ color: '#000', lit: false });
    bars.push(m);
    group.add(box(halfW * 1.3, 0.06, 0.08, m, 0, ceilY - 0.62, backZ + 0.4 + i * 1.3));
  }
  updaters.push((beats, energy) => {
    const beat = Math.floor(beats);
    bars.forEach((m, i) => {
      const ph = beats - i / bars.length;
      const b = 0.08 + 0.92 * Math.pow(1 - (ph - Math.floor(ph)), 4) * energy;
      m.uniforms.uColor.value.set(DR_CYCLE[(beat + i) % 4]).multiplyScalar(b);
    });
  });

  // Bola de espejos, ahora con sus brillitos dando vueltas por las paredes, el piso y el techo.
  const ball = new THREE.Mesh(new THREE.SphereGeometry(0.42, 14, 10), makePSXMaterial({ map: espejitos() }));
  ball.position.set(0, ceilY - 0.95, 0.4);
  group.add(ball, box(0.03, 0.6, 0.03, makePSXMaterial({ color: '#8a889c' }), 0, ceilY - 0.35, 0.4));
  const sparkMat = glow(DR.crema, 0.4);
  const sparks: { mesh: THREE.Mesh; a: number; e: number }[] = [];
  for (let i = 0; i < 22; i++) {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(0.22, 0.22), sparkMat);
    mesh.renderOrder = 1;
    fx.add(mesh);
    // Repartidos en anillos: unos tiran para arriba, la mayoría para abajo y los costados.
    sparks.push({ mesh, a: (i * TAU * 0.618) % TAU, e: -1.1 + (i % 6) * 0.3 });
  }
  updaters.push((_b, energy, t) => {
    ball.rotation.y = t * 0.6;
    sparkMat.uniforms.uOpacity.value = music ? 0.15 + 0.25 * energy + 0.45 * music.high : 0.15 + 0.5 * energy;
    const o = ball.position;
    for (const { mesh, a, e } of sparks) {
      const dx = Math.cos(a + t * 0.6) * Math.cos(e), dy = Math.sin(e), dz = Math.sin(a + t * 0.6) * Math.cos(e);
      // Hasta dónde llega el rayo antes de chocar con una pared, el piso o el techo.
      const kx = dx > 0 ? (halfW - o.x) / dx : dx < 0 ? (-halfW - o.x) / dx : Infinity;
      const ky = dy > 0 ? (ceilY - o.y) / dy : dy < 0 ? -o.y / dy : Infinity;
      const kz = dz > 0 ? (frontZ - o.z) / dz : dz < 0 ? (backZ - o.z) / dz : Infinity;
      const hit = Math.min(kx, ky, kz), k = hit - 0.04;
      mesh.position.set(o.x + dx * k, o.y + dy * k, o.z + dz * k);
      mesh.rotation.set(hit === ky ? Math.PI / 2 : 0, hit === kx ? Math.PI / 2 : 0, 0);
    }
  });

  // --- Cabina -------------------------------------------------------------------------
  const { boothZ, boothH } = CLUB;
  // Franjas rojas y amarillas arriba y abajo del frente, como en los reels.
  const stripe = makeCanvas(32, 2);
  for (let i = 0; i < 32; i++) {
    stripe.ctx.fillStyle = Math.floor(i / 2) % 2 ? DR.rojo : DR.amarillo;
    stripe.ctx.fillRect(i, 0, 1, 2);
  }
  const stripeMat = makePSXMaterial({ map: toPSXTexture(stripe.canvas), lit: false });
  for (const y of [0.07, boothH - 0.12]) {
    const s = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 0.07), stripeMat);
    s.position.set(0, y, boothZ + 0.425);
    booth.add(s);
  }
  const boothLogo = new THREE.Mesh(new THREE.PlaneGeometry(1.32, 1.32 / LOGO_ASPECT), makePSXMaterial({ lit: false }));
  boothLogo.position.set(0, boothH / 2, boothZ + 0.43);
  boothLogo.visible = false;
  booth.add(boothLogo);

  // Los discos que giran y los leds del mezclador (lo demás de la cabina viene de Blender).
  const vinyl = makePSXMaterial({ map: makeRecordTexture(DR.negro, DR.rojo) });
  const rim = makePSXMaterial({ color: DR.negro });
  const discs: THREE.Mesh[] = [];
  for (const x of [-1.1, 1.1]) {
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.02, 14), [rim, vinyl, rim]);
    disc.position.set(x, boothH + 0.1, boothZ - 0.06);
    booth.add(disc);
    discs.push(disc);
  }
  updaters.push((beats, energy) => discs.forEach((d, i) => (d.rotation.y = -beats * 1.1 * (i ? 1 : 0.97) * (0.2 + 0.8 * energy))));
  const leds: PSXMaterial[] = [];
  for (let i = 0; i < 6; i++) {
    const m = makePSXMaterial({ color: '#202020', lit: false });
    leds.push(m);
    booth.add(box(0.03, 0.02, 0.05, m, -0.03 + (i % 2) * 0.06, boothH + 0.105, boothZ - 0.24 + (2 - Math.floor(i / 2)) * 0.075));
  }
  updaters.push((beats, energy) => {
    const level = music ? music.kick * 3.4 : (1 - (beats - Math.floor(beats))) * energy * 3.4;
    leds.forEach((m, i) => m.uniforms.uColor.value.set(Math.floor(i / 2) < level ? (i < 4 ? DR.verdeClaro : DR.rojo) : '#202020'));
  });

  // Los parlantes de arriba, que laten con el bombo: son dos piezas sueltas del modelo.
  const pumping: THREE.Object3D[] = [];
  updaters.push(() => pumping.forEach((s) => s.scale.setScalar(1 + kick * 0.06)));

  let cargado = false;
  void cargarModelo('club')
    .then((m) => {
      cargado = true;
      group.remove(gruesa);
      group.add(m.zona('salon'), neon(m, 'neonBarra', DR.rosa, 4.2, 2.2, 1.3), neon(m, 'neonBanos', '#20e080', 3.6, 1.9, 4.1));
      atras.add(m.zona('atras'));
      pumping.push(m.pieza('bafleI'), m.pieza('bafleD'));
      booth.add(m.zona('cabina'), ...pumping);
      sotano.add(m.zona('sotano'), neon(m, 'neonSotano', DR.rosa, 5, 2.2, 2.2), neon(m, 'neonBajada', DR.rojo, 1.8, 0.9, 5.3));
    })
    .catch((e) => console.warn('No cargó el boliche de Blender: queda la obra gruesa.', e));

  // El logo se carga aparte: cuando llega, se prende en la cabina y en la tele.
  void makeLogoCanvas(128).then((cv) => {
    const tex = toPSXTexture(cv);
    for (const m of [boothLogo, teleLogo]) {
      setPSXMap(m.material as PSXMaterial, tex);
      m.visible = true;
    }
  });

  // Todo lo quieto del salón y de la cabina, junto por material.
  bake(group, [floor, screen, teleLogo, ball]);
  bake(booth, [...discs, boothLogo]);

  return {
    group,
    booth,
    fx,
    atras,
    sotano,
    light,
    listo: () => cargado,
    update(beats, energy, t, m = null) {
      music = m;
      for (const u of updaters) u(beats, energy, t);
    },
  };
}
