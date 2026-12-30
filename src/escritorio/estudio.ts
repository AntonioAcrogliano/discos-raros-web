import * as THREE from 'three';
import type { Look } from '../../shared/look';
import { Crowd } from '../scenes/boiler/crowd';
import { psxUniforms } from '../style-kit';

/**
 * Un raro solo, con fondo transparente, para las ventanas del escritorio (el creador y los
 * perfiles). Se carga recién cuando hace falta: trae todo el 3D.
 */
export type Vista = 'todo' | 'cabeza' | 'piernas';
/** Altura a la que mira la cámara y a qué distancia, para un raro de tamaño normal. */
const VISTAS: Record<Vista, [number, number]> = { todo: [1.0, 4.35], cabeza: [1.6, 2.2], piernas: [0.6, 2.7] };

export class Estudio {
  readonly canvas = document.createElement('canvas');
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(30, 1, 0.1, 60);
  private crowd = new Crowd(1);
  private mira = VISTAS.todo[0];
  private lejos = VISTAS.todo[1];
  private reloj = 0;
  vista: Vista = 'todo';
  giro = 0;
  /** Más lejos que lo normal, para que en las fotitos entren los altos con gorro. */
  aire = 1;

  constructor(private w: number, private h: number) {
    this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: false, alpha: true, premultipliedAlpha: false, preserveDrawingBuffer: true });
    this.renderer.setPixelRatio(1);
    this.renderer.setSize(w, h, false);
    this.renderer.setClearColor(0, 0);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.scene.add(this.crowd.group);
    this.crowd.setSolo(true);
    psxUniforms.uFog.value = 0;
    psxUniforms.uAmbient.value.setRGB(0.52, 0.52, 0.58);
    psxUniforms.uLightColor.value.setRGB(0.6, 0.58, 0.54);
    psxUniforms.uLightDir.value.set(0.35, 0.7, 0.9).normalize();
  }

  poner(look: Look) {
    this.crowd.setDancers([{ id: 'solo', name: '', look }]);
    this.crowd.pin(0, 0, 0);
  }

  dibujar(beats: number, suave = false) {
    const [y, d] = VISTAS[this.vista], s = this.crowd.scaleOf(0), k = suave ? 0.14 : 1;
    this.mira += (y * s - this.mira) * k;
    this.lejos += (d * this.aire * Math.max(1, s) - this.lejos) * k;
    this.camera.position.set(0, this.mira, this.lejos);
    this.camera.lookAt(0, this.mira, 0);
    this.crowd.spin = this.giro;
    this.crowd.update(beats, 1, 0);
    // (La grilla de los vértices es de todos: cada estudio pone la suya antes de dibujar.)
    psxUniforms.uResolution.value.set(this.w, this.h);
    this.renderer.render(this.scene, this.camera);
  }

  /** Baila en vivo hasta que se lo corta. Se gira arrastrando. */
  vivo(): () => void {
    let id = 0, antes = 0, vivo = true;
    const paso = (t: number) => {
      if (!vivo) return;
      id = requestAnimationFrame(paso);
      if (t - antes < 32 || !this.canvas.offsetParent) return;
      this.reloj += Math.min(100, t - antes) / 1000;
      antes = t;
      this.dibujar(this.reloj * 2.1, true);
    };
    id = requestAnimationFrame(paso);
    const c = this.canvas;
    c.onpointerdown = (e) => {
      c.setPointerCapture(e.pointerId);
      const x = e.clientX, de = this.giro;
      c.onpointermove = (m) => (this.giro = de + (m.clientX - x) * 0.012);
      c.onpointerup = c.onpointercancel = () => (c.onpointermove = null);
    };
    return () => {
      vivo = false;
      cancelAnimationFrame(id);
      this.cerrar();
    };
  }

  /** Devuelve la placa de video: el navegador deja pocas abiertas a la vez. */
  cerrar() {
    this.renderer.dispose();
    this.renderer.forceContextLoss();
  }
}

/** Para las fotitos hay un solo estudio, y saca una por cuadro (así la lista no se traba). */
let fotos: Estudio | null = null;
const cola: { look: Look; a: HTMLCanvasElement }[] = [];
let andando = false;
export function foto(look: Look, a: HTMLCanvasElement) {
  cola.push({ look, a });
  if (andando) return;
  andando = true;
  const una = () => {
    const x = cola.shift();
    if (!x) return void (andando = false);
    if (x.a.isConnected) {
      fotos ??= new Estudio(120, 150);
      fotos.giro = 0.3;
      fotos.aire = 1.13;
      fotos.poner(x.look);
      fotos.dibujar(2.5);
      x.a.width = 120;
      x.a.height = 150;
      x.a.getContext('2d')!.drawImage(fotos.canvas, 0, 0);
    }
    requestAnimationFrame(una);
  };
  requestAnimationFrame(una);
}

/** Un raro bailando 4 tiempos (ahí cierran todos los pasos), en una tira de `n` cuadros. */
export function tira(look: Look, a: HTMLCanvasElement, n: number): Promise<void> {
  a.width = 120 * n;
  a.height = 150;
  const g = a.getContext('2d')!;
  let i = 0;
  return new Promise((listo) => {
    const tanda = () => {
      fotos ??= new Estudio(120, 150);
      fotos.giro = 0.3;
      fotos.aire = 1;
      fotos.poner(look);
      for (let k = 0; k < 3 && i < n; k++, i++) {
        fotos.dibujar((i / n) * 4);
        g.drawImage(fotos.canvas, i * 120, 0);
      }
      if (i < n) requestAnimationFrame(tanda);
      else listo();
    };
    requestAnimationFrame(tanda);
  });
}
