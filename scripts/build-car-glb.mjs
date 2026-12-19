// Builds the Meridian GT, a compact angular sports coupe, as a core-PBR GLB.
// Coordinate system: glTF (Y up, front faces +Z, origin at the ground under the car).
// Run with: npm run build:car
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const OUT = resolve(__dirname, '../public/models/meridian-gt.glb');

const srgbToLinear = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const hex = (h, a = 1) => {
  const n = parseInt(h.replace('#', ''), 16);
  return [srgbToLinear(((n >> 16) & 255) / 255), srgbToLinear(((n >> 8) & 255) / 255), srgbToLinear((n & 255) / 255), a];
};

const MATERIALS = {
  paint: { base: '#ff5b1f', metallic: 0.42, roughness: 0.28 },
  paintShade: { base: '#d63d0d', metallic: 0.38, roughness: 0.34 },
  cream: { base: '#f5ead8', metallic: 0.08, roughness: 0.42 },
  black: { base: '#111317', metallic: 0.35, roughness: 0.3 },
  glass: { base: '#0a121b', metallic: 0.72, roughness: 0.06 },
  tire: { base: '#0b0c0e', metallic: 0.0, roughness: 0.92 },
  rim: { base: '#c7ccd3', metallic: 0.92, roughness: 0.22 },
  brake: { base: '#17181c', metallic: 0.3, roughness: 0.55 },
  metal: { base: '#555961', metallic: 0.9, roughness: 0.28 },
  tail: { base: '#ff1e0a', emissive: '#ff1a08', emissiveIntensity: 1, roughness: 0.25 },
  head: { base: '#f5f7fa', emissive: '#fff4df', roughness: 0.2 },
  amber: { base: '#ff9c2b', emissive: '#ff7a00', roughness: 0.3 },
  shadow: { base: '#000000', alpha: 0.46, roughness: 1, doubleSided: true },
};

const v = {
  add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]],
  sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  norm: (a) => {
    const l = Math.hypot(a[0], a[1], a[2]) || 1;
    return [a[0] / l, a[1] / l, a[2] / l];
  },
};

class Mesh {
  constructor() {
    this.positions = [];
    this.normals = [];
    this.indices = [];
  }

  tri(a, b, c, hint = null) {
    let n = v.norm(v.cross(v.sub(b, a), v.sub(c, a)));
    if (hint && v.dot(n, hint) < 0) {
      [b, c] = [c, b];
      n = [-n[0], -n[1], -n[2]];
    }
    const base = this.positions.length / 3;
    this.positions.push(...a, ...b, ...c);
    this.normals.push(...n, ...n, ...n);
    this.indices.push(base, base + 1, base + 2);
  }

  quad(a, b, c, d, hint = null) {
    this.tri(a, b, c, hint);
    this.tri(a, c, d, hint);
  }

  box(min, max) {
    const [x0, y0, z0] = min;
    const [x1, y1, z1] = max;
    const p = [
      [x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0],
      [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1],
    ];
    this.quad(p[4], p[5], p[6], p[7], [0, 0, 1]); // +Z
    this.quad(p[1], p[0], p[3], p[2], [0, 0, -1]); // -Z
    this.quad(p[5], p[1], p[2], p[6], [1, 0, 0]); // +X
    this.quad(p[0], p[4], p[7], p[3], [-1, 0, 0]); // -X
    this.quad(p[7], p[6], p[2], p[3], [0, 1, 0]); // +Y
    this.quad(p[0], p[1], p[5], p[4], [0, -1, 0]); // -Y
  }
}

const meshes = Object.fromEntries(Object.keys(MATERIALS).map((name) => [name, new Mesh()]));
const M = (name) => meshes[name];

