// The journey of a pearl: a single pearl (a photo of one of ours) in dark water, seen close enough to read its nacre; fine bands of light
// wind round it as layers would; the bands draw out into two lines, gold forms along them as a chain and a cap,
// and the finished pendant turns slowly under studio light.
import * as THREE from 'three';
import { NOISE } from './glsl';
import { nacreTextures } from './procedural';
import { clamp01, easeInOut, frameGovernor, gradientEnvironment, marineSnow, mix, sstep } from './shared';

export interface PearlOptions {
  /** The photographed pearl shown in place of the drawn sphere (cut out, transparent background). */
  pearlPhoto?: string;
  quality: 'high' | 'low';
  onFrame?: (progress: number) => void;
  still?: number;
}

const R = 0.5;
const CAP_Y = R + 0.16; // the bail loop's centre

// The chain: two strands rising from the bail, outwards and back, as a pendant necklace sits.
function strand(side: number) {
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i <= 40; i++) {
    const s = i / 40;
    pts.push(
      new THREE.Vector3(
        side * (0.06 + 1.25 * Math.pow(s, 0.9)),
        CAP_Y + 0.08 + 0.2 * s + 2.5 * s * s,
        -0.65 * s * s,
      ),
    );
  }
  return new THREE.CatmullRomCurve3(pts);
}

