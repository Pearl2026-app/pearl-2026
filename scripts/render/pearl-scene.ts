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

// ---------- pearl ----------
/** A pearl, very slightly irregular, with soft orient patches so a full turn reads as a turn. */
function pearlGeometry() {
  const g = new THREE.SphereGeometry(1, 256, 192);
  const pos = g.attributes.position as THREE.BufferAttribute;
  const col: number[] = [];
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const n = fbm(v.x * 1.4 + 3, v.y * 1.4, v.z * 1.4, 3);
    const fine = fbm(v.x * 9, v.y * 9 + 5, v.z * 9, 2);
    v.multiplyScalar(1 + 0.004 * n + 0.0008 * fine);
    pos.setXYZ(i, v.x, v.y, v.z);
    const a = 0.5 + 0.5 * fbm(v.x * 1.2, v.y * 1.2 + 11, v.z * 1.2, 3);
    const b = 0.5 + 0.5 * fbm(v.x * 1.5 + 7, v.y * 1.5, v.z * 1.5, 3);
    const c = new THREE.Color('#f3e7da');
    c.lerp(new THREE.Color('#f4bfd0'), 1.1 * Math.max(0, a - 0.4));
    c.lerp(new THREE.Color('#c8e0e8'), 1.0 * Math.max(0, b - 0.45));
    c.lerp(new THREE.Color('#efe0bf'), 0.3 * Math.max(0, 0.5 - a));
    c.multiplyScalar(0.96 + 0.08 * fine);
    col.push(c.r, c.g, c.b);
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
}

export function build(canvas: HTMLCanvasElement, size: { w: number; h: number }) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(1);
  renderer.setSize(size.w, size.h, false);
  renderer.setClearColor(0x000000, 0);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  const env = new THREE.Scene();
  const dome = new THREE.Mesh(new THREE.SphereGeometry(10, 32, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide,
    vertexShader: 'varying vec3 p; void main(){ p = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: 'varying vec3 p; void main(){ vec3 top=vec3(.30,.50,.52), mid=vec3(.05,.15,.17), bot=vec3(.01,.04,.05); vec3 c = p.y>0. ? mix(mid, top, smoothstep(0.,1.,p.y)) : mix(mid, bot, smoothstep(0.,.8,-p.y)); gl_FragColor=vec4(c,1.); }',
  }));
  env.add(dome);
  const box = (w: number, h: number, pos: [number, number, number], c: string, k: number) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), side: THREE.DoubleSide }));
    m.position.set(...pos); m.lookAt(0, 0, 0); env.add(m);
  };
  box(1.6, 1.2, [-3, 5, 4], '#fff4e6', 22); // the sun-side softbox, above left
  box(0.7, 5, [6, 1.5, -1], '#cfeef2', 4); // a cool strip on the right
  box(4, 1, [0, -1, 7], '#ffffff', 1.1); // low front fill
  scene.environment = pmrem.fromScene(env, 0.02).texture;
  scene.environmentIntensity = 1.05;

  const key = new THREE.DirectionalLight('#fff3e2', 1.4);
  key.position.set(-2, 3, 2.5);
  scene.add(key);
  const rimL = new THREE.DirectionalLight('#bfe3ea', 0.8);
  rimL.position.set(2.5, 1, -2.5);
  scene.add(rimL);

  const mat = new THREE.MeshPhysicalMaterial({
    vertexColors: true, color: '#d9cdc2', roughness: 0.34, metalness: 0.12, clearcoat: 1, clearcoatRoughness: 0.02,
    iridescence: 1, iridescenceIOR: 1.85, iridescenceThicknessRange: [300, 820],
    sheen: 1, sheenColor: new THREE.Color('#f2bccd'), sheenRoughness: 0.45,
  });
  const pearl = new THREE.Mesh(pearlGeometry(), mat);
  const tilt = new THREE.Group();
  tilt.rotation.z = 0.28; // a tilted axis, so the turn shows from the camera
  tilt.rotation.x = 0.15;
  tilt.add(pearl);
  scene.add(tilt);

  const cam = new THREE.PerspectiveCamera(24, size.w / size.h, 0.1, 50);
  cam.position.set(0, 0.35, 7.6);
  cam.lookAt(0, 0, 0);

  return {
    frame(i: number, n: number) {
      pearl.rotation.y = (i / n) * Math.PI * 2;
      renderer.render(scene, cam);
      return canvas.toDataURL('image/webp', 0.9);
    },
  };
}
(window as any).build = build;
