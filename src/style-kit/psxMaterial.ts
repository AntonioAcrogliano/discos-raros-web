import * as THREE from 'three';

// Sin gestión de color: los hex se usan tal cual, como en la consola original
// (no hay espacio lineal ni conversión sRGB).
THREE.ColorManagement.enabled = false;

/**
 * Uniforms compartidos por todos los materiales PSX. Cada material referencia
 * estos mismos objetos, así que cambiar un valor acá afecta a toda la escena.
 */
export const psxUniforms = {
  uResolution: { value: new THREE.Vector2(320, 240) },
  uSnap: { value: 1 },
  uJitter: { value: 1 },
  uAffine: { value: 1 },
  uFlat: { value: 0 },
  uLightDir: { value: new THREE.Vector3(0.45, 0.8, 0.6).normalize() },
  // Ambiente + directional ≈ 1 de frente: las texturas no se queman.
  uLightColor: { value: new THREE.Color(0.7, 0.68, 0.64) },
  uAmbient: { value: new THREE.Color(0.36, 0.36, 0.42) },
  uFog: { value: 0 },
  uFogColor: { value: new THREE.Color(0, 0, 0) },
  uFogNear: { value: 3 },
  uFogFar: { value: 10 },
  uTime: { value: 0 },
  /** Cuánto alumbran las luces quietas que vienen horneadas de Blender (ver modelo.ts). */
  uHorneada: { value: 1 },
};

const VERTEX = /* glsl */ `
#include <skinning_pars_vertex>
uniform vec2 uResolution;
uniform float uSnap;
uniform float uJitter;
uniform vec3 uLightDir;
uniform vec3 uLightColor;
uniform vec3 uAmbient;
uniform float uLit;
uniform float uGlitch;
uniform float uTime;
#ifdef HORNEADO
  // rgb: la luz de las lámparas (a la mitad); a: cuánto llega la luz del salón.
  attribute vec4 luz;
  uniform float uHorneada;
  uniform float uUvScale;
#endif

#ifdef TELA
  // Ropa de los raros: rgb = tono (o color fijo); a = qué es (ver el fragment).
  attribute vec4 tela;
  varying vec4 vTela;
  varying float vCelda;
#endif

float hash(float n) { return fract(sin(n) * 43758.5453); }

varying vec2 vUv;
varying vec3 vAffine;
varying vec3 vLight;
varying vec3 vTint;
varying vec3 vWorldPos;
varying float vFogDepth;

void main() {
  vec2 uv0 = uv;
  #ifdef HORNEADO
    uv0 = uv * uUvScale;
  #endif
  vUv = uv0;
  #ifdef TELA
    vTela = tela;
  #endif
  // Con InstancedMesh (la pista llena de gente) cada instancia trae su matriz y su color.
  mat4 model = modelMatrix;
  #ifdef USE_INSTANCING
    model = modelMatrix * instanceMatrix;
  #endif
  vTint = vec3(1.0);
  #ifdef USE_INSTANCING_COLOR
    vTint = instanceColor;
    #ifdef TELA
      // El rojo trae sumado (de a 2) en qué casillero de la lámina está la estampa.
      vCelda = floor(vTint.r / 2.0);
      vTint.r -= vCelda * 2.0;
    #endif
  #endif

  vec3 local = position, objectNormal = normal;
  // Los cuerpos de una sola malla (Discos y Raros) se doblan con sus huesos.
  #ifdef USE_SKINNING
    #include <skinbase_vertex>
    mat4 skin = bindMatrixInverse * (skinWeight.x * boneMatX + skinWeight.y * boneMatY + skinWeight.z * boneMatZ + skinWeight.w * boneMatW) * bindMatrix;
    local = (skin * vec4(local, 1.0)).xyz;
    objectNormal = mat3(skin) * objectNormal;
  #endif
  vec4 worldPos = model * vec4(local, 1.0);
  vWorldPos = worldPos.xyz;
  vec4 mvPos = viewMatrix * worldPos;
  vFogDepth = -mvPos.z;
  vec4 clip = projectionMatrix * mvPos;

  // Glitch: franjas horizontales que se desplazan.
  if (uGlitch > 0.0) {
    float r = hash(floor(worldPos.y * 16.0) + floor(uTime * 30.0) * 7.13);
    clip.x += (r - 0.5) * uGlitch * 0.4 * clip.w;
    clip.y += (hash(r * 91.7) - 0.5) * uGlitch * 0.05 * clip.w;
  }

  // Vertex snapping: redondear a la grilla de píxeles de la resolución interna.
  // uJitter = 1 -> grilla de 1 píxel; valores mayores agrandan la grilla.
  if (uSnap > 0.5 && uJitter > 0.0 && clip.w > 0.0) {
    vec2 grid = uResolution * 0.5 / uJitter;
    clip.xy = floor(clip.xy / clip.w * grid + 0.5) / grid * clip.w;
  }
  gl_Position = clip;

  // Affine mapping: UV * w acá, / w en el fragment -> interpolación lineal en pantalla.
  vAffine = vec3(uv0 * clip.w, clip.w);

  // Gouraud: iluminación por vértice (una direccional + ambiente).
  vec3 n = normalize(mat3(model) * objectNormal);
  float d = max(dot(n, normalize(uLightDir)), 0.0);
  vLight = mix(vec3(1.0), uAmbient + uLightColor * d, uLit);
  #ifdef HORNEADO
    vLight = luz.rgb * 2.0 * uHorneada + luz.a * uAmbient;
  #endif
}
`;

