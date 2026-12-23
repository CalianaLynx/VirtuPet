import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

/* =====================================================================
   CONFIG: everything you are likely to tune lives here
   ===================================================================== */
const CONFIG = {
  eyeScale: 1.0,             // <<< EYE SCALE: overall size of both eyes (age multiplies this)
  outline: 0.0022,           // <<< OUTLINE THICKNESS: ink width, relative to distance from camera
  outlineColor: '#1A1D24',
  toonThresholds: [0.02, 0.20], // <<< CEL-SHADING THRESHOLDS: N·L where shadow->mid and mid->light switch
  toonLevels: [0.0, 0.70, 1.0], // brightness of the three bands (shadow is filled by the sky light)
  rim: 0.30,                 // strength of the stylised rim highlight
  speed: { breath: 1, tail: 1, ears: 1, blink: 1 }, // <<< ANIMATION SPEEDS: multipliers over the age curves
  simulate: { young: 0.16, grown: 0.55 }, // years per second while "Simulate Time" runs (below / above age 2)
  expression: {              // <<< EXPRESSION BLEND SPEEDS: higher = snappier (per second)
    blend: 6.5, sleepyBlend: 1.8, lean: 7,
    petRelease: 1.5,         // seconds after the last stroke before the face returns to neutral
    sleepAfter: 15,          // seconds without interaction before the dog gets sleepy
    curiousHold: 2.6,        // seconds a hover or tap keeps it curious
    strokePixels: 10,        // how far you must rub before it counts as petting
  },
  cell: 0.0135,              // sculpt resolution: smaller = smoother mesh, slower start
};
/* Iris colours: [top, middle, bottom]. Right and left are the dog's own right and left. */
const IRIS = { blue: ['#0b4a86', '#38BDF8', '#c9f1ff'], brown: ['#3a1a0c', '#8a4b22', '#e2a869'], amber: ['#6b3a06', '#d98a1c', '#ffe08a'], green: ['#14513f', '#46b48a', '#d3ffe0'] };
const EYES = { 'Ice blue': ['blue', 'blue'], 'Brown': ['brown', 'brown'], 'Blue and brown': ['blue', 'brown'], 'Amber': ['amber', 'amber'], 'Green': ['green', 'green'] };

const V = (x, y, z) => new THREE.Vector3(x, y, z), { lerp, clamp, smoothstep } = THREE.MathUtils, C = h => new THREE.Color(h);
const rng = (s => () => ((s = Math.imul(s ^ s >>> 15, 2246822519) + 0x6D2B79F5 | 0) >>> 0) / 4294967296)(7);

/* =====================================================================
   1. SKELETON: joint pivots of the adult dog. Units: withers are about 1.
      root > pelvis > spine > chest > neck > head > ears, muzzle, nose
      pelvis > tail1..tail5, legs hang from chest and pelvis
   ===================================================================== */
const JOINTS = { // name: [parent, x, y, z]
  pelvis: ['root', 0, .87, -.44], spine: ['pelvis', 0, .885, -.18], chest: ['spine', 0, .86, .14], neck: ['chest', 0, .98, .33], head: ['neck', 0, 1.26, .50],
  muzzle: ['head', 0, 1.305, .69], nose: ['muzzle', 0, 1.336, .866], jaw: ['head', 0, 1.262, .69], earL: ['head', .100, 1.496, .520], earR: ['head', -.100, 1.496, .520],
  tail1: ['pelvis', 0, .95, -.60], tail2: ['tail1', 0, 1.090, -.665], tail3: ['tail2', .010, 1.240, -.650], tail4: ['tail3', .030, 1.335, -.515], tail5: ['tail4', .055, 1.290, -.360],
};
for (const [s, x] of [['L', 1], ['R', -1]]) Object.assign(JOINTS, {
  ['armU' + s]: ['chest', .118 * x, .74, .27], ['armL' + s]: ['armU' + s, .128 * x, .52, .215], ['armP' + s]: ['armL' + s, .128 * x, .22, .235], ['pawF' + s]: ['armP' + s, .128 * x, .05, .255],
  ['legU' + s]: ['pelvis', .105 * x, .74, -.42], ['legL' + s]: ['legU' + s, .128 * x, .53, -.315], ['legP' + s]: ['legL' + s, .125 * x, .28, -.545], ['pawH' + s]: ['legP' + s, .125 * x, .05, -.515] });
const REST = {}; for (const k in JOINTS) REST[k] = V(...JOINTS[k].slice(1)); REST.root = V(0, 0, 0);
const NAMES = Object.keys(JOINTS), root = new THREE.Group(), joint = { root }, shape = {};
// each joint carries a "shape" bone. Joints rotate and move, shape bones only scale, so stretching a limb never shears its children.
const AXIS = {}; for (const s of 'LR') for (const [a, b] of [['armU', 'armL'], ['armL', 'armP'], ['armP', 'pawF'], ['legU', 'legL'], ['legL', 'legP'], ['legP', 'pawH']]) AXIS[a + s] = REST[b + s].clone().sub(REST[a + s]).normalize();
for (let i = 1; i < 5; i++) AXIS['tail' + i] = REST['tail' + (i + 1)].clone().sub(REST['tail' + i]).normalize(); AXIS.tail5 = V(.01, -.17, .06).normalize();
AXIS.neck = REST.head.clone().sub(REST.neck).normalize();
for (const k of NAMES) { const g = joint[k] = new THREE.Group(), b = shape[k] = new THREE.Bone(); g.name = k; b.name = k + 'Shape'; joint[JOINTS[k][0]].add(g); g.add(b); g.position.copy(REST[k]).sub(REST[JOINTS[k][0]]); if (AXIS[k]) b.quaternion.setFromUnitVectors(V(0, 1, 0), AXIS[k]); }
root.updateMatrixWorld(true); const skeleton = new THREE.Skeleton(NAMES.map(k => shape[k])), BI = Object.fromEntries(NAMES.map((k, i) => [k, i]));

/* =====================================================================
   2. SCULPT: smooth-blended volumes, meshed once into a single clean skin
   ===================================================================== */
const prim = [], ell = (b, x, y, z, a, c, d, k = .05, j = 0) => prim.push({ b: BI[b], e: 1, x, y, z, a, c, d, k, j }), cone = (b, p, q, r, s, k = .05, j = 0) => { const dx = q[0] - p[0], dy = q[1] - p[1], dz = q[2] - p[2]; prim.push({ b: BI[b], x: p[0], y: p[1], z: p[2], dx, dy, dz, i: 1 / (dx * dx + dy * dy + dz * dz), r, s, k, j }); }, at = n => REST[n].toArray();
// trunk: proud deep chest, tucked waist
ell('chest', 0, .815, .175, .150, .205, .225); ell('chest', 0, .90, .29, .125, .165, .135, .08); ell('chest', 0, .848, .01, .134, .172, .21, .09); ell('chest', 0, .975, .13, .088, .070, .17, .09); ell('spine', 0, .838, -.19, .132, .172, .24, .09); ell('pelvis', 0, .858, -.42, .142, .152, .185, .08);
cone('neck', [0, .95, .27], [0, 1.27, .455], .150, .112, .09);
// head: round skull, soft cheeks, short clean muzzle, separate lower jaw
ell('head', 0, 1.388, .562, .172, .158, .168, .05); ell('head', 0, 1.430, .500, .146, .118, .130, .06); // domed cranium, full at the upper back
 for (const x of [1, -1]) ell('head', .078 * x, 1.315, .60, .100, .095, .112, .05);
cone('muzzle', [0, 1.312, .69], [0, 1.303, .815], .090, .060, .050); cone('muzzle', [0, 1.342, .69], [0, 1.336, .828], .050, .037, .035); for (const x of [1, -1]) { ell('head', .056 * x, 1.448, .684, .052, .038, .044, .05); ell('head', .092 * x, 1.322, .660, .056, .046, .056, .05); } // brow ridge makes the stop; soft cheek below each eye
 // snout tapers to the nose