// ---------------------------------------------------------------------------
// Body shell: stacked angular cross-sections from nose to tail.
// z, wBot, yBot, wLow, yLow, wMid, yMid, wShoulder, yShoulder, wTop, yTop
// ---------------------------------------------------------------------------
const SECTIONS = [
  [2.26, 0.58, 0.27, 0.76, 0.31, 0.82, 0.4, 0.76, 0.47, 0.54, 0.52],
  [2.12, 0.8, 0.2, 0.92, 0.26, 0.96, 0.41, 0.88, 0.57, 0.66, 0.6],
  [1.55, 0.84, 0.19, 0.97, 0.27, 1.0, 0.48, 0.92, 0.71, 0.72, 0.73],
  [0.72, 0.84, 0.17, 0.96, 0.28, 1.0, 0.5, 0.9, 0.77, 0.7, 0.815],
  [0.0, 0.84, 0.16, 0.98, 0.28, 1.02, 0.52, 0.92, 0.83, 0.7, 0.87],
  [-0.95, 0.86, 0.16, 1.0, 0.28, 1.04, 0.55, 0.96, 0.87, 0.72, 0.91],
  [-1.55, 0.86, 0.18, 1.0, 0.3, 1.04, 0.58, 0.96, 0.89, 0.72, 0.94],
  [-2.06, 0.8, 0.24, 0.94, 0.34, 0.96, 0.58, 0.88, 0.83, 0.68, 0.855],
  [-2.2, 0.68, 0.32, 0.84, 0.4, 0.86, 0.58, 0.8, 0.77, 0.62, 0.8],
];

const ringOf = ([z, wb, yb, wl, yl, wm, ym, ws, ys, wt, yt]) => [
  [-wb, yb, z],
  [-wl, yl, z],
  [-wm, ym, z],
  [-ws, ys, z],
  [-wt, yt, z],
  [wt, yt, z],
  [ws, ys, z],
  [wm, ym, z],
  [wl, yl, z],
  [wb, yb, z],
];

const rings = SECTIONS.map(ringOf);
for (let i = 0; i < rings.length - 1; i++) {
  const a = rings[i];
  const b = rings[i + 1];
  const centerY = (SECTIONS[i][2] + SECTIONS[i][10] + SECTIONS[i + 1][2] + SECTIONS[i + 1][10]) / 4;
  for (let j = 0; j < a.length; j++) {
    const k = (j + 1) % a.length;
    const mx = (a[j][0] + b[j][0]) / 2;
    const my = (a[j][1] + b[j][1]) / 2;
    const hint = [mx, my - centerY, 0];
    M('paint').quad(a[j], a[k], b[k], b[j], hint);
  }
}
// Close nose and tail with triangle fans.
const cap = (ring, dir) => {
  const c = ring.reduce((acc, p) => v.add(acc, p), [0, 0, 0]).map((n) => n / ring.length);
  for (let j = 0; j < ring.length; j++) {
    M('paint').tri(c, ring[j], ring[(j + 1) % ring.length], [0, 0, dir]);
  }
};
cap(rings[0], 1);
cap(rings[rings.length - 1], -1);

// Interpolated centreline height of the body top (used for stripes and vents).
function topY(z) {
  const s = SECTIONS;
  if (z >= s[0][0]) return s[0][10];
  for (let i = 0; i < s.length - 1; i++) {
    if (z <= s[i][0] && z >= s[i + 1][0]) {
      const t = (z - s[i][0]) / (s[i + 1][0] - s[i][0]);
      return s[i][10] + (s[i + 1][10] - s[i][10]) * t;
    }
  }
  return s[s.length - 1][10];
}

// ---------------------------------------------------------------------------
// Greenhouse: dark glass canopy with a gloss-black roof and painted pillars.
// ---------------------------------------------------------------------------
const glass = M('glass');
const black = M('black');
const paint = M('paint');