const FRAGMENT = /* glsl */ `
uniform vec3 uColor;
uniform sampler2D map;
uniform float uHasMap;
uniform float uDecal;
uniform float uAffine;
uniform float uFlat;
uniform float uLit;
uniform vec3 uLightDir;
uniform vec3 uLightColor;
uniform vec3 uAmbient;
uniform float uFog;
uniform vec3 uFogColor;
uniform float uFogNear;
uniform float uFogFar;
uniform float uOpacity;

#ifdef TELA
  varying vec4 vTela;
  varying float vCelda;
  /** Una lámina con todas las estampas y las caras: 8 columnas de casilleros de 16 píxeles. */
  uniform vec2 uLamina;
  vec4 casillero(vec2 p) {
    float n = floor(vCelda + 0.5);
    vec2 px = floor(clamp(p, 0.0, 0.9999) * 16.0) + 0.5;
    vec2 q = vec2(mod(n, 8.0) * 16.0 + px.x, (floor(n / 8.0) + 1.0) * 16.0 - px.y);
    return texture2D(map, vec2(q.x / uLamina.x, 1.0 - q.y / uLamina.y));
  }
#endif
varying vec2 vUv;
varying vec3 vAffine;
varying vec3 vLight;
varying vec3 vTint;
varying vec3 vWorldPos;
varying float vFogDepth;

void main() {
  vec2 uv = mix(vUv, vAffine.xy / vAffine.z, uAffine);
  vec4 base = vec4(uColor * vTint, 1.0);
  #ifdef TELA
    // a: 0 = lisa, 0.25 = cara (se multiplica por la piel), 0.4 = estampa adelante, 0.5 = estampa que da la vuelta, 1 = color fijo.
    float que = vTela.a;
    if (que > 0.2 && que < 0.3) base.rgb *= casillero(uv).rgb;
    else if (que > 0.35 && que < 0.6 && vCelda > 0.5) {
      vec2 p = que > 0.45 ? fract(uv) : uv;
      if (p.x >= 0.0 && p.x <= 1.0 && p.y >= 0.0 && p.y <= 1.0) {
        vec4 tex = casillero(p);
        base.rgb = mix(base.rgb, tex.rgb, step(0.5, tex.a));
      }
    }
    base.rgb = que > 0.75 ? vTela.rgb : base.rgb * vTela.rgb;
  #else
  if (uHasMap > 0.5) {
    vec4 tex = texture2D(map, uv);
    // Estampa: la textura se pega arriba del color donde es opaca (no se tiñe ni recorta).
    if (uDecal > 0.5) base.rgb = mix(base.rgb, tex.rgb, step(0.5, tex.a));
    else base *= tex;
  }
  #endif
  if (base.a < 0.5) discard;

  vec3 light = vLight;
  if (uFlat > 0.5 && uLit > 0.5) {
    // Flat: normal de la cara a partir de las derivadas de la posición.
    vec3 n = normalize(cross(dFdx(vWorldPos), dFdy(vWorldPos)));
    light = uAmbient + uLightColor * max(dot(n, normalize(uLightDir)), 0.0);
  }

  vec3 col = base.rgb * light;
  if (uFog > 0.5) col = mix(col, uFogColor, smoothstep(uFogNear, uFogFar, vFogDepth));
  gl_FragColor = vec4(col, uOpacity);
}
`;

export interface PSXMaterialOptions {
  color?: THREE.ColorRepresentation;
  map?: THREE.Texture | null;
  /** La textura es una estampa sobre el color (remeras): donde es transparente se ve el color. */
  decal?: boolean;
  /** Ropa de los raros: cada vértice trae su tono en el atributo `tela` (ver piezas.ts). */
  tela?: boolean;
  /** false = sin iluminación (sombras falsas, fondos, neones). */
  lit?: boolean;
  side?: THREE.Side;
  /** Uniform de glitch compartido por todas las mallas de un personaje. */
  glitch?: { value: number };
  /** < 1 = material transparente (sombra falsa, haces de luz). */
  opacity?: number;
  /** Pieza hecha en Blender, con la luz horneada en los vértices (atributo `luz`); el número multiplica las uv. */
  horneado?: number;
}

export type PSXMaterial = THREE.ShaderMaterial & {
  uniforms: {
    uColor: { value: THREE.Color };
    map: { value: THREE.Texture | null };
    uHasMap: { value: number };
    uOpacity: { value: number };
  };
};

export function makePSXMaterial(opts: PSXMaterialOptions = {}): PSXMaterial {
  const transparent = opts.opacity !== undefined && opts.opacity < 1;
  const mat = new THREE.ShaderMaterial({
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    side: opts.side ?? THREE.FrontSide,
    transparent,
    depthWrite: !transparent,
    defines: opts.horneado ? { HORNEADO: 1 } : opts.tela ? { TELA: 1 } : {},
    uniforms: {
      ...psxUniforms,
      uColor: { value: new THREE.Color(opts.color ?? 0xffffff) },
      map: { value: opts.map ?? null },
      uHasMap: { value: opts.map ? 1 : 0 },
      uDecal: { value: opts.decal ? 1 : 0 },
      uLit: { value: opts.lit === false ? 0 : 1 },
      uGlitch: opts.glitch ?? { value: 0 },
      uOpacity: { value: opts.opacity ?? 1 },
      uUvScale: { value: opts.horneado ?? 1 },
      uLamina: { value: opts.tela && opts.map ? new THREE.Vector2(opts.map.width, opts.map.height) : new THREE.Vector2(1, 1) },
    },
  });
  return mat as PSXMaterial;
}

export function setPSXMap(mat: PSXMaterial, map: THREE.Texture | null) {
  mat.uniforms.map.value = map;
  mat.uniforms.uHasMap.value = map ? 1 : 0;
}
