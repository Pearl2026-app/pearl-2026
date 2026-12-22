import * as THREE from 'three';

// ---------- noise ----------
const P = new Uint8Array(512);
{ const p = Array.from({ length: 256 }, (_, i) => i); let s = 7; for (let i = 255; i > 0; i--) { s = (s * 16807) % 2147483647; const j = s % (i + 1); [p[i], p[j]] = [p[j], p[i]]; } for (let i = 0; i < 512; i++) P[i] = p[i & 255]; }
const fade = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);
const grad = (h: number, x: number, y: number, z: number) => { const u = h & 15, a = u < 8 ? x : y, b = u < 4 ? y : u === 12 || u === 14 ? x : z; return ((u & 1) ? -a : a) + ((u & 2) ? -b : b); };
function noise(x: number, y: number, z: number) {
  const X = Math.floor(x) & 255, Y = Math.floor(y) & 255, Z = Math.floor(z) & 255; x -= Math.floor(x); y -= Math.floor(y); z -= Math.floor(z);
  const u = fade(x), v = fade(y), w = fade(z), A = P[X] + Y, AA = P[A] + Z, AB = P[A + 1] + Z, B = P[X + 1] + Y, BA = P[B] + Z, BB = P[B + 1] + Z;
  const L = (t: number, a: number, b: number) => a + t * (b - a);
  return L(w, L(v, L(u, grad(P[AA], x, y, z), grad(P[BA], x - 1, y, z)), L(u, grad(P[AB], x, y - 1, z), grad(P[BB], x - 1, y - 1, z))), L(v, L(u, grad(P[AA + 1], x, y, z - 1), grad(P[BA + 1], x - 1, y, z - 1)), L(u, grad(P[AB + 1], x, y - 1, z - 1), grad(P[BB + 1], x - 1, y - 1, z - 1))));
}
const fbm = (x: number, y: number, z: number, o = 4) => { let a = 0, f = 1, amp = 0.5; for (let i = 0; i < o; i++) { a += amp * noise(x * f, y * f, z * f); f *= 2.03; amp *= 0.5; } return a; };

// ---------- shell shape ----------
const D = 0.46; // bowl depth
function rim(t: number) {
  const left = Math.max(0, -Math.cos(t));
  const w = 1 + 0.07 * Math.sin(3 * t + 0.7) + 0.045 * Math.sin(6 * t + 2.1) + 0.025 * Math.sin(11 * t + 0.4) + 0.012 * Math.sin(23 * t + 1.1);
  return { rx: 1.0 * (1 - 0.3 * left * left) * w, rz: 0.82 * (1 - 0.2 * left * left) * w };
}
/** Low-frequency outline, for the inside of the bowl (the rim's frills must not run down into the nacre). */
function rimSoft(t: number) {
  const left = Math.max(0, -Math.cos(t));
  const w = 1 + 0.07 * Math.sin(3 * t + 0.7) + 0.045 * Math.sin(6 * t + 2.1);
  return { rx: 1.0 * (1 - 0.3 * left * left) * w, rz: 0.82 * (1 - 0.2 * left * left) * w };
}
const rimAt = (t: number, v: number) => {
  const a = rimSoft(t), b = rim(t), k = Math.min(1, Math.max(0, (v - 0.55) / 0.45)) ** 2;
  return { rx: a.rx + (b.rx - a.rx) * k, rz: a.rz + (b.rz - a.rz) * k };
};
const bowlY = (v: number) => -D * (1 - v * v) ** 0.9;

/** A surface over (theta, v) as an indexed grid. */
function grid(nu: number, nv: number, f: (t: number, v: number) => THREE.Vector3, col?: (t: number, v: number, p: THREE.Vector3) => THREE.Color, v0 = 0, v1 = 1, flip = false) {
  const pos: number[] = [], colors: number[] = [], idx: number[] = [];
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
    const t = (i / nu) * Math.PI * 2, v = v0 + (v1 - v0) * (j / nv);
    const p = f(t, v); pos.push(p.x, p.y, p.z);
    if (col) { const c = col(t, v, p); colors.push(c.r, c.g, c.b); }
  }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
    const a = j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1;
    if (flip) idx.push(a, b, c, b, d, c); else idx.push(a, c, b, b, c, d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  if (col) g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}

