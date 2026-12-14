// The outline of an open oyster half-shell in a 200×170 box, for the category tiles: an irregular, slightly
// teardrop-shaped shell (narrow at the hinge on the left), a frilled outer lip, and the smooth nacre bowl inside it.
// Built once; every tile shares it.

const CX = 100;
const CY = 86;
const TILT = (-10 * Math.PI) / 180;

function ring(scale: number, wobble: number, dx = 0, dy = 0, n = 96) {
  const pts: Array<[number, number]> = [];
  for (let i = 0; i < n; i++) {
    const t = (i / n) * Math.PI * 2;
    // Teardrop: the hinge end (left) is narrower and a little pointed.
    const left = Math.max(0, -Math.cos(t));
    const rx = 92 * (1 - 0.2 * left * left);
    const ry = 72 * (1 - 0.16 * left * left);
    const w =
      1 +
      wobble * (0.055 * Math.sin(4 * t + 0.7) + 0.03 * Math.sin(7 * t + 2.1) + 0.014 * Math.sin(13 * t + 0.4));
    const x = Math.cos(t) * rx * w * scale;
    const y = Math.sin(t) * ry * w * scale;
    pts.push([CX + dx + x * Math.cos(TILT) - y * Math.sin(TILT), CY + dy + x * Math.sin(TILT) + y * Math.cos(TILT)]);
  }
  return pts;
}

/** A closed, smooth path through the points (Catmull-Rom as cubic Béziers). */
function smooth(pts: Array<[number, number]>) {
  const f = (v: number) => v.toFixed(1);
  const n = pts.length;
  let d = `M${f(pts[0][0])} ${f(pts[0][1])}`;
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % n];
    const p3 = pts[(i + 2) % n];
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
    const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += ` C${f(c1[0])} ${f(c1[1])} ${f(c2[0])} ${f(c2[1])} ${f(p2[0])} ${f(p2[1])}`;
  }
  return `${d} Z`;
}

export const OYSTER = {
  w: 200,
  h: 170,
  /** The whole shell, frilled lip included. */
  outer: smooth(ring(1, 1)),
  /** Growth lines on the lip. */
  lines: [0.93, 0.87].map((k) => smooth(ring(k, 1.1, (1 - k) * 30, (1 - k) * 12))),
  /** The nacre bowl, where the picture sits. */
  inner: smooth(ring(0.8, 0.45, 6, 3)),
};
