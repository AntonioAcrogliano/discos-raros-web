import * as THREE from 'three';
import { loadGlbRig } from '../../src/characters/glbRig';
import type { Rig } from '../../src/characters/rig';
import { psxUniforms } from '../../src/style-kit';

/**
 * Las tiras de Discos y Raros del escritorio (public/escritorio/duo-d.webp y duo-r.webp): 16 poses
 * por persona, 4 tiempos, trabadas a propósito. Las poses se tocan acá. Con `npm run dev` se abre
 * /scripts/duo/duo.html, que las muestra; el botón GUARDAR baja las dos, listas para esa carpeta.
 */
const N = 16, W = 420, H = 460;
/** [levantado, giro, codo, muñeca, adelante]: 0 = colgando; levantado 1.57 = al costado. */
type Brazo = [number, number, number, number?, number?];
interface Pose { R: Brazo; L: Brazo; cabeza?: [number, number, number]; torso?: [number, number, number]; cadera?: number; rodillas?: number }

/** El robot: marca, estira el brazo, se le quiebra el codo y el antebrazo queda colgando, hamacándose. */
const LADO: Brazo = [0.12, 0, -1.5, 0], Q = -Math.PI / 2;
const cuelga = (x: number, muneca: number): Brazo => [1.5, Q, -1.57 + x, muneca];
const RAROS: Pose[] = [
  { R: LADO, L: LADO, rodillas: 0.42, cabeza: [0.1, 0, 0] },
  { R: [0.12, 0, -1.95], L: [0.12, 0, -1.05], torso: [0, 0.22, 0], cabeza: [0, 0.35, 0] },
  { R: [0.8, Q, -0.75], L: LADO, torso: [0, 0, 0.05], cabeza: [0, -0.2, 0] },
  { R: [1.57, Q, 0], L: LADO, torso: [0, 0, 0.14], cabeza: [0, -0.75, 0], cadera: 0.03 },
  { R: [1.57, Q, 0], L: LADO, torso: [0, 0, 0.14], cabeza: [0, -0.75, 0], rodillas: 0.42, cadera: 0.03 },
  { R: cuelga(-0.62, -0.7), L: LADO, cabeza: [0.2, -0.75, 0], torso: [0, 0, 0.1] },
  { R: cuelga(0.6, 0.7), L: LADO, cabeza: [0.2, -0.75, 0], torso: [0, 0, 0.1] },
  { R: cuelga(-0.45, -0.55), L: LADO, cabeza: [0.2, -0.6, 0], torso: [0, 0, 0.1] },
  { R: cuelga(0.38, 0.5), L: [0.12, 0, -1.5], cabeza: [0.05, 0, 0.14], torso: [0, 0, 0.1], rodillas: 0.42 },
  { R: cuelga(-0.28, -0.25), L: [0.12, 0, -1.5], cabeza: [0.05, 0, 0.14], torso: [0, 0, 0.1] },
  { R: cuelga(0.18, 0.15), L: [0.12, 0, -1.5], cabeza: [0.05, 0, 0.14], torso: [0, 0, 0.1] },
  { R: cuelga(-0.05, 0), L: [0.12, 0, -1.5], cabeza: [0.05, 0, 0.14], torso: [0, 0, 0.1] },
  { R: [1.5, -Q, -1.57], L: LADO, cabeza: [-0.05, 0, 0], rodillas: 0.42 },
  { R: [1.5, -Q, -1.57], L: [0.12, 0, -1.95], cabeza: [0, 0.35, 0], torso: [0, 0.15, 0] },
  { R: [0.9, 0, -1.57], L: [0.12, 0, -1.5], cabeza: [0, 0.35, 0], torso: [0, 0.15, 0] },
  { R: [0.12, 0, -1.5], L: [0.12, 0, -1.5], torso: [0, 0, 0] },
];

