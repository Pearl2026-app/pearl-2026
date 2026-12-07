// The opening film, one continuous camera move driven by scroll (0 → 1):
//   0.00–0.15  straight down on open water: a pale oyster floats at the centre, rings spreading from it
//   0.15–0.30  the rings grow and the camera comes down towards it
//   0.30–0.45  the upper valve swings up on its hinge; a pearl lies in the nacre
//   0.45–0.60  the pearl lifts out of the shell and hangs above it
//   0.60–0.75  the camera comes round to a low, frontal view at the waterline
//   0.75–0.90  shell and pearl settle beneath the surface and the camera follows them under
//   0.90–1.00  the closing composition under water, the surface bright overhead
// The scene renders into a target with depth; a final pass adds light shafts under water, the underwater grade
// per pixel (so the waterline can split the frame), vignette and grain.
import * as THREE from 'three';
import { CAUSTIC, GRADE, NOISE } from './glsl';
import { buildOyster } from './oyster';
import { fbm3, nacreTextures, noise3, normalMapFromHeight, rng } from './procedural';
import {
  clamp01,
  easeInOut,
  frameGovernor,
  fullscreenTriangle,
  FULLSCREEN_VERT,
  gradientEnvironment,
  marineSnow,
  mix,
  sstep,
  withCaustics,
  type CausticUniforms,
} from './shared';

export interface OceanFrame {
  /** Smoothed scroll progress actually shown. */
  progress: number;
  /** The pearl on screen, in CSS pixels relative to the canvas. */
  pearl: { x: number; y: number };
}

export interface OceanOptions {
  quality: 'high' | 'low';
  onFrame?: (f: OceanFrame) => void;
  /** Render one still at the given progress, then stop (no loop). */
  still?: number;
}

const SURFACE_Y = 0; // the sea surface
const FLOOR_Y = -3.6; // the bed, far below
const L = 1.3; // oyster length
const FLOAT_Y = 0.36; // the floating shell's rim height above the water
const SINK_Y = -0.95; // where shell and pearl settle under water
const HOVER = 0.42; // how far the pearl lifts above its resting place

// Camera path: [progress, position, look-at]. The shell's centre sits at the origin.
type Key = [number, [number, number, number], [number, number, number]];
const KEYS: Key[] = [
  [0.0, [0.0, 5.4, 0.01], [0.0, 0.0, 0.0]],
  [0.15, [0.0, 4.8, 0.02], [0.0, 0.0, 0.0]],
  [0.3, [0.0, 3.4, 0.4], [0.0, 0.1, 0.0]],
  [0.45, [0.0, 2.55, 1.25], [0.0, 0.2, 0.0]],
  [0.6, [0.0, 1.55, 2.2], [0.0, 0.5, 0.0]],
  [0.75, [0.1, 0.3, 2.2], [0.0, 0.45, 0.0]],
  [0.82, [0.08, -0.2, 2.1], [0.0, 0.0, 0.0]],
  [0.9, [0.05, -0.8, 2.55], [0.0, -0.5, 0.0]],
  [1.0, [0.0, -0.92, 2.35], [0.0, -0.52, 0.0]],
];

