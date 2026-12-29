import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { makePSXMaterial } from '../style-kit';
import { RIG_JOINTS, type Rig } from './rig';

/**
 * Carga un personaje exportado de la app de PCX (public/models/*.glb) y lo deja listo para
 * animar: mismas articulaciones que el de cajas, con el material PSX del style-kit.
 * Son grupos anidados con nombre (body, head, armL…) y, si es un cuerpo de una sola malla, la
 * malla que se dobla con ellos.
 */
/**
 * Los huesos de ayuda de los cuerpos de una sola malla: reparten el giro del brazo para que el
 * hombro no se retuerza (g0/g1) y el codo se doble en ángulo (c/f0). Se acomodan solos cada vez
 * que se mueve el brazo. Es lo mismo que hace src/cuerpo.ts en la app de PCX.
 */
const PUNTA = 0.026;
function wireHelpers(scene: THREE.Object3D) {
  const down = new THREE.Vector3(0, -1, 0), ref = new THREE.Vector3(), dir = new THREE.Vector3(), q = new THREE.Quaternion(), q2 = new THREE.Quaternion();
  const follow = (name: string, fn: (o: THREE.Object3D) => void) => {
    const o = scene.getObjectByName(name);
    if (!o) return;
    o.updateMatrix = () => {
      fn(o);
      THREE.Object3D.prototype.updateMatrix.call(o);
    };
  };
  for (const S of ['L', 'R'] as const) {
    const s = S === 'L' ? 1 : -1, arm = scene.getObjectByName(`arm${S}`)!, fore = scene.getObjectByName(`fore${S}`)!;
    [0, 1].forEach((k) => follow(`g${k}${S}`, (o) => {
      ref.set(s * 0.7, -0.7, 0.14).normalize();
      dir.copy(down).applyQuaternion(arm.quaternion).normalize();
      q.setFromUnitVectors(ref, dir).multiply(q2.setFromUnitVectors(down, ref));
      o.position.copy(arm.position);
      o.quaternion.copy(q.slerp(arm.quaternion, k / 2));
    }));
    follow(`c${S}`, (o) => {
      dir.copy(down).applyQuaternion(fore.quaternion).normalize();
      o.quaternion.identity().slerp(q.setFromUnitVectors(down, dir), 0.5);
      o.position.copy(fore.position).addScaledVector(dir.sub(down), -PUNTA / 2);
    });
    follow(`f0${S}`, (o) => {
      dir.copy(down).applyQuaternion(fore.quaternion).normalize();
      o.position.copy(fore.position);
      o.quaternion.setFromUnitVectors(down, dir);
    });
  }
}

export async function loadGlbRig(url: string, height = 1.75): Promise<Rig> {
  const gltf = await new GLTFLoader().loadAsync(url);
  const scene = gltf.scene;
  const joints = {} as Record<(typeof RIG_JOINTS)[number], THREE.Group>;
  for (const j of RIG_JOINTS) {
    const o = scene.getObjectByName(j);
    if (!o) throw new Error(`${url}: falta la articulación ${j}`);
    o.rotation.set(0, 0, 0);
    if (j.startsWith('fore')) o.rotation.order = 'YXZ';
    joints[j] = o as THREE.Group;
  }
  scene.getObjectByName('pecho')?.rotation.set(0, 0, 0);
  wireHelpers(scene);

  const cache = new Map<THREE.Material, THREE.Material>();
  const convert = (m: THREE.Material) => {
    let out = cache.get(m);
    if (!out) {
      const src = m as THREE.MeshBasicMaterial;
      const map = src.map ?? null;
      if (map) {
        // Los colores van crudos, como en la Play: nada de conversión sRGB ni filtros suaves.
        map.colorSpace = THREE.NoColorSpace;
        map.magFilter = map.minFilter = THREE.NearestFilter;
        map.generateMipmaps = false;
        map.needsUpdate = true;
      }
      out = makePSXMaterial({ color: src.color, map, side: src.side, lit: !m.name.startsWith('unlit') });
      cache.set(m, out);
    }
    return out;
  };
  scene.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    // (Con los huesos en movimiento, la caja de la malla quieta no sirve para saber si está en cuadro.)
    if ((mesh as THREE.SkinnedMesh).isSkinnedMesh) mesh.frustumCulled = false;
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    // Lo transparente del visor (sombras falsas, humo) no viene a la web.
    if (mats.some((m) => m.name.includes('transp'))) return void (mesh.visible = false);
    mesh.material = Array.isArray(mesh.material) ? mats.map(convert) : convert(mats[0]);
  });

  const root = new THREE.Group();
  root.add(scene);
  return { root, ...joints, height };
}
