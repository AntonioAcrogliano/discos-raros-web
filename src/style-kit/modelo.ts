import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { type PSXMaterial, makePSXMaterial } from './psxMaterial';

/**
 * Los lugares hechos en Blender (scripts/blender/boliche.py): vienen con la luz horneada en los
 * vértices y sin materiales; las texturas son las de public/boliche, con el filtro de la Play.
 */
export interface Modelo {
  /** Cada zona (salon, cabina, atras…), con todo lo quieto. */
  zona(nombre: string): THREE.Group;
  /** Las piezas sueltas (las que se mueven o se prenden), con su centro en su lugar. */
  pieza(nombre: string): THREE.Group;
}

const BASE = `${import.meta.env.BASE_URL}boliche/`;
/** Las que no se repiten: sus uv viajan tal cual. */
const ENTERAS = new Set(['paleta', 'afiches', 'cosas']);
const texturas = new Map<string, THREE.Texture>();

function textura(archivo: string) {
  let t = texturas.get(archivo);
  if (!t) {
    t = new THREE.TextureLoader().load(BASE + archivo);
    t.magFilter = t.minFilter = THREE.NearestFilter;
    t.generateMipmaps = false;
    t.flipY = false;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    texturas.set(archivo, t);
  }
  return t;
}

export async function cargarModelo(parte: string): Promise<Modelo> {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const gltf = await loader.loadAsync(`${BASE}${parte}.glb`).catch(() => loader.loadAsync(`${BASE}${parte}.glb`));
  const materiales = new Map<string, PSXMaterial>();
  const material = (nombre: string) => {
    let m = materiales.get(nombre);
    if (!m) {
      m = makePSXMaterial({ map: textura(nombre === 'paleta' ? `paleta-${parte}.png` : `${nombre}.webp`), horneado: ENTERAS.has(nombre) ? 1 : 64 });
      materiales.set(nombre, m);
    }
    return m;
  };
  const zonas = new Map<string, THREE.Group>(), piezas = new Map<string, THREE.Group>();
  const de = (mapa: Map<string, THREE.Group>, nombre: string) => {
    let g = mapa.get(nombre);
    if (!g) mapa.set(nombre, (g = new THREE.Group()));
    return g;
  };
  const mallas: THREE.Mesh[] = [];
  gltf.scene.updateMatrixWorld(true);
  gltf.scene.traverse((o) => (o as THREE.Mesh).isMesh && mallas.push(o as THREE.Mesh));
  for (const m of mallas) {
    // El nombre que le puso Blender: zona|pieza|textura (GLTFLoader lo deja en userData.name).
    const [zona, pieza, tex] = ((m.userData.name as string) ?? m.name).split('|');
    const g = m.geometry;
    g.setAttribute('luz', g.attributes.color);
    g.deleteAttribute('color');
    const malla = new THREE.Mesh(g, material(tex));
    m.matrixWorld.decompose(malla.position, malla.quaternion, malla.scale);
    if (!pieza) {
      de(zonas, zona).add(malla);
      continue;
    }
    // La escala y el corrimiento de la compresión quedan en la malla; el centro de la pieza, en el grupo.
    const grupo = de(piezas, pieza), [x, y, z] = m.userData.centro as number[];
    grupo.position.set(x, y, z);
    malla.position.sub(grupo.position);
    grupo.add(malla);
  }
  return { zona: (n) => de(zonas, n), pieza: (n) => de(piezas, n) };
}