// Four-sided beam between two centre points. Cross-section spans ±wx in X and ±wz in Z.
function beam(mesh, A, B, wx, wz) {
  const offs = [[wx, wz], [wx, -wz], [-wx, -wz], [-wx, wz]];
  const mid = [(A[0] + B[0]) / 2, (A[1] + B[1]) / 2, (A[2] + B[2]) / 2];
  const ringAt = (P) => offs.map(([dx, dz]) => [P[0] + dx, P[1], P[2] + dz]);
  const ra = ringAt(A);
  const rb = ringAt(B);
  for (let i = 0; i < 4; i++) {
    const k = (i + 1) % 4;
    const c = [(ra[i][0] + ra[k][0] + rb[i][0] + rb[k][0]) / 4, (ra[i][1] + ra[k][1] + rb[i][1] + rb[k][1]) / 4, (ra[i][2] + ra[k][2] + rb[i][2] + rb[k][2]) / 4];
    mesh.quad(ra[i], ra[k], rb[k], rb[i], [c[0] - mid[0], c[1] - mid[1], c[2] - mid[2]]);
  }
  const dir = [B[0] - A[0], B[1] - A[1], B[2] - A[2]];
  mesh.quad(ra[0], ra[1], ra[2], ra[3], [-dir[0], -dir[1], -dir[2]]);
  mesh.quad(rb[0], rb[1], rb[2], rb[3], dir);
}

const wsBaseL = [-0.74, 0.82, 0.78];
const wsBaseR = [0.74, 0.82, 0.78];
const roofFL = [-0.565, 1.115, 0.2];
const roofFR = [0.565, 1.115, 0.2];
const roofRL = [-0.555, 1.105, -0.62];
const roofRR = [0.555, 1.105, -0.62];
const rwBaseL = [-0.73, 0.875, -1.32];
const rwBaseR = [0.73, 0.875, -1.32];

// windscreen (normal points up/forward)
glass.quad(wsBaseL, wsBaseR, roofFR, roofFL, [0, 0.7, 0.7]);
// rear screen (normal points up/rearward)
glass.quad(roofRL, roofRR, rwBaseR, rwBaseL, [0, 0.7, -0.7]);
// side glass
glass.quad(wsBaseR, rwBaseR, roofRR, roofFR, [1, 0.2, 0]);
glass.quad(wsBaseL, roofFL, roofRL, rwBaseL, [-1, 0.2, 0]);
// roof panel (gloss black), slightly above glass seams
const rY = 1.123;
black.quad([-0.58, rY, 0.21], [0.58, rY, 0.21], [0.57, rY, -0.63], [-0.57, rY, -0.63], [0, 1, 0]);
// Painted pillars and roof rails frame the canopy.
for (const side of [-1, 1]) {
  // A-pillar
  beam(paint, [side * 0.75, 0.832, 0.77], [side * 0.578, 1.12, 0.2], 0.042, 0.05);
  // C-pillar
  beam(paint, [side * 0.735, 0.888, -1.3], [side * 0.562, 1.11, -0.61], 0.045, 0.055);
  // Roof rail
  beam(paint, [side * 0.585, 1.128, 0.2], [side * 0.575, 1.118, -0.62], 0.032, 0.03);
  // B-pillar divider
  beam(black, [side * 0.72, 0.835, -0.3], [side * 0.576, 1.105, -0.3], 0.022, 0.035);
}

// ---------------------------------------------------------------------------
// Twin cream racing stripes over hood, roof and rear deck.
// ---------------------------------------------------------------------------
const stripe = M('cream');
const stripeRanges = [
  [2.19, 2.12], [2.12, 1.55], [1.55, 0.72], [0.72, 0.6],
];
for (const [zA, zB] of stripeRanges) {
  for (const xc of [-0.14, 0.14]) {
    const hw = 0.055;
    stripe.quad(
      [xc - hw, topY(zA) + 0.012, zA],
      [xc + hw, topY(zA) + 0.012, zA],
      [xc + hw, topY(zB) + 0.012, zB],
      [xc - hw, topY(zB) + 0.012, zB],
      [0, 1, 0],
    );
  }
}
for (const xc of [-0.14, 0.14]) {
  const hw = 0.055;
  stripe.quad([xc - hw, rY + 0.004, 0.2], [xc + hw, rY + 0.004, 0.2], [xc + hw, rY + 0.004, -0.62], [xc - hw, rY + 0.004, -0.62], [0, 1, 0]);
}
for (const [zA, zB] of [[-1.32, -1.55], [-1.55, -2.0]]) {
  for (const xc of [-0.14, 0.14]) {
    const hw = 0.055;
    stripe.quad(
      [xc - hw, topY(zA) + 0.014, zA],
      [xc + hw, topY(zA) + 0.014, zA],
      [xc + hw, topY(zB) + 0.014, zB],
      [xc - hw, topY(zB) + 0.014, zB],
      [0, 1, 0],
    );
  }
}

