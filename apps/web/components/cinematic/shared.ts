// Small pieces shared by both cinematic scenes.
import * as THREE from 'three';
import { CAUSTIC, NOISE } from './glsl';

export const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
export const sstep = (a: number, b: number, x: number) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
export const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;

export interface CausticUniforms {
  uTime: { value: number };
  uCaustic: { value: number };
  uCausticBase: { value: number };
  uSunDir: { value: THREE.Vector3 };
  uSurfaceY: { value: number };
  /** Ripple rings spreading from a point on the water (radius grows with uRingT). */
  uRingC: { value: THREE.Vector2 };
  uRingT: { value: number };
}

/**
 * Sunlight through moving water: the sun's direct light on a material is broken up by the caustic network. The
 * pattern is projected along the light from the surface, and since it multiplies the sun's own (shadowed) light,
 * shadowed areas stay free of caustics, as in nature.
 */
export function withCaustics<T extends THREE.Material>(mat: T, u: CausticUniforms, key: string): T {
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader =
      'varying vec3 vCWPos;\n' +
      sh.vertexShader.replace(
        '#include <project_vertex>',
        '#include <project_vertex>\n  vCWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;',
      );
    sh.fragmentShader =
      'varying vec3 vCWPos;\nuniform float uTime;\nuniform float uCaustic;\nuniform float uCausticBase;\nuniform vec3 uSunDir;\nuniform float uSurfaceY;\nuniform vec2 uRingC;\nuniform float uRingT;\n' +
      NOISE +
      CAUSTIC +
      sh.fragmentShader.replace(
        '#include <lights_fragment_end>',
        `#include <lights_fragment_end>
        {
          vec2 q = vCWPos.xz - uSunDir.xz / uSunDir.y * (vCWPos.y - uSurfaceY);
          vec3 cs = caustics(q, uTime);
          float rd = length(q - uRingC);
          float rings = 0.0;
          for (int k = 0; k < 3; k++){
            float rr = uRingT * 3.2 - float(k) * 0.55;
            rings += exp(-pow((rd - rr) * 9.0, 2.0)) * smoothstep(0.0, 0.2, rr) * (1.0 - smoothstep(1.2, 3.2, rr));
          }
          vec3 m = vec3(uCausticBase) + cs * uCaustic * (1.0 + rings * 1.5) + rings * 0.35;
          reflectedLight.directDiffuse *= m;
          reflectedLight.directSpecular *= mix(vec3(1.0), m, 0.6);
        }`,
      );
  };
  mat.customProgramCacheKey = () => 'caustic-' + key;
  return mat;
}

/** Adaptive resolution: lowers the render scale when frames run long, so motion stays smooth. */
export function frameGovernor(min: number, max: number, onChange: (scale: number) => void) {
  let scale = max;
  let acc = 0,
    n = 0,
    cool = 0;
  return {
    get scale() {
      return scale;
    },
    tick(dtMs: number) {
      if (dtMs > 200) return; // tab switch, not a slow frame
      acc += dtMs;
      n++;
      if (cool > 0) cool--;
      if (n < 45) return;
      const avg = acc / n;
      acc = 0;
      n = 0;
      if (cool) return;
      if (avg > 21 && scale > min) {
        scale = Math.max(min, scale - 0.15);
        cool = 2;
        onChange(scale);
      } else if (avg < 11 && scale < max) {
        scale = Math.min(max, scale + 0.1);
        cool = 4;
        onChange(scale);
      }
    },
  };
}

export const FULLSCREEN_VERT = /* glsl */ `
varying vec2 vUv;
void main(){ vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }
`;

/** A single triangle that covers the screen. */
export function fullscreenTriangle() {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
  return g;
}

