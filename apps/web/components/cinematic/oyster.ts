// A pearl oyster built from its growth: each valve is a surface swept out from the hinge (umbo), so the growth
// lines run as concentric scaled copies of the margin and the ribs run out from the hinge, as in a real shell.
// The outside carries lamellae (stacked growth plates), radial folds and wear; the inside is smooth nacre with a
// darker margin and the adductor muscle scar. All geometry is made here; nothing is downloaded.
import * as THREE from 'three';
import { fbm3, noise3, rng } from './procedural';

export interface OysterOptions {
  seed: number;
  length: number;
  width: number;
  lowerDepth: number;
  upperDepth: number;
  segR: number;
  segS: number;
}

export interface OysterMaterials {
  outer: THREE.Material;
  inner: THREE.Material;
}

export interface Oyster {
  group: THREE.Group;
  /** Pivot at the hinge: rotate `.rotation.x` negative to open. */
  lid: THREE.Group;
  /** Where a pearl rests on the lower valve (oyster space). */
  pearlRest: THREE.Vector3;
  dispose: () => void;
}

const sstep = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

function outline(o: OysterOptions) {
  const { length: L, width: W, seed } = o;
  const cz = L * 0.44;
  return (t: number) => {
    let x = (W / 2) * Math.sin(t);
    const z = cz - (L / 2) * Math.cos(t);
    // Pear-shaped: narrow at the hinge, full at the far margin.
    x *= 0.72 + 0.28 * sstep(-0.06 * L, 0.5 * L, z);
    // Irregular growth, stronger away from the hinge.
    const far = sstep(0.1 * L, 0.6 * L, z);
    const k =
      1 +
      far *
        (0.13 * (noise3(Math.cos(t) * 1.4 + 3, Math.sin(t) * 1.4, 0.3, seed) - 0.5) +
          0.06 * (noise3(Math.cos(t) * 4 + 9, Math.sin(t) * 4, 1.7, seed + 3) - 0.5));
    return new THREE.Vector2(x * k, cz + (z - cz) * k);
  };
}