const jawPrim = []; { const o = prim.length; cone('jaw', [0, 1.272, .655], [0, 1.262, .795], .056, .038, .02); jawPrim.push(...prim.splice(o)); } // lower jaw is its own mesh, so the mouth can open
for (const [s, x] of [['L', 1], ['R', -1]]) {
  ell('chest', .100 * x, .77, .255, .062, .155, .10, .05); cone('armU' + s, [.112 * x, .72, .265], at('armL' + s), .072, .049, .05); cone('armL' + s, at('armL' + s), at('armP' + s), .049, .037, .010, 1); cone('armP' + s, at('armP' + s), [.128 * x, .065, .258], .037, .038, .008, 1);
  ell('legU' + s, .098 * x, .755, -.425, .092, .180, .138, .07); cone('legU' + s, [.105 * x, .70, -.40], at('legL' + s), .102, .064, .05, 1); cone('legU' + s, [.106 * x, .66, -.455], [.120 * x, .475, -.425], .080, .044, .06, 1); cone('legL' + s, at('legL' + s), at('legP' + s), .058, .035, .014, 1); cone('legP' + s, at('legP' + s), [.125 * x, .065, -.518], .035, .036, .008, 1);
  for (const [p, z, px] of [['pawF', .275, .128], ['pawH', -.495, .125]]) { ell(p + s, px * x, .045, z, .049, .043, .072, .024, 1); for (const t of [-1.5, -.5, .5, 1.5]) ell(p + s, px * x + t * .0245, .032, z + .052 - Math.abs(t) * .009, .0165, .030, .030, .008, 1); }
}
for (let i = 1; i < 6; i++) { const r = [0, .046, .066, .084, .082, .062, .025]; if (i < 2) cone('tail' + i, at('tail' + i), at('tail2'), r[i], .05, .06); } // only the root of the tail, the plume is a separate loft
const pd = (o, x, y, z) => { x -= o.x; y -= o.y; z -= o.z; if (o.e) { const u = x / o.a, v = y / o.c, w = z / o.d, k0 = Math.sqrt(u * u + v * v + w * w); if (k0 < 1e-5) return -Math.min(o.a, o.c, o.d); const p = u / o.a, q = v / o.c, r = w / o.d; return k0 * (k0 - 1) / Math.sqrt(p * p + q * q + r * r); } const h = clamp((x * o.dx + y * o.dy + z * o.dz) * o.i, 0, 1); x -= o.dx * h; y -= o.dy * h; z -= o.dz * h; return Math.sqrt(x * x + y * y + z * z) - (o.r + (o.s - o.r) * h); };
const headPrim = prim.filter(o => o.b === BI.head || o.b === BI.muzzle);
const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * .25; };
function sdf(x, y, z, L = prim) { // limbs (j) are joined into one chain first, then blended into the body, so joints don't swell
  let d = 9, g = 9, k = .05; for (const o of L) { const e = pd(o, x, y, z); if (o.j) g = smin(g, e, o.k); else { d = smin(d, g, k); g = e; k = o.k; } } d = smin(d, g, k);
  // shallow eye sockets, so the eyes sit slightly recessed in the face
  const sx = Math.abs(x) - .100, sy = y - 1.392, sz = z - .775, s = .058 - Math.sqrt(sx * sx * .8 + sy * sy + sz * sz), h = Math.max(.05 - Math.abs(d - s), 0) / .05; return s > -.1 ? Math.max(d, s) + h * h * .0125 : d; }
const grad = (p, L, e = .002) => V(sdf(p.x + e, p.y, p.z, L) - sdf(p.x - e, p.y, p.z, L), sdf(p.x, p.y + e, p.z, L) - sdf(p.x, p.y - e, p.z, L), sdf(p.x, p.y, p.z + e, L) - sdf(p.x, p.y, p.z - e, L)).normalize();
function snap(p, n = 4, L) { for (let i = 0; i < n; i++) p.addScaledVector(grad(p, L), -sdf(p.x, p.y, p.z, L)); return p; }
/* bone weights come from how close each volume is, so joints bend smoothly */
function weights(p) { const m = new Map(); for (const o of prim) { const d = pd(o, p.x, p.y, p.z), q = m.get(o.b); if (q === undefined || d < q) m.set(o.b, d); } const a = [...m].sort((u, v) => u[1] - v[1]).slice(0, 4), w = a.map(q => Math.exp(-(q[1] - a[0][1]) / .028)), s = w.reduce((u, v) => u + v); return [a.map(q => q[0]), w.map(q => q / s)]; }
const HEADB = new Set(['head', 'muzzle', 'jaw'].map(k => BI[k])), TAILB = new Set([1, 2, 3, 4, 5].map(k => BI['tail' + k]));
class Skin { // small geometry builder for everything that bends with the skeleton
  constructor() { this.p = []; this.n = []; this.i = []; this.si = []; this.sw = []; this.part = []; this.root = []; this.reg = []; this.uv = []; }
  vert(p, n, w, o = {}) { this.p.push(p.x, p.y, p.z); this.n.push(n.x, n.y, n.z); this.si.push(...w[0]); this.sw.push(...w[1]); let h = 0, t = 0; w[0].forEach((b, i) => { if (HEADB.has(b)) h += w[1][i]; if (TAILB.has(b)) t += w[1][i]; }); this.part.push(h, t); const r = o.root || p; this.root.push(r.x, r.y, r.z); this.reg.push(o.reg || 0); this.uv.push(...(o.uv || [0, 0])); return this.p.length / 3 - 1; }
  geo() { const g = new THREE.BufferGeometry(), f = (n, a, s) => g.setAttribute(n, new THREE.Float32BufferAttribute(a, s)); f('position', this.p, 3); f('normal', this.n, 3); f('uv', this.uv, 2); f('aPart', this.part, 2); f('aRoot', this.root, 3); f('aReg', this.reg, 1); f('skinWeight', this.sw, 4); g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(this.si, 4)); g.setIndex(this.i); return g; }
}
/* only the volumes close enough to matter around a point. A blended limb chain (j) stays with its leader, so the result is exactly the same surface */
function near(prims, x, y, z, reach = .32) { const E = prims.map(o => pd(o, x, y, z)), lim = Math.min(...E) + reach, out = []; for (let i = 0; i < prims.length;) { let e = i + 1; while (e < prims.length && prims[e].j) e++; let hit = false; for (let q = i; q < e; q++) hit = hit || E[q] < lim; if (hit) for (let q = i; q < e; q++) if (q === i || E[q] < lim) out.push(prims[q]); i = e; } return out; }
function sculpt(prims = prim, wf = weights, h = CONFIG.cell, lo = [-.24, -.03, -.92], size = [.48, 1.62, 1.90]) { // surface nets on a sparse grid, then every vertex is pulled exactly onto the volume
  const sdf_ = (x, y, z) => sdf(x, y, z, prims), B = 5, n = size.map(v => Math.ceil(v / h / B) * B + 1), [X, Y, Z] = n, F = new Float32Array(X * Y * Z).fill(NaN), id = (x, y, z) => x + X * (y + Y * z), S = new Skin(), vi = new Map(), R = h * B * .87 * 1.7;
  const cells = []; for (let z = 0; z < Z - 1; z += B) for (let y = 0; y < Y - 1; y += B) for (let x = 0; x < X - 1; x += B) { const mid = [lo[0] + (x + B / 2) * h, lo[1] + (y + B / 2) * h, lo[2] + (z + B / 2) * h]; if (Math.abs(sdf_(...mid)) > R + .02) continue; const L = near(prims, ...mid); cells.push([x, y, z, L]); for (let c = z; c <= z + B; c++) for (let b = y; b <= y + B; b++) for (let a = x; a <= x + B; a++) { const i = id(a, b, c); if (F[i] !== F[i]) F[i] = sdf(lo[0] + a * h, lo[1] + b * h, lo[2] + c * h, L); } }
  for (const [x0, y0, z0, L] of cells) for (let z = z0; z < z0 + B; z++) for (let y = y0; y < y0 + B; y++) for (let x = x0; x < x0 + B; x++) { let m = 0, sx = 0, sy = 0, sz = 0, k = 0; const f = []; for (let c = 0; c < 8; c++) { f[c] = F[id(x + (c & 1), y + (c >> 1 & 1), z + (c >> 2))]; if (f[c] < 0) m |= 1 << c; } if (!m || m === 255) continue;
    for (let a = 0; a < 8; a++) for (const b of [1, 2, 4]) if (!(a & b) && (f[a] < 0) !== (f[a | b] < 0)) { const t = f[a] / (f[a] - f[a | b]); sx += (a & 1) + (b === 1 ? t : 0); sy += (a >> 1 & 1) + (b === 2 ? t : 0); sz += (a >> 2) + (b === 4 ? t : 0); k++; }
    const p = snap(V(lo[0] + (x + sx / k) * h, lo[1] + (y + sy / k) * h, lo[2] + (z + sz / k) * h), 2, L); vi.set(id(x, y, z), (() => { const n = grad(p, L), q = sdf(p.x + n.x * .03, p.y + n.y * .03, p.z + n.z * .03, L) / .03; const w = wf(p), of = b => { const i = w[0].indexOf(BI[b]); return i < 0 ? 0 : w[1][i]; }; return S.vert(p, n, w, { reg: Math.max(1 - smoothstep(q, .74, .985), smoothstep(Math.min(of('neck'), of('head')), .10, .28)) }); })()); } // no ink in the head and neck fold
  const quad = (a, b, c, d, f) => { if (a === undefined || b === undefined || c === undefined || d === undefined) return; f ? S.i.push(a, c, b, a, d, c) : S.i.push(a, b, c, a, c, d); };
  for (const i of vi.keys()) { const s = F[i] < 0, dx = 1, dy = X, dz = X * Y, g = j => vi.get(j);
    if (F[i + dx] < 0 !== s) quad(g(i), g(i - dy), g(i - dy - dz), g(i - dz), !s); if (F[i + dy] < 0 !== s) quad(g(i), g(i - dz), g(i - dz - dx), g(i - dx), !s); if (F[i + dz] < 0 !== s) quad(g(i), g(i - dx), g(i - dx - dy), g(i - dy), !s); }
  return S.geo();
}