/** Drifting motes in the water: in focus they are specks; near the lens they soften into faint discs. */
export function marineSnow(count: number, box: THREE.Vector3, color: string) {
  const pos = new Float32Array(count * 3);
  const size = new Float32Array(count);
  const seed = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    pos[i * 3] = Math.random() * 2 - 1;
    pos[i * 3 + 1] = Math.random() * 2 - 1;
    pos[i * 3 + 2] = Math.random() * 2 - 1;
    size[i] = 0.6 + Math.pow(Math.random(), 3) * 2.2;
    seed[i] = Math.random();
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
  geo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      uTime: { value: 0 },
      uBox: { value: box },
      uCam: { value: new THREE.Vector3() },
      uFocus: { value: 4 },
      uPR: { value: 1 },
      uOpacity: { value: 1 },
      uColor: { value: new THREE.Color(color) },
    },
    vertexShader: /* glsl */ `
      attribute float aSize; attribute float aSeed;
      uniform float uTime; uniform vec3 uBox; uniform vec3 uCam; uniform float uFocus; uniform float uPR;
      varying float vA;
      void main(){
        vec3 p = position * uBox;
        p += vec3(sin(uTime * 0.11 + aSeed * 40.0) * 0.35, -uTime * (0.025 + aSeed * 0.04), cos(uTime * 0.09 + aSeed * 23.0) * 0.35);
        vec3 rel = mod(p - uCam + uBox, 2.0 * uBox) - uBox;
        vec4 mv = viewMatrix * vec4(uCam + rel, 1.0);
        gl_Position = projectionMatrix * mv;
        float d = max(-mv.z, 0.01);
        float coc = abs(d - uFocus) / d;
        gl_PointSize = min(36.0, (aSize * 6.0 / d + min(coc, 2.0) * 4.0) * uPR);
        vA = smoothstep(0.15, 0.6, d) * exp(-d * 0.07) / (1.0 + coc * 3.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform float uOpacity; uniform vec3 uColor; varying float vA;
      void main(){
        float r = length(gl_PointCoord - 0.5);
        float a = smoothstep(0.5, 0.15, r) * vA * uOpacity;
        if (a < 0.003) discard;
        gl_FragColor = vec4(uColor, a * 0.55);
      }`,
  });
  const pts = new THREE.Points(geo, mat);
  pts.frustumCulled = false;
  return pts;
}

/** An environment for reflections, from a simple gradient sky. */
export function gradientEnvironment(
  renderer: THREE.WebGLRenderer,
  stops: {
    top: string;
    mid: string;
    bottom: string;
    glow?: string;
    glowDir?: THREE.Vector3;
    glowSize?: number;
    glowStrength?: number;
    extra?: string;
  },
) {
  const scene = new THREE.Scene();
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      top: { value: new THREE.Color(stops.top) },
      mid: { value: new THREE.Color(stops.mid) },
      bottom: { value: new THREE.Color(stops.bottom) },
      glow: { value: new THREE.Color(stops.glow ?? '#ffffff') },
      glowDir: { value: (stops.glowDir ?? new THREE.Vector3(0, 1, 0)).clone().normalize() },
      glowSize: { value: stops.glowSize ?? 0.9 },
      glowStrength: { value: stops.glowStrength ?? 0 },
    },
    vertexShader:
      'varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: /* glsl */ `
      uniform vec3 top, mid, bottom, glow, glowDir; uniform float glowSize, glowStrength; varying vec3 vD;
      void main(){
        vec3 d = normalize(vD);
        // Soft transitions either side of the horizon (a hard band reads as a seam on glossy things like a pearl).
        vec3 c = d.y > 0.0 ? mix(mid, top, smoothstep(0.0, 1.0, d.y)) : mix(mid, bottom, smoothstep(0.0, 0.9, -d.y));
        float g = smoothstep(glowSize, 1.0, dot(d, glowDir));
        c += glow * g * glowStrength;
        ${stops.extra ?? ''}
        gl_FragColor = vec4(c, 1.0);
      }`,
  });
  scene.add(new THREE.Mesh(new THREE.SphereGeometry(10, 48, 24), mat));
  const pm = new THREE.PMREMGenerator(renderer);
  const rt = pm.fromScene(scene, 0.0);
  pm.dispose();
  mat.dispose();
  return rt.texture;
}