/** Discos: mano al cielo, dos tiempos con cada una, y en el medio las cambia. */
const DISCOS: Pose[] = Array.from({ length: N }, (_, i) => {
  const medio = i % 8, abajo = medio % 4 === 0, sube = [0, 0.6, 1, 0.6][medio % 4];
  const alto: Brazo = medio === 7 ? [1.7, 0, -0.9] : [2.75 + 0.2 * sube, 0, -0.75 + 0.65 * sube];
  const bajo: Brazo = medio === 7 ? [1.3, 0, -1.2] : [0.45 + 0.25 * sube, 0, -1.55 + 0.35 * sube];
  const s = i < 8 ? 1 : -1;
  return {
    R: s > 0 ? alto : bajo, L: s > 0 ? bajo : alto,
    rodillas: abajo ? 0.55 : 0.2 * (1 - sube), cadera: s * 0.05 * sube,
    torso: [0.04, -s * 0.12, -s * 0.07 * sube], cabeza: [abajo ? 0.28 : -0.05, s * 0.15, s * 0.1 * sube],
  };
});

function poner(r: Rig, p: Pose) {
  const pecho = r.root.getObjectByName('pecho')!, k = p.rodillas ?? 0;
  r.body.position.set(p.cadera ?? 0, -0.01 - 0.78 * (1 - Math.cos(k)), 0);
  pecho.rotation.set(...(p.torso ?? [0, 0, 0]));
  r.head.rotation.set(...(p.cabeza ?? [0, 0, 0]));
  for (const [arm, fore, b, s] of [[r.armR, r.foreR, p.R, -1], [r.armL, r.foreL, p.L, 1]] as const) {
    arm.rotation.set(b[4] ?? 0, s * b[1], s * b[0], 'ZYX');
    fore.rotation.set(b[2], 0, 0);
    fore.children.find((o) => o.name.startsWith('muneca'))?.rotation.set(b[3] ?? 0, 0, 0);
  }
  for (const [leg, knee, s] of [[r.legR, r.kneeR, -1], [r.legL, r.kneeL, 1]] as const) {
    leg.rotation.set(-k, 0, s * 0.13 - (p.cadera ?? 0) / 0.8);
    knee.rotation.set(2 * k, 0, 0);
    knee.children[0]?.rotation.set(-k, 0, 0);
  }
}

const g = new THREE.WebGLRenderer({ antialias: true, alpha: true, premultipliedAlpha: false, preserveDrawingBuffer: true });
g.setPixelRatio(1);
g.setSize(W, H, false);
g.setClearColor(0, 0);
const camara = new THREE.PerspectiveCamera(24, W / H, 0.1, 60);
camara.position.set(0, 1.08, 5.41);
psxUniforms.uFog.value = 0;
psxUniforms.uSnap.value = 0;
psxUniforms.uAmbient.value.setRGB(0.52, 0.52, 0.58);
psxUniforms.uLightColor.value.setRGB(0.6, 0.58, 0.54);
psxUniforms.uLightDir.value.set(0.35, 0.7, 0.9).normalize();
psxUniforms.uResolution.value.set(W, H);

const tiras: Record<string, string> = {};
for (const [n, glb, poses, giro] of [['d', 'discos', DISCOS, 0.12], ['r', 'raros', RAROS, 0]] as const) {
  const r = await loadGlbRig(`/models/${glb}.glb`), escena = new THREE.Scene().add(r.root);
  r.root.rotation.y = giro;
  const c = Object.assign(document.createElement('canvas'), { width: W * N, height: H }), x = c.getContext('2d')!;
  // Las texturas llegan un toque después que el modelo.
  await new Promise((ok) => setTimeout(ok, 300));
  poses.forEach((p, i) => { poner(r, p); g.render(escena, camara); x.drawImage(g.domElement, i * W, 0); });
  c.style.width = '100%';
  document.body.append(c);
  tiras[n] = c.toDataURL('image/webp', 0.86);
}
const guardar = Object.assign(document.createElement('button'), { textContent: 'GUARDAR' });
guardar.onclick = () => { for (const n in tiras) Object.assign(document.createElement('a'), { href: tiras[n], download: `duo-${n}.webp` }).click(); };
document.body.append(guardar);
Object.assign(window, { tiras });