/* =====================================================================
   3. FUR TUFTS: layered, curved anime spikes. Region 0 cheeks, 1 mane and body, 2 tail
   ===================================================================== */
const FUR = new Skin(), PLUME = new Skin();
function tuft(p, dir, len, wid, reg, curl = .35, flat = .42) {
  const r = snap(p.clone()), n = grad(r), w = weights(r), d = dir.clone().addScaledVector(n, -dir.dot(n)).normalize(), side = V().crossVectors(d, n).normalize(), base = r.clone().addScaledVector(n, -wid * .30), rings = 7, K = 8, idx = [];
  for (let i = 0; i <= rings; i++) { const t = i / rings, c = base.clone().addScaledVector(d, len * t).addScaledVector(n, len * (.42 * t - curl * t * t)), k = wid * (i === rings ? .001 : Math.pow(1 - t, .72) * (.80 + .55 * t)); idx.push([]);
    for (let j = 0; j < K; j++) { const a = j / K * Math.PI * 2, x = Math.cos(a), y = Math.sin(a), q = c.clone().addScaledVector(side, x * k).addScaledVector(n, y * k * flat); const nn = side.clone().multiplyScalar(x * .38).addScaledVector(n, y > -.2 ? 1.1 + y * .4 : y).addScaledVector(d, .18 * t).normalize(); idx[i].push(FUR.vert(q, nn, w, { root: base, reg, uv: [x, t] })); } }
  for (let i = 0; i < rings; i++) for (let j = 0; j < K; j++) { const a = idx[i][j], b = idx[i][(j + 1) % K], c = idx[i + 1][(j + 1) % K], e = idx[i + 1][j]; FUR.i.push(a, c, b, a, e, c); }
}
function growFur() {
  const J = (a = .14) => 1 + (rng() - .5) * 2 * a;
  // the torso stays a smooth sculpted surface; locks grow only where a husky's coat naturally breaks
  // chest ruff: three neat rows on the front of the neck and breastbone, ending above the front legs
  const N0 = V(0, 1.10, .42), N1 = V(0, .90, .30), ax = N1.clone().sub(N0).normalize(), U1 = V(1, 0, 0), U2 = V().crossVectors(ax, U1).normalize(); if (U2.z < 0) U2.negate();
  [[-.10, 5, 1.12, .150], [.42, 6, 1.18, .175], [.92, 5, .92, .175], [1.32, 3, .46, .150]].forEach(([t, n, arc, l]) => { const c = N0.clone().lerp(N1, t); for (let k = 0; k < n; k++) { const a = ((k + .5) / n * 2 - 1) * arc, d = U1.clone().multiplyScalar(Math.sin(a)).addScaledVector(U2, Math.cos(a)); tuft(c.addScaledVector(d, .17), V(d.x * .25, -1, -.05), l * J(.12), .062, 1, .06); c.addScaledVector(d, -.17); } });
  for (const x of [1, -1]) {
    // cheek ruff: it breaks the silhouette behind the jaw, long in the middle
    [[.158, 1.425, .505, .110], [.166, 1.385, .520, .140], [.168, 1.345, .532, .155], [.164, 1.305, .545, .150], [.154, 1.270, .556, .125]].forEach(([a, b, c, l], i) => tuft(V(a * x, b, c), V(.72 * x, -.16 - i * .15, -.72), l * J(.08), .046, 0, .02, .34));
    // the same ruff seen from the front: short points that stand out from the widest part of the cheeks
    [[.166, 1.372, .560, .074], [.170, 1.335, .572, .088], [.166, 1.298, .580, .088], [.156, 1.268, .586, .074]].forEach(([a, b, c, l], i) => tuft(V(a * x, b, c), V(.2 * x, -.70, -.50), l * J(.08), .036, 0, -.30 + i * .06, .36));
    // neck and shoulder ruff, over the collar line only: the back and flanks stay smooth
    [[.150, 1.190, .335, .130], [.172, 1.105, .330, .150], [.183, 1.020, .320, .150], [.110, 1.215, .245, .120], [.150, 1.125, .210, .140]].forEach(([a, b, c, l]) => tuft(V(a * x, b, c), V(.18 * x, -1, -.40), l * J(.10), .062, 1, .24, .30));
    // light feathering on the back of the upper legs
    [[.60, .175, .080], [.54, .165, .078], [.48, .170, .066]].forEach(([b, c, l]) => tuft(V(.130 * x, b, c), V(.03 * x, -.85, -.5), l, .030, 1, .10));
    [[.73, -.59, .080], [.67, -.575, .072], [.61, -.54, .056]].forEach(([b, c, l], i) => { for (const o of i % 2 ? [.125] : [.100, .148]) tuft(V(o * x, b, c), V(.06 * x, -1, -.20), l * J(.08), .046, 1, .16); });
  }
}

/* ---- tail plume: ONE smooth loft along a Catmull-Rom sickle curve, swelling in the middle, soft at the tip ---- */
const TAILCURVE = new THREE.CatmullRomCurve3([V(0, .905, -.52), REST.tail1, REST.tail2, REST.tail3, REST.tail4, REST.tail5, V(.082, 1.150, -.315), V(.105, 1.075, -.440)]), TAILKNOT = [1, 2, 3, 4, 5].map(i => i / 7);
const tailRadius = t => .132 * Math.pow(Math.sin(Math.PI * Math.pow(clamp(t, 0, 1), .92) * .93 + .10), .80) * smoothstep(1 - t, -.04, .27) + .0006; // <<< TAIL THICKNESS along its length (0 root, 1 tip)
function tailWeights(t) { let i = 0; while (i < 4 && t > TAILKNOT[i + 1]) i++; if (t < TAILKNOT[0]) { const u = smoothstep(t, .04, TAILKNOT[0]); return [[BI.pelvis, BI.tail1, 0, 0], [1 - u, u, 0, 0]]; } const u = i > 3 ? 0 : smoothstep(t, TAILKNOT[i], TAILKNOT[i + 1]); return [[BI['tail' + (i + 1)], BI['tail' + Math.min(5, i + 2)], 0, 0], [1 - u, u, 0, 0]]; }
const tailFrame = t => { const T = TAILCURVE.getTangent(t), u = V(1, 0, 0), v = V().crossVectors(T, u).normalize(); return [TAILCURVE.getPoint(t), T, u, v]; };
function loftTail() { const S = new Skin(), n = 64, m = 26; for (let i = 0; i <= n; i++) { const t = i / n, [c, T, u, v] = tailFrame(t), r = tailRadius(t), dr = (tailRadius(Math.min(1, t + .01)) - tailRadius(Math.max(0, t - .01))) / .02 / TAILCURVE.getLength(), w = tailWeights(t); for (let j = 0; j <= m; j++) { const a = j / m * Math.PI * 2, d = u.clone().multiplyScalar(Math.cos(a)).addScaledVector(v, Math.sin(a)); S.vert(c.clone().addScaledVector(d, r), i === n ? T : d.clone().addScaledVector(T, -dr).normalize(), w); } }
  for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const a = i * (m + 1) + j, b = a + m + 1; S.i.push(a, a + 1, b, a + 1, b + 1, b); } S.part = S.part.map((_, i) => i % 2); return S.geo(); }