// ---------------------------------------------------------------------------
// Front end: splitter, intake, slim LED headlights, hood vents.
// ---------------------------------------------------------------------------
black.box([-0.8, 0.165, 2.1], [0.8, 0.225, 2.3]); // front splitter
black.box([-0.5, 0.255, 2.2], [0.5, 0.395, 2.29]); // main intake
black.box([-0.76, 0.26, 2.17], [-0.56, 0.36, 2.25]); // side intake L
black.box([0.56, 0.26, 2.17], [0.76, 0.36, 2.25]); // side intake R
for (const side of [-1, 1]) {
  // Slim LED headlight bars that wrap the leading edge of the nose.
  const xs = (a, b) => [Math.min(a * side, b * side), Math.max(a * side, b * side)];
  const [hx0, hx1] = xs(0.3, 0.77);
  black.box([hx0, 0.482, 2.235], [hx1, 0.535, 2.292]);
  const [lx0, lx1] = xs(0.34, 0.73);
  M('head').box([lx0, 0.498, 2.291], [lx1, 0.521, 2.306]);
  const [ax0, ax1] = xs(0.65, 0.715);
  M('amber').box([ax0, 0.5, 2.305], [ax1, 0.519, 2.312]);
  // Vertical front corner vents
  black.box([side * 0.78 - 0.035, 0.29, 2.05], [side * 0.78 + 0.035, 0.46, 2.25]);
}
// Hood vents
for (const x0 of [-0.48, 0.48]) {
  black.quad([x0 - 0.11, topY(1.1) + 0.012, 1.22], [x0 + 0.11, topY(1.1) + 0.012, 1.22], [x0 + 0.09, topY(0.8) + 0.012, 0.82], [x0 - 0.09, topY(0.8) + 0.012, 0.82], [0, 1, 0]);
}

// ---------------------------------------------------------------------------
// Sills, side intakes, mirrors.
// ---------------------------------------------------------------------------
for (const side of [-1, 1]) {
  black.box([side * 0.93 - 0.07, 0.115, -1.15], [side * 0.93 + 0.07, 0.215, 1.15]); // side skirt
  // Side intake blade ahead of the rear wheel
  black.box([side * 1.015 - 0.022, 0.48, -0.98], [side * 1.015 + 0.022, 0.71, -0.6]);
  // Door handle
  black.box([side * 1.02 - 0.018, 0.72, 0.16], [side * 1.02 + 0.018, 0.75, 0.32]);
  // Mirror stalk + housing
  black.box([side * 0.86 - 0.02, 0.855, 0.5], [side * 0.96 + 0.02, 0.895, 0.56]);
  paint.box([side * 0.99 - 0.085, 0.875, 0.42], [side * 0.99 + 0.085, 0.955, 0.6]);
  black.box([side * 0.99 - 0.07, 0.885, 0.601], [side * 0.99 + 0.07, 0.94, 0.612]); // mirror glass face
}

