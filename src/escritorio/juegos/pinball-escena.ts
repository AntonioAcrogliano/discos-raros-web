import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import type { Actor } from './comun';
import type { Mesa } from './mesa';
import M from './mesa.json';
import { type Gesto, cara, cartelito, estrella, letraPrendida, rayos } from './pinball-caras';

/**
 * Lo que se ve del pinball. La mesa y los muñecos son modelos de Blender (scripts/blender/pinball.py);
 * las caras, los globitos y los golpes van dibujados. La bola, los brazos y la cámara van fluidos;
 * todo lo que está vivo va trabado, a 8 o 12 cuadros por segundo.
 */
export interface Vista {
  mesa: Mesa;
  /** Segundos de juego (se frenan con la pausa y en cámara lenta). */
  tiempo: number;
  beat: number;
  jugando: boolean;
  /** Cuánto está estirado el resorte, de 0 a 1. */
  carga: number;
  letras: boolean[];
  fiesta: boolean;
  jefe: { n: number; vida: number; de: number; gesto: Gesto; desde: number; estado: 'entra' | 'pelea' | 'cae' | 'nada' };
  golpe: { tarima: number[]; honda: number[]; parlante: number[]; patova: number[]; puerta: number; jefe: number; rampa: number };
}
const NEON = ['#ff004a', '#ffe600', '#39d5ff'];
/** Dónde va la cara en cada cabeza: centro (alto, adelante) y tamaño. Y el color de las manos. */
const CARAS = [{ y: 16.6, z: 7.9, w: 18, h: 18, mano: '#d9a27c' }, { y: 15.6, z: 7.7, w: 17.5, h: 17.5, mano: '#f0bf98' }, { y: 15.4, z: 3.9, w: 22, h: 21, mano: '#ffffff' }];
const X = (x: number) => x - 50;
const saltos = (t: number, fps: number) => Math.floor(t * fps) / fps;
const cuadroDe = (t: number, fps: number) => Math.floor(t * fps);

function textura(c: HTMLCanvasElement) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.minFilter = THREE.LinearFilter;
  t.generateMipmaps = false;
  return t;
}
const lienzo = (w: number, h: number) => Object.assign(document.createElement('canvas'), { width: w, height: h });

export class Escena {
  private r: THREE.WebGLRenderer;
  private s = new THREE.Scene();
  private cam = new THREE.PerspectiveCamera(36, 1, 5, 900);
  private nodos = new Map<string, THREE.Object3D>();
  private bolas: { malla: THREE.Object3D; sombra: THREE.Mesh; luz: THREE.Mesh; estela: THREE.Mesh[]; antes: THREE.Vector3[] }[] = [];
  private patovas: THREE.Object3D[] = [];
  private macetas: THREE.Object3D[] = [];
  private manos: THREE.Object3D[] = [];
  private jefes = new THREE.Group();
  private caraC = lienzo(256, 256);
  private caraT = textura(this.caraC);
  private caraM: THREE.Mesh;
  private caraVista = '';
  private letras: THREE.Mesh[] = [];
  private luces: Record<string, THREE.Mesh> = {};
  private fondo: THREE.Mesh;
  private figuras: { malla: THREE.Mesh; g: CanvasRenderingContext2D; t: THREE.CanvasTexture; cuadro: number }[] = [];
  private duo = ['d', 'r'].map((n) => { const i = new Image(); i.src = `/escritorio/duo-${n}.webp`; return i; });
  private efectos: { malla: THREE.Mesh; desde: number; dura: number; tipo: 'estrella' | 'puntos' | 'globo'; y: number }[] = [];
  private estrellas = new Map<string, THREE.CanvasTexture>();
  private carteles = new Map<string, THREE.CanvasTexture>();
  private palabra: { malla: THREE.Object3D; desde: number; dura: number; ancho: number; alto: number } | null = null;
  private papelitos: THREE.InstancedMesh;
  private papel = Array.from({ length: 90 }, () => ({ x: Math.random() * 110 - 55, y: Math.random() * 70, z: Math.random() * 190, v: 14 + Math.random() * 16, g: Math.random() * 6 }));
  private tiembla = 0;
  private reloj = 0;
  private lejos = 0;
  private foco = 0;
  private rueda = 0;
  private plano = new THREE.PlaneGeometry(1, 1);
  private piso = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  private brillo: THREE.CanvasTexture;
  private basura: { dispose(): void }[] = [];