/* a few long locks lie almost flat (about 12 degrees) on the plume and are sunk into it. They get no outline of their own. */
function plumeLocks() { const lock = (t, ang, len, wid, lift = .34) => { const [c, T, u, v] = tailFrame(t), d = u.clone().multiplyScalar(Math.cos(ang)).addScaledVector(v, Math.sin(ang)).normalize(), sd = V().crossVectors(d, T).normalize(), r = tailRadius(t), idx = [], R = 9, K = 8, L = TAILCURVE.getLength();
    for (let i = 0; i <= R; i++) { const q = i / R, tt = Math.min(1, t + q * len / L), [cc, TT] = tailFrame(tt), over = Math.max(0, t + q * len / L - 1) * L, k = wid * (i === R ? .001 : Math.pow(1 - q, .7) * (.72 + .6 * q)), o = tailRadius(tt) * (1 - .06 * (1 - q)) - wid * .10 + len * lift * q * .42, p = cc.clone().addScaledVector(TT, over).addScaledVector(d, Math.max(o, 0)), w = tailWeights(tt); idx.push([]);
      for (let j = 0; j < K; j++) { const a = j / K * Math.PI * 2, x = Math.cos(a), y = Math.sin(a), pos = p.clone().addScaledVector(sd, x * k).addScaledVector(d, y * k * .38), n = d.clone().addScaledVector(sd, x * .35).normalize(); idx[i].push(PLUME.vert(pos, n, w, { root: cc.clone().addScaledVector(d, tailRadius(tt) * .7), reg: 2, uv: [0, q] })); } }
    for (let i = 0; i < R; i++) for (let j = 0; j < K; j++) { const a = idx[i][j], b = idx[i][(j + 1) % K], c2 = idx[i + 1][(j + 1) % K], e = idx[i + 1][j]; PLUME.i.push(a, b, c2, a, c2, e); } };
  const outer = Math.PI / 2; // side facing the outside of the curl
  for (let i = 0; i < 10; i++) { const t = .08 + i * .078; for (const a of i % 2 ? [-.40, .40] : [-.82, 0, .82]) lock(t, outer + a, .240, .070, .46); }
  PLUME.part = PLUME.part.map((_, i) => i % 2); return PLUME.geo(); }

/* =====================================================================
   4. CEL-SHADED MATERIALS
   ===================================================================== */