const NACRE_END = 0.84;
// Inner nacre bowl: smooth with soft undulations.
const nacreGeo = grid(256, 90, (t, v) => {
  const s = v * NACRE_END, r = rimAt(t, s);
  const x = Math.cos(t) * r.rx * s, z = Math.sin(t) * r.rz * s;
  const y = bowlY(s) + 0.006 * fbm(x * 3, 0, z * 3, 2);
  return new THREE.Vector3(x, y, z);
}, (t, v, p) => {
  // Nacre colour: silvery white with drifting rose, ice-blue and pale-gold patches, a little darker towards the lip.
  const a = 0.5 + 0.5 * fbm(p.x * 1.6, 13, p.z * 1.6, 3), b = 0.5 + 0.5 * fbm(p.x * 1.6, 29, p.z * 1.6, 3);
  const c = new THREE.Color('#e9e4e6');
  c.lerp(new THREE.Color('#e8c9d2'), 0.55 * Math.max(0, a - 0.35));
  c.lerp(new THREE.Color('#c6dbe4'), 0.6 * Math.max(0, b - 0.4));
  c.lerp(new THREE.Color('#eadcc0'), 0.35 * Math.max(0, 0.55 - a));
  return c.multiplyScalar(0.68 - 0.2 * v * v);
});

// Lip: the rough, layered growth edge from the nacre out to the rim, a little raised and frilled.
const lipH = (t: number, v: number, x: number, z: number) => {
  const k = Math.max(0, (v - NACRE_END) / (1 - NACRE_END)); // 0 at nacre edge → 1 at rim
  const amp = 0.5 + 0.8 * (0.5 + 0.5 * fbm(x * 2.2, 3, z * 2.2, 2));
  const ridges = 0.011 * amp * Math.sin(k * 21 + 5 * fbm(x * 3, 1, z * 3, 3)) * (0.3 + k);
  const frill = 0.045 * fbm(x * 6, 2, z * 6, 4) * k;
  return 0.02 * Math.sin(Math.PI * Math.min(1, k * 1.2)) + ridges + frill;
};
const lipGeo = grid(320, 40, (t, v) => {
  const r = rimAt(t, v);
  const x = Math.cos(t) * r.rx * v, z = Math.sin(t) * r.rz * v;
  return new THREE.Vector3(x, bowlY(v) + lipH(t, v, x, z), z);
}, (t, v, p) => {
  const n = 0.5 + 0.5 * fbm(p.x * 6, 5, p.z * 6, 3);
  const k = (v - NACRE_END) / (1 - NACRE_END);
  const inner = new THREE.Color('#d9cfc6'), mid = new THREE.Color('#a8998a'), outer = new THREE.Color('#6d6052'), lilac = new THREE.Color('#b6a7b3');
  const band = 0.5 + 0.5 * Math.sin(k * 21 + 5 * fbm(p.x * 3, 1, p.z * 3, 3));
  const c = inner.clone().lerp(mid, Math.min(1, k * 1.4)).lerp(outer, Math.max(0, k - 0.5) * 1.8);
  return c.lerp(lilac, 0.3 * n).multiplyScalar(0.7 + 0.25 * n + 0.2 * band);
}, NACRE_END - 0.005, 1);

// Underside: the rough outer valve, deeper and bulging, with concentric growth layers.
const underGeo = grid(320, 90, (t, v) => {
  const r = rimAt(t, v);
  const x = Math.cos(t) * r.rx * v, z = Math.sin(t) * r.rz * v;
  const k = v;
  const layers = 0.02 * Math.sin(k * 30 + 5 * fbm(x * 3, 7, z * 3, 3)) * k + 0.05 * fbm(x * 5, 9, z * 5, 5) * k + 0.012 * fbm(x * 18, 4, z * 18, 2);
  const y = bowlY(v) * 1.18 - 0.05 * (1 - v * v) - 0.012 + lipH(t, v, x, z) * (v > NACRE_END ? 0.6 : 0) + layers;
  return new THREE.Vector3(x * 1.005, y, z * 1.005);
}, (t, v, p) => {
  const n = 0.5 + 0.5 * fbm(p.x * 5, 11, p.z * 5, 4), m = 0.5 + 0.5 * fbm(p.x * 16, 2, p.z * 16, 3);
  return new THREE.Color('#8f8273').lerp(new THREE.Color('#4e453c'), n).lerp(new THREE.Color('#a9a08f'), 0.35 * m * v).lerp(new THREE.Color('#6f7470'), 0.2 * (1 - n));
}, 0, 1, true);