export function createOceanScene(canvas: HTMLCanvasElement, opts: OceanOptions) {
  const high = opts.quality === 'high';
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: false,
    alpha: false,
    powerPreference: 'high-performance',
    stencil: false,
  });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.NoToneMapping;
  const maxPR = Math.min(window.devicePixelRatio || 1, high ? 1.75 : 1.4);

  const scene = new THREE.Scene();
  const col = (h: string) => new THREE.Color(h);
  const water = { deep: col('#021a1e'), mid: col('#06434b'), shallow: col('#1b8a86'), sky: col('#e3eef0') };
  const fogUnder = col('#0d5560'),
    fogAir = col('#d5e2e4');
  const fog = new THREE.FogExp2(fogUnder.clone(), 0.1);
  scene.fog = fog;

  const camera = new THREE.PerspectiveCamera(40, 1, 0.05, 140);

  // Light: the sun through the surface, a little skylight, and a soft key that finds the pearl as the shell opens.
  const sunDir = new THREE.Vector3(0.22, -1, -0.3).normalize();
  const sun = new THREE.DirectionalLight(col('#f3e7de'), 2.5);
  sun.position.copy(sunDir).multiplyScalar(-14);
  sun.castShadow = true;
  sun.shadow.mapSize.set(high ? 2048 : 1024, high ? 2048 : 1024);
  Object.assign(sun.shadow.camera, { left: -3.2, right: 3.2, top: 3.2, bottom: -3.2, near: 1, far: 30 });
  sun.shadow.bias = -0.0003;
  sun.shadow.normalBias = 0.015;
  sun.shadow.radius = 3;
  scene.add(sun, sun.target);
  const hemi = new THREE.HemisphereLight(col('#e8cfd0'), col('#16302f'), 0.45);
  scene.add(hemi);
  const key = new THREE.SpotLight(col('#fff3e2'), 0, 6, 0.35, 1, 1.6);
  scene.add(key, key.target);
  // Dawn light from the front, low and warm, so the open shell reads against the sky.
  const dawn = new THREE.DirectionalLight(col('#ffd2c4'), 0);
  dawn.position.set(0.6, 1.2, 4);
  scene.add(dawn);

  scene.environment = gradientEnvironment(renderer, {
    top: '#e8d3d2',
    mid: '#7b746e',
    bottom: '#4a463c',
    glow: '#fff7ea',
    glowDir: new THREE.Vector3(-0.3, 1, -0.2),
    glowSize: 0.8,
    glowStrength: 2.6,
    // Ripples across Snell's window, and a darker band at the horizon, give the pearl something to reflect.
    extra: `float w = smoothstep(0.55, 0.75, d.y); c *= 1.0 + w * 0.5 * sin(d.x * 40.0 + sin(d.z * 23.0) * 2.0) * sin(d.z * 31.0); c *= 1.0 - 0.45 * exp(-abs(d.y) * 9.0);`,
  });
  scene.environmentIntensity = 0.6;
  // For the pearl and the nacre: the same water, but with the soft, broad lights of a macro shoot, so the luster
  // reads the way it does in jewellery photography.
  const macroEnv = gradientEnvironment(renderer, {
    top: '#7fa3b2',
    mid: '#24405a',
    bottom: '#6f6857',
    glow: '#fff4e6',
    glowDir: new THREE.Vector3(-0.4, 0.8, 0.5),
    glowSize: 0.92,
    glowStrength: 4,
    extra: `c += vec3(2.2, 2.1, 1.95) * smoothstep(0.04, 0.0, max(abs(d.x - 0.55) - 0.22, abs(d.y - 0.35) - 0.28)) * step(0.0, d.z);
            c += vec3(0.9, 1.0, 1.1) * smoothstep(0.05, 0.0, max(abs(d.x + 0.7) - 0.12, abs(d.y - 0.1) - 0.45));`,
  });

  const cu: CausticUniforms = {
    uTime: { value: 0 },
    uCaustic: { value: 2.4 },
    uCausticBase: { value: 0.3 },
    uSunDir: { value: sunDir },
    uSurfaceY: { value: SURFACE_Y },
    uRingC: { value: new THREE.Vector2(0, -0.1) },
    uRingT: { value: 0 },
  };

  // Water column and the underside of the surface, seen from below (Snell's window, total internal reflection).
  const bgMat = new THREE.ShaderMaterial({
    depthTest: false,
    depthWrite: false,
    uniforms: {
      uTime: { value: 0 },
      uInvProj: { value: new THREE.Matrix4() },
      uCamWorld: { value: new THREE.Matrix4() },
      uCamPos: { value: new THREE.Vector3() },
      uSurfaceY: { value: SURFACE_Y },
      uDeep: { value: water.deep },
      uMid: { value: water.mid },
      uShallow: { value: water.shallow },
      uSky: { value: water.sky },
      uSunAir: { value: new THREE.Vector3(-0.22, 1, 0.3).normalize() },
      uSunSky: { value: new THREE.Vector3(0.42, 0.3, -0.86).normalize() },
    },
    vertexShader:
      'varying vec2 vNdc; void main(){ vNdc = position.xy; gl_Position = vec4(position.xy, 0.9999, 1.0); }',
    fragmentShader: /* glsl */ `
      uniform float uTime, uSurfaceY; uniform mat4 uInvProj, uCamWorld; uniform vec3 uCamPos, uDeep, uMid, uShallow, uSky, uSunAir, uSunSky;
      varying vec2 vNdc;
      ${NOISE}
      float waveH(vec2 p){
        float t = uTime;
        return 0.22 * sin(dot(p, vec2(0.21, 0.08)) + t * 0.9) + 0.16 * sin(dot(p, vec2(-0.09, 0.23)) + t * 0.7)
             + 0.55 * (fbm2(p * 0.28 + vec2(t * 0.11, t * 0.05)) - 0.5) + 0.22 * (vnoise(p * 1.1 - vec2(t * 0.35, -t * 0.22)) - 0.5);
      }
      void main(){
        vec4 v = uInvProj * vec4(vNdc, 1.0, 1.0); v /= v.w;
        vec3 dir = normalize((uCamWorld * vec4(v.xyz, 0.0)).xyz);
        float up = dir.y;
        if (uCamPos.y > uSurfaceY){
          // Above the water: a soft dawn sky, pink at the horizon, the sun low ahead.
          // Above the water: a clear, soft morning sky, hazy at the horizon.
          float e = max(up, 0.0);
          vec3 sky = mix(vec3(0.46, 0.63, 0.74), vec3(0.08, 0.24, 0.55), pow(e, 0.55));
          float sd = max(dot(dir, uSunSky), 0.0);
          sky += vec3(1.0, 0.9, 0.78) * (pow(sd, 900.0) * 8.0 + pow(sd, 30.0) * 0.45 + pow(sd, 5.0) * 0.15);
          gl_FragColor = vec4(up > 0.0 ? sky : mix(uMid * 0.8, vec3(0.46, 0.63, 0.74) * 0.95, smoothstep(-0.12, 0.0, up)), 1.0);
          return;
        }
        float camDepth = clamp((uSurfaceY - uCamPos.y) / 3.0, 0.0, 1.0);
        vec3 col = mix(uMid, uDeep, smoothstep(0.05, -0.55, up));
        col = mix(col, uShallow, smoothstep(0.0, 0.85, up) * (1.0 - 0.35 * camDepth));
        if (up > 0.0){
          float t = (uSurfaceY - uCamPos.y) / up;
          vec2 hp = uCamPos.xz + dir.xz * t;
          float e = 0.12;
          float h0 = waveH(hp);
          vec3 n = normalize(vec3(-(waveH(hp + vec2(e, 0.0)) - h0) / e * 0.9, 1.0, -(waveH(hp + vec2(0.0, e)) - h0) / e * 0.9));
          vec3 r = refract(dir, -n, 1.333);
          vec3 surf;
          if (dot(r, r) < 1e-4){
            // Beyond the critical angle the surface is a mirror of the deep water below.
            float slope = clamp(0.5 + (n.x * 0.8 + n.z * 0.6) * 2.2, 0.0, 1.0);
            surf = mix(uMid * 0.9, uShallow * 1.5, slope) + uSky * 0.18 * pow(slope, 6.0);
          } else {
            r = normalize(r);
            float s = max(dot(r, uSunAir), 0.0);
            surf = uSky * (0.45 + 0.6 * r.y) + vec3(1.0, 0.96, 0.88) * pow(s, 10.0) * 0.5;
            surf *= smoothstep(0.0, 0.65, r.y) * 0.7; // transmission falls away towards the window's rim
            surf += uShallow * 0.5;
          }
          float fade = exp(-t * 0.055);
          col = mix(col, surf, fade);
        }
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
  const bg = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), bgMat);
  bg.frustumCulled = false;
  bg.renderOrder = -1000;
  scene.add(bg);

  // Sea floor: dunes, ripples and sand grain, flattened a little where the oyster lies.
  const seaGeo = new THREE.PlaneGeometry(90, 90, high ? 260 : 160, high ? 260 : 160);
  seaGeo.rotateX(-Math.PI / 2);
  {
    const p = seaGeo.getAttribute('position') as THREE.BufferAttribute;
    const colors = new Float32Array(p.count * 3);
    const sand = col('#a3977c'),
      dark = col('#7d7563'),
      green = col('#64705c');
    const c = new THREE.Color();
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i),
        z = p.getZ(i);
      const dune =
        0.22 * (fbm3(x * 0.045, z * 0.045, 0.5, 3, 4) - 0.5) -
        Math.max(0, Math.hypot(x, z * 1.1) - 3.5) * 0.12;
      const warp = fbm3(x * 0.15, z * 0.15, 4.2, 9, 2);
      const ripple = 0.028 * Math.sin((x * 0.75 + z * 0.4) * 2.6 + warp * 2.2);
      const near = Math.hypot(x, z);
      const flat = 0.35 + 0.65 * Math.min(1, near / 2.2);
      p.setY(i, (dune - 0.22 * (fbm3(0, 0, 0.5, 3, 4) - 0.5)) * flat + ripple * flat);
      const patch = fbm3(x * 0.3, z * 0.3, 7, 21, 3);
      c.copy(sand)
        .lerp(dark, Math.max(0, patch - 0.45) * 1.4)
        .lerp(green, Math.max(0, noise3(x * 0.12, z * 0.12, 2, 5) - 0.6) * 1.2);
      colors[i * 3] = c.r;
      colors[i * 3 + 1] = c.g;
      colors[i * 3 + 2] = c.b;
    }
    seaGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    seaGeo.computeVertexNormals();
  }
  const grain = normalMapFromHeight(
    high ? 256 : 128,
    (u, v) => noise3(u * 64, v * 64, 0, 4, 64) * 0.7 + noise3(u * 16, v * 16, 3, 8, 16) * 0.3,
    2.5,
  );
  grain.repeat.set(60, 60);
  const seaMat = withCaustics(
    new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.96,
      normalMap: grain,
      normalScale: new THREE.Vector2(0.6, 0.6),
    }),
    cu,
    'sea',
  );
  const sea = new THREE.Mesh(seaGeo, seaMat);
  sea.position.y = FLOOR_Y;
  sea.receiveShadow = true;
  scene.add(sea);

  // Oyster materials: weathered outer shell, and nacre inside.
  const micro = normalMapFromHeight(high ? 512 : 256, (u, v) => fbm3(u * 24, v * 24, 0.2, 12, 3, 24), 3.0);
  micro.repeat.set(3, 3);
  const nacreTex = nacreTextures(high ? 1024 : 512, 5);
  const outerMat = withCaustics(
    new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.88,
      metalness: 0,
      normalMap: micro,
      normalScale: new THREE.Vector2(1.1, 1.1),
      side: THREE.DoubleSide,
    }),
    cu,
    'shell',
  );
  const innerMat = withCaustics(
    new THREE.MeshPhysicalMaterial({
      vertexColors: true,
      roughness: 0.14,
      metalness: 0.15,
      clearcoat: 0.5,
      clearcoatRoughness: 0.08,
      iridescence: 1,
      iridescenceIOR: 1.35,
      iridescenceThicknessRange: [120, 900],
      iridescenceThicknessMap: nacreTex.thickness,
      normalMap: nacreTex.normal,
      normalScale: new THREE.Vector2(0.25, 0.25),
      sheen: 0.4,
      sheenColor: col('#f2d9e6'),
      sheenRoughness: 0.4,
      envMap: macroEnv,
      envMapIntensity: 0.75,
    }),
    cu,
    'nacre',
  );
  nacreTex.thickness.repeat.set(2, 2);
  nacreTex.normal.repeat.set(2, 2);

  const oyster = buildOyster(
    {
      seed: 11,
      length: L,
      width: L * 0.95,
      lowerDepth: L * 0.3,
      upperDepth: L * 0.09,
      segR: high ? 72 : 44,
      segS: high ? 180 : 110,
    },
    { outer: outerMat, inner: innerMat },
  );
  // The shell floats: a group centred on it carries the bob and the sinking; the hinge is at the back.
  const floater = new THREE.Group();
  floater.position.y = FLOAT_Y;
  floater.rotation.y = 0.22;
  oyster.group.position.set(0, 0, -L * 0.5);
  floater.add(oyster.group);
  scene.add(floater);

  // The pearl.
  const pearlR = L * 0.1;
  const pearlTex = nacreTextures(high ? 512 : 256, 19);
  pearlTex.normal.repeat.set(2, 1);
  pearlTex.thickness.repeat.set(2, 1);
  const pearlMat = withCaustics(
    new THREE.MeshPhysicalMaterial({
      color: col('#d9cfc3'),
      roughness: 0.12,
      metalness: 0,
      clearcoat: 1,
      clearcoatRoughness: 0.06,
      iridescence: 0.85,
      iridescenceIOR: 1.45,
      iridescenceThicknessRange: [260, 640],
      iridescenceThicknessMap: pearlTex.thickness,
      normalMap: pearlTex.normal,
      normalScale: new THREE.Vector2(0.08, 0.08),
      sheen: 0.7,
      sheenColor: col('#ffe6ef'),
      sheenRoughness: 0.35,
      envMap: macroEnv,
      envMapIntensity: 1.6,
    }),
    cu,
    'pearl',
  );
  const pearl = new THREE.Mesh(new THREE.SphereGeometry(pearlR, 96, 64), pearlMat);
  const pearlHome = oyster.pearlRest.clone().add(new THREE.Vector3(0, pearlR * 0.72, 0));
  pearl.position.copy(pearlHome);
  pearl.castShadow = true;
  pearl.receiveShadow = true;
  oyster.group.add(pearl);
  scene.updateMatrixWorld(true);
  const pearlWorld = pearl.getWorldPosition(new THREE.Vector3());
  const shellInv = new THREE.Matrix4();

  // A small oyster bed around it, and a few stones, so it does not sit alone on bare sand.
  const extras: Array<{ group: THREE.Group; dispose: () => void }> = [];
  const r = rng(4);
  const bed: Array<[number, number, number, number]> = [
    [-2.1, -2.6, 0.9, 0.8],
    [2.5, -1.4, -0.6, 0.7],
    [-3.6, -5.8, 2.2, 0.95],
    [1.4, -5.2, 0.4, 0.85],
    [4.4, -6.5, 1.1, 0.8],
    [-1.0, -8.5, -0.5, 0.9],
  ];
  bed.forEach(([x, z, ry, s], i) => {
    const o = buildOyster(
      {
        seed: 30 + i * 7,
        length: L * s,
        width: L * s * (0.78 + r() * 0.15),
        lowerDepth: L * s * 0.25,
        upperDepth: L * s * 0.07,
        segR: 26,
        segS: 72,
      },
      { outer: outerMat, inner: innerMat },
    );
    o.group.position.set(x, FLOOR_Y + L * s * 0.05, z);
    o.group.rotation.set((r() - 0.5) * 0.15, ry, (r() - 0.5) * 0.2);
    o.lid.rotation.x = -0.02;
    scene.add(o.group);
    extras.push(o);
  });
  const stoneMat = withCaustics(
    new THREE.MeshStandardMaterial({
      color: col('#5b574e'),
      roughness: 0.92,
      normalMap: micro,
      normalScale: new THREE.Vector2(1.5, 1.5),
    }),
    cu,
    'stone',
  );
  const stones: THREE.Mesh[] = [];
  [
    [-2.9, -0.6, 0.32],
    [3.3, -3.5, 0.5],
    [-0.8, -4.2, 0.22],
    [2.0, 0.9, 0.16],
    [-5.2, -3.4, 0.6],
  ].forEach(([x, z, s], i) => {
    const g = new THREE.IcosahedronGeometry(1, high ? 4 : 3);
    const p = g.getAttribute('position') as THREE.BufferAttribute;
    for (let k = 0; k < p.count; k++) {
      const v = new THREE.Vector3().fromBufferAttribute(p, k);
      const d = 1 + 0.35 * (fbm3(v.x * 1.4 + i, v.y * 1.4, v.z * 1.4, 50 + i, 3) - 0.5);
      p.setXYZ(k, v.x * d * 1.3, v.y * d * 0.62, v.z * d);
    }
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, stoneMat);
    m.scale.setScalar(s);
    m.position.set(x, FLOOR_Y + s * 0.12, z);
    m.rotation.y = i * 1.7;
    m.castShadow = m.receiveShadow = true;
    scene.add(m);
    stones.push(m);
  });

  const snow = marineSnow(high ? 650 : 320, new THREE.Vector3(7, 5, 7), '#c9dbe2');
  scene.add(snow);

  // The sea surface, seen from above: layered swell and chop, rings spreading from the floating shell, sun glitter
  // towards the horizon, and the body of the water in turquoise and emerald with light rippling through it. Close to
  // the shell, and seen from above, it is clear enough to make out the submerged valve.
  const surfMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      uTime: cu.uTime,
      uRingAmp: { value: 1 },
      uHole: { value: 1 },
      uShellInv: { value: shellInv },
      uShellC: { value: new THREE.Vector2() },
      uShellR: { value: new THREE.Vector2(L * 0.95 * 0.5, L * 0.5) },
      uCamPos: { value: new THREE.Vector3() },
      uSunSky: { value: bgMat.uniforms.uSunSky.value },
      uDeep: { value: col('#073f42') },
      uTurq: { value: col('#22a8a2') },
    },
    vertexShader:
      'varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: /* glsl */ `
      uniform float uTime, uRingAmp, uHole; uniform mat4 uShellInv; uniform vec2 uShellC, uShellR;
      uniform vec3 uCamPos, uSunSky, uDeep, uTurq; varying vec3 vW;
      ${NOISE}
      ${CAUSTIC}
      vec2 wv(vec2 p, vec2 d, float f, float a, float s){ return d * (a * f * cos(dot(p, d) * f + uTime * s)); }
      vec2 slope(vec2 p){
        vec2 g = wv(p, normalize(vec2(1.0, 0.35)), 1.2, 0.05, 1.0);
        g += wv(p, normalize(vec2(-0.45, 1.0)), 2.3, 0.028, 1.45);
        g += wv(p, normalize(vec2(0.8, -0.7)), 3.9, 0.014, 2.0);
        g += wv(p, normalize(vec2(-1.0, -0.15)), 6.7, 0.0065, 2.8);
        g += wv(p, normalize(vec2(0.25, -1.0)), 11.0, 0.0028, 3.6);
        float e = 0.025;
        vec2 o = uTime * vec2(0.11, 0.07);
        float n0 = fbm2(p * 2.1 + o);
        g += vec2(fbm2((p + vec2(e, 0.0)) * 2.1 + o) - n0, fbm2((p + vec2(0.0, e)) * 2.1 + o) - n0) / e * 0.018;
        // Rings: the floating shell keeps sending them out.
        vec2 q = p - uShellC; float d = length(q); vec2 dir = q / max(d, 1e-3);
        float rg = 0.0;
        for (int k = 0; k < 4; k++){
          float age = fract(uTime * 0.085 + float(k) * 0.25);
          float x = d - (0.66 + age * 3.4);
          rg += sin(x * 24.0) * exp(-x * x * 26.0) * (1.0 - age) * (1.0 - age);
        }
        return g + dir * rg * 0.075 * uRingAmp * smoothstep(0.55, 0.75, d);
      }
      vec3 sky(vec3 d){
        float e = max(d.y, 0.0);
        vec3 c = mix(vec3(0.46, 0.63, 0.74), vec3(0.08, 0.24, 0.55), pow(e, 0.55));
        float sd = max(dot(d, uSunSky), 0.0);
        return c + vec3(1.0, 0.9, 0.78) * (pow(sd, 700.0) * 12.0 + pow(sd, 40.0) * 0.6);
      }
      void main(){
        vec3 lp = (uShellInv * vec4(vW, 1.0)).xyz;
        float el = length(vec2(lp.x / uShellR.x, (lp.z - uShellR.y) / uShellR.y));
        vec2 p = vW.xz;
        vec2 g = slope(p);
        vec3 n = normalize(vec3(-g.x, 1.0, -g.y));
        vec3 v = normalize(vW - uCamPos);
        float fr = 0.02 + 0.98 * pow(1.0 - max(dot(-v, n), 0.0), 5.0);
        vec3 r = reflect(v, n);
        // The water itself: deep emerald with turquoise where light scatters back, shifting slowly, with the
        // pattern of sunlight rippling through it, seen through the moving surface.
        float var = fbm2(p * 0.22 + vec2(uTime * 0.02, -uTime * 0.014));
        vec3 body = mix(uDeep, uTurq, 0.22 + 0.55 * var);
        vec3 cs = caustics((p + n.xz * 0.9) * 0.55, uTime);
        body += uTurq * cs * 0.16;
        float sd = length(p - uShellC);
        body = mix(body, uTurq * 1.3, exp(-pow(sd / 0.85, 2.0) * 2.0) * 0.12 * uHole); // light off the pale shell
        body *= clamp(0.95 + dot(n.xz, vec2(0.55, 0.4)) * 2.4, 0.7, 1.3); // swell and rings catch the light
        vec3 c = mix(body, sky(r), fr);
        float sl = max(dot(r, uSunSky), 0.0);
        c += vec3(1.0, 0.96, 0.9) * (pow(sl, 300.0) * 9.0 + pow(sl, 30.0) * 0.3);
        // Near the shell the water is clear enough to see the submerged valve, from above only.
        float a = mix(mix(0.72, 1.0, smoothstep(0.9, 1.5, el)), 1.0, smoothstep(0.6, 0.25, -v.y));
        a = max(a, fr);
        // Haze towards the horizon, so the sea meets the sky without a seam.
        float dist = length(vW - uCamPos);
        c = mix(c, vec3(0.46, 0.63, 0.74) * 0.95, smoothstep(8.0, 70.0, dist));
        gl_FragColor = vec4(c, a);
      }`,
  });
  const surface = new THREE.Mesh(new THREE.PlaneGeometry(160, 160).rotateX(-Math.PI / 2), surfMat);
  surface.position.y = SURFACE_Y;
  surface.renderOrder = 10;
  scene.add(surface);

  // Bubbles rising from the bed once we are under water.
  const BUB = high ? 70 : 40;
  const bubGeo = new THREE.BufferGeometry();
  const bubPos = new Float32Array(BUB * 3),
    bubSeed = new Float32Array(BUB);
  for (let i = 0; i < BUB; i++) {
    bubPos[i * 3] = (Math.random() - 0.5) * 2.4;
    bubPos[i * 3 + 2] = (Math.random() - 0.5) * 2.4;
    bubSeed[i] = Math.random();
  }
  bubGeo.setAttribute('position', new THREE.BufferAttribute(bubPos, 3));
  bubGeo.setAttribute('aSeed', new THREE.BufferAttribute(bubSeed, 1));
  const bubMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { uTime: cu.uTime, uOpacity: { value: 0 }, uPR: { value: 1 }, uTop: { value: SURFACE_Y }, uBase: { value: -2.2 } },
    vertexShader: /* glsl */ `
      attribute float aSeed; uniform float uTime, uPR, uTop, uBase; varying float vA;
      void main(){
        float life = fract(uTime * (0.08 + aSeed * 0.1) + aSeed * 7.0);
        vec3 p = position;
        p.y = mix(uBase, uTop - 0.04, life);
        p.x += sin(uTime * 2.0 + aSeed * 30.0) * 0.02 * life;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = (5.0 + aSeed * 12.0) * uPR / max(-mv.z, 0.3);
        vA = smoothstep(0.0, 0.1, life) * (1.0 - smoothstep(0.9, 1.0, life));
      }`,
    fragmentShader: /* glsl */ `
      uniform float uOpacity; varying float vA;
      void main(){
        vec2 q = gl_PointCoord - 0.5; float r = length(q);
        if (r > 0.5) discard;
        float rim = smoothstep(0.32, 0.47, r) * (1.0 - smoothstep(0.47, 0.5, r));
        float spec = smoothstep(0.12, 0.0, length(q - vec2(-0.14, -0.14)));
        gl_FragColor = vec4(vec3(0.85, 0.97, 1.0), (rim * 0.55 + spec * 0.8) * vA * uOpacity);
      }`,
  });
  const bubbles = new THREE.Points(bubGeo, bubMat);
  bubbles.frustumCulled = false;
  scene.add(bubbles);

  // Camera path.
  const lookAtOf = (k: Key) => new THREE.Vector3(...k[2]);
  const posCurve = new THREE.CatmullRomCurve3(
    KEYS.map((k) => new THREE.Vector3(...k[1])),
    false,
    'centripetal',
  );
  const lookCurve = new THREE.CatmullRomCurve3(KEYS.map(lookAtOf), false, 'centripetal');
  const curveT = (p: number) => {
    let s = 0;
    while (s < KEYS.length - 2 && p > KEYS[s + 1][0]) s++;
    const f = clamp01((p - KEYS[s][0]) / (KEYS[s + 1][0] - KEYS[s][0]));
    const eased = f * 0.45 + f * f * (3 - 2 * f) * 0.55;
    return (s + eased) / (KEYS.length - 1);
  };

  // Render target and the final pass.
  let rt: THREE.WebGLRenderTarget | null = null;
  const post = new THREE.ShaderMaterial({
    depthTest: false,
    depthWrite: false,
    uniforms: {
      tColor: { value: null },
      tDepth: { value: null },
      uInvProj: { value: new THREE.Matrix4() },
      uCamWorld: { value: new THREE.Matrix4() },
      uCamPos: { value: new THREE.Vector3() },
      uTime: { value: 0 },
      uSurfaceY: { value: SURFACE_Y },
      uSunDir: { value: sunDir },
      uRays: { value: 1 },
      uExposure: { value: 1.05 },
      uSteps: { value: high ? 26 : 14 },
      uGlitch: { value: 0 },
      uUnder: { value: col('#0b4b5a') },
    },
    vertexShader: FULLSCREEN_VERT,
    fragmentShader: /* glsl */ `
      uniform sampler2D tColor, tDepth; uniform mat4 uInvProj, uCamWorld; uniform vec3 uCamPos, uSunDir;
      uniform float uTime, uSurfaceY, uRays, uExposure, uGlitch; uniform int uSteps; uniform vec3 uUnder;
      varying vec2 vUv;
      ${NOISE}
      ${GRADE}
      float shaft(vec2 q){
        float a = vnoise(q * 0.16 + vec2(uTime * 0.035, uTime * 0.02));
        float b = vnoise(q * 0.43 - vec2(uTime * 0.05, -uTime * 0.03));
        return smoothstep(0.5, 0.95, a * 0.62 + b * 0.38);
      }
      void main(){
        vec2 uv = vUv;
        // The glitch: sliced, offset rows, split colour channels and scan lines, for a moment only.
        if (uGlitch > 0.001){
          float tt = floor(uTime * 24.0);
          float row = floor(uv.y * 18.0);
          float r = hash12(vec2(row, tt));
          uv.x += (r - 0.5) * 0.09 * uGlitch * step(0.55, r);
          uv.y += (hash12(vec2(tt, 3.0)) - 0.5) * 0.01 * uGlitch;
        }
        vec3 col = texture2D(tColor, uv).rgb;
        if (uGlitch > 0.001){
          float o = 0.012 * uGlitch;
          col.r = texture2D(tColor, uv + vec2(o, 0.0)).r;
          col.b = texture2D(tColor, uv - vec2(o, o * 0.4)).b;
        }
        float z = texture2D(tDepth, uv).x;
        vec4 vp = uInvProj * vec4(uv * 2.0 - 1.0, z * 2.0 - 1.0, 1.0); vp /= vp.w;
        vec4 np = uInvProj * vec4(uv * 2.0 - 1.0, -1.0, 1.0); np /= np.w;
        float nearY = (uCamWorld * vec4(np.xyz, 1.0)).y;
        float under = 1.0 - smoothstep(uSurfaceY - 0.004, uSurfaceY + 0.004, nearY);
        float dist = z >= 0.99999 ? 60.0 : length(vp.xyz);
        vec3 dir = normalize((uCamWorld * vec4(vp.xyz, 0.0)).xyz);
        float maxD = min(dist, 42.0);
        float stepL = maxD / float(uSteps);
        float jitter = hash12(gl_FragCoord.xy + fract(uTime * 7.0) * 61.0);
        float acc = 0.0;
        for (int i = 0; i < 32; i++){
          if (i >= uSteps) break;
          float s = (float(i) + jitter) * stepL;
          vec3 p = uCamPos + dir * s;
          float below = uSurfaceY - p.y;
          if (below < 0.0) break;
          vec2 q = p.xz + uSunDir.xz / -uSunDir.y * below;
          acc += shaft(q) * exp(-s * 0.06) * exp(-below * 0.07);
        }
        acc *= stepL * uRays * under;
        // Forward scattering: shafts read brighter when looking towards the light.
        float phase = 0.6 + 0.9 * pow(max(dot(dir, -uSunDir), 0.0), 3.0);
        col += vec3(0.62, 0.8, 0.86) * acc * 0.05 * phase;
        // Under water (per pixel, so the waterline can split the frame): teal, softer, with a bright meniscus line.
        col = mix(col, col * vec3(0.55, 0.85, 0.9) + uUnder * 0.18, under * 0.75);
        col += vec3(0.9, 0.95, 1.0) * exp(-pow((nearY - uSurfaceY) * 160.0, 2.0)) * 0.6;
        col = aces(col * uExposure);
        vec2 c = vUv - 0.5;
        col *= 1.0 - dot(c, c) * 0.85;
        col = toSRGB(col);
        col += (hash12(gl_FragCoord.xy * 1.3 + fract(uTime) * 100.0) - 0.5) * 0.022;
        if (uGlitch > 0.001) col *= 1.0 - 0.22 * uGlitch * step(0.5, fract(gl_FragCoord.y * 0.25));
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
  const postScene = new THREE.Scene();
  const postQuad = new THREE.Mesh(fullscreenTriangle(), post);
  postQuad.frustumCulled = false;
  postScene.add(postQuad);
  const postCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

  let width = 1,
    height = 1;
  const gov = frameGovernor(0.55, 1, () => sizeTargets());
  function sizeTargets() {
    const pr = maxPR * gov.scale;
    renderer.setPixelRatio(pr);
    renderer.setSize(width, height, false);
    const w = Math.max(1, Math.floor(width * pr)),
      h = Math.max(1, Math.floor(height * pr));
    rt?.dispose();
    rt = new THREE.WebGLRenderTarget(w, h, {
      type: THREE.HalfFloatType,
      samples: high ? 4 : 2,
      depthTexture: new THREE.DepthTexture(w, h),
    });
    post.uniforms.tColor.value = rt.texture;
    post.uniforms.tDepth.value = rt.depthTexture;
    (snow.material as THREE.ShaderMaterial).uniforms.uPR.value = pr;
    bubMat.uniforms.uPR.value = pr;
  }
  function resize() {
    const rect = canvas.getBoundingClientRect();
    width = Math.max(1, rect.width);
    height = Math.max(1, rect.height);
    const aspect = width / height;
    camera.aspect = aspect;
    camera.fov = aspect < 1 ? 40 + (1 - aspect) * 30 : 40;
    camera.updateProjectionMatrix();
    sizeTargets();
  }

  let target = opts.still ?? 0;
  let shown = target;
  const pointer = new THREE.Vector2(),
    pointerS = new THREE.Vector2();
  const tmp = new THREE.Vector3(),
    right = new THREE.Vector3(),
    upv = new THREE.Vector3();
  const clock = new THREE.Clock();
  let time = 0;
  let raf = 0;
  let running = false;

  function frame(dt: number) {
    time += dt;
    const k = 1 - Math.exp(-dt * 3.2);
    shown += (target - shown) * k;
    if (Math.abs(target - shown) < 1e-5) shown = target;
    pointerS.lerp(pointer, 1 - Math.exp(-dt * 2));
    const p = shown;

    // The shell: floating and gently rocking, then settling beneath the surface.
    const sink = easeInOut(sstep(0.74, 0.9, p));
    const bob = Math.sin(time * 0.9) * 0.012 + Math.sin(time * 0.53 + 2) * 0.008;
    floater.position.y = mix(FLOAT_Y + bob, SINK_Y + Math.sin(time * 0.4) * 0.01, sink);
    floater.rotation.x = Math.sin(time * 0.7) * 0.022 * (1 - sink * 0.6);
    floater.rotation.z = Math.sin(time * 0.6 + 1) * 0.018 * (1 - sink * 0.6);
    floater.rotation.y = 0.22 + 0.42 * easeInOut(sstep(0.6, 0.95, p)); // turns a little to show its depth

    // The upper valve swings up on its hinge; then the pearl lifts out and hangs above the shell.
    const crack = 0.05 * sstep(0.27, 0.31, p);
    const open = crack + 0.95 * easeInOut(sstep(0.31, 0.45, p));
    const breath = open > 0.98 ? Math.sin(time * 0.6) * 0.012 : 0;
    oyster.lid.rotation.x = -(open * 1.15 + breath);
    const lift = easeInOut(sstep(0.45, 0.6, p));
    pearl.position.copy(pearlHome);
    pearl.position.y += lift * (HOVER + Math.sin(time * 0.8) * 0.012);
    pearl.rotation.y = time * 0.15;
    pearl.scale.setScalar(1 + 0.3 * lift); // it becomes the hero as it lifts
    scene.updateMatrixWorld();
    pearl.getWorldPosition(pearlWorld);
    shellInv.copy(oyster.group.matrixWorld).invert();
    surfMat.uniforms.uShellC.value.set(floater.position.x, floater.position.z);
    surfMat.uniforms.uHole.value = 1 - sink;
    surfMat.uniforms.uRingAmp.value = (0.6 + 1.1 * sstep(0.1, 0.3, p)) * (1 - sink);

    // Light finds the pearl as the shell opens, and stays on it.
    key.intensity = 3.5 * easeInOut(sstep(0.3, 0.48, p));
    key.target.position.copy(pearlWorld);
    key.position.copy(pearlWorld).add(new THREE.Vector3(1.3, 1.9, 0.9));
    dawn.intensity = 1.2 * sstep(0.55, 0.75, p);

    // Camera, with the slightest float.
    const t = curveT(p);
    posCurve.getPoint(t, camera.position);
    lookCurve.getPoint(t, tmp);
    if (camera.aspect < 0.85) {
      // Portrait: subject centred; at the close, leave room above for the words and below for the categories.
      const f = sstep(0.88, 1, p);
      camera.position.x *= 1 - f;
      tmp.x *= 1 - f;
      tmp.y += 0.1 * f;
      camera.position.z += 0.5 * f;
      // Looking down at first: the shell a little lower on screen, clear of the opening words.
      tmp.z -= 0.7 * (1 - sstep(0.18, 0.34, p));
    } else {
      // Wide screens: the subject right of centre, leaving open water for the words on the left.
      tmp.x -= 0.16 * camera.position.distanceTo(tmp);
    }
    const amp = 0.012;
    camera.position.x += Math.sin(time * 0.31) * amp + Math.sin(time * 0.13) * amp * 0.7;
    camera.position.y += Math.sin(time * 0.23 + 1) * amp * 0.8;
    camera.lookAt(tmp);
    camera.updateMatrixWorld();
    right.setFromMatrixColumn(camera.matrixWorld, 0);
    upv.setFromMatrixColumn(camera.matrixWorld, 1);
    const par = 0.05;
    camera.position.addScaledVector(right, pointerS.x * par).addScaledVector(upv, pointerS.y * par * 0.6);
    camera.lookAt(tmp);
    camera.updateMatrixWorld();

    const underCam = camera.position.y < SURFACE_Y;
    post.uniforms.uExposure.value = underCam ? 1.0 : 0.92;
    post.uniforms.uRays.value = 2.2;
    post.uniforms.uGlitch.value = 0;
    fog.color.copy(underCam ? fogUnder : fogAir);
    fog.density = underCam ? 0.16 : 0.02;
    bubMat.uniforms.uOpacity.value = sstep(0.8, 0.9, p);
    snow.visible = underCam;
    // The bed lies far below: from above, the deep water hides it.
    sea.visible = underCam;
    stones.forEach((m) => (m.visible = underCam));
    extras.forEach((o) => (o.group.visible = underCam));
    scene.environmentIntensity = underCam ? 0.5 : 0.75;
    innerMat.envMapIntensity = underCam ? 0.35 : 0.75;
    const snowMat = snow.material as THREE.ShaderMaterial;
    snowMat.uniforms.uFocus.value = camera.position.distanceTo(tmp);
    snowMat.uniforms.uCam.value.copy(camera.position);
    snowMat.uniforms.uTime.value = time;
    cu.uTime.value = time;
    bgMat.uniforms.uTime.value = time;
    bgMat.uniforms.uInvProj.value.copy(camera.projectionMatrixInverse);
    bgMat.uniforms.uCamWorld.value.copy(camera.matrixWorld);
    bgMat.uniforms.uCamPos.value.copy(camera.position);
    surfMat.uniforms.uCamPos.value.copy(camera.position);
    post.uniforms.uTime.value = time;
    post.uniforms.uInvProj.value.copy(camera.projectionMatrixInverse);
    post.uniforms.uCamWorld.value.copy(camera.matrixWorld);
    post.uniforms.uCamPos.value.copy(camera.position);

    renderer.setRenderTarget(rt);
    renderer.render(scene, camera);
    renderer.setRenderTarget(null);
    renderer.render(postScene, postCam);

    if (opts.onFrame) {
      tmp.copy(pearlWorld).project(camera);
      opts.onFrame({
        progress: p,
        pearl: { x: (tmp.x * 0.5 + 0.5) * width, y: (-tmp.y * 0.5 + 0.5) * height },
      });
    }
  }

  function loop() {
    if (!running) return;
    const dt = Math.min(clock.getDelta(), 0.1);
    gov.tick(dt * 1000);
    frame(dt);
    raf = requestAnimationFrame(loop);
  }

  resize();
  if (opts.still !== undefined) {
    time = 6;
    frame(1 / 60);
  }

  return {
    setProgress(p: number) {
      target = clamp01(p);
    },
    jump(p: number) {
      target = shown = clamp01(p);
    },
    setPointer(x: number, y: number) {
      pointer.set(x, y);
    },
    /** Renders one exact frame at progress p and scene time t (seconds), with no smoothing: for rendering the film. */
    renderAt(p: number, t: number) {
      target = shown = clamp01(p);
      time = t;
      frame(0);
    },
    resize,
    start() {
      if (running) return;
      running = true;
      clock.getDelta();
      raf = requestAnimationFrame(loop);
    },
    stop() {
      running = false;
      cancelAnimationFrame(raf);
    },
    dispose() {
      running = false;
      cancelAnimationFrame(raf);
      oyster.dispose();
      extras.forEach((e) => e.dispose());
      stones.forEach((s) => s.geometry.dispose());
      scene.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.geometry) m.geometry.dispose();
      });
      [
        bgMat,
        surfMat,
        bubMat,
        seaMat,
        outerMat,
        innerMat,
        pearlMat,
        stoneMat,
        post,
        snow.material as THREE.Material,
      ].forEach((m) => m.dispose());
      [grain, micro, nacreTex.normal, nacreTex.thickness, pearlTex.normal, pearlTex.thickness].forEach((t) =>
        t.dispose(),
      );
      scene.environment?.dispose();
      macroEnv.dispose();
      rt?.dispose();
      renderer.dispose();
    },
  };
}

export type OceanScene = ReturnType<typeof createOceanScene>;