const ramp = (() => { const n = 128, a = new Uint8Array(n * 4); for (let i = 0; i < n; i++) { const d = (i + .5) / n * 2 - 1, v = CONFIG.toonLevels[d < CONFIG.toonThresholds[0] ? 0 : d < CONFIG.toonThresholds[1] ? 1 : 2] * 255; a.set([v, v, v, 255], i * 4); } const t = new THREE.DataTexture(a, n, 1); t.minFilter = t.magFilter = THREE.NearestFilter; t.needsUpdate = true; return t; })();
const U = { uDark: { value: C('#2D3138') }, uWhite: { value: C('#FAF9F6') }, uMask: { value: 1 }, uFrostC: { value: C('#CBD5E1') }, uFrost: { value: 0 }, uJag: { value: 1 }, uFur: { value: V(1, 1, 1) }, uRim: { value: CONFIG.rim }, uOut: { value: CONFIG.outline }, uInk: { value: C(CONFIG.outlineColor) }, uMouth: { value: 0 }, uBlush: { value: 0 }, uBrow: { value: new THREE.Vector2(.31, 0) }, uBlushC: { value: C('#F472B6') } };
/* Husky markings, drawn analytically in the rest pose so the borders stay razor sharp at any zoom */
const COAT = `
uniform vec3 uDark,uWhite,uFrostC,uInk; uniform vec3 uBlushC; uniform float uFrost,uJag,uMouth,uBlush; uniform vec2 uBrow; uniform float uMask; varying float vT0; varying float vU0; varying vec3 vP; varying vec2 vPart;
float tri(float x){return abs(fract(x)-.5)*2.;}
float jag(float t,float f,float a){return (tri(t*f)+.5*tri(t*f*2.3+.37)-.75)*a*uJag;}
float edge(float s){float w=min(fwidth(s)*.8,.004)+1e-5; /* capped: no dashes where head and body markings meet */ return smoothstep(-w,w,s);}
float el(vec2 p,vec2 c,vec2 r){return (1.-length((p-c)/r))*min(r.x,r.y);}
vec3 coat(vec3 p){
  float ax=abs(p.x), white, frost=0., soft=0.; vec3 q=p-vec3(0.,1.38,.565); float brow=-1.,mouth=-1.,inside=-1.,blush=0.;
  if(vPart.y>.5){ vec2 c=p.zy-vec2(-.490,1.185); float a=atan(c.y,c.x); white=min(.150+jag(a,2.6,.022)-length(c),p.y-1.06); }
  else if(vPart.x>.5){
    float front=q.z-.02;
    float cheek=min(.012-smoothstep(.09,.15,ax)*.030-(1.-smoothstep(-.07,.09,q.z))*.050-q.y+jag(q.z*1.2-ax*.5,19.,.013)*smoothstep(.085,.120,ax), q.z+.040+jag(q.y+ax*.4,17.,.012));
    float bc=cos(uBrow.x), bs=sin(uBrow.x); vec2 bp=mat2(bc,-bs,bs,bc)*(vec2(ax,q.y-uBrow.y)-mix(vec2(.074,.066),vec2(.070,.074),uMask));
    float patch_=el(bp,vec2(0.),mix(vec2(.052,.040),vec2(.040,.024),uMask)); // cream eyebrow spots
    float blaze=(.017*(1.-q.y/.17)+.004-ax);
    float bridge=min(.052-q.y*.75-ax,.075-q.y);
    white=max(max(cheek,-.105-q.y+jag(p.z,14.,.006)),min(front,max(patch_,max(min(blaze,.150-q.y),bridge))));
    vec2 b=bp-vec2(.002,.014)*(1.-uMask); brow=min(front,el(b,vec2(0.),vec2(.021,.0085)))-uMask*.02;
    float er=el(vec2(ax-.100,q.y-.012-(ax-.100)*.12),vec2(0.),vec2(.038,.022))-(1.-uMask)*.03; white=min(white,-er); // charcoal framing around the eyes
    float u=ax+max(0.,.862-p.z)*.62, ym=1.287-.013*sin(3.1416*min(u/.055,1.))+.030*smoothstep(.055,.150,u);
    mouth=min((.0032*(1.-.6*smoothstep(.08,.145,u)))-abs(p.y-ym),.142-u); mouth=max(mouth,min(.0022-ax,min(p.y-1.285,1.322-p.y))); mouth=min(mouth,p.z-.70); inside=min(ym-.001-.075*smoothstep(.075,.150,u)-p.y,.150-u); blush=1.-smoothstep(.35,1.,length((vec2(ax,q.y)-vec2(.118,-.052))/vec2(.040,.022)));
    frost=edge(min(white+.006+jag(ax+q.y,34.,.005),front))*.95+smoothstep(.10,.2,q.z)*.6;
  } else {
    float yb=mix(.45+jag(p.z*1.2+p.y*.5,9.,.025)+(p.z+.45)*.55,.755,smoothstep(-.36,-.20,p.z)); yb=mix(yb,.625,smoothstep(.10,.18,p.z));
    float f=(p.z-.33)*.857-(p.y-.98)*.514;
    white=max(yb-p.y+jag(p.z+p.y*.25,13.,.014), f-.052+jag(p.y,13.,.022)); soft=edge(white+.050+jag(p.z*.9+p.y*.6,7.,.016))*uMask;
  }
  vec3 dark=mix(mix(uDark,uDark*1.9+.012,soft*.75),uFrostC,uFrost*clamp(frost,0.,1.)); vec3 wh=mix(uWhite,uFrostC,uFrost*frost*.22);
  vec3 c=mix(dark,wh,edge(white)); c=mix(c,mix(uDark,uFrostC,uFrost*.75),edge(brow));
  if(p.y<.062){ float cx=p.z>0.?.128:.125; float zt=p.z>0.?.275:-.495; float o=abs(ax-cx); float g=max(.0017-abs(o-.0245),.0017-o); c=mix(c,uInk,edge(min(min(g,p.z-zt-.038),p.y-.012))*.85); } // toe grooves
  c=mix(c,uBlushC,blush*step(0.,q.z)*uBlush*.55); // rosy cheeks when happy
  #ifdef JAW
  inside=p.y-1.274-.045*smoothstep(.735,.675,p.z); mouth=-1.;
  #endif
  c=mix(c,vec3(.23,.045,.085),edge(inside)*uMouth); // mouth interior, only while the jaw is open
  return mix(c,uInk,edge(mouth));
}`;
const hookFur = s => { s.uniforms.uFur = U.uFur; s.vertexShader = 'attribute vec3 aRoot; attribute float aReg; uniform vec3 uFur;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n transformed=mix(aRoot,transformed,aReg<.5?uFur.x:aReg<1.5?uFur.y:uFur.z);'); };
function toon({ sten = 0, jaw = 0, color = '#ffffff', coat = 0, fur = 0, rim = 1, ...o } = {}) {
  const m = new THREE.MeshToonMaterial({ color, gradientMap: ramp, ...o }); if (sten) Object.assign(m, { stencilWrite: true, stencilRef: sten, stencilZPass: THREE.ReplaceStencilOp });
  m.onBeforeCompile = s => { for (const k in U) s.uniforms[k] = U[k]; if (fur) hookFur(s);
    if (coat) { s.vertexShader = 'attribute vec2 aPart; varying float vT0; varying float vU0; varying vec3 vP; varying vec2 vPart;\n' + s.vertexShader.replace('#include <begin_vertex>', 'vT0=uv.y; vU0=uv.x; vP='+(fur?'mix(aRoot,position,aReg>1.5?.9:.22)':'position')+'; vPart=aPart;\n#include <begin_vertex>'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + (jaw ? '#define JAW\n' : '') + COAT).replace('#include <color_fragment>', 'diffuseColor.rgb*=coat(vP)' + (fur ? '; { float tip=edge(vT0-.42+.10*sin(vP.x*90.+vP.z*70.)), dk=1.-smoothstep(.12,.45,diffuseColor.g); diffuseColor.rgb=mix(diffuseColor.rgb*mix(vec3(.82,.82,.87),vec3(1.),tip),diffuseColor.rgb*mix(1.,1.45,tip),dk); float rim_=abs(vU0), wl=fwidth(vU0)*.8; diffuseColor.rgb=mix(diffuseColor.rgb,uInk,smoothstep(.86-wl,.86+wl,rim_)*smoothstep(.30,.48,vT0)*(1.-dk*.35)); }' : '') + ';'); }
    s.fragmentShader = 'uniform float uRim;\n' + s.fragmentShader.replace('#include <opaque_fragment>', `{ vec3 nv=normalize(normal), vv=normalize(vViewPosition); float fr=1.-max(dot(nv,vv),0.); float r=smoothstep(.66,.70,fr)*smoothstep(-.1,.5,nv.y+nv.x*.35); ${coat ? `float dk=1.-smoothstep(.10,.40,diffuseColor.g), nl=dot(nv,directionalLights[0].direction); outgoingLight+=diffuseColor.rgb*dk*(.55*smoothstep(.30,.31,nl)+.75*smoothstep(.70,.71,nl)); // clear light bands on the dark coat\n` : ''} outgoingLight+=uRim*${rim.toFixed(2)}*r*mix(diffuseColor.rgb,vec3(.80,.93,1.),.55); }\n#include <opaque_fragment>`); };
  m.customProgramCacheKey = () => 'toon' + coat + fur + rim + jaw; return m;
}
/* inverted-hull ink: the same mesh, back faces only, pushed out along its normals */
function ink(fur, sten = 0) { const m = new THREE.MeshBasicMaterial({ color: CONFIG.outlineColor, side: THREE.BackSide, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 500 }); if (sten) Object.assign(m, { stencilWrite: true, stencilRef: sten, stencilFunc: THREE.NotEqualStencilFunc }); // drawn last, and only outside that fur group: no ink inside overlapping tufts
  m.onBeforeCompile = s => { s.uniforms.uOut = U.uOut; if (fur) hookFur(s); s.vertexShader = 'uniform float uOut;\n' + (fur ? '' : 'attribute float aReg;\n') + // aReg on the body: 1 in concave folds, where ink would bleed through
     s.vertexShader.replace('#include <project_vertex>', `#ifndef USE_SKINNING\n#include <beginnormal_vertex>\n#endif\n#include <project_vertex>\n vec3 oI=normalize(normalMatrix*objectNormal)*uOut*${fur ? '1.' : '(1.-2.*aReg)'}*clamp(-mvPosition.z,1.,9.), upI=(viewMatrix*vec4(0.,1.,0.,0.)).xyz; float gy=(modelMatrix*vec4(transformed,1.)).y; oI-=upI*min(0.,dot(oI,upI))*.7*(1.-smoothstep(.01,.06,gy)); mvPosition.xyz+=oI; gl_Position=projectionMatrix*mvPosition;`); }; m.customProgramCacheKey = () => 'ink' + fur; return m; }
const INK = ink(0, 3), INKT = ink(0, 2);

/* =====================================================================
   5. ASSEMBLE THE DOG
   ===================================================================== */
const dog = new THREE.Group(); dog.add(root);
const bindId = new THREE.Matrix4();
function skinned(geo, mat, inkMat) { const add = (m, sh) => { const s = new THREE.SkinnedMesh(geo, m); s.bind(skeleton, bindId); s.frustumCulled = false; s.castShadow = s.receiveShadow = sh; dog.add(s); return s; }; const a = add(mat, true); if (inkMat) { const q = add(inkMat, false); if (inkMat.stencilWrite) q.renderOrder = 1; } return a; }
function rigid(parent, geo, mat, outline = 1) { const g = new THREE.Mesh(geo, mat); g.castShadow = g.receiveShadow = true; parent.add(g); if (outline) g.add(new THREE.Mesh(geo, INK)); return g; }

let eyeTex = {}, lidU = {};
/* ---- eyes: almond patches projected onto the face, so they are flush by construction and never bulge ---- */
const EYE = { x: [.088, .099], y: [1.394, 1.392], w: .047, h: .042, tilt: [.13, .17], // [young puppy, adult]: adult eyes sit further out and back along the bridge
  nu: 22, nt: 20 }, eyeGeo = {};
const lidTop = a => Math.pow(Math.max(0, 1 - Math.pow(Math.abs(a + .10) / (a > -.10 ? 1.10 : .90), 2.0)), .72), lidBot = a => -.78 * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(a - .06) / (a > .06 ? .94 : 1.06), 2.2)), .80);
function buildEye(s, scale, out, G, grown = 1, squash = 1) { // s: +1 left, -1 right. t: 0 at the upper lid line, 1 at the lower one
  const { nu, nt } = EYE, k = new Skin(), W = EYE.w * scale, H = EYE.h * scale * squash, tilt = lerp(...EYE.tilt, grown), c = V(lerp(...EYE.x, grown), lerp(...EYE.y, grown), .72); snap(c, 6, headPrim); const n = grad(c, headPrim, .01), D = V(n.x * lerp(.8, 1.05, grown), n.y * .4, n.z).normalize(), R = V(0, 1, 0).cross(D).normalize(), Up = V().crossVectors(D, R);
  for (let i = 0; i <= nu; i++) for (let j = 0; j <= nt; j++) { const a = i / nu * 2 - 1, t = lerp(-.60, 1.20, j / nt), top = lidTop(a), bot = lidBot(a) - .02, y = t < 0 ? top - t * .75 : t > 1 ? bot - (t - 1) * .75 : lerp(top, bot, t), px = a * (1 + (t < 0 || t > 1 ? .10 : 0)), tx = px * W, ty = y * H + px * tilt * W;
    const p = c.clone().addScaledVector(R, tx).addScaledVector(Up, ty).addScaledVector(D, .05); for (let q = 0; q < 9; q++) p.addScaledVector(D, -sdf(p.x, p.y, p.z, headPrim)); const N = grad(p, headPrim, .008); p.addScaledVector(N, out); const w = weights(p); if (s < 0) { p.x *= -1; N.x *= -1; } k.vert(p, N, w, { uv: [a, t], root: V(tx / W, y, 0) }); }
  for (let i = 0; i < nu; i++) for (let j = 0; j < nt; j++) { const a = i * (nt + 1) + j, b = a + nt + 1; s > 0 ? k.i.push(a, a + 1, b, b, a + 1, b + 1) : k.i.push(a, b, a + 1, b, b + 1, a + 1); }
  const g = k.geo(); if (!G) return g; for (const n of ['position', 'normal', 'skinIndex', 'skinWeight']) { G.attributes[n].array.set(g.attributes[n].array); G.attributes[n].needsUpdate = true; } g.dispose();
}
function drawEye(cv, col, soft, s, wide = 0) { // CanvasTexture: gradient iris, pupil, two catchlights
  const g = cv.getContext('2d'), S = cv.width, m = S / 2, mixc = (h, t) => '#' + C(h).lerp(C('#94a9b8'), t).getHexString(), [a, b, c] = col.map(h => mixc(h, soft * .38)); g.fillStyle = '#f4f8fc'; g.fillRect(0, 0, S, S);
  const cx = m - s * S * .012, cy = m - S * .01, rx = S * .385, ry = S * .43; const e = (x, y, u, v, f) => { g.beginPath(); g.ellipse(x, y, u, v, 0, 0, 7); g.fillStyle = f; g.fill(); };
  e(cx, cy, rx * 1.05, ry * 1.05, '#12263f'); let q = g.createLinearGradient(0, cy - ry, 0, cy + ry); q.addColorStop(.08, a); q.addColorStop(.55, b); q.addColorStop(1, c); e(cx, cy, rx * .97, ry * .97, q);
  g.save(); g.beginPath(); g.ellipse(cx, cy, rx * .97, ry * .97, 0, 0, 7); g.clip(); g.globalAlpha = .55; e(cx, cy + ry * .78, rx * .70, ry * .42, c); g.globalAlpha = .5; for (let i = 0; i < 26; i++) { const an = i / 26 * 6.283; g.strokeStyle = i % 2 ? c : a; g.lineWidth = S * .006; g.beginPath(); g.moveTo(cx + Math.cos(an) * rx * .50, cy + Math.sin(an) * ry * .50); g.lineTo(cx + Math.cos(an) * rx * .86, cy + Math.sin(an) * ry * .86); g.stroke(); } g.globalAlpha = 1; g.restore();
  e(cx, cy, rx * .43, ry * .47, '#0b1424'); q = g.createLinearGradient(0, 0, 0, S * .52); q.addColorStop(0, 'rgba(24,44,84,.62)'); q.addColorStop(1, 'rgba(12,22,44,0)'); g.fillStyle = q; g.fillRect(0, 0, S, S * .52); // shade under the lashes
  g.globalAlpha = 1 - soft * .28; const k = 1 + wide * .45; e(cx - rx * .40, cy - ry * .40, rx * .27 * k, ry * .25 * k, '#fff'); e(cx + rx * .40, cy + ry * .42, rx * .12 * k, ry * .11 * k, '#fff'); g.globalAlpha = 1;
}
function makeEyes() { for (const s of [1, -1]) { const k = s > 0 ? 'L' : 'R', cv = document.createElement('canvas'); cv.width = cv.height = 512; const tx = eyeTex[k] = new THREE.CanvasTexture(cv); tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 4; const g = eyeGeo[k] = buildEye(s, 1, .0025), lid = lidU[k] = { value: 0 };
    // eyeball surface: unlit so the gradient stays clean
    const m = new THREE.ShaderMaterial({ uniforms: { map: { value: tx }, uGaze: U.uGaze }, transparent: true, vertexShader: '#include <common>\n#include <skinning_pars_vertex>\nattribute vec3 aRoot; varying vec2 vA; varying vec2 vT; void main(){ vA=aRoot.xy; vT=uv; #include <skinbase_vertex>\n#include <begin_vertex>\n#include <skinning_vertex>\n gl_Position=projectionMatrix*modelViewMatrix*vec4(transformed,1.); }'.replace('vT=uv; #', 'vT=uv;\n#'), fragmentShader: 'uniform sampler2D map; uniform vec2 uGaze; varying vec2 vA; varying vec2 vT; void main(){ float d=min(vT.y,1.-vT.y), a=smoothstep(-fwidth(d),0.,d); if(a<.01) discard; gl_FragColor=vec4(texture2D(map,clamp((vA-uGaze)*vec2(' + (s > 0 ? '' : '-') + '.5,.5)+vec2(.5,.52),0.,1.)).rgb,a);\n#include <colorspace_fragment>\n}' });
    const e = new THREE.SkinnedMesh(g, m); e.bind(skeleton, bindId); e.frustumCulled = false; e.renderOrder = 2; dog.add(e);
    // eyelid and lashes: the same patch, uncovered by the blink amount
    const l = new THREE.MeshToonMaterial({ color: '#ffffff', gradientMap: ramp, transparent: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }); l.onBeforeCompile = q => { q.uniforms.uLid = lid; q.uniforms.uHappy = U.uHappy; q.uniforms.uDroop = U.uDroop; q.uniforms.uMaskL = U.uMaskL; q.uniforms.uDark = U.uDark; q.uniforms.uInk = U.uInk; q.uniforms.uWhite = U.uWhite; q.vertexShader = 'attribute vec3 aRoot; varying vec2 vT; varying vec2 vA;\n' + q.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vT=uv; vA=aRoot.xy;');
      q.fragmentShader = 'uniform float uLid,uHappy,uDroop,uMaskL; uniform vec3 uDark; uniform vec3 uInk,uWhite; varying vec2 vT; varying vec2 vA;\n' + q.fragmentShader.replace('#include <color_fragment>', `float L=uLid+uDroop*vT.x; float w=fwidth(vT.y), o=smoothstep(-1.,1.,vT.x); float th=mix(.13,.40,o)*(1.-smoothstep(.86,1.03,abs(vT.x))); 
        float lash=(1.-smoothstep(L-w*.5,L+w*.5,vT.y))*smoothstep(L-th-w*.5,L-th+w*.5,vT.y);
        float skin=(1.-smoothstep(L-w*.5,L+w*.5,vT.y))*step(-.02,vT.y);
        float low=(1.-smoothstep(.04*(1.-vT.x*vT.x),.04*(1.-vT.x*vT.x)+w,abs(vT.y-1.02)))*.85*step(abs(vT.x),.96);
        float hs=step(.5,uHappy); lash*=1.-hs; low*=1.-hs; // happy: the closed lash line flips up into a ^ arc
        float x2=vA.x*vA.x, arcY=mix(-.78*(1.-x2),.46-1.20*x2,smoothstep(.45,1.,uHappy)), ty=.30*(1.-.66*x2), wy=fwidth(vA.y);
        float arc=hs*(1.-smoothstep(ty-wy,ty+wy,abs(vA.y-arcY)))*(1.-smoothstep(.90,.96,abs(vA.x))); lash=max(lash,arc);
        float al=max(max(lash,skin),low); if(al<.01) discard; diffuseColor=vec4(mix(mix(uWhite*vec3(.95,.96,.99),uDark,uMaskL),uInk*.55,max(lash,low)),al);`); };
    const L = new THREE.SkinnedMesh(g, l); L.bind(skeleton, bindId); L.frustumCulled = false; L.renderOrder = 3; L.name = 'eyelid' + k; dog.add(L); } }
