// Seeded noise and small procedural textures (made at load, so nothing heavy is downloaded).
import * as THREE from 'three';

export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hash(ix: number, iy: number, iz: number, seed: number) {
  let h = (ix * 374761393 + iy * 668265263 + iz * 2147483647 + seed * 144269504) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
const fade = (t: number) => t * t * (3 - 2 * t);

/** Value noise in 3D, ~[0,1]. `period` (>0) makes x and y wrap, for tileable textures. */
export function noise3(x: number, y: number, z: number, seed = 1, period = 0) {
  const xi = Math.floor(x),
    yi = Math.floor(y),
    zi = Math.floor(z);
  const xf = x - xi,
    yf = y - yi,
    zf = z - zi;
  const u = fade(xf),
    v = fade(yf),
    w = fade(zf);
  const wx = (i: number) => (period ? ((i % period) + period) % period : i);
  const h = (a: number, b: number, c: number) => hash(wx(xi + a), wx(yi + b), zi + c, seed);
  const l = (a: number, b: number, t: number) => a + (b - a) * t;
  return l(
    l(l(h(0, 0, 0), h(1, 0, 0), u), l(h(0, 1, 0), h(1, 1, 0), u), v),
    l(l(h(0, 0, 1), h(1, 0, 1), u), l(h(0, 1, 1), h(1, 1, 1), u), v),
    w,
  );
}

export function fbm3(x: number, y: number, z: number, seed = 1, octaves = 4, period = 0) {
  let a = 0.5,
    s = 0,
    f = 1,
    norm = 0;
  for (let i = 0; i < octaves; i++) {
    s += a * noise3(x * f, y * f, z * f, seed + i * 13, period ? period * f : 0);
    norm += a;
    a *= 0.5;
    f *= 2;
  }
  return s / norm;
}

/** A tileable height field turned into a tangent-space normal map. */
export function normalMapFromHeight(
  size: number,
  height: (u: number, v: number) => number,
  strength: number,
) {
  const h = new Float32Array(size * size);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) h[y * size + x] = height(x / size, y / size);
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const l = h[y * size + ((x - 1 + size) % size)],
        r = h[y * size + ((x + 1) % size)];
      const d = h[((y - 1 + size) % size) * size + x],
        u = h[((y + 1) % size) * size + x];
      let nx = (l - r) * strength,
        ny = (d - u) * strength,
        nz = 1;
      const len = Math.hypot(nx, ny, nz);
      nx /= len;
      ny /= len;
      nz /= len;
      const i = (y * size + x) * 4;
      data[i] = (nx * 0.5 + 0.5) * 255;
      data[i + 1] = (ny * 0.5 + 0.5) * 255;
      data[i + 2] = (nz * 0.5 + 0.5) * 255;
      data[i + 3] = 255;
    }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

/** A tileable greyscale texture (for iridescence thickness, roughness …). */
export function greyTexture(size: number, value: (u: number, v: number) => number) {
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const g = Math.max(0, Math.min(1, value(x / size, y / size))) * 255;
      const i = (y * size + x) * 4;
      data[i] = data[i + 1] = data[i + 2] = g;
      data[i + 3] = 255;
    }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Nacre, seen close: fine growth lines that flow like contour lines, laid over a soft undulation. Used as the
 * pearl's normal map and (as thickness) to drive where the iridescent colour sits.
 */
export function nacreTextures(size: number, seed = 7) {
  const P = 6; // noise period (tileable)
  const field = (u: number, v: number) => fbm3(u * P, v * P, 0.5, seed, 4, P);
  const contour = (u: number, v: number) => {
    const f = field(u, v) * 34;
    const band = Math.abs((f % 1) - 0.5) * 2; // 0 at a ridge, 1 between
    return 1 - Math.pow(band, 0.6);
  };
  const fine = (u: number, v: number) => noise3(u * 96, v * 96, 2.0, seed + 5, 96);
  const normal = normalMapFromHeight(
    size,
    (u, v) => contour(u, v) * 0.55 + fine(u, v) * 0.25 + field(u, v) * 2.0,
    size / 256,
  );
  const thickness = greyTexture(size, (u, v) => 0.25 + 0.75 * (field(u, v) * 0.7 + contour(u, v) * 0.3));
  return { normal, thickness };
}