// ---------------------------------------------------------------------------
// Rear end: ducktail, full-width LED light bar, diffuser, exhausts.
// ---------------------------------------------------------------------------
paint.box([-0.78, 0.925, -2.13], [0.78, 0.962, -2.01]); // ducktail
black.box([-0.52, 0.88, -2.11], [-0.44, 0.93, -2.02]); // spoiler mount L
black.box([0.44, 0.88, -2.11], [0.52, 0.93, -2.02]); // spoiler mount R
paint.box([-0.78, 0.925, -2.195], [0.78, 0.955, -2.12]); // spoiler lip
// light bar housing and glowing strip
black.box([-0.735, 0.645, -2.226], [0.735, 0.755, -2.19]);
M('tail').box([-0.7, 0.668, -2.24], [0.7, 0.728, -2.222]);
M('tail').box([-0.72, 0.66, -2.24], [-0.675, 0.74, -2.222]);
M('tail').box([0.675, 0.66, -2.24], [0.72, 0.74, -2.222]);
// centre brake light cluster
M('tail').box([-0.12, 0.678, -2.246], [0.12, 0.718, -2.236]);
// reverse light / amber indicator slivers
M('amber').box([-0.4, 0.69, -2.243], [-0.34, 0.707, -2.236]);
M('amber').box([0.34, 0.69, -2.243], [0.4, 0.707, -2.236]);
// Rear bumper lower trim
black.box([-0.86, 0.28, -2.18], [0.86, 0.4, -2.09]);
// Diffuser fins
for (const x of [-0.58, -0.2, 0.2, 0.58]) {
  black.box([x - 0.025, 0.165, -2.26], [x + 0.025, 0.355, -2.08]);
}
black.box([-0.66, 0.18, -2.235], [0.66, 0.22, -2.14]); // diffuser floor edge
// Exhaust tips (hollow look: metal ring + black inner disc)
const cylZ = (mesh, x, y, z0, z1, r, segs = 14) => {
  for (let i = 0; i < segs; i++) {
    const a0 = (i / segs) * Math.PI * 2;
    const a1 = ((i + 1) / segs) * Math.PI * 2;
    const p0 = [x + Math.cos(a0) * r, y + Math.sin(a0) * r, 0];
    const p1 = [x + Math.cos(a1) * r, y + Math.sin(a1) * r, 0];
    const hint = [Math.cos((a0 + a1) / 2), Math.sin((a0 + a1) / 2), 0];
    mesh.quad([p0[0], p0[1], z0], [p1[0], p1[1], z0], [p1[0], p1[1], z1], [p0[0], p0[1], z1], hint);
    mesh.tri([x, y, z1], [p0[0], p0[1], z1], [p1[0], p1[1], z1], [0, 0, 1]);
  }
};
for (const side of [-1, 1]) {
  cylZ(M('metal'), side * 0.37, 0.315, -2.3, -2.19, 0.075);
  const x = side * 0.37;
  const y = 0.315;
  for (let i = 0; i < 14; i++) {
    const a0 = (i / 14) * Math.PI * 2;
    const a1 = ((i + 1) / 14) * Math.PI * 2;
    M('black').tri(
      [x, y, -2.303],
      [x + Math.cos(a0) * 0.052, y + Math.sin(a0) * 0.052, -2.303],
      [x + Math.cos(a1) * 0.052, y + Math.sin(a1) * 0.052, -2.303],
      [0, 0, -1],
    );
  }
}
// Engine deck louvres
for (const z of [-1.42, -1.58, -1.74, -1.9]) {
  for (const [xa, xb] of [[-0.52, -0.24], [0.24, 0.52]]) {
    black.quad(
      [xa, topY(z) + 0.016, z + 0.035],
      [xb, topY(z) + 0.016, z + 0.035],
      [xb - 0.03, topY(z - 0.09) + 0.016, z - 0.09],
      [xa + 0.03, topY(z - 0.09) + 0.016, z - 0.09],
      [0, 1, 0],
    );
  }
}

// ---------------------------------------------------------------------------
// Wheels. Axis along X. Outer face carries a silver rim with five dark cut-outs.
// ---------------------------------------------------------------------------
const cylX = (mesh, x0, x1, y, z, r, segs = 24, caps = [false, false]) => {
  for (let i = 0; i < segs; i++) {
    const a0 = (i / segs) * Math.PI * 2;
    const a1 = ((i + 1) / segs) * Math.PI * 2;
    const p0 = [0, Math.cos(a0) * r, Math.sin(a0) * r];
    const p1 = [0, Math.cos(a1) * r, Math.sin(a1) * r];
    const hint = [0, Math.cos((a0 + a1) / 2), Math.sin((a0 + a1) / 2)];
    mesh.quad([x0, y + p0[1], z + p0[2]], [x1, y + p0[1], z + p0[2]], [x1, y + p1[1], z + p1[2]], [x0, y + p1[1], z + p1[2]], hint);
    for (let c = 0; c < 2; c++) {
      if (!caps[c]) continue;
      const x = c === 0 ? x0 : x1;
      mesh.tri([x, y, z], [x, y + p0[1], z + p0[2]], [x, y + p1[1], z + p1[2]], [c === 0 ? -1 : 1, 0, 0]);
    }
  }
};