U.uGaze = { value: new THREE.Vector2() }; U.uHappy = { value: 0 }; U.uDroop = { value: 0 }; U.uMaskL = { value: 0 };

/* ---- ears: tall sharp shells with a recessed pink inside ---- */
const M = { ear: toon({ color: '#334155' }), pink: toon({ color: '#ffffff', rim: 0 }), nose: toon({ color: '#111827', rim: 0 }), shine: new THREE.MeshBasicMaterial({ color: '#dbeafe' }), fluff: toon({ color: '#F8FAFC', rim: .3 }), tongue: toon({ color: '#F58BA6', rim: 0 }) }; let tongue;
M.pink.onBeforeCompile = (f => s => { f(s); s.vertexShader = 'varying vec3 vE;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vE=position;'); s.fragmentShader = 'varying vec3 vE; uniform vec3 uDark;\n' + s.fragmentShader.replace('#include <color_fragment>', 'float eh=vE.y/.13, ex=abs(vE.x)/(.075*(1.-eh)+.004), ez=abs(fract(eh*7.+ex*1.5)-.5)*2.; vec3 skinC=mix(vec3(.50,.25,.30),vec3(.20,.13,.19),smoothstep(.15,.85,eh)); diffuseColor.rgb=mix(skinC,uDark*.9,step(.60+.22*ez,ex));'); })(M.pink.onBeforeCompile); M.pink.customProgramCacheKey = () => 'pink'; // dusky skin, darker towards the tip, with jagged dark fur along the rim
M.ear.onBeforeCompile = (f => s => { f(s); s.vertexShader = 'varying float vH;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vH=position.y;'); s.fragmentShader = 'varying float vH; uniform vec3 uFrostC; uniform float uFrost;\n' + s.fragmentShader.replace('#include <color_fragment>', 'diffuseColor.rgb=mix(diffuseColor.rgb,uFrostC,uFrost*.85*smoothstep(.080,.092,vH));'); })(M.ear.onBeforeCompile); M.ear.customProgramCacheKey = () => 'ear';
function earGeo(inner) { const H = .154, W = .092, nv = 16, nu = inner ? 10 : 20, p = [], ix = []; const w = v => W * Math.pow(1 - v, .80) * (1 + .42 * Math.sin(Math.PI * Math.min(1, v * 1.15)) * (1 - v)) * (.70 + .30 * Math.min(1, v * 4.5)) + .001, front = (a, v) => -.030 * (1 - a * a) * (1 - v) * Math.min(1, v * 3 + .6) + .008;
  for (let i = 0; i <= nv; i++) { const v = inner ? lerp(.02, .84, i / nv) : i / nv, k = w(v) * (inner ? .68 * (1 - .18 * i / nv) : 1), z0 = -.030 * v * v + .012; for (let j = 0; j <= nu; j++) { if (inner) { const a = j / nu * 2 - 1; p.push(a * k, v * H - .01, front(a * .68, v) + z0 + .0025); } else { const t = j / nu; if (t <= .5) { const a = 1 - t * 4; p.push(a * k, v * H - .02, front(a, v) + z0); } else { const a = -1 + (t - .5) * 4; p.push(a * k, v * H - .02, -.074 * Math.sqrt(Math.max(0, 1 - a * a)) * (1 - v * .9) + z0 + .008); } } } }
  for (let i = 0; i < nv; i++) for (let j = 0; j < nu; j++) { const a = i * (nu + 1) + j, b = a + nu + 1; inner ? ix.push(a, a + 1, b, a + 1, b + 1, b) : ix.push(a, b, a + 1, a + 1, b, b + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); g.computeVertexNormals(); if (!inner) { const n = g.attributes.normal; for (let i = 0; i <= nv; i++) { const a = i * (nu + 1), b = a + nu; const q = V().fromBufferAttribute(n, a).add(V().fromBufferAttribute(n, b)).normalize(); n.setXYZ(a, ...q); n.setXYZ(b, ...q); } } return g; }
function spike(len, w) { const g = new THREE.ConeGeometry(w, len, 8, 5); g.translate(0, len / 2, 0); const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const t = p.getY(i) / len; p.setZ(i, p.getZ(i) * .45 + t * t * len * .18); } g.computeVertexNormals(); return g; }
function makeHeadParts() {
  const a = earGeo(0), b = earGeo(1); for (const s of [1, -1]) { const e = joint[s > 0 ? 'earL' : 'earR'], g = new THREE.Group(); g.name = 'earMesh'; e.add(g); rigid(g, a, M.ear); rigid(g, b, M.pink, 0); for (const [x, l, w, r] of [[-.030, .074, .022, .30], [-.008, .092, .024, .10], [.018, .070, .020, -.16]]) { const f = rigid(g, spike(l, w), M.fluff, 0); f.position.set(x * s, -.014, .008); f.rotation.z = r * s; } } // cream guard hairs growing up from the base
  const n = new THREE.SphereGeometry(1, 28, 20), p = n.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i), k = 1 - .30 * smoothstep(-y, -.2, 1); p.setXYZ(i, p.getX(i) * .034 * k, y * .023, p.getZ(i) * .024); } n.computeVertexNormals(); rigid(joint.nose, n, M.nose);
  const tg = new THREE.SphereGeometry(1, 20, 14), tp = tg.attributes.position; for (let i = 0; i < tp.count; i++) { const z = tp.getZ(i), x = tp.getX(i); tp.setXYZ(i, x * .026, tp.getY(i) * .0085 - Math.max(0, z) ** 2 * .020 + Math.abs(x) * .004, z * .078); } tg.computeVertexNormals(); tongue = rigid(joint.jaw, tg, M.tongue); tongue.position.set(0, .020, .085); const h = new THREE.Mesh(new THREE.SphereGeometry(1, 14, 10), M.shine); h.scale.set(.0105, .0042, .004); h.position.set(.008, .0135, .0185); h.rotation.x = -.6; joint.nose.add(h);
}