  constructor(readonly canvas: HTMLCanvasElement) {
    this.r = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
    this.r.setClearColor('#12081f');
    this.s.add(this.cam, this.jefes);
    // Las luces son nada más para la bola: lo demás trae la luz horneada.
    this.s.add(new THREE.AmbientLight('#b8b0ff', 1.5));
    for (const [c, i, x, y, z] of [['#ffffff', 3.4, -3, 5, 2], ['#ff2d8a', 2.4, 4, 1, 1], ['#39d5ff', 2, 0, 1, -4]] as const) { const l = new THREE.DirectionalLight(c, i); l.position.set(x, y, z); this.s.add(l); }
    const b = lienzo(64, 64), g = b.getContext('2d')!, d = g.createRadialGradient(32, 32, 2, 32, 32, 32);
    d.addColorStop(0, '#fff'); d.addColorStop(0.35, '#fff8'); d.addColorStop(1, '#fff0');
    g.fillStyle = d; g.fillRect(0, 0, 64, 64);
    this.brillo = textura(b);
    this.fondo = new THREE.Mesh(this.plano, new THREE.MeshBasicMaterial({ map: textura(rayos(['#2b1458', '#4a1a86', '#2b1458', '#8a1f7a'])), depthWrite: false }));
    this.fondo.scale.setScalar(2600);
    this.fondo.position.set(0, 190, -860);
    this.fondo.renderOrder = -5;
    this.caraM = new THREE.Mesh(this.plano, new THREE.MeshBasicMaterial({ map: this.caraT, transparent: true, alphaTest: 0.3 }));
    this.papelitos = new THREE.InstancedMesh(this.plano, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), this.papel.length);
    this.papel.forEach((_, i) => this.papelitos.setColorAt(i, new THREE.Color([...NEON, '#ff2d8a', '#7dff6a'][i % 5])));
    this.papelitos.frustumCulled = false;
    this.papelitos.visible = false;
    this.cam.add(this.fondo);
    this.s.add(this.papelitos);
  }

  async cargar() {
    const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder), url = '/escritorio/pinball.glb';
    const [glb, piso] = await Promise.all([loader.loadAsync(url).catch(() => loader.loadAsync(url)), new THREE.TextureLoader().loadAsync('/escritorio/pinball-piso.webp')]);
    if (this.cerrada) return;
    piso.colorSpace = THREE.SRGBColorSpace;
    piso.anisotropy = 4;
    const mat = new THREE.MeshBasicMaterial({ vertexColors: true });
    this.basura.push(mat, piso);
    for (const o of [...glb.scene.children]) {
      o.traverse((x) => { if ((x as THREE.Mesh).isMesh) (x as THREE.Mesh).material = mat; });
      const grupo = new THREE.Group();
      grupo.name = o.name;
      grupo.position.copy(o.position);
      // El corrimiento y la escala de la compresión quedan adentro del grupo.
      const centro = this.centroDe(o.name);
      o.position.sub(centro);
      grupo.position.copy(centro);
      grupo.add(o);
      this.nodos.set(o.name, grupo);
    }
    const suelo = this.chapa(this.piso, new THREE.MeshBasicMaterial({ map: piso }), 0, 0, M.alto / 2, M.ancho, M.alto);
    suelo.renderOrder = -3;
    for (const n of ['mesa', 'disco', 'persiana', 'resorte', 'tarima0', 'tarima1', 'tarima2', 'brazoD', 'brazoR']) this.s.add(this.n(n));
    this.n('brazoD').position.set(X(M.paletas.izq[0]), 0, M.paletas.izq[1]);
    this.n('brazoR').position.set(X(M.paletas.der[0]), 0, M.paletas.der[1]);
    this.n('brazoR').scale.x = -1;
    (mat as THREE.MeshBasicMaterial).side = THREE.DoubleSide;
    for (const i of [0, 1, 2]) this.jefes.add(this.n(`jefe${i}`));
    this.jefes.add(this.caraM);
    for (const s of [-1, 1]) { const m = this.n('mano').clone(true); m.traverse((o) => { if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).material = this.guarda(new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide })); }); m.scale.x = s; this.manos.push(m); this.s.add(m); }
    M.patovas.forEach((p) => { const m = this.n('patova').clone(true); m.position.set(X(p.x), 0, p.y + 1); m.scale.setScalar(0.95); this.patovas.push(m); this.s.add(m); });
    for (let i = 0; i < 3; i++) { const m = this.n('maceta').clone(true); m.visible = false; this.macetas.push(m); this.s.add(m); }
    // Las bolas: espejitos con luz de verdad, para que titilen al rodar.
    const espejo = this.guarda(new THREE.MeshPhongMaterial({ vertexColors: true, flatShading: true, shininess: 90, specular: '#ffffff' }));
    for (let i = 0; i < 4; i++) {
      const malla = this.n('bola').clone(true);
      malla.traverse((o) => { if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).material = espejo; });
      const sombra = this.chapa(this.piso, new THREE.MeshBasicMaterial({ map: this.brillo, color: '#000', transparent: true, opacity: 0.75, depthWrite: false }), 0, 0.12, 0, 8, 8);
      const luz = this.foquito('#ffffff', 0, 0, 13);
      const estela = Array.from({ length: 7 }, (_, k) => this.foquito([...NEON, '#ff2d8a'][k % 4], 0, 0, 5.4 - k * 0.55));
      this.s.add(malla);
      this.bolas.push({ malla, sombra, luz, estela, antes: [] });
    }
    M.letras.forEach((l) => this.letras.push(this.chapa(this.piso, new THREE.MeshBasicMaterial({ map: this.guarda(textura(letraPrendida(l.l))), transparent: true, depthWrite: false }), X(l.x), 0.15, l.y, 10, 10)));
    M.tarimas.forEach((t, i) => (this.luces[`tarima${i}`] = this.foquito(NEON[i], X(t.x), t.y, 34)));
    M.hondas.forEach(([a, , c], i) => (this.luces[`honda${i}`] = this.foquito(NEON[i * 2], X((a[0] + c[0]) / 2), (a[1] + c[1]) / 2, 30)));
    M.parlantes.forEach(([a, b], i) => (this.luces[`parlante${i}`] = this.foquito('#7dff6a', X(a[0]), (a[1] + b[1]) / 2, 24)));
    this.luces.puerta = this.foquito('#ffe600', X(M.puerta.x), M.puerta.y + 6, 46);
    this.luces.rampa = this.foquito('#ff4f8b', X(M.rampa.x), M.rampa.y + 4, 34);
    for (const f of Object.values(this.luces)) f.position.y = 0.3;
    // Discos y Raros atrás de la cabina, y los raros arriba de los vinilos: tiras de dibujitos.
    const figura = (w: number, h: number, x: number, y: number, z: number, alto: number) => {
      const c = lienzo(w, h), t = this.guarda(textura(c));
      const malla = new THREE.Mesh(this.plano, this.guarda(new THREE.MeshBasicMaterial({ map: t, transparent: true, alphaTest: 0.35 })));
      malla.scale.set((alto * w) / h, alto, 1);
      malla.position.set(x, y + alto / 2, z);
      malla.rotation.x = -0.42;
      this.s.add(malla);
      this.figuras.push({ malla, g: c.getContext('2d')!, t, cuadro: -1 });
    };
    figura(210, 230, -13, 0, -14, 37);
    figura(210, 230, 13, 0, -14, 37);
    M.tarimas.forEach((t) => figura(120, 150, X(t.x), 3.4, t.y + 0.6, 19));
    // Las palabras van pegadas a la cámara.
    for (const [n, o] of this.nodos) if (n.startsWith('p_')) { o.visible = false; this.cam.add(o); const c = new THREE.Box3().setFromObject(o).getSize(new THREE.Vector3()); o.userData.tam = [c.x, c.y]; }
    this.r.compile(this.s, this.cam);
  }

  private n(nombre: string) { return this.nodos.get(nombre)!; }
  private guarda<T extends { dispose(): void }>(x: T) { this.basura.push(x); return x; }
  private centroDe(n: string) {
    if (n.startsWith('tarima')) { const t = M.tarimas[+n[6]]; return new THREE.Vector3(X(t.x), 0, t.y); }
    if (n === 'disco') return new THREE.Vector3(X(M.disco.x), 0, M.disco.y);
    if (n === 'persiana') return new THREE.Vector3(X(45.5), 0, 31);
    return new THREE.Vector3();
  }
  private chapa(g: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, w: number, l: number) {
    const o = new THREE.Mesh(g, this.guarda(m));
    o.position.set(x, y, z);
    o.scale.set(w, 1, l);
    this.s.add(o);
    return o;
  }
  private foquito(color: string, x: number, z: number, r: number) {
    return this.chapa(this.piso, new THREE.MeshBasicMaterial({ map: this.brillo, color, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }), x, 0.2, z, r, r);
  }

  medir(w: number, h: number) {
    // Un poco menos de resolución que la pantalla: los bordes quedan de la Play, y el celu descansa.
    this.r.setPixelRatio(devicePixelRatio >= 2 ? Math.min(1.25, devicePixelRatio / 2) : 1);
    this.r.setSize(w, h);
    this.cam.aspect = w / h;
    this.cam.updateProjectionMatrix();
    // A qué altura va la cámara para que entre el ancho de la mesa abajo de todo.
    const v = THREE.MathUtils.degToRad(this.cam.fov), abajo = Escena.CAE + v / 2;
    const ancho = (51.5 / (Math.tan(v / 2) * this.cam.aspect) / Math.cos(v / 2)) * Math.sin(abajo);
    // En una ventana ancha manda el largo: con el celu acostado se ve un pedazo y se sigue a la bola.
    this.lejos = Math.max(ancho * 1.03, h < 420 ? 150 : 262);
  }
  /** Cuánto cae la mirada, en radianes. */
  private static CAE = THREE.MathUtils.degToRad(56);

  // --- Lo que pide el juego ---
  sacudir(n: number) { this.tiembla = Math.max(this.tiembla, n); }
  golpear(x: number, y: number, alto: number, color: string, tam = 20) {
    const m = new THREE.Mesh(this.plano, new THREE.MeshBasicMaterial({ transparent: true, depthTest: false, depthWrite: false }));
    m.userData.color = color;
    m.position.set(X(x), alto, y);
    m.scale.setScalar(tam);
    m.rotation.set(-0.9, 0, Math.random() * 6);
    this.efecto(m, 0.25, 'estrella');
  }
  puntos(texto: string, x: number, y: number, color = '#ffffff', alto = 12) { this.escrito(texto, color, x, y, alto, 7, 0.8, 'puntos'); }
  hablar(texto: string) { this.efectos.filter((e) => e.tipo === 'globo').forEach((e) => (e.desde = -99)); this.escrito(texto, '#120a1c', 64, 40, 38, 13, 1.7, 'globo'); }
  private escrito(texto: string, color: string, x: number, y: number, alto: number, tam: number, dura: number, tipo: 'puntos' | 'globo') {
    const k = texto + color + tipo;
    let t = this.carteles.get(k);
    if (!t) { if (this.carteles.size > 60) { this.carteles.forEach((c) => c.dispose()); this.carteles.clear(); } this.carteles.set(k, (t = textura(cartelito(texto, color, tipo === 'globo')))); }
    const c = t.image as HTMLCanvasElement, m = new THREE.Mesh(this.plano, new THREE.MeshBasicMaterial({ map: t, transparent: true, depthTest: false, depthWrite: false }));
    const ancho = Math.min(62, (tam * c.width) / c.height);
    m.scale.set(ancho, (ancho * c.height) / c.width, 1);
    m.position.set(THREE.MathUtils.clamp(X(x), ancho / 2 - 47, 47 - ancho / 2), alto, y);
    m.rotation.x = -0.95;
    this.efecto(m, dura, tipo);
  }
  private efecto(malla: THREE.Mesh, dura: number, tipo: 'estrella' | 'puntos' | 'globo') {
    malla.renderOrder = tipo === 'globo' ? 12 : 10;
    this.efectos.push({ malla, desde: this.reloj, dura, tipo, y: malla.position.y });
    this.s.add(malla);
  }
  /** Tira una palabra gigante a la pantalla. `lugar`: 0 = al medio, 1 = arriba de todo. */
  decir(nombre: string, dura = 1.5, ancho = 0.86, lugar = 0.1) {
    if (this.palabra) this.palabra.malla.visible = false;
    const malla = this.nodos.get(`p_${nombre}`);
    if (!malla) return;
    malla.visible = true;
    this.palabra = { malla, desde: this.reloj, dura, ancho, alto: lugar };
  }
  callar() { if (this.palabra) this.palabra.malla.visible = false; this.palabra = null; }

  dibujar(v: Vista, dt: number, elenco: Actor[]) {
    this.reloj += dt;
    const t = this.reloj, late = Math.max(0, 1 - (v.beat % 1) * 2.4), hace = (x: number) => v.tiempo - x, queda = (x: number, d: number) => Math.max(0, 1 - hace(x) / d);
    // El fondo gira a los saltos.
    this.fondo.rotation.z = saltos(t, 8) * (v.fiesta ? 0.5 : 0.08);
    // Lo que va con el bombo.
    const pon = (n: string, o: number) => ((this.luces[n].material as THREE.MeshBasicMaterial).opacity = Math.min(1, o));
    M.tarimas.forEach((_, i) => {
      const g = queda(v.golpe.tarima[i], 0.35), n = this.n(`tarima${i}`);
      pon(`tarima${i}`, 0.22 + 0.25 * late + g);
      n.scale.set(1 + g * 0.16, 1 - g * 0.3, 1 + g * 0.16);
    });
    [0, 1].forEach((i) => { pon(`honda${i}`, queda(v.golpe.honda[i], 0.3)); pon(`parlante${i}`, 0.3 * late + queda(v.golpe.parlante[i], 0.4)); });
    const abierto = !v.mesa.jefe.vivo && v.jugando;
    pon('puerta', abierto ? 0.45 + 0.55 * late : 0.1 * late);
    pon('rampa', 0.25 * late + queda(v.golpe.rampa, 0.6));
    const per = this.n('persiana');
    per.scale.y += ((abierto || v.fiesta ? 0.06 : 1) - per.scale.y) * Math.min(1, dt * 10);
    per.position.y = 13 * (1 - per.scale.y);
    this.rueda -= v.mesa.disco * dt;
    this.n('disco').rotation.y = saltos(this.rueda, 5);
    this.letras.forEach((l, i) => (l.visible = v.letras[i]));
    this.n('resorte').position.set(X(M.lanza.x), 0, M.lanza.y + 3 - 3.2 + v.carga * 3.4);
    v.mesa.paletas.forEach((p, k) => (this.n(k ? 'brazoR' : 'brazoD').rotation.y = k ? p.a : -p.a));
    // Los patovas de los costados.
    this.patovas.forEach((p, i) => {
      const g = queda(v.golpe.patova[i], 0.7);
      p.visible = v.mesa.patovas[i] || g > 0;
      p.position.y = Math.sin(saltos(g, 12) * Math.PI) * 9 + (cuadroDe(v.beat, 2) % 2) * 0.5;
      p.rotation.y = saltos(g, 12) * 6.3;
    });
    this.macetas.forEach((m, i) => {
      const q = v.mesa.macetas[i];
      m.visible = !!q;
      if (q) { m.position.set(X(q.x), 0, q.y); m.rotation.y = (cuadroDe(t, 8) % 2) * 0.18; }
    });
    this.dibujarJefe(v, t);
    this.dibujarBolas(v, dt);
    this.dibujarFiguras(v, elenco);

    // Los dibujos sueltos.
    this.efectos = this.efectos.filter((e) => {
      const x = (t - e.desde) / e.dura, m = e.malla.material as THREE.MeshBasicMaterial;
      if (x >= 1) { this.s.remove(e.malla); m.dispose(); return false; }
      if (e.tipo === 'estrella') {
        const n = Math.min(2, Math.floor(x * 3)), k = `${e.malla.userData.color}${n}`;
        let tx = this.estrellas.get(k);
        if (!tx) { const c = lienzo(128, 128); estrella(c.getContext('2d')!, n, e.malla.userData.color as string); this.estrellas.set(k, (tx = this.guarda(textura(c)))); }
        if (m.map !== tx) { m.map = tx; m.needsUpdate = true; }
      } else if (e.tipo === 'puntos') e.malla.position.y = e.y + saltos(x, 9) * 9;
      else { e.malla.rotation.z = (cuadroDe(t, 8) % 2) * 0.05 - 0.025; m.opacity = x > 0.92 ? 0.5 : 1; }
      return true;
    });
    // Los papelitos de la fiesta.
    this.papelitos.visible = v.fiesta;
    if (v.fiesta) {
      const o = new THREE.Object3D(), k = saltos(t, 12);
      this.papel.forEach((p, i) => { o.position.set(p.x + Math.sin(k * 2 + p.g) * 3, 70 - ((p.y + k * p.v) % 70), p.z); o.rotation.set(k * 5 + p.g, k * 3, p.g); o.scale.set(2, 1.2, 1); o.updateMatrix(); this.papelitos.setMatrixAt(i, o.matrix); });
      this.papelitos.instanceMatrix.needsUpdate = true;
    }
    this.camara(v, dt, t);
    this.r.render(this.s, this.cam);
  }

  private dibujarJefe(v: Vista, t: number) {
    const J = v.jefe, k = saltos(v.tiempo, 10), h = saltos(Math.max(0, v.tiempo - J.desde), 12), nada = J.estado === 'nada', C = CARAS[J.n % 3];
    this.jefes.visible = !nada;
    this.manos.forEach((m) => (m.visible = !nada && J.estado !== 'cae'));
    if (nada) return;
    for (const i of [0, 1, 2]) this.n(`jefe${i}`).visible = i === J.n % 3;
    const g = saltos(Math.max(0, 1 - (v.tiempo - v.golpe.jefe) / 0.4), 10), ataca = J.gesto === 'ataca', grande = 1.22 + 0.06 * Math.floor(J.n / 3);
    this.caraM.position.set(0, C.y, C.z);
    this.caraM.scale.set(C.w, C.h, 1);
    let y = 0, giro = Math.sin(k * 2.1) * 0.07, cae = -0.34, z = 0;
    if (J.estado === 'entra') y = -34 * Math.max(0, 1 - h / 0.7) + (h > 0.7 && h < 0.9 ? 3 : 0);
    if (J.estado === 'cae') { cae = -0.34 - Math.min(1.5, h * 2.2); y = Math.sin(Math.min(1, h / 0.5) * Math.PI) * 10 - Math.max(0, h - 0.6) * 45; giro = h * 2.4; z = -h * 5; }
    if (ataca) { giro = (cuadroDe(t, 12) % 2) * 0.12 - 0.06; z = 2; }
    this.jefes.position.set(X(v.mesa.jefe.x), y, M.jefe.y - 1.5 + z - g * 4);
    this.jefes.rotation.set(cae - g * 0.35, 0, giro + g * 0.2);
    const late = (cuadroDe(v.beat, 2) % 2) * 0.03;
    this.jefes.scale.set((1 + g * 0.2) * grande, (1 - g * 0.24 + late) * grande, grande);
    this.manos.forEach((m, i) => {
      const s = i ? 1 : -1, sube = ataca ? 15 : 0;
      m.position.set(X(v.mesa.jefe.x) + s * (21 - (ataca ? 3 : 0)), y + 7 + sube + Math.sin(k * 3 + i * 2) * 1.6 + g * 6, M.jefe.y + 6 + (ataca ? 4 : 0));
      m.rotation.set(ataca ? -0.9 : 0.25, 0, s * (ataca ? 0.5 : -0.15) + Math.sin(k * 2.4 + i) * 0.1);
      m.traverse((o) => { if ((o as THREE.Mesh).isMesh) ((o as THREE.Mesh).material as THREE.MeshBasicMaterial).color.set(C.mano); });
    });
    // La cara mira a la bola, y se redibuja unas ocho veces por segundo.
    const b = v.mesa.bolas[0], mx = b ? THREE.MathUtils.clamp((b.x - v.mesa.jefe.x) / 40, -1, 1) : 0, my = b ? THREE.MathUtils.clamp((b.y - M.jefe.y) / 70, -1, 1) : 0.4, n = cuadroDe(t, 8), que = `${J.n % 3}${J.gesto}${n}`;
    if (que !== this.caraVista) { this.caraVista = que; cara(this.caraC.getContext('2d')!, J.n % 3, J.gesto, n, mx, my); this.caraT.needsUpdate = true; }
  }

  private dibujarBolas(v: Vista, dt: number) {
    const eje = new THREE.Vector3(), q = new THREE.Quaternion();
    this.bolas.forEach((o, i) => {
      const b = v.mesa.bolas[i], si = !!b && !b.adentro;
      o.malla.visible = o.sombra.visible = o.luz.visible = si;
      o.estela.forEach((e) => (e.visible = si));
      if (!si) { o.antes.length = 0; return; }
      const y = b.y + (v.mesa.lista === b ? v.carga * 3.4 : 0), alto = M.radio + b.z + (b.riel ? 1.6 : 0);
      o.malla.position.set(X(b.x), alto, y);
      const vel = Math.hypot(b.vx, b.vy);
      if (vel > 0.5 && dt) { eje.set(b.vy, 0, -b.vx).normalize(); o.malla.quaternion.premultiply(q.setFromAxisAngle(eje, Math.min(1.2, (vel * dt * (v.jugando ? 1 : 0)) / M.radio))); }
      o.sombra.position.set(X(b.x) + 1.2 + b.z * 0.4, 0.12, y + 0.9 + b.z * 0.2);
      o.luz.position.set(X(b.x), 0.3, y);
      (o.luz.material as THREE.MeshBasicMaterial).opacity = 0.32;
      // La estela: por dónde pasó, en colores.
      if (dt) { o.antes.unshift(o.malla.position.clone()); o.antes.length = Math.min(o.antes.length, 30); }
      o.estela.forEach((e, k) => { const p = o.antes[Math.min(o.antes.length - 1, (k + 1) * 3)]; if (p) e.position.set(p.x, p.y - M.radio + 0.5, p.z); (e.material as THREE.MeshBasicMaterial).opacity = Math.min(0.7, vel / 260) * (1 - k / 7); });
    });
  }

  private dibujarFiguras(v: Vista, elenco: Actor[]) {
    const n = cuadroDe(v.beat, 4);
    this.figuras.forEach((f, i) => {
      const c = f.g.canvas;
      if (i >= 2) { const g = Math.max(0, 1 - (v.tiempo - v.golpe.tarima[i - 2]) / 0.4); f.malla.position.y = 3.4 + 9.5 + Math.sin(saltos(g, 10) * Math.PI) * 11; }
      else f.malla.position.y = 18.5 + (v.fiesta ? (n % 2) * 4 : 0);
      if (f.cuadro === n) return;
      const img = i < 2 ? this.duo[i] : elenco[i - 2]?.hoja;
      if (!img || (img instanceof HTMLImageElement && !(img.complete && img.naturalWidth))) { f.malla.visible = false; return; }
      f.malla.visible = true;
      f.cuadro = n;
      const w = (img instanceof HTMLImageElement ? img.naturalWidth : img.width) / 16, alto = img instanceof HTMLImageElement ? img.naturalHeight : img.height;
      f.g.clearRect(0, 0, c.width, c.height);
      f.g.imageSmoothingEnabled = i < 2;
      f.g.drawImage(img, ((n + i * 3) % 16) * w, 0, w, alto, 0, 0, c.width, c.height);
      f.t.needsUpdate = true;
    });
  }

  private camara(v: Vista, dt: number, t: number) {
    const vfov = THREE.MathUtils.degToRad(this.cam.fov), sueltas = v.mesa.bolas.filter((b) => b.suelta && !b.adentro), baja = sueltas.length ? Math.max(...sueltas.map((b) => b.y)) : v.mesa.bolas.length ? 150 : 120;
    const meta = v.jugando ? THREE.MathUtils.clamp((baja - 30) / 110, 0, 1) : 0.55 + Math.sin(t * 0.4) * 0.45;
    this.foco += (meta - this.foco) * Math.min(1, dt * 3.2);
    this.tiembla = Math.max(0, this.tiembla - dt * 5);
    // Abajo de todo se ven las paletas; con la bola arriba la cámara se arrima al fondo.
    const h = this.lejos * (0.93 + 0.07 * this.foco), cz = M.alto + 1 + h / Math.tan(Escena.CAE + vfov / 2), largo = h / Math.tan(Escena.CAE - vfov / 2) - h / Math.tan(Escena.CAE + vfov / 2);
    const sobra = Math.max(0, M.alto - largo + 30), sube = (1 - this.foco) * (sobra + 9), s = saltos(this.tiembla, 30);
    this.cam.position.set((Math.random() - 0.5) * s * 3, h + (Math.random() - 0.5) * s * 3, cz - sube);
    this.cam.rotation.set(-Escena.CAE, 0, v.mesa.viento ? Math.sin(saltos(t, 12) * 3) * 0.07 : 0);
    const p = this.palabra;
    if (!p) return;
    const e = t - p.desde;
    if (e > p.dura) return this.callar();
    // Entra de golpe, rebota y se queda temblando: todo a 12 cuadros.
    const k = saltos(e, 12), D = 60, alto = 2 * D * Math.tan(vfov / 2), ancho = alto * this.cam.aspect, [w, al] = p.malla.userData.tam as number[];
    const justo = Math.min((ancho * p.ancho) / w, (alto * 0.3) / al), entra = k < 0.09 ? 2.1 : k < 0.17 ? 0.86 : k < 0.25 ? 1.08 : 1, sale = p.dura - e < 0.14 ? 0.5 : 1;
    p.malla.scale.setScalar(justo * entra * sale);
    p.malla.position.set(0, alto * p.alto, -D);
    p.malla.rotation.set(0.12, (cuadroDe(t, 8) % 2) * 0.1 - 0.05, (cuadroDe(t, 8) % 3) * 0.03 - 0.03);
  }

  private cerrada = false;
  cerrar() {
    this.cerrada = true;
    this.s.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) m.geometry.dispose(); });
    this.basura.forEach((b) => b.dispose());
    this.carteles.forEach((c) => c.dispose());
    this.r.dispose();
    this.r.forceContextLoss();
  }
}