function addWheel(sideX, z, isRear) {
  const y = 0.36;
  const halfW = isRear ? 0.175 : 0.16;
  const xIn = sideX * 0.86;
  const xOut = sideX * 0.86 + sideX * halfW * 2;
  const minX = Math.min(xIn, xOut);
  const maxX = Math.max(xIn, xOut);
  const outerX = sideX > 0 ? maxX : minX;
  // Tire
  cylX(M('tire'), minX, maxX, y, z, 0.36, 28, [true, true]);
  // Rim face, slightly proud of the tire sidewall
  const rimX0 = outerX + sideX * 0.002;
  const rimX1 = outerX + sideX * 0.02;
  const rMin = Math.min(rimX0, rimX1);
  const rMax = Math.max(rimX0, rimX1);
  cylX(M('rim'), rMin, rMax, y, z, 0.248, 24, [true, true]);
  // Dark brake recess disc
  const discX = outerX + sideX * 0.024;
  const d0 = Math.min(discX, discX + sideX * 0.006);
  const d1 = Math.max(discX, discX + sideX * 0.006);
  cylX(M('brake'), d0, d1, y, z, 0.175, 20, [true, true]);
  // Five cut-outs (dark) + orange centre cap
  for (let k = 0; k < 5; k++) {
    const a = (k / 5) * Math.PI * 2 + Math.PI / 10;
    const hy = y + Math.cos(a) * 0.115;
    const hz = z + Math.sin(a) * 0.115;
    const h0 = discX + sideX * 0.008;
    const x0 = Math.min(h0, h0 + sideX * 0.005);
    const x1 = Math.max(h0, h0 + sideX * 0.005);
    cylX(M('black'), x0, x1, hy, hz, 0.043, 10, [true, true]);
  }
  const cx = discX + sideX * 0.014;
  cylX(M('paint'), Math.min(cx, cx + sideX * 0.004), Math.max(cx, cx + sideX * 0.004), y, z, 0.052, 12, [true, true]);
}

addWheel(1, 1.38, false);
addWheel(-1, 1.38, false);
addWheel(1, -1.4, true);
addWheel(-1, -1.4, true);

// ---------------------------------------------------------------------------
// Soft contact shadow under the car.
// ---------------------------------------------------------------------------
{
  const segs = 40;
  const y = 0.012;
  for (let i = 0; i < segs; i++) {
    const a0 = (i / segs) * Math.PI * 2;
    const a1 = ((i + 1) / segs) * Math.PI * 2;
    M('shadow').tri(
      [0, y, 0],
      [Math.cos(a0) * 1.16, y, Math.sin(a0) * 2.42],
      [Math.cos(a1) * 1.16, y, Math.sin(a1) * 2.42],
      [0, 1, 0],
    );
  }
}

// ---------------------------------------------------------------------------
// Pack to GLB.
// ---------------------------------------------------------------------------
const binChunks = [];
let byteLength = 0;
const bufferViews = [];
const accessors = [];
const primitives = [];

const pad4 = (n) => (4 - (n % 4)) % 4;
function pushBuffer(typedArray, target) {
  const bytes = Buffer.from(typedArray.buffer, typedArray.byteOffset, typedArray.byteLength);
  const offset = byteLength;
  binChunks.push(bytes);
  byteLength += bytes.length;
  const padding = pad4(byteLength);
  if (padding) {
    binChunks.push(Buffer.alloc(padding));
    byteLength += padding;
  }
  bufferViews.push({ buffer: 0, byteOffset: offset, byteLength: bytes.length, target });
  return bufferViews.length - 1;
}