/* =====================================================================
   6. LIFESPAN: every proportion, colour and tempo is a smooth curve over age
   ===================================================================== */
const KEY = [0, .35, .8, 1.3, 2.0, 8.5, 12, 15]; //  years
const LIFE = {
  size:    [.40, .58, .80, .94, 1.00, 1.00, .99, .98],   // overall size
  head:    [1.26, 1.18, 1.03, .94, .88, .88, .88, .88], // head to body ratio
  leg:     [.52, .60, .80, .91, .87, .87, .865, .86],  // lanky spurt around 1.3 years
  limb:    [1.38, 1.36, 1.24, 1.18, 1.24, 1.24, 1.21, 1.18], // limb thickness
  paw:     [1.45, 1.42, 1.28, 1.14, 1.04, 1.04, 1.04, 1.04],
  chestW:  [1.10, 1.14, 1.22, 1.28, 1.56, 1.56, 1.53, 1.48], chestH: [1.00, 1.02, 1.10, 1.16, 1.36, 1.36, 1.33, 1.30],
  waist:   [1.22, 1.20, 1.20, 1.22, 1.42, 1.44, 1.44, 1.40],
  trunk:   [.74, .80, .92, .97, 1.00, 1.00, 1.00, 1.00],  // body length
  neckL:   [.56, .57, .61, .66, .64, .64, .635, .63], neckW: [.94, .97, 1.08, 1.18, 1.46, 1.46, 1.43, 1.38],
  muzzle:  [.45, .585, .95, 1.10, 1.17, 1.17, 1.17, 1.17], muzzleW: [.90, .90, .92, .94, 1.00, 1.00, 1.00, 1.00],
  eye:     [.80, .77, .72, .71, .70, .70, .69, .68],  // -33% from adolescence on
  eyeH:    [1.00, .98, .90, .84, .80, .80, .79, .78],  // almond: flatter with age
  dome:    [1.04, 1.04, 1.05, 1.08, 1.015, 1.015, 1.015, 1.015], headW: [1.08, 1.05, 1.01, 1.01, 1.03, 1.03, 1.03, 1.03],
  mask:    [.0, .12, .55, .85, 1.00, 1.00, 1.00, 1.00],
  ear:     [.80, .92, 1.10, 1.16, 1.12, 1.12, 1.12, 1.12], earOut: [.32, .26, .16, .12, .12, .13, .24, .30], earBack: [.02, .0, -.03, -.03, 0, 0, -.14, -.2],
  furCheek:[.30, .38, .60, .80, 1.05, 1.05, 1.03, 1.0], furMane: [.02, .10, .45, .72, 1.0, 1.0, .98, .95], furTail: [.10, .22, .55, .80, 1.05, 1.05, 1.00, .94],
  tailL:   [.50, .56, .76, .90, 1.00, 1.00, 1.00, 1.00], tailW: [.62, .66, .80, .88, 1.02, 1.02, .98, .94], tailCurl: [-.75, -.62, -.30, -.10, 0, 0, -.10, -.18], tailDrop: [.0, .0, .0, 0, 0, .02, .38, .62],
  headDrop:[0, 0, 0, -.02, 0, 0, .13, .19],
  jag:     [.35, .45, .75, .9, 1, 1, 1, 1], coat: [0, .12, .5, .8, 1, 1, 1, 1], frost: [0, 0, 0, 0, 0, 0, .62, 1],
  breath:  [2.5, 2.2, 1.7, 1.4, 1.15, 1.1, .85, .72], breathAmp: [.022, .021, .018, .016, .015, .015, .019, .021], // cycles per ~2π s
  wag:     [13, 12.5, 9.5, 7, 4.4, 4.2, 2.8, 2.2], wagAmp: [.36, .36, .30, .26, .20, .20, .15, .12],
  earRate: [1.1, 1.4, 1.7, 2.6, 3.4, 3.6, 5.5, 7], blinkLen: [.15, .15, .16, .16, .17, .18, .28, .34], bob: [1, 1, .55, .3, .12, .1, .03, 0], idle: [1.5, 1.45, 1.2, 1.05, 1, 1, .6, .45],
};
const P = {}, curve = (v, a) => { let i = 0; while (i < KEY.length - 2 && a > KEY[i + 1]) i++; return lerp(v[i], v[i + 1], smoothstep(a, KEY[i], KEY[i + 1])); };
let ageInYears = 3, eyeSet = 'Ice blue', eyeDrawn = '';
const L0 = {}; for (const s of 'LR') { L0['f' + s] = [REST['armU' + s], REST['armL' + s], REST['armP' + s]]; L0['h' + s] = [REST['legU' + s], REST['legL' + s], REST['legP' + s]]; }
function place(k, sx = 1, sy = sx, sz = sx) { const p = JOINTS[k][0]; joint[k].position.set((REST[k].x - REST[p].x) * sx, (REST[k].y - REST[p].y) * sy, (REST[k].z - REST[p].z) * sz); }
/* <<< GROWTH: how fast the pup shoots up. A medium dog has about 66% of its adult weight at 6 months and its full size at 12 (AKC, Salt et al. 2017).
   Heights are our estimate from those weights (cube root), as a share of adult height. form: which stage of the LIFE curves the body shows at that age; the chest fills until 18 months */