function valve(o: OysterOptions, upper: boolean, mats: OysterMaterials) {
  const { segR: NR, segS: NS, length: L, seed } = o;
  const D = upper ? o.upperDepth : o.lowerDepth;
  const sign = upper ? 1 : -1;
  const out = outline(o);
  // Pearl oysters grow from a straight hinge line, not a point: each margin point grows out from its own place on
  // that line, which gives the broad, rounded shell with "ears" at the hinge.
  const hh = o.width * 0.3;
  const ring: THREE.Vector2[] = [];
  const hinge: THREE.Vector2[] = [];
  let maxLen = 0;
  for (let j = 0; j < NS; j++) {
    const p = out((j / NS) * Math.PI * 2);
    const h = new THREE.Vector2(Math.max(-hh, Math.min(hh, p.x * 0.85)), 0);
    ring.push(p);
    hinge.push(h);
    maxLen = Math.max(maxLen, p.distanceTo(h));
  }
  // The two valves share this wavy margin, so they close onto each other.
  const rimY = (t: number) =>
    L *
    (0.016 * Math.sin(5 * t + seed) +
      0.008 * Math.sin(11 * t + seed * 2.3) +
      0.02 * (noise3(Math.cos(t) * 3, Math.sin(t) * 3, 5, seed + 1) - 0.5));

  const count = (NR + 1) * NS;
  const base = new Float32Array(count * 3);
  const rr = new Float32Array(count);
  for (let i = 0; i <= NR; i++) {
    const r = i / NR;
    for (let j = 0; j < NS; j++) {
      const t = (j / NS) * Math.PI * 2;
      const o2 = ring[j],
        h2 = hinge[j];
      const depth = D * Math.pow(o2.distanceTo(h2) / maxLen, 0.7);
      const profile = Math.pow(Math.sin(Math.PI * Math.min(r, 1)), 0.8) * (1 - 0.25 * r);
      const k = i * NS + j;
      base[k * 3] = h2.x + (o2.x - h2.x) * r;
      base[k * 3 + 1] = sign * depth * profile + rimY(t) * sstep(0.45, 1, r);
      base[k * 3 + 2] = h2.y + (o2.y - h2.y) * r;
      rr[k] = r;
    }
  }
  const index: number[] = [];
  for (let i = 0; i < NR; i++)
    for (let j = 0; j < NS; j++) {
      const a = i * NS + j,
        b = i * NS + ((j + 1) % NS),
        c = (i + 1) * NS + j,
        d = (i + 1) * NS + ((j + 1) % NS);
      index.push(a, c, b, b, c, d);
    }

  // Base normals, flipped if needed so they point away from the cup's inside (outward).
  const baseGeo = new THREE.BufferGeometry();
  baseGeo.setAttribute('position', new THREE.BufferAttribute(base, 3));
  baseGeo.setIndex(index);
  baseGeo.computeVertexNormals();
  const bn = baseGeo.getAttribute('normal') as THREE.BufferAttribute;
  const mid = Math.floor(NR / 2) * NS + Math.floor(NS / 2);
  const flip = Math.sign(bn.getY(mid)) !== sign;
  const nrm = (k: number) => {
    const v = new THREE.Vector3(bn.getX(k), bn.getY(k), bn.getZ(k));
    return flip ? v.negate() : v;
  };
  const tri = index.slice();
  if (flip) for (let q = 0; q < tri.length; q += 3) [tri[q + 1], tri[q + 2]] = [tri[q + 2], tri[q + 1]];
  // `tri` now winds outward-facing for the outer surface.

  // Outer surface: growth plates, ribs, wear.
  const N = upper ? 12 : 10;
  const outerPos = new Float32Array(count * 3);
  const outerCol = new Float32Array(count * 3);
  const uv = new Float32Array(count * 2);
  const rand = rng(seed * 31 + (upper ? 7 : 3));
  const tint = 0.9 + rand() * 0.2;
  const colA = new THREE.Color('#4a3f35'),
    colB = new THREE.Color('#7a6a58'),
    colC = new THREE.Color('#3f4a3c'),
    colD = new THREE.Color('#a8957a');
  const c = new THREE.Color();
  for (let i = 0; i <= NR; i++)
    for (let j = 0; j < NS; j++) {
      const k = i * NS + j;
      const r = rr[k];
      const t = (j / NS) * Math.PI * 2;
      const x = base[k * 3],
        y = base[k * 3 + 1],
        z = base[k * 3 + 2];
      const n = nrm(k);
      const wob = fbm3(Math.cos(t) * 2 + seed, Math.sin(t) * 2, r * 3, seed + 11, 3);
      const g = r * N + 2.6 * wob + 1.2 * noise3(t * 2.5, r * 4, 9, seed + 17);
      const layer = Math.floor(g);
      const f = g - layer;
      const plate =
        L *
        0.011 *
        (0.35 + r) *
        Math.pow(f, 2.2) *
        sstep(0.06, 0.3, r) *
        (0.5 + noise3(layer, t * 3, 1, seed + 4));
      const rib = L * (upper ? 0.005 : 0.009) * Math.sin(t * 17 + 3 * wob) * sstep(0.25, 1, r);
      const lump =
        L * 0.035 * (fbm3((x * 3) / L, (y * 3) / L, (z * 3) / L, seed + 6, 3) - 0.5) * sstep(0.05, 0.4, r);
      const rough = L * 0.012 * (fbm3((x * 9) / L, (y * 9) / L, (z * 9) / L, seed + 5, 3) - 0.5) + lump;
      const frill = L * 0.02 * sstep(0.9, 1, r) * (noise3(t * 9, seed, 0.5, seed + 9) - 0.3);
      const h = plate + rib + rough + frill;
      outerPos[k * 3] = x + n.x * h;
      outerPos[k * 3 + 1] = y + n.y * h;
      outerPos[k * 3 + 2] = z + n.z * h;
      uv[k * 2] = x / L;
      uv[k * 2 + 1] = z / L;
      // Colour: alternating growth layers, pale radial rays, algae near the hinge, a little noise.
      const lay = noise3(layer * 1.7, seed, 0.2, seed + 21);
      c.copy(colA).lerp(colB, lay * 0.8 + 0.1 * f);
      const ray = Math.pow(0.5 + 0.5 * Math.sin(t * 9 + wob * 2), 6) * sstep(0.2, 0.9, r);
      c.lerp(colD, ray * 0.45);
      c.lerp(colC, (1 - sstep(0.0, 0.45, r)) * 0.5 * noise3((x * 6) / L, (z * 6) / L, 3, seed + 2));
      c.multiplyScalar(tint * (0.82 + 0.3 * fbm3((x * 14) / L, (z * 14) / L, 1, seed + 8, 2)));
      outerCol[k * 3] = c.r;
      outerCol[k * 3 + 1] = c.g;
      outerCol[k * 3 + 2] = c.b;
    }

  // Inner surface: smooth nacre, inset by the shell's thickness.
  const innerPos = new Float32Array(count * 3);
  const innerCol = new Float32Array(count * 3);
  const nacre = new THREE.Color('#a9a8a6'),
    margin = new THREE.Color('#2a2420'),
    scar = new THREE.Color('#a59aa6');
  const scarC = new THREE.Vector2(L * 0.06, L * 0.5);
  for (let k = 0; k < count; k++) {
    const r = rr[k];
    const n = nrm(k);
    const thick = L * (0.03 * (1 - Math.pow(r, 4)) + 0.011);
    const x = base[k * 3],
      y = base[k * 3 + 1],
      z = base[k * 3 + 2];
    const und = L * 0.004 * (fbm3((x * 4) / L, (y * 4) / L, (z * 4) / L, seed + 40, 2) - 0.5);
    innerPos[k * 3] = x - n.x * (thick + und);
    innerPos[k * 3 + 1] = y - n.y * (thick + und);
    innerPos[k * 3 + 2] = z - n.z * (thick + und);
    c.copy(nacre);
    const sc = 1 - sstep(0.08 * L, 0.14 * L, Math.hypot((x - scarC.x) * 1.2, z - scarC.y));
    c.lerp(scar, sc * 0.55);
    const m = sstep(0.74, 0.9, r + 0.06 * (noise3((k % NS) * 0.15, 0, 0, seed) - 0.5));
    c.lerp(margin, m);
    c.lerp(new THREE.Color('#b8a27a'), sstep(0.62, 0.76, r) * (1 - m) * 0.55); // gold-lip band before the dark margin
    innerCol[k * 3] = c.r;
    innerCol[k * 3 + 1] = c.g;
    innerCol[k * 3 + 2] = c.b;
  }

  const outerGeo = new THREE.BufferGeometry();
  outerGeo.setAttribute('position', new THREE.BufferAttribute(outerPos, 3));
  outerGeo.setAttribute('color', new THREE.BufferAttribute(outerCol, 3));
  outerGeo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  outerGeo.setIndex(tri);
  outerGeo.computeVertexNormals();

  const innerTri = tri.slice();
  for (let q = 0; q < innerTri.length; q += 3)
    [innerTri[q + 1], innerTri[q + 2]] = [innerTri[q + 2], innerTri[q + 1]];
  const innerGeo = new THREE.BufferGeometry();
  innerGeo.setAttribute('position', new THREE.BufferAttribute(innerPos, 3));
  innerGeo.setAttribute('color', new THREE.BufferAttribute(innerCol, 3));
  innerGeo.setAttribute('uv', new THREE.BufferAttribute(uv.slice(), 2));
  innerGeo.setIndex(innerTri);
  innerGeo.computeVertexNormals();

  // The lip: a strip joining the outer margin to the inner margin.
  const rimPos = new Float32Array(NS * 2 * 3);
  const rimCol = new Float32Array(NS * 2 * 3);
  const edge = NR * NS;
  for (let j = 0; j < NS; j++) {
    for (let a = 0; a < 3; a++) {
      rimPos[j * 3 + a] = outerPos[(edge + j) * 3 + a];
      rimPos[(NS + j) * 3 + a] = innerPos[(edge + j) * 3 + a];
      rimCol[j * 3 + a] = outerCol[(edge + j) * 3 + a] * 0.8;
      rimCol[(NS + j) * 3 + a] = margin.toArray()[a] * 0.9;
    }
  }
  const rimIdx: number[] = [];
  for (let j = 0; j < NS; j++) {
    const a = j,
      b = (j + 1) % NS,
      cc = NS + j,
      d = NS + ((j + 1) % NS);
    rimIdx.push(a, b, cc, b, d, cc);
  }
  const rimGeo = new THREE.BufferGeometry();
  rimGeo.setAttribute('position', new THREE.BufferAttribute(rimPos, 3));
  rimGeo.setAttribute('color', new THREE.BufferAttribute(rimCol, 3));
  rimGeo.setIndex(rimIdx);
  rimGeo.computeVertexNormals();
  baseGeo.dispose();

  const g = new THREE.Group();
  const add = (geo: THREE.BufferGeometry, mat: THREE.Material) => {
    const m = new THREE.Mesh(geo, mat);
    m.castShadow = true;
    m.receiveShadow = true;
    g.add(m);
    return m;
  };
  add(outerGeo, mats.outer);
  add(innerGeo, mats.inner);
  add(rimGeo, mats.outer); // the outer material is double-sided, so the lip's winding does not matter

  // Resting point for a pearl: on the nacre, a little past the middle of the valve.
  const restIdx = Math.round(NR * 0.5) * NS + Math.round(NS / 2);
  const rest = new THREE.Vector3(innerPos[restIdx * 3], innerPos[restIdx * 3 + 1], innerPos[restIdx * 3 + 2]);
  return { group: g, rest, geos: [outerGeo, innerGeo, rimGeo] };
}

export function buildOyster(o: OysterOptions, mats: OysterMaterials): Oyster {
  const group = new THREE.Group();
  const lower = valve(o, false, mats);
  const upper = valve({ ...o, seed: o.seed }, true, mats);
  const lid = new THREE.Group();
  lid.add(upper.group);
  group.add(lower.group, lid);
  // The ligament at the hinge.
  const lig = new THREE.Mesh(
    new THREE.SphereGeometry(o.length * 0.05, 16, 12),
    new THREE.MeshStandardMaterial({ color: '#2e2620', roughness: 0.7 }),
  );
  lig.scale.set(4.5, 0.55, 0.7);
  lig.position.set(0, 0, o.length * 0.01);
  lig.castShadow = true;
  group.add(lig);
  return {
    group,
    lid,
    pearlRest: lower.rest,
    dispose: () => {
      [...lower.geos, ...upper.geos].forEach((g) => g.dispose());
      lig.geometry.dispose();
      (lig.material as THREE.Material).dispose();
    },
  };
}