// ---------- scene ----------
export function build(canvas: HTMLCanvasElement, size: { w: number; h: number }) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(1);
  renderer.setSize(size.w, size.h, false);
  renderer.setClearColor(0x000000, 0);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  const env = new THREE.Scene();
  const dome = new THREE.Mesh(new THREE.SphereGeometry(10, 32, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide,
    vertexShader: 'varying vec3 p; void main(){ p = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: 'varying vec3 p; void main(){ vec3 top=vec3(.34,.46,.48), mid=vec3(.08,.16,.18), bot=vec3(.02,.05,.06); vec3 c = p.y>0. ? mix(mid, top, smoothstep(0.,1.,p.y)) : mix(mid, bot, smoothstep(0.,.8,-p.y)); gl_FragColor=vec4(c,1.); }',
  }));
  env.add(dome);
  const box = (w: number, h: number, pos: [number, number, number], c: string, k: number) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), side: THREE.DoubleSide }));
    m.position.set(...pos); m.lookAt(0, 0, 0); env.add(m);
  };
  box(3.5, 2.2, [-3, 6, 3], '#fff4e6', 6); // key softbox, above left
  box(1.2, 5, [6, 2, -2], '#cfeef2', 2.5); // strip on the right
  box(4, 1.2, [0, 2, 7], '#ffffff', 1.4); // low front fill
  scene.environment = pmrem.fromScene(env, 0.02).texture;
  scene.environmentIntensity = 0.8;

  const key = new THREE.DirectionalLight('#fff3e2', 1.9);
  key.position.set(-1.2, 3.2, 1.4);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.camera.left = key.shadow.camera.bottom = -1.4; key.shadow.camera.right = key.shadow.camera.top = 1.4;
  key.shadow.radius = 6; key.shadow.bias = -0.0005; key.shadow.normalBias = 0.01;
  scene.add(key);
  const rimL = new THREE.DirectionalLight('#bfe3ea', 0.9); rimL.position.set(2, 1.2, -2.2); scene.add(rimL);

  const nacre = new THREE.MeshPhysicalMaterial({ vertexColors: true, color: '#ffffff', roughness: 0.24, metalness: 0.05, clearcoat: 1, clearcoatRoughness: 0.06, iridescence: 1, iridescenceIOR: 1.75, iridescenceThicknessRange: [380, 920], sheen: 0.6, sheenColor: new THREE.Color('#e9d3f2'), sheenRoughness: 0.4, side: THREE.DoubleSide });
  const lip = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, metalness: 0, side: THREE.DoubleSide });
  const under = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0, side: THREE.DoubleSide });
  const pearlMat = new THREE.MeshPhysicalMaterial({ color: '#f0e0d0', roughness: 0.28, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.04, iridescence: 1, iridescenceIOR: 1.9, iridescenceThicknessRange: [300, 820], sheen: 1, sheenColor: new THREE.Color('#f2bccd'), sheenRoughness: 0.45 });

  const shell = new THREE.Group();
  for (const [g, m] of [[nacreGeo, nacre], [lipGeo, lip], [underGeo, under]] as const) {
    const mesh = new THREE.Mesh(g, m); mesh.castShadow = true; mesh.receiveShadow = true; shell.add(mesh);
  }
  const R = 0.2;
  const pearl = new THREE.Mesh(new THREE.SphereGeometry(R, 128, 96), pearlMat);
  pearl.position.set(0.06, bowlY(0.07) + R * 0.94, 0.02);
  pearl.castShadow = true; pearl.receiveShadow = true;
  shell.add(pearl);
  // Soft contact shadow where the pearl rests (the shadow map alone reads too faint at this scale).
  const sc = document.createElement('canvas'); sc.width = sc.height = 256;
  const g2 = sc.getContext('2d')!; const rg = g2.createRadialGradient(128, 128, 0, 128, 128, 128);
  rg.addColorStop(0, 'rgba(20,14,10,0.85)'); rg.addColorStop(0.3, 'rgba(20,14,10,0.5)'); rg.addColorStop(1, 'rgba(20,14,10,0)');
  g2.fillStyle = rg; g2.fillRect(0, 0, 256, 256);
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(R * 2.9, R * 2.9), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(sc), transparent: true, depthWrite: false }));
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.set(pearl.position.x, bowlY(0.07) + 0.004, pearl.position.z);
  shell.add(shadow);
  shell.rotation.z = 0.02;
  const turn = new THREE.Group(); turn.add(shell); scene.add(turn);

  const cam = new THREE.PerspectiveCamera(26, size.w / size.h, 0.1, 50);
  const el = (26 * Math.PI) / 180, dist = 4.7;
  cam.position.set(0, Math.sin(el) * dist, Math.cos(el) * dist);
  cam.lookAt(0, -0.2, 0);

  return {
    frame(i: number, n: number) {
      turn.rotation.y = (i / n) * Math.PI * 2;
      renderer.render(scene, cam);
      return canvas.toDataURL('image/webp', 0.88);
    },
  };
}
(window as any).build = build;