const GROWTH = { height: [[0, .34], [.153, .60], [.333, .80], [.5, .87], [.75, .95], [1, 1], [2, 1]], form: [[0, 0], [.153, .20], [.333, .50], [.5, .78], [.75, 1.08], [1, 1.3], [1.5, 2], [2, 2], [15, 15]] };
const track = (pts, x) => { for (let i = 1; i < pts.length; i++) if (x <= pts[i][0]) { const [x0, y0] = pts[i - 1], [x1, y1] = pts[i]; return lerp(y0, y1, clamp((x - x0) / (x1 - x0), 0, 1)); } return pts[pts.length - 1][1]; };
function updateAge(a) {
  ageInYears = a; const b = track(GROWTH.form, a); for (const k in LIFE) P[k] = curve(LIFE[k], b); const S = shape;
  if (a < 2) { const tall = (leg, paw, chest) => .86 + .05 * paw + .69 * leg - .74 + .19 * chest, end = k => LIFE[k][4]; P.size = track(GROWTH.height, a) * tall(end('leg'), end('paw'), end('chestH')) / tall(P.leg, P.paw, P.chestH); } // size is solved so the withers land on the height curve
  dog.scale.setScalar(P.size); P.dip = .12 * smoothstep(a, .5, 2.2); P.bodyY = .05 * P.paw + .69 * P.leg - .74; // paws always meet the ground
  joint.pelvis.position.set(0, REST.pelvis.y + P.bodyY, REST.pelvis.z * P.trunk); place('spine', 1, 1, P.trunk); place('chest', 1, 1, P.trunk); place('neck', 1, P.chestH, 1); place('head', 1, P.neckL, P.neckL);
  S.pelvis.scale.set(lerp(1, P.waist, .60), lerp(1, P.waist, .38), P.trunk); S.spine.scale.set(P.waist, lerp(1, P.waist, .62), P.trunk); S.neck.scale.set(P.neckW, P.neckL, P.neckW);
  const H = P.head; joint.head.scale.setScalar(H); // head keeps its own ratio to the body
  S.head.scale.set(P.headW, P.dome, 1); place('earL', P.headW, P.dome, 1); place('earR', P.headW, P.dome, 1); place('jaw'); S.jaw.scale.set(P.muzzleW, 1, P.muzzle);
  place('muzzle'); S.muzzle.scale.set(P.muzzleW, lerp(1, P.muzzleW, .6) + .10 * P.mask, P.muzzle); place('nose', 1, lerp(1, P.muzzleW, .6), P.muzzle); joint.nose.scale.setScalar(lerp(.86, 1, smoothstep(a, 0, 2)));
  for (const s of 'LR') { joint['ear' + s].children[1].scale.set(lerp(P.ear, 1, .45), P.ear, 1);
    for (const k of ['armU', 'armL', 'armP', 'legU', 'legL', 'legP']) S[k + s].scale.set(P.limb, P.leg, P.limb); place('armU' + s, lerp(1, P.chestW, .78), 1, 1); place('legU' + s, lerp(1, P.waist, .3), 1, P.trunk); for (const k of ['armL', 'armP', 'legL', 'legP']) place(k + s, 1, P.leg, P.leg); place('pawF' + s, 1, P.leg, P.leg); place('pawH' + s, 1, P.leg, P.leg); for (const k of ['pawF', 'pawH']) S[k + s].scale.setScalar(P.paw); }
  place('tail1', 1, 1, P.trunk); for (let i = 2; i < 6; i++) place('tail' + i, P.tailL); for (let i = 1; i < 6; i++) S['tail' + i].scale.set(P.tailW, P.tailL, P.tailW);
  U.uFur.value.set(P.furCheek, P.furMane, P.furTail); U.uJag.value = P.jag; U.uFrost.value = P.frost;
  U.uDark.value.set('#64748B').lerp(C('#2D3138'), P.coat); U.uWhite.value.set('#F3F3F2').lerp(C('#F1EFEA'), P.coat); M.ear.color.copy(U.uDark.value); M.fluff.color.copy(U.uWhite.value);
  refreshEyes(); paintEyes();
}
let wideNow = 0, joyNow = 0; function refreshEyes() { const grown = smoothstep(ageInYears, .4, 1.6); for (const s of [1, -1]) buildEye(s, P.eye * CONFIG.eyeScale * (1 + wideNow * .13 + joyNow * .25), .0025, eyeGeo[s > 0 ? 'L' : 'R'], grown, P.eyeH * (1 + wideNow * .06 + joyNow * .08)); }
function paintEyes() { const key = eyeSet + P.frost.toFixed(2) + wideNow; if (key === eyeDrawn) return; eyeDrawn = key; const [r, l] = EYES[eyeSet]; drawEye(eyeTex.R.image, IRIS[r], P.frost, -1, wideNow); drawEye(eyeTex.L.image, IRIS[l], P.frost, 1, wideNow); eyeTex.R.needsUpdate = eyeTex.L.needsUpdate = true; }

/* =====================================================================
   7. EXPRESSIONS: four faces, continuously blended
   ===================================================================== */
const FACE = { // targets per state. Angles in radians.
  //        brow: 0 keen..1 soft | lid: upper lid 0 open..1 shut | arc: ^ ^ eyes | jaw, tongue | blush | roll, pitch (down +), lean: head and neck | earBack, earOut both ears | earAsym: one up, one out | wide: eyes | wagS, wagA, breath: multipliers
  neutral: { brow: 0, lid: 0,   arc: 0, jaw: 0,   tongue: 0, blush: 0, roll: 0,    pitch: 0,    lean: 0,   earBack: 0,    earOut: 0,   earAsym: 0, wide: 0, wagS: 1,   wagA: 1,   breath: 1 },
  happy:   { brow: .45, lid: 0,   arc: 1, jaw: .27, tongue: 1, blush: 1, roll: 0,    pitch: -.10, lean: 0,   earBack: -.30, earOut: .14, earAsym: 0, wide: 0, wagS: 2.5, wagA: 2.5, breath: 1.5 },
  curious: { brow: .35, lid: -.1, arc: 0, jaw: 0,   tongue: 0, blush: 0, roll: .314, pitch: -.03, lean: .15, earBack: .05,  earOut: 0,   earAsym: 1, wide: 1, wagS: 1,   wagA: .8,  breath: 1 }, // 0.314 rad = 18 degrees
  sleepy:  { brow: 1, lid: .62, arc: 0, jaw: 0,   tongue: 0, blush: 0, roll: .04,  pitch: .16,  lean: .13, earBack: -.12, earOut: .34, earAsym: 0, wide: 0, wagS: .35, wagA: .45, breath: .55 },
};
Object.assign(FACE, { // extra faces used by the living dog
  asleep:  { ...FACE.sleepy, lid: 1.04, pitch: 0, lean: 0, roll: 0, brow: .8, wagS: .1, wagA: .05, breath: .42 },
  pant:    { ...FACE.neutral, brow: .35, jaw: .17, tongue: 1, earBack: -.12, earOut: .10, breath: 2.1, wagA: .8 },
  smile:   { ...FACE.neutral, brow: .45, jaw: .13, tongue: .8, blush: .5, wagS: 1.7, wagA: 1.7, breath: 1.2 },
  alert:   { ...FACE.neutral, brow: .15, wide: .8, earBack: .10, earOut: -.05, wagS: .6, wagA: .35 },
  sass:    { ...FACE.neutral, brow: -.15, lid: .34, earBack: -.22, earOut: .22, roll: -.10, wagS: .4, wagA: .3 },
  howl:    { ...FACE.neutral, brow: .5, lid: .58, jaw: .20, earBack: -.38, earOut: .10, breath: .8, wagA: .6 },
  bliss:   { ...FACE.sleepy, lid: .74, pitch: .04, lean: .05, roll: .16, blush: .6, wagS: .7, wagA: .8, breath: .6 },
});
let expression = 'neutral'; const X = { ...FACE.neutral };
function setExpression(state) { if (FACE[state]) expression = state; }
function blendFace(dt) { const E = CONFIG.expression, k = 1 - Math.exp(-dt * (expression === 'sleepy' ? E.sleepyBlend : E.blend)); for (const n in X) X[n] = lerp(X[n], FACE[expression][n], k);
  U.uHappy.value = X.arc; U.uDroop.value = .55 * smoothstep(X.lid, .05, .6); // sleepy lids sag at the outer corner
  U.uBlush.value = X.blush; U.uMask.value = P.mask * (1 - .9 * smoothstep(X.arc, .1, .9)); U.uMaskL.value = P.mask * (1 - smoothstep(X.arc, .1, .6)); // the frame opens up so ^ ^ stays readable
  U.uBrow.value.set(lerp(.18, .12, P.mask) - X.brow * lerp(.75, .5, P.mask), X.wide * .008 + X.arc * .005); U.uMouth.value = smoothstep(X.jaw + voice.jaw + body.chew, .015, .07);
  const w = Math.round(X.wide * 6) / 6, j = Math.round(X.arc * 6) / 6; if (w !== wideNow || j !== joyNow) { wideNow = w; joyNow = j; refreshEyes(); paintEyes(); }
  // the jaw swings on a hinge below the ear, not around its own middle
  const hy = -.026, hz = .060, a = clamp(X.jaw + voice.jaw + body.chew, 0, .46) * (1 + .10 * Math.sin(A.breath * 5) * X.tongue), c = Math.cos(a), n = Math.sin(a), B = REST.jaw, Hd = REST.head; joint.jaw.rotation.x = a; joint.jaw.position.set(0, B.y - Hd.y - hy + (hy * c - hz * n), B.z - Hd.z - hz + (hy * n + hz * c)); tongue.visible = X.jaw + body.chew > .05; tongue.scale.set(1, 1, lerp(.55, 1, X.tongue) * P.muzzle * .92); tongue.position.z = .085 * P.muzzle; }