const gltfMaterials = [];
const materialIndex = {};
Object.entries(MATERIALS).forEach(([key, m], index) => {
  materialIndex[key] = index;
  const { base, alpha = 1, metallic = 0, roughness = 1, emissive, emissiveIntensity = 1, doubleSided = false, unlit = false } = m;
  const pbr = { baseColorFactor: alpha < 1 ? hex(base, alpha) : hex(base), metallicFactor: metallic, roughnessFactor: roughness };
  const material = { name: key, pbrMetallicRoughness: pbr, doubleSided };
  if (emissive) {
    material.emissiveFactor = hex(emissive).slice(0, 3).map((c) => c * emissiveIntensity);
  }
  if (alpha < 1) {
    material.alphaMode = 'BLEND';
  }
  gltfMaterials.push(material);
});

for (const [name, mesh] of Object.entries(meshes)) {
  if (!mesh.positions.length) continue;
  const pos = new Float32Array(mesh.positions);
  const nor = new Float32Array(mesh.normals);
  const idx = new Uint32Array(mesh.indices);
  const posView = pushBuffer(pos, 34962);
  const norView = pushBuffer(nor, 34962);
  const idxView = pushBuffer(idx, 34963);

  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < pos.length; i += 3) {
    for (let a = 0; a < 3; a++) {
      min[a] = Math.min(min[a], pos[i + a]);
      max[a] = Math.max(max[a], pos[i + a]);
    }
  }
  accessors.push({ bufferView: posView, componentType: 5126, count: pos.length / 3, type: 'VEC3', min, max });
  const posAcc = accessors.length - 1;
  accessors.push({ bufferView: norView, componentType: 5126, count: nor.length / 3, type: 'VEC3' });
  const norAcc = accessors.length - 1;
  accessors.push({ bufferView: idxView, componentType: 5125, count: idx.length, type: 'SCALAR' });
  const idxAcc = accessors.length - 1;

  primitives.push({
    attributes: { POSITION: posAcc, NORMAL: norAcc },
    indices: idxAcc,
    material: materialIndex[name],
    mode: 4,
  });
}

const gltf = {
  asset: { version: '2.0', generator: 'Meridian GT builder' },
  scene: 0,
  scenes: [{ name: 'Meridian GT', nodes: [0] }],
  nodes: [{ name: 'Meridian GT', mesh: 0 }],
  meshes: [{ name: 'MeridianGT', primitives }],
  materials: gltfMaterials,
  accessors,
  bufferViews,
  buffers: [{ byteLength }],
};
const jsonBuffer = Buffer.from(JSON.stringify(gltf), 'utf8');
const jsonPad = pad4(jsonBuffer.length);
const jsonPadded = Buffer.concat([jsonBuffer, Buffer.alloc(jsonPad, 0x20)]);
const binPadded = Buffer.concat(binChunks);
const total = 12 + 8 + jsonPadded.length + 8 + binPadded.length;
const out = Buffer.alloc(total);
let o = 0;
out.writeUInt32LE(0x46546c67, o); o += 4;
out.writeUInt32LE(2, o); o += 4;
out.writeUInt32LE(total, o); o += 4;
out.writeUInt32LE(jsonPadded.length, o); o += 4;
out.writeUInt32LE(0x4e4f534a, o); o += 4;
jsonPadded.copy(out, o); o += jsonPadded.length;
out.writeUInt32LE(binPadded.length, o); o += 4;
out.writeUInt32LE(0x004e4942, o); o += 4;
binPadded.copy(out, o);
mkdirSync(dirname(OUT), { recursive: true });
writeFileSync(OUT, out);
const tris = Object.values(meshes).reduce((acc, m) => acc + m.indices.length / 3, 0);
console.log(`Built ${OUT} — ${(total / 1024).toFixed(1)} KB, ${tris} triangles, ${primitives.length} materials`);