export function createPearlScene(canvas: HTMLCanvasElement, opts: PearlOptions) {
  const high = opts.quality === 'high';
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    // Transparent: the pendant hangs over the page's own underwater photo (the drawn backdrop below is kept but hidden).
    alpha: true,
    powerPreference: 'high-performance',
    stencil: false,
  });
  renderer.setClearColor(0x000000, 0);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const maxPR = Math.min(window.devicePixelRatio || 1, high ? 1.75 : 1.4);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, 0.02, 60);

  // Studio light, as for jewellery: a large soft key above left, a strip on the right, a faint warm fill.
  scene.environment = gradientEnvironment(renderer, {
    top: '#9cc9c6',
    mid: '#2d6870',
    bottom: '#0a2a31',
    glow: '#fff3e0',
    glowDir: new THREE.Vector3(-0.5, 0.75, 0.45),
    glowSize: 0.93,
    glowStrength: 5,
    extra: `c += vec3(2.6, 2.55, 2.45) * smoothstep(0.03, 0.0, max(abs(d.x - 0.75) - 0.08, abs(d.y - 0.15) - 0.5));
            c += vec3(1.1, 0.95, 0.8) * smoothstep(0.08, 0.0, max(abs(d.z + 0.8) - 0.3, abs(d.y - 0.3) - 0.2));
`,
  });
  // Less flat ambient light, so the key light models the pearl (lit side, soft shadow side, coloured edges).
  scene.environmentIntensity = 0.55;

  // Backdrop: dark water with faint shafts from above, becoming a deep-navy studio sweep with a pool of light.
  const bgMat = new THREE.ShaderMaterial({
    depthTest: false,
    depthWrite: false,
    uniforms: { uTime: { value: 0 }, uStudio: { value: 0 }, uAspect: { value: 1 } },
    vertexShader:
      'varying vec2 vUv; void main(){ vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.9999, 1.0); }',
    fragmentShader: /* glsl */ `
      uniform float uTime, uStudio, uAspect; varying vec2 vUv;
      ${NOISE}
      void main(){
        vec2 p = vUv - 0.5; p.x *= uAspect;
        vec3 water = mix(vec3(0.016, 0.09, 0.11), vec3(0.06, 0.25, 0.28), smoothstep(-0.1, 0.9, vUv.y));
        float sx = p.x + (1.0 - vUv.y) * 0.25;
        float shafts = smoothstep(0.55, 0.95, vnoise(vec2(sx * 5.0 + uTime * 0.05, uTime * 0.03))) * smoothstep(0.1, 1.0, vUv.y);
        water += vec3(0.16, 0.22, 0.2) * shafts * 0.6;
        vec3 studio = mix(vec3(0.014, 0.075, 0.09), vec3(0.07, 0.27, 0.3), smoothstep(0.9, 0.0, length(p * vec2(0.8, 1.1) - vec2(0.0, 0.05))));
        vec3 c = mix(water, studio, uStudio);
        gl_FragColor = vec4(c, 1.0);
      }`,
  });
  const bg = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), bgMat);
  bg.frustumCulled = false;
  bg.renderOrder = -1000;
  bg.visible = false;
  scene.add(bg);

  const keyL = new THREE.SpotLight('#fff4e4', 46, 12, 0.45, 0.9, 2);
  keyL.position.set(-2.2, 3.2, 3);
  const rim = new THREE.DirectionalLight('#a8e8e6', 1.4);
  rim.position.set(2.5, 1.5, -3);
  const warm = new THREE.DirectionalLight('#ffd9a8', 0.6);
  warm.position.set(-3, -1, -2);
  scene.add(keyL, keyL.target, rim, warm);

  const jewel = new THREE.Group();
  scene.add(jewel);

  // The pearl, with real nacre detail for the macro shot.
  const tex = nacreTextures(high ? 1024 : 512, 23);
  tex.normal.repeat.set(3, 1.5);
  tex.thickness.repeat.set(3, 1.5);
  const pearlMat = new THREE.MeshPhysicalMaterial({
    // A cream body with a rosé overtone: soft broad sheen under a crisp clear coat, and a thin-film orient that
    // shows pink and green at the edges (a plain white ball reads as plastic).
    color: '#f0e0d0',
    roughness: 0.3,
    metalness: 0,
    clearcoat: 1,
    clearcoatRoughness: 0.04,
    iridescence: 1,
    iridescenceIOR: 1.9,
    iridescenceThicknessRange: [300, 820],
    iridescenceThicknessMap: tex.thickness,
    normalMap: tex.normal,
    normalScale: new THREE.Vector2(0.12, 0.12),
    sheen: 1,
    sheenColor: new THREE.Color('#f2bccd'),
    sheenRoughness: 0.45,
  });
  const pearl = new THREE.Mesh(new THREE.SphereGeometry(R, high ? 160 : 96, high ? 120 : 72), pearlMat);
  jewel.add(pearl);
  // Client, 24 Dec: the pearl is a photograph of one of our own half-round pearls, not a drawn sphere. The sphere
  // stays (invisible) as the shape the gold is built on; the photo faces the camera, its dome matched to the
  // sphere's crown so the cap and prongs sit on it (photo 1000 × 762, dome ≈ 0.41 of its width in radius).
  pearl.visible = false;
  const photo = new THREE.TextureLoader().load(opts.pearlPhoto ?? '/nacre/pearl-real.webp');
  photo.colorSpace = THREE.SRGBColorSpace;
  photo.anisotropy = 4;
  const photoW = 2.44 * R;
  const photoH = photoW * 0.762;
  const realPearl = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: photo, transparent: true, alphaTest: 0.04, toneMapped: false, depthWrite: true }),
  );
  realPearl.scale.set(photoW, photoH, 1);
  realPearl.position.y = 1.02 * R - photoH / 2;
  jewel.add(realPearl);

  const gold = new THREE.MeshPhysicalMaterial({
    color: '#e9c88c',
    metalness: 1,
    roughness: 0.2,
    clearcoat: 0.3,
    clearcoatRoughness: 0.2,
    envMapIntensity: 1.5,
  });

  // Cap and bail: a dome that sits on the pearl's crown, with a short neck that rises into the bail loop.
  const capProfile: THREE.Vector2[] = [
    new THREE.Vector2(0.0, R + 0.105),
    new THREE.Vector2(0.021, R + 0.105),
    new THREE.Vector2(0.021, R + 0.06),
  ];
  for (let i = 0; i <= 18; i++) {
    const a = 0.07 + (i / 18) * (0.42 - 0.07); // polar angle covered by the cap
    const rr = R + 0.016 - 0.006 * (i / 18); // thins towards its edge
    capProfile.push(new THREE.Vector2(Math.sin(a) * rr, Math.cos(a) * rr));
  }
  capProfile.push(new THREE.Vector2(Math.sin(0.42) * (R + 0.002), Math.cos(0.42) * (R + 0.002)));
  const cap = new THREE.Mesh(new THREE.LatheGeometry(capProfile, 48), gold);
  cap.material = gold;
  const capSide = new THREE.MeshPhysicalMaterial().copy(gold);
  capSide.side = THREE.DoubleSide;
  cap.material = capSide;
  const bail = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.016, 16, 48), gold);
  bail.position.y = CAP_Y;
  const capGroup = new THREE.Group();
  capGroup.add(cap, bail);
  jewel.add(capGroup);

  // Four prongs down the pearl's shoulders, grown with drawRange.
  const prongs: THREE.Mesh[] = [];
  for (let k = 0; k < 4; k++) {
    const phi = Math.PI / 4 + (k * Math.PI) / 2;
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= 12; i++) {
      const th = 0.38 + (i / 12) * 0.3;
      const rr = R + 0.01;
      pts.push(
        new THREE.Vector3(
          Math.sin(th) * Math.cos(phi) * rr,
          Math.cos(th) * rr,
          Math.sin(th) * Math.sin(phi) * rr,
        ),
      );
    }
    const geo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, 0.017, 10, false);
    const m = new THREE.Mesh(geo, gold);
    const tip = new THREE.Mesh(new THREE.SphereGeometry(0.019, 12, 10), gold);
    tip.position.copy(pts[pts.length - 1]);
    tip.name = 'tip';
    m.add(tip);
    prongs.push(m);
    jewel.add(m);
  }

  // Chain: alternating links along both strands, ordered from the bail outwards.
  const strands = [strand(-1), strand(1)];
  const linkGeo = new THREE.TorusGeometry(0.032, 0.0085, 8, 24);
  linkGeo.scale(1.45, 1, 1);
  const spacing = 0.062;
  const links: Array<{ pos: THREE.Vector3; quat: THREE.Quaternion }> = [];
  {
    const per = strands.map((c) => Math.floor(c.getLength() / spacing));
    const n = Math.min(per[0], per[1]);
    for (let i = 0; i < n; i++)
      for (let sd = 0; sd < 2; sd++) {
        const u = (i * spacing) / strands[sd].getLength();
        const pos = strands[sd].getPointAt(u);
        const tan = strands[sd].getTangentAt(u);
        const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(1, 0, 0), tan);
        if (i % 2)
          q.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 2));
        links.push({ pos, quat: q });
      }
  }
  const chain = new THREE.InstancedMesh(linkGeo, gold, links.length);
  chain.count = 0;
  chain.frustumCulled = false;
  jewel.add(chain);
  const m4 = new THREE.Matrix4(),
    sc = new THREE.Vector3();

  // Bands of light: they wind round the pearl as nacre is laid down, then draw out along the chain's path.
  const ribbonMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: { uReveal: { value: 0 }, uMorph: { value: 0 }, uFade: { value: 1 }, uTime: { value: 0 } },
    vertexShader: /* glsl */ `
      attribute vec3 aTarget; uniform float uMorph; varying float vU;
      void main(){
        vU = uv.x;
        float m = clamp(uMorph * 1.7 - (1.0 - uv.x) * 0.7, 0.0, 1.0);
        m = m * m * (3.0 - 2.0 * m);
        vec3 p = mix(position, aTarget, m);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform float uReveal, uFade, uTime; varying float vU;
      void main(){
        float shown = smoothstep(vU, vU + 0.08, uReveal);
        float glint = 0.35 + 0.65 * pow(0.5 + 0.5 * sin(vU * 26.0 - uTime * 1.6), 6.0);
        float ends = smoothstep(0.0, 0.06, vU) * smoothstep(1.0, 0.9, vU);
        gl_FragColor = vec4(vec3(1.0, 0.92, 0.78) * glint * 1.6, shown * ends * uFade * 0.75);
      }`,
  });
  const ribbons: THREE.Mesh[] = [];
  const RIB = 6;
  for (let i = 0; i < RIB; i++) {
    const rad = R * (1.14 + i * 0.05);
    const turns = 1.4 + i * 0.25;
    const tilt = new THREE.Euler(0.4 + i * 0.5, i * 1.3, 0.2 * i);
    const pts: THREE.Vector3[] = [];
    for (let k = 0; k <= 60; k++) {
      const t = k / 60;
      const th = 0.25 + t * (Math.PI - 0.5);
      const ph = t * turns * Math.PI * 2 + i;
      pts.push(
        new THREE.Vector3(Math.sin(th) * Math.cos(ph), Math.cos(th), Math.sin(th) * Math.sin(ph))
          .multiplyScalar(rad)
          .applyEuler(tilt),
      );
    }
    // The target is the strand, reversed so each band's far end reaches out along the chain.
    const st = strands[i % 2];
    const off = new THREE.Vector3((i - RIB / 2) * 0.004, ((i % 3) - 1) * 0.004, 0);
    const tgt: THREE.Vector3[] = [];
    for (let k = 0; k <= 60; k++) tgt.push(st.getPointAt(Math.min(1, (k / 60) * 0.92)).add(off));
    const segs = 220;
    const geo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), segs, 0.006, 6, false);
    const tg = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(tgt), segs, 0.006, 6, false);
    geo.setAttribute('aTarget', tg.getAttribute('position'));
    const m = new THREE.Mesh(geo, ribbonMat);
    m.frustumCulled = false;
    ribbons.push(m);
    jewel.add(m);
    tg.dispose();
  }

  const snow = marineSnow(high ? 260 : 140, new THREE.Vector3(4, 3, 4), '#9fb7c6');
  scene.add(snow);

  // Camera beats: [progress, position, look-at, fov].
  type Beat = [number, [number, number, number], [number, number, number], number];
  const beats: Beat[] = [
    [0.0, [0, 0.05, 4.4], [0, 0, 0], 30],
    [0.16, [0.15, 0.1, 3.6], [0, 0, 0], 30],
    // Close, but not macro: the pearl is a photograph, so the camera stops where it still reads sharp.
    [0.32, [0.3, 0.18, 2.3], [0.06, 0.05, 0], 28],
    [0.44, [-0.25, 0.26, 2.5], [0, 0.05, 0], 30],
    [0.56, [0.1, 0.25, 2.6], [0, 0.15, 0], 32],
    [0.72, [0.0, 0.6, 5.0], [0, 0.45, 0], 32],
    [0.86, [0.0, 0.42, 4.7], [0, 0.22, 0], 32],
    [1.0, [0.0, 0.4, 4.5], [0, 0.2, 0], 32],
  ];
  const tmpA = new THREE.Vector3(),
    tmpB = new THREE.Vector3(),
    look = new THREE.Vector3();
  function cameraAt(p: number) {
    let s = 0;
    while (s < beats.length - 2 && p > beats[s + 1][0]) s++;
    const a = beats[s],
      b = beats[s + 1];
    const f = easeInOut(clamp01((p - a[0]) / (b[0] - a[0])));
    camera.position.copy(tmpA.set(...a[1]).lerp(tmpB.set(...b[1]), f));
    look.copy(tmpA.set(...a[2]).lerp(tmpB.set(...b[2]), f));
    camera.fov = mix(a[3], b[3], f);
  }

  let width = 1,
    height = 1;
  const gov = frameGovernor(0.6, 1, () => size());
  function size() {
    renderer.setPixelRatio(maxPR * gov.scale);
    renderer.setSize(width, height, false);
    (snow.material as THREE.ShaderMaterial).uniforms.uPR.value = maxPR * gov.scale;
  }
  function resize() {
    const r = canvas.getBoundingClientRect();
    width = Math.max(1, r.width);
    height = Math.max(1, r.height);
    camera.aspect = width / height;
    bgMat.uniforms.uAspect.value = camera.aspect;
    size();
  }

  let target = opts.still ?? 0,
    shown = target,
    time = 0,
    raf = 0,
    running = false;
  const clock = new THREE.Clock();

  function frame(dt: number) {
    time += dt;
    shown += (target - shown) * (1 - Math.exp(-dt * 3.2));
    if (Math.abs(target - shown) < 1e-5) shown = target;
    const p = shown;

    cameraAt(p);
    // Portrait screens: step back so the necklace still fits.
    if (camera.aspect < 1) camera.position.multiplyScalar(1 + (1 - camera.aspect) * 0.55);
    camera.position.x += Math.sin(time * 0.27) * 0.01;
    camera.position.y += Math.sin(time * 0.19) * 0.008;
    camera.lookAt(look);
    // Wide screens: while the words sit on the left, the pearl moves to the right of the frame.
    const shift = camera.aspect > 1.1 ? sstep(0.12, 0.22, p) * (1 - sstep(0.74, 0.84, p)) : 0;
    if (shift > 0.001) camera.setViewOffset(width, height, -width * 0.2 * shift, 0, width, height);
    else camera.clearViewOffset();
    camera.updateProjectionMatrix();

    const form = sstep(0.58, 0.84, p);
    const studio = sstep(0.76, 0.92, p);
    // Under water: before the gold forms the pearl drifts; once it hangs from its chain it sways like a weight held in
    // a slow current, pivoting about a point high up the chain (two slow, unrelated swells so it never repeats exactly).
    const hang = sstep(0.72, 0.9, p);
    const theta = hang * (Math.sin(time * 0.52) * 0.04 + Math.sin(time * 0.21 + 1.3) * 0.022);
    const L = 2.2;
    jewel.rotation.z = theta;
    jewel.position.x = L * Math.sin(theta);
    jewel.position.y = Math.sin(time * 0.6) * 0.035 * (1 - form) + L * (1 - Math.cos(theta)) + hang * Math.sin(time * 0.37) * 0.008;
    pearl.rotation.y = time * 0.06 + p * 2.5;
    jewel.rotation.y = studio * Math.sin(time * 0.22) * 0.45 + (1 - studio) * Math.sin(time * 0.1) * 0.08;
    // Light travelling across the surface.
    scene.environmentRotation.y = p * 5.5 + time * 0.03;
    pearlMat.normalScale.setScalar(0.012 + 0.02 * sstep(0.2, 0.32, p) * (1 - sstep(0.44, 0.56, p)));

    ribbonMat.uniforms.uReveal.value = sstep(0.38, 0.54, p) * 1.1;
    ribbonMat.uniforms.uMorph.value = sstep(0.54, 0.66, p);
    ribbonMat.uniforms.uFade.value = 1 - sstep(0.68, 0.78, p);
    ribbonMat.uniforms.uTime.value = time;
    ribbons.forEach((r) => (r.visible = p > 0.36 && p < 0.78));

    // Gold forms: the cap and bail, the prongs, then the chain link by link.
    const capT = easeInOut(sstep(0.6, 0.7, p));
    capGroup.scale.setScalar(Math.max(0.0001, capT));
    capGroup.visible = capT > 0.001;
    const prongT = sstep(0.66, 0.74, p);
    prongs.forEach((m) => {
      const total = m.geometry.index?.count ?? 0;
      m.geometry.setDrawRange(0, Math.floor((total * prongT) / 6) * 6);
      m.visible = prongT > 0;
      const tip = m.getObjectByName('tip');
      if (tip) tip.visible = prongT > 0.98;
    });
    const chainT = sstep(0.68, 0.86, p) * links.length;
    const shownLinks = Math.min(links.length, Math.ceil(chainT));
    for (let i = Math.max(0, chain.count - 4); i < shownLinks; i++) {
      const grow = clamp01(chainT - i);
      sc.setScalar(Math.max(0.0001, grow));
      m4.compose(links[i].pos, links[i].quat, sc);
      chain.setMatrixAt(i, m4);
    }
    chain.count = shownLinks;
    chain.instanceMatrix.needsUpdate = true;

    bgMat.uniforms.uStudio.value = studio;
    bgMat.uniforms.uTime.value = time;
    keyL.intensity = 30 + studio * 20;
    keyL.target.position.set(0, 0.4 * form, 0);
    renderer.toneMappingExposure = 1.0 + studio * 0.1;
    const sm = snow.material as THREE.ShaderMaterial;
    // Marine snow thins out as the pendant forms but stays faintly in the water around it.
    sm.uniforms.uOpacity.value = 1 - 0.65 * sstep(0.7, 0.88, p);
    sm.uniforms.uTime.value = time;
    sm.uniforms.uCam.value.copy(camera.position);
    sm.uniforms.uFocus.value = camera.position.distanceTo(look);
    snow.visible = true;

    renderer.render(scene, camera);
    opts.onFrame?.(p);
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
    time = 4;
    // Settle the chain fully for a still.
    for (let i = 0; i < 4; i++) frame(1 / 60);
    chain.count = 0;
    frame(1 / 60);
    for (let i = 0; i < links.length; i++) {
      const grow = clamp01(sstep(0.68, 0.86, opts.still) * links.length - i);
      sc.setScalar(Math.max(0.0001, grow));
      m4.compose(links[i].pos, links[i].quat, sc);
      chain.setMatrixAt(i, m4);
    }
    chain.instanceMatrix.needsUpdate = true;
    renderer.render(scene, camera);
  }

  return {
    setProgress(p: number) {
      target = clamp01(p);
    },
    jump(p: number) {
      target = shown = clamp01(p);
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
      scene.traverse((o) => (o as THREE.Mesh).geometry?.dispose());
      [pearlMat, gold, capSide, ribbonMat, bgMat, snow.material as THREE.Material].forEach((m) =>
        m.dispose(),
      );
      [tex.normal, tex.thickness].forEach((t) => t.dispose());
      scene.environment?.dispose();
      renderer.dispose();
    },
  };
}

export type PearlScene = ReturnType<typeof createPearlScene>;
