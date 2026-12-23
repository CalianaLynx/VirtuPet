/* Anjing 3D prosedural: bentuk dipahat dari fungsi jarak (SDF), dirangkai ke tulang,
   lalu ditumbuhi bulu berlapis. Semua ukuran memakai satuan H = tinggi pundak. */
(function () {
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const lerp = (a, b, t) => a + (b - a) * t;
  const ss = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
  const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1);
  const JAW_REST = 0.42; // mulut dipahat terbuka supaya bibir atas dan bawah terpisah

  // Interpolasi tabel [umur bulan, nilai]
  function curve(tab, x) {
    if (x <= tab[0][0]) return tab[0][1];
    for (let i = 1; i < tab.length; i++) if (x <= tab[i][0]) {
      const [a, va] = tab[i - 1], [b, vb] = tab[i];
      return lerp(va, vb, (x - a) / (b - a));
    }
    return tab[tab.length - 1][1];
  }

  /* ---------- proporsi menurut umur ---------- */
  function dims(m) {
    const c = (...v) => curve([[2, v[0]], [4, v[1]], [7, v[2]], [16, v[3]]], m);
    const leg = c(.71, .92, 1.04, 1);          // panjang kaki relatif
    const hs = c(.300, .248, .208, .194);      // ukuran kepala
    const fat = c(1.30, 1.08, .92, 1.03);           // tebal badan
    const bone = c(1.42, 1.28, 1.1, 1);        // tebal kaki
    const paw = c(1.45, 1.36, 1.14, 1);
    const muz = c(.46, .76, .94, 1);
    const ear = c(.80, 1.0, 1.08, 1);
    const skull = c(1.12, 1.05, 1.0, 1);
    const tail = c(.62, .82, .95, 1);
    const fluff = c(.80, .72, .82, 1);
    const len = c(.90, .93, .98, .97);
    const top = 1 - .02;
    const shY = .66 * leg, hipY = .74 * leg;
    const cr = .185 * fat, cy = top - .245 * fat - .02;
    return { m, leg, hs, fat, bone, paw, muz, ear, skull, tail, fluff, len, shY, hipY, cr, cy };
  }

  function restJoints(d) {
    const L = d.len, J = {};
    J.pelvis = V(0, d.hipY + .055, -.40 * L);
    J.chest = V(0, d.cy, .17 * L);
    J.spine = V(0, (J.pelvis.y + J.chest.y) / 2 + .02, -.12 * L);
    J.neck = V(0, d.cy + .10, .29 * L);
    const nl = .16 + .55 * d.hs;
    J.head = V(0, J.neck.y + nl * .74, J.neck.z + nl * .66);
    const h = (x, y, z) => V(J.head.x + x * d.hs, J.head.y + y * d.hs, J.head.z + z * d.hs);
    J.jaw = h(0, -.26, .10);
    J.earL = h(.31, .36, -.14); J.earR = h(-.31, .36, -.14);
    const tl = .125 * d.tail; let p = V(0, d.hipY + .10, -.55 * L), a = 2.5;
    J.tail = [p.clone()];
    for (let i = 0; i < 5; i++) { a -= [0, .55, .5, .45, .4][i] || 0; p = p.clone().add(V(0, Math.sin(a) * tl, Math.cos(a) * tl)); J.tail.push(p); }
    for (const [s, x] of [['L', 1], ['R', -1]]) {
      const fx = .115 * (.5 + .5 * d.fat) * x, hx = .115 * (.6 + .4 * d.fat) * x;
      J['fs' + s] = V(fx, d.shY, .27 * L);
      J['fe' + s] = V(fx, .455 * d.leg, .185 * L);
      J['fw' + s] = V(fx, .165 * d.leg, .215 * L);
      J['fp' + s] = V(fx, .045 * d.paw, .245 * L + .03 * d.paw);
      J['hs' + s] = V(hx, d.hipY, -.42 * L);
      J['hk' + s] = V(hx, .47 * d.leg, -.30 * L);
      J['hh' + s] = V(hx, .235 * d.leg, -.535 * L);
      J['hp' + s] = V(hx, .045 * d.paw, -.50 * L + .025 * d.paw);
    }
    return J;
  }

  const BONES = ['pelvis', 'spine', 'chest', 'neck', 'head', 'jaw', 'earL', 'earR', 'tail0', 'tail1', 'tail2', 'tail3', 'tail4',
    'fsL', 'feL', 'fwL', 'fsR', 'feR', 'fwR', 'hsL', 'hkL', 'hhL', 'hsR', 'hkR', 'hhR', 'ftL', 'ftR', 'htL', 'htR'];
  const BI = Object.fromEntries(BONES.map((b, i) => [b, i]));

  /* ---------- pahatan SDF ---------- */
  function sculpt(d, J) {
    const P = [];
    const cap = (bone, a, b, ra, rb, k, o) => P.push(Object.assign({ t: 0, b: BI[bone], ax: a.x, ay: a.y, az: a.z, dx: b.x - a.x, dy: b.y - a.y, dz: b.z - a.z, ra, rb, k }, o));
    const ell = (bone, c, rx, ry, rz, k, rot, o) => { const s = Math.sin(rot || 0), q = Math.cos(rot || 0); P.push(Object.assign({ t: 1, b: BI[bone], ax: c.x, ay: c.y, az: c.z, rx, ry, rz, s, c: q, k }, o)); };
    const L = d.len, f = d.fat, hs = d.hs;
    // badan
    ell('chest', V(0, d.cy - .005, .17 * L), .150 * f, .205 * f, .235 * L, .05, .12);
    ell('chest', V(0, d.cy - .05, .31 * L), .105 * f, .145 * f, .11, .07, 0);
    ell('spine', V(0, d.cy + .035, -.12 * L), .128 * f, .150 * f, .25 * L, .09, -.03);
    ell('pelvis', V(0, d.hipY + .055, -.39 * L), .128 * f, .148 * f, .175 * L, .08, .1);
    // leher
    const nb = V(0, d.cy + .07, .25 * L), nt = V(0, J.head.y - .12 * hs, J.head.z - .22 * hs);
    cap('neck', nb, nt, .158 * f, .60 * hs, .08);
    // kaki depan
    for (const s of ['L', 'R']) {
      const x = s === 'L' ? 1 : -1, b = d.bone;
      const S = J['fs' + s], E = J['fe' + s], W = J['fw' + s], F = J['fp' + s];
      cap('chest', V(S.x * .75, d.cy + .10, .20 * L), S, .07 * f, .078 * f, .05, { side: x });
      cap('fs' + s, S, E, .078 * f, .054 * b, .045, { side: x });
      cap('fe' + s, E, W, .050 * b, .034 * b, .03, { side: x });
      cap('fw' + s, W, V(F.x, F.y + .012, F.z - .03 * d.paw), .034 * b, .036 * b, .02, { side: x });
      ell('ft' + s, V(F.x, F.y - .006, F.z), .046 * d.paw, .036 * d.paw, .058 * d.paw, .018, 0, { side: x });
      for (const q of [-1.5, -.5, .5, 1.5]) ell('ft' + s, V(F.x + q * .021 * d.paw, F.y - .010, F.z + (.046 - Math.abs(q) * .008) * d.paw), .0145 * d.paw, .025 * d.paw, .026 * d.paw, .006, 0, { side: x });
      const H = J['hs' + s], K = J['hk' + s], C = J['hh' + s], G = J['hp' + s];
      cap('hs' + s, V(H.x * .85, H.y + .02, H.z), K, .118 * f, .070 * b, .06, { side: x });
      cap('hs' + s, V(H.x * .9, H.y - .06, H.z - .06), V(K.x, K.y - .02, K.z - .07), .085 * f, .045 * b, .05, { side: x });
      cap('hk' + s, K, C, .060 * b, .030 * b, .035, { side: x });
      cap('hh' + s, C, V(G.x, G.y + .012, G.z - .02 * d.paw), .031 * b, .034 * b, .02, { side: x });
      ell('ht' + s, V(G.x, G.y - .006, G.z), .043 * d.paw, .034 * d.paw, .056 * d.paw, .018, 0, { side: x });
      for (const q of [-1.5, -.5, .5, 1.5]) ell('ht' + s, V(G.x + q * .0195 * d.paw, G.y - .010, G.z + (.044 - Math.abs(q) * .008) * d.paw), .0135 * d.paw, .024 * d.paw, .025 * d.paw, .006, 0, { side: x });
    }
    // ekor
    for (let i = 0; i < 5; i++) { const r = [.045, .040, .038, .034, .026, .012]; cap('tail' + i, J.tail[i], J.tail[i + 1], r[i], r[i + 1], .025); }
    // kepala
    const hp = (x, y, z) => V(J.head.x + x * hs, J.head.y + y * hs, J.head.z + z * hs);
    const sk = d.skull, mz = d.muz;
    ell('head', hp(0, .08, -.12), .50 * hs * sk, .46 * hs * sk, .56 * hs, .05 * hs, 0);
    for (const x of [1, -1]) {
      ell('head', hp(.27 * x, -.17, .02), .27 * hs * sk, .29 * hs, .36 * hs, .16 * hs, 0);
      ell('head', hp(.20 * x, .22, .30), .17 * hs, .12 * hs, .17 * hs, .12 * hs, .3);
    }
    const mEnd = .46 + .60 * mz;
    cap('head', hp(0, -.09, .34), hp(0, -.125, mEnd), .285 * hs, .185 * hs, .16 * hs);
    for (const x of [1, -1]) cap('head', hp(.10 * x, -.20, .40), hp(.075 * x, -.215, mEnd - .01), .185 * hs, .135 * hs, .07 * hs);
    // rahang bawah, diputar terbuka di engsel
    const jr = (x, y, z) => { const s = Math.sin(JAW_REST), c = Math.cos(JAW_REST); const yy = y + .26, zz = z - .10; return hp(x, -.26 + yy * c - zz * s, .10 + yy * s + zz * c); };
    P.push({ jawStart: 1 });
    for (const x of [1, -1]) cap('jaw', jr(.13 * x, -.36, .16), jr(.045 * x, -.405, mEnd - .09), .115 * hs, .088 * hs, .07 * hs);
    // telinga
    for (const x of [1, -1]) P.push({ t: 2, b: BI[x > 0 ? 'earL' : 'earR'], x, side: x, k: .06 * hs, ox: J.head.x + .30 * x * hs, oy: J.head.y + .36 * hs, oz: J.head.z - .16 * hs, h: .66 * hs * d.ear, w: .30 * hs * (.6 + .4 * d.ear) * sk, th: .038 * hs });
    const eyes = [1, -1].map(x => hp(.250 * x * sk, .10, .362));
    return { P, hp, jr, mEnd, eyes, eyeR: .108 * hs * lerp(1, 1.14, ss(8, 2, d.m)) };
  }

  function earLocal(p, x, y, z) { // koordinat lokal telinga: u samping, v tinggi, w depan
    let lx = (x - p.ox) * p.x, ly = y - p.oy, lz = z - p.oz;
    const a = .16, ca = Math.cos(a), sa = Math.sin(a);           // miring keluar
    let u = lx * ca - ly * sa, v = lx * sa + ly * ca;
    const b = .35, cb = Math.cos(b), sb = Math.sin(b);           // menghadap depan-luar
    return [u * cb - lz * sb, v, u * sb + lz * cb];
  }
  function primDist(p, x, y, z) {
    if (p.t === 0) {
      const px = x - p.ax, py = y - p.ay, pz = z - p.az;
      const h = clamp((px * p.dx + py * p.dy + pz * p.dz) / (p.dx * p.dx + p.dy * p.dy + p.dz * p.dz), 0, 1);
      return Math.hypot(px - p.dx * h, py - p.dy * h, pz - p.dz * h) - (p.ra + (p.rb - p.ra) * h);
    }
    if (p.t === 1) {
      const px = x - p.ax, qy = y - p.ay, qz = z - p.az, py = qy * p.c + qz * p.s, pz = -qy * p.s + qz * p.c;
      const k0 = Math.hypot(px / p.rx, py / p.ry, pz / p.rz), k1 = Math.hypot(px / (p.rx * p.rx), py / (p.ry * p.ry), pz / (p.rz * p.rz));
      return k1 < 1e-9 ? -Math.min(p.rx, p.ry, p.rz) : k0 * (k0 - 1) / k1;
    }
    const [u, v, w] = earLocal(p, x, y, z), t = clamp(v / p.h, 0, 1);
    const half = p.w * Math.pow(1 - t, .72) * (1 + .25 * t) + .004;
    const bowl = w + (.55 * p.w) * (u * u) / (p.w * p.w) * (1 - t * .5) - .10 * p.w; // cekung ke depan
    const du = Math.abs(u) - half, dv = Math.max(v - p.h, -.25 * p.h - v), dw = Math.abs(bowl) - p.th * (1 - .55 * t);
    const a = Math.max(du * .85, 0), b = Math.max(dv, 0), c = Math.max(dw, 0);
    return (Math.hypot(a, b, c) + Math.min(Math.max(du, dv, dw), 0)) * .75 - .004;
  }
  const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * .25; };
  const smax = (a, b, k) => -smin(-a, -b, k);

  function makeField(S) {
    const A = [], B = []; let jaw = false;
    for (const p of S.P) { if (p.jawStart) { jaw = true; continue; } (p.t !== 2 && jaw ? B : A).push(p); }
    const e = S.eyes, er = S.eyeR;
    return (x, y, z) => {
      let d = 9;
      for (const p of A) d = smin(d, primDist(p, x, y, z), p.k);
      let j = 9; for (const p of B) j = smin(j, primDist(p, x, y, z), p.k);
      // rahang hanya menyatu halus di dekat engsel
      const hz = (z - S.hinge.z) / S.hs;
      d = smin(d, j, lerp(.14, .012, ss(.18, .5, hz)) * S.hs);
      for (const c of e) d = smax(d, -(Math.hypot(x - c.x, y - c.y, z - c.z) - er * .98), .03 * S.hs);
      return d;
    };
  }

  /* ---------- jaring permukaan (surface nets) ---------- */
  function nets(field, min, max, cell, keep) {
    const nx = Math.ceil((max.x - min.x) / cell) + 1, ny = Math.ceil((max.y - min.y) / cell) + 1, nz = Math.ceil((max.z - min.z) / cell) + 1;
    const G = new Float32Array(nx * ny * nz).fill(1), at = (i, j, k) => i + nx * (j + ny * k), B = 4;
    for (let k = 0; k < nz; k += B) for (let j = 0; j < ny; j += B) for (let i = 0; i < nx; i += B) {
      const h = cell * B / 2, c = field(min.x + i * cell + h, min.y + j * cell + h, min.z + k * cell + h);
      if (Math.abs(c) > cell * B * 1.5) { if (c < 0) for (let c3 = k; c3 < Math.min(k + B, nz); c3++) for (let b = j; b < Math.min(j + B, ny); b++) for (let a = i; a < Math.min(i + B, nx); a++) G[at(a, b, c3)] = -1; continue; }
      for (let c3 = k; c3 < Math.min(k + B, nz); c3++) for (let b = j; b < Math.min(j + B, ny); b++) for (let a = i; a < Math.min(i + B, nx); a++)
        G[at(a, b, c3)] = field(min.x + a * cell, min.y + b * cell, min.z + c3 * cell);
    }
    const id = new Int32Array(nx * ny * nz).fill(-1), pos = [], idx = [];
    for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
      let n = 0, sx = 0, sy = 0, sz = 0; const g = [];
      for (let c = 0; c < 8; c++) g.push(G[at(i + (c & 1), j + (c >> 1 & 1), k + (c >> 2))]);
      for (let a = 0; a < 8; a++) for (const bit of [1, 2, 4]) { const b = a | bit; if (b === a) continue; if (g[a] < 0 !== g[b] < 0) { const t = g[a] / (g[a] - g[b]); sx += (a & 1) + (bit === 1 ? t : 0); sy += (a >> 1 & 1) + (bit === 2 ? t : 0); sz += (a >> 2) + (bit === 4 ? t : 0); n++; } }
      if (!n) continue;
      id[at(i, j, k)] = pos.length / 3; pos.push(min.x + (i + sx / n) * cell, min.y + (j + sy / n) * cell, min.z + (k + sz / n) * cell);
    }
    const quad = (a, b, c, e, flip) => { if (a < 0 || b < 0 || c < 0 || e < 0) return; const m = (a + b * 0) * 3; if (keep && !keep(pos[m], pos[m + 1], pos[m + 2])) return; flip ? idx.push(a, c, b, a, e, c) : idx.push(a, b, c, a, c, e); };
    for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
      const s = G[at(i, j, k)] < 0;
      if (s !== G[at(i + 1, j, k)] < 0) quad(id[at(i, j - 1, k - 1)], id[at(i, j, k - 1)], id[at(i, j, k)], id[at(i, j - 1, k)], !s);
      if (s !== G[at(i, j + 1, k)] < 0) quad(id[at(i - 1, j, k - 1)], id[at(i - 1, j, k)], id[at(i, j, k)], id[at(i, j, k - 1)], !s);
      if (s !== G[at(i, j, k + 1)] < 0) quad(id[at(i - 1, j - 1, k)], id[at(i, j - 1, k)], id[at(i, j, k)], id[at(i - 1, j, k)], !s);
    }
    return { pos, idx };
  }

  /* ---------- warna bulu: 0 putih, 1 mantel gelap ---------- */
  function paintHead(hx, hy, hz, d, S) {
    const ax = Math.abs(hx) / d.skull;
    // batas topeng: gelap di dahi, turun di sisi mata ke pipi luar
    let line = .19 - .55 * ss(.26, .56, ax) + .02;
    line += .09 * ss(.42, .1, Math.abs(ax - .24));                 // alis putih melengkung
    let m = ss(line - .06, line + .06, hy + .10 * ss(.1, -.4, hz));
    m = Math.max(m, ss(.42, .56, ax) * ss(-.60, -.22, hy) * ss(.34, .04, hz));
    // garis gelap di tengah dahi, meruncing di antara mata
    const w = lerp(.10, .035, ss(.36, .02, hy));
    const stripe = ss(w + .03, w - .03, ax) * ss(.0, .14, hy) * ss(.72, .4, hz);
    m = Math.max(m, stripe * .95);
    // jalur putih tipis di kiri kanan garis tengah
    const blaze = ss(.055, .02, Math.abs(ax - .135)) * ss(.50, .30, hy) * ss(-.05, .15, hz);
    m *= 1 - .75 * blaze;
    m = Math.max(m, ss(-.12, -.42, hz) * ss(-.62, -.2, hy) * 1.1);
    m *= ss(.62, .40, hz + (hy < .02 ? .4 : 0));
    return clamp(Math.max(m, stripe * .9 * ss(.75, .5, hz)), 0, 1.05);
  }

  /* ---------- bangun geometri ---------- */
  function buildGeometry(d, J, detail) {
    const S = sculpt(d, J); S.hs = d.hs; S.hinge = J.jaw;
    const field = makeField(S), hs = d.hs;
    const nd = J.head.clone().sub(J.neck).normalize(), mid = J.neck.clone().lerp(J.head, .55);
    const side = (x, y, z) => (x - mid.x) * nd.x + (y - mid.y) * nd.y + (z - mid.z) * nd.z;
    const cb = .0245 / detail, ch = .064 * hs / detail;
    const tailTop = Math.max(...J.tail.map(t => t.y)), tailZ = Math.min(...J.tail.map(t => t.z));
    const body = nets(field, V(-.30, -.03, Math.min(tailZ, -.72) - .08), V(.30, Math.max(J.head.y, tailTop + .06), .56), cb, (x, y, z) => side(x, y, z) < cb * .9);
    const head = nets(field, V(-.85 * hs, J.head.y - 1.15 * hs, J.head.z - .95 * hs), V(.85 * hs, J.head.y + 1.35 * hs, J.head.z + 1.45 * hs), ch, (x, y, z) => side(x, y, z) > -ch * 1.5);
    const pos = body.pos.concat(head.pos), off = body.pos.length / 3, idx0 = body.idx.concat(head.idx.map(i => i + off));
    // buang titik yang tidak dipakai
    const map = new Int32Array(pos.length / 3).fill(-1), P = [], idx = []; let n = 0;
    for (const i of idx0) { if (map[i] < 0) { map[i] = n++; P.push(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]); } idx.push(map[i]); }
    const N = new Float32Array(n * 3), si = new Uint16Array(n * 4), sw = new Float32Array(n * 4), aux = new Float32Array(n * 4), flow = new Float32Array(n * 3), kind = new Float32Array(n * 3);
    const prims = S.P.filter(p => !p.jawStart), e = .0025;
    for (let v = 0; v < n; v++) {
      let x = P[v * 3], y = P[v * 3 + 1], z = P[v * 3 + 2], gx, gy, gz;
      for (let it = 0; it < 2; it++) {
        const f0 = field(x, y, z);
        gx = field(x + e, y, z) - field(x - e, y, z); gy = field(x, y + e, z) - field(x, y - e, z); gz = field(x, y, z + e) - field(x, y, z - e);
        const l = Math.hypot(gx, gy, gz) || 1; gx /= l; gy /= l; gz /= l;
        if (it === 0) { const c = clamp(f0, -.008, .008); x -= gx * c; y -= gy * c; z -= gz * c; }
      }
      P[v * 3] = x; P[v * 3 + 1] = y; P[v * 3 + 2] = z; N[v * 3] = gx; N[v * 3 + 1] = gy; N[v * 3 + 2] = gz;
      // bobot tulang
      const acc = new Map(); let best = 9; const ds = prims.map(p => { let q = primDist(p, x, y, z); if (p.side && p.side * x < 0) q += .3; if (q < best) best = q; return q; });
      const hx = (x - J.head.x) / hs, hy = (y - J.head.y) / hs, hz = (z - J.head.z) / hs, isHead = side(x, y, z) > 0;
      const soft = isHead && hz > .15 ? .012 * hs * 4 : .022;
      ds.forEach((q, i) => { const w = Math.exp(-(q - best) / soft); if (w > .02) { const b = prims[i].b; acc.set(b, Math.max(acc.get(b) || 0, w)); } });
      const top = [...acc].sort((a, b) => b[1] - a[1]).slice(0, 4), sum = top.reduce((a, b) => a + b[1], 0);
      top.forEach(([b, w], i) => { si[v * 4 + i] = b; sw[v * 4 + i] = w / sum; });
      const bone = BONES[top[0][0]];
      // oklusi
      let ao = 0; for (const q of [.03, .08, .16]) ao += clamp((q - field(x + gx * q, y + gy * q, z + gz * q)) / q, 0, 1); ao = 1 - .30 * ao;
      // warna, panjang, dan arah bulu
      let mask = 0, len = .05, kd = 0, mouth = 0, fx = 0, fy = -.25, fz = -1;
      if (bone === 'head' || bone === 'jaw' || bone.startsWith('ear')) {
        mask = paintHead(hx, hy, hz, d, S);
        len = lerp(.035, .16, ss(.45, -.15, hz) * ss(.55, -.25, hy)) + .07 * ss(.35, -.35, hz);
        len *= hs * lerp(1, 1.15, ss(6, 2, d.m)); fy = -.15; 
        const muz = ss(.45, .8, hz); len *= 1 - .45 * muz;
        for (const c of S.eyes) len *= ss(S.eyeR * .90, S.eyeR * 1.7, Math.hypot(x - c.x, y - c.y, z - c.z));
        let dl = 9; for (const c of S.eyes) dl = Math.min(dl, Math.hypot(x - c.x, (y - c.y) * 1.25, z - c.z));
        mask = Math.max(mask, 1.1 * ss(S.eyeR * 1.32, S.eyeR * 1.0, dl)); // celak mata
        // bagian dalam mulut dan bibir
        const inward = bone === 'jaw' ? gy : -gy;
        if (bone === 'head' ? hy < -.24 : bone === 'jaw') { mouth = ss(.02, .92, inward) * (bone === 'jaw' ? 1 - ss(.25, .6, gz) : 1) * ss(.30, .42, hz); len *= 1 - ss(.22, .45, mouth); }
        if (bone.startsWith('ear')) {
          const p = prims.find(q => q.t === 2 && q.b === BI[bone]), [u, vv, w] = earLocal(p, x, y, z), t = vv / p.h;
          const facing = -Math.sin(.35) * gx * p.x + Math.cos(.35) * gz; fz = 0; fy = 1; fx = 0;
          if (facing > .15 && Math.abs(u) < p.w * Math.pow(Math.max(0, 1 - t), .72) * .95) { mask = 0; kd = t < .85 && Math.abs(u) < p.w * .55 * (1 - t) + .002 ? 1 : 0; len = .10 * hs * (1 - t * .6); }
          else { mask = 1; len = .055 * hs; }
        }
      } else if (bone.startsWith('tail')) {
        const i = +bone[4], a = J.tail[i], b = J.tail[i + 1], dir = b.clone().sub(a).normalize();
        fx = dir.x; fy = dir.y; fz = dir.z; len = (.045 + .035 * Math.min(i, 3)) * lerp(.55, 1, ss(2, 8, d.m)) * (i === 4 ? .95 : 1);
        // sisi luar gelap, sisi dalam putih
        const out = gz * -dir.y + gy * dir.z; mask = ss(-.55, .2, -out + .15); if (i >= 4) mask = Math.max(mask, .85);
        if (dir.y > .3 && gz > .3) mask *= .35;
      } else {
        const up = gy, h = (y - (d.cy - .02)) / (.22 * d.fat);
        mask = ss(-.55, .25, h + .25 * up);
        const front = ss(.24, .42, z / d.len);
        mask *= 1 - front * ss(-.1, .45, gz + .3 * -gy);                // dada putih
        const band = ss(.16, .06, Math.abs(h - .28 - .4 * front)) * front * .62; mask = Math.max(mask, band * .9); // pita abu di leher
        len = .052 + .03 * ss(-.1, .4, z) * ss(.45, .1, Math.abs(h)) + .012 * up;
        if (bone === 'neck') { len = .080; mask = (.86 + .2 * gy) * ss(.50, .0, -.45 * gy + .88 * gz); mask = Math.max(mask, .55 * ss(.055, .02, Math.abs(y - J.neck.y - .02 + .10 * Math.abs(x) / .15))); }
        else mask *= .76 + .30 * ss(.35, .95, gy);
        if (bone === 'pelvis') len = .060;
        if (gy < -.6) len *= .7;
        const legB = /^(f[sewt]|h[skht])/.exec(bone);
        if (legB) {
          const t = legB[1][1], frontLeg = legB[1][0] === 'f'; fy = -1; fz = -.25;
          if (t === 's') { len = frontLeg ? .042 : .055; const hh = y / (frontLeg ? d.shY : d.hipY); mask = ss(frontLeg ? .80 : .62, frontLeg ? 1.08 : .98, hh + .1 * Math.abs(gx)) * (frontLeg ? .5 : .74 + .32 * ss(.3, .95, gy)); if (gz < -.3 && !frontLeg) len = .072; }
          else { mask = 0; len = t === 'e' || t === 'k' ? lerp(.018, .030, ss(.12, .4, y)) + (gz < -.4 ? .012 : 0) : .015; if (y < .10 * d.paw) len = .014 * d.paw; if (t === 'k') mask = .55 * ss(.30, .45, y) * ss(-.2, .5, Math.abs(gx) + (-gz) * .3); }
          if (y < .018 * d.paw && gy < -.6) { kd = 4; len = .001; }
        }
      }
      if (!bone.startsWith('tail') && !isHead) len *= d.fluff;
      const dt = fx * gx + fy * gy + fz * gz; fx -= gx * dt; fy -= gy * dt; fz -= gz * dt; const fl = Math.hypot(fx, fy, fz) || 1;
      flow[v * 3] = fx / fl; flow[v * 3 + 1] = fy / fl; flow[v * 3 + 2] = fz / fl;
      aux[v * 4] = clamp(mask, 0, 1.1); aux[v * 4 + 1] = Math.max(0, len); aux[v * 4 + 2] = ao; aux[v * 4 + 3] = isHead ? 1 : 0; kind[v * 3] = kd === 1 ? 1 : 0; kind[v * 3 + 1] = mouth; kind[v * 3 + 2] = kd === 4 ? 1 : 0;
    }
    return { S, n, idx, attrs: { position: [new Float32Array(P), 3], normal: [N, 3], skinIndex: [si, 4], skinWeight: [sw, 4], aux: [aux, 4], flow: [flow, 3], kind: [kind, 3] } };
  }

  /* ---------- bahan bulu ---------- */
  const COATS = {
    abu: { name: 'Abu hitam', root: '#b9b7b6', tip: '#25262b', white: '#f4f1ec' },
    hitam: { name: 'Hitam putih', root: '#5b5a5f', tip: '#101115', white: '#f5f3ef' },
    merah: { name: 'Merah tembaga', root: '#d9b08c', tip: '#8a4a26', white: '#f7f1e8' },
    perak: { name: 'Perak', root: '#dedcd9', tip: '#77787d', white: '#f6f4f0' }
  };
  function furMaterial(U) {
    const m = new THREE.MeshLambertMaterial({ color: 0xffffff, alphaToCoverage: true });
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, U);
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
        attribute float aShell; attribute vec4 aux; attribute vec3 flow; attribute vec3 kind;
        uniform float uTime, uFluff, uWind; varying vec3 vRest; varying float vS; varying vec3 vKind; varying vec4 vAux;`)
        .replace('#include <begin_vertex>', `vec3 transformed = position;
        vS = aShell; vAux = aux; vKind = kind; vRest = position;
        float L = aux.y * uFluff;
        float sway = sin(uTime*1.7 + position.z*9. + position.x*7.)*uWind;
        vec3 dir = normalize(normal*(1.-.38*aShell) + flow*(.25+.75*aShell) + vec3(sway,-.10*aShell,0.));
        transformed += dir * L * aShell;`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
        uniform vec3 uRoot, uTip, uWhite; uniform float uDens, uWarm, uDirt, uWet, uJaw; varying vec3 vRest; varying float vS; varying vec3 vKind; varying vec4 vAux;
        vec3 h3(vec3 p){ p=fract(p*vec3(.1031,.1030,.0973)); p+=dot(p,p.yxz+33.33); return fract((p.xxy+p.yxx)*p.zyx); }
        float n3(vec3 p){ vec3 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
          float a=mix(mix(h3(i).x,h3(i+vec3(1,0,0)).x,f.x),mix(h3(i+vec3(0,1,0)).x,h3(i+vec3(1,1,0)).x,f.x),f.y);
          float b=mix(mix(h3(i+vec3(0,0,1)).x,h3(i+vec3(1,0,1)).x,f.x),mix(h3(i+vec3(0,1,1)).x,h3(i+vec3(1,1,1)).x,f.x),f.y); return mix(a,b,f.z); }`)
        .replace('#include <color_fragment>', `
        float dens = uDens * mix(1., 1.9, vAux.w);
        vec3 q = vRest*dens; vec3 c = floor(q); vec3 r = h3(c+17.);
        float strand = r.x; float d = length(fract(q)-.5-(r-.5)*.45);
        float clump = n3(vRest*dens*.16);
        float alpha = 1.;
        if (vS > .001) {
          float hgt = mix(.55,1.,strand)*mix(.72,1.05,clump);
          float rad = mix(.76,.15, pow(clamp(vS/hgt,0.,1.),1.15));
          if (vS > hgt || vAux.y < .0015) discard;
          alpha = smoothstep(rad, rad-.16, d);
          if (alpha < .25) discard;
        }
        float mk = smoothstep(.30,.70, vAux.x + (strand-.5)*.34 + (clump-.5)*.22);
        vec3 rootC = mix(uWhite*.90, uRoot, mk);
        vec3 tipC = mix(uWhite, uTip, mk);
        float band = smoothstep(.12,.80, vS + (r.y-.5)*.5);
        float core = smoothstep(.72,1.02, vAux.x + (clump-.5)*.25); // punggung paling gelap, rusuk lebih abu
        tipC = mix(mix(tipC, uRoot, .42*mk), tipC, core);
        vec3 col = mix(mix(rootC, tipC, .65*core), tipC, max(band, core*.75));
        col = mix(col, col*vec3(1.10,.93,.76), uWarm*mk);
        col *= .84 + .32*r.z;
        col *= mix(.50, 1.05, pow(vS,.6)) * mix(.42,1.,vAux.z);
        col = mix(col, vec3(.72,.47,.43), .62*(1.-vS)*vKind.x);
        col = mix(col, vec3(.035,.033,.035), smoothstep(.50,.62,vKind.y));
        col = mix(col, mix(vec3(.02),vec3(.34,.10,.11)*mix(.35,1.,vAux.z),uJaw), smoothstep(.72,.82,vKind.y));
        col = mix(col, vec3(.07,.06,.065), smoothstep(.4,.7,vKind.z));
        col = mix(col, col*vec3(.62,.50,.38), uDirt*smoothstep(.55,.0,vRest.y)*(.5+.5*clump));
        col *= 1.-.35*uWet;
        diffuseColor.rgb = col; diffuseColor.a = alpha;`)
        // bulu tidak memantul keras: cahaya dibungkus supaya bayangan lembut
        .replace('#include <opaque_fragment>', `
        vec3 vv = normalize(vViewPosition); float rim = pow(1.-abs(dot(vv,normalize(vNormal))),3.);
        outgoingLight += diffuseColor.rgb * rim * .22 * vS;
        #include <opaque_fragment>`);
    };
    return m;
  }

  function eyeTexture(kind) {
    const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d');
    // peta bola: iris di tengah tekstur persegi, diproyeksikan dari depan
    g.fillStyle = '#e9e4df'; g.fillRect(0, 0, 256, 256);
    const col = kind === 'biru' ? ['#c2e6f6', '#7dbade', '#2f6c9b', '#0f1f30'] : ['#5e3a1e', '#48290f', '#2a170a', '#0d0704'];
    const R = 104, gr = g.createRadialGradient(128, 128, 20, 128, 128, R);
    gr.addColorStop(0, col[1]); gr.addColorStop(.42, col[0]); gr.addColorStop(.78, col[1]); gr.addColorStop(.92, col[2]); gr.addColorStop(1, col[3]);
    g.fillStyle = gr; g.beginPath(); g.arc(128, 128, R, 0, 7); g.fill();
    g.save(); g.beginPath(); g.arc(128, 128, R - 6, 0, 7); g.clip();
    for (let i = 0; i < 220; i++) { const a = i / 220 * 6.283, b = a + (Math.random() - .5) * .12; g.strokeStyle = i % 3 ? 'rgba(255,255,255,.16)' : 'rgba(0,0,0,.22)'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(128 + Math.cos(a) * 36, 128 + Math.sin(a) * 36); g.lineTo(128 + Math.cos(b) * (70 + Math.random() * 30), 128 + Math.sin(b) * (70 + Math.random() * 30)); g.stroke(); }
    g.restore();
    g.fillStyle = '#050507'; g.beginPath(); g.arc(128, 128, kind === 'biru' ? 34 : 44, 0, 7); g.fill();
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  }

  /* ---------- kelas anjing ---------- */
  class Dog {
    constructor(opt = {}) {
      this.group = new THREE.Group(); this.inner = new THREE.Group(); this.group.add(this.inner);
      this.opt = Object.assign({ coat: 'abu', eyeR: 'biru', eyeL: 'cokelat', shells: 22, detail: 1 }, opt);
      this.U = { uTime: { value: 0 }, uFluff: { value: 1 }, uWind: { value: .03 }, uRoot: { value: new THREE.Color() }, uTip: { value: new THREE.Color() }, uWhite: { value: new THREE.Color() }, uDens: { value: 150 }, uWarm: { value: 0 }, uDirt: { value: 0 }, uWet: { value: 0 }, uJaw: { value: 0 } };
      this.mat = furMaterial(this.U);
      this.bones = BONES.map(() => new THREE.Bone()); this.B = Object.fromEntries(BONES.map((b, i) => [b, this.bones[i]]));
      this.bones.forEach(b => this.inner.add(b));
      this.pose = null; this.face = { jaw: 0, blink: 0, tongue: 0, earBack: 0, earDrop: 0, brow: 0 };
    }
    setAge(months, heightM) {
      const d = this.d = dims(months), J = this.J = restJoints(d), G = buildGeometry(d, J, this.opt.detail), S = this.S = G.S;
      this.h = heightM; this.group.scale.setScalar(heightM);
      const geo = new THREE.InstancedBufferGeometry(), plain = new THREE.BufferGeometry();
      for (const k in G.attrs) { const a = new THREE.BufferAttribute(...G.attrs[k]); geo.setAttribute(k, a); plain.setAttribute(k, a); }
      geo.setIndex(G.idx); plain.setIndex(G.idx);
      const n = this.opt.shells; geo.setAttribute('aShell', new THREE.InstancedBufferAttribute(new Float32Array(Array.from({ length: n }, (_, i) => i / (n - 1))), 1)); geo.instanceCount = n;
      if (this.mesh) { this.mesh.geometry.dispose(); this.shadow.geometry.dispose(); this.inner.remove(this.mesh, this.shadow); this.parts.forEach(p => p.parent && p.parent.remove(p)); }
      const inv = BONES.map((b, i) => { const p = this.restOf(b); this.bones[i].position.copy(p); this.bones[i].quaternion.identity(); return new THREE.Matrix4().makeTranslation(-p.x, -p.y, -p.z); });
      const sk = this.skeleton = new THREE.Skeleton(this.bones, inv);
      this.mesh = new THREE.SkinnedMesh(geo, this.mat); this.mesh.frustumCulled = false; this.mesh.bind(sk, new THREE.Matrix4());
      this.shadow = new THREE.SkinnedMesh(plain, new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false })); this.shadow.castShadow = true; this.shadow.frustumCulled = false; this.shadow.bind(sk, new THREE.Matrix4());
      this.inner.add(this.mesh, this.shadow);
      // kerapatan helai mengikuti ukuran nyata, dibatasi supaya tidak berkedip
      this.U.uDens.value = clamp(heightM * 400, 105, 215);
      this.U.uWarm.value = ss(9, 2, months) * .8;
      this.setLook(this.opt); this.buildFace(d, J, S);
      this.tri = G.idx.length / 3; this.verts = G.n;
      this.pose = null; this.apply(this.POSES().berdiri);
    }
    restOf(b) { const J = this.J; return b.startsWith('tail') ? J.tail[+b[4]] : b[1] === 't' ? J[b[0] + 'p' + b[2]] : J[b]; }
    setLook(o) {
      Object.assign(this.opt, o); const c = COATS[this.opt.coat] || COATS.abu;
      this.U.uRoot.value.set(c.root); this.U.uTip.value.set(c.tip); this.U.uWhite.value.set(c.white);
      if (this.eyes) this.eyes.forEach(e => { e.ball.material.map = eyeTexture(e.side > 0 ? this.opt.eyeL : this.opt.eyeR); e.ball.material.needsUpdate = true; });
    }
    buildFace(d, J, S) {
      const hs = d.hs, head = this.B.head, jaw = this.B.jaw; this.parts = []; this.eyes = []; this.lids = [];
      const add = (o, p) => { p.add(o); this.parts.push(o); return o; };
      const lidMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .8 });
      S.eyes.forEach((c, i) => {
        const x = i ? -1 : 1, r = S.eyeR, g = new THREE.Group();
        g.position.copy(c).sub(J.head); g.rotation.set(-.02, .34 * x, .09 * x, 'YXZ'); add(g, head);
        const sg = new THREE.SphereGeometry(r, 32, 24), uv = sg.attributes.uv, p = sg.attributes.position;
        for (let k = 0; k < p.count; k++) { const f = p.getZ(k) > 0 ?   .5 / r / 1.10 : .5 / r; uv.setXY(k, .5 + p.getX(k) * f, .5 + p.getY(k) * f); }
        const ball = new THREE.Mesh(sg, new THREE.MeshPhysicalMaterial({ roughness: .12, clearcoat: 1, clearcoatRoughness: .03, map: eyeTexture(x > 0 ? this.opt.eyeL : this.opt.eyeR) }));
        g.add(ball);
        const dome = new THREE.SphereGeometry(r * 1.012, 28, 12, 0, 6.2832, 0, Math.PI / 2), up = new THREE.Mesh(dome, lidMat), lo = new THREE.Mesh(dome, lidMat);
        const dp = dome.attributes.position, dc = new Float32Array(dp.count * 3); // tepi kelopak hitam, sisanya warna bulu muka
        for (let k = 0; k < dp.count; k++) { const w = ss(.10, .30, dp.getY(k) / r), c3 = lerp(.012, .40, w); dc[k * 3] = c3; dc[k * 3 + 1] = c3 * .98; dc[k * 3 + 2] = c3 * .95; }
        dome.setAttribute('color', new THREE.BufferAttribute(dc, 3)); lidMat.side = THREE.DoubleSide; this.lidMat = lidMat; g.add(up, lo); lo.scale.y = -1;
        const glint = new THREE.Mesh(new THREE.SphereGeometry(r * .11, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffffff })); glint.position.set(-.28 * r + (x > 0 ? 0 : .1 * r), .36 * r, r * .90); g.add(glint);
        ball.userData.x = x; this.eyes.push({ side: x, g, ball, up, lo, glint });
      });
      // hidung
      const nr = .098 * hs, npos = V(0, -.030 * hs, (S.mEnd + .150) * hs);
      const nf = (x, y, z) => { const ax = Math.abs(x);
        const el = (cx, cy, cz, rx, ry, rz) => { const a = (ax - cx) / rx, b = (y - cy) / ry, c = (z - cz) / rz, k = Math.hypot(a, b, c); return (k - 1) * Math.min(rx, ry, rz); };
        let q = el(0, .05, 0, 1.0, .72, .72); q = smin(q, el(.62, -.12, -.08, .50, .50, .62), .35); q = smin(q, el(0, -.45, -.02, .42, .5, .55), .3);
        q = smax(q, -el(.50, -.10, .62, .20, .26, .34), .12); q = smax(q, -el(.86, -.24, .34, .28, .09, .4), .1); q = smax(q, -el(0, -.45, .62, .045, .6, .2), .08); return q; };
      const ng = nets(nf, V(-1.4, -1.2, -1.1), V(1.4, 1.1, 1.1), .10), geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(ng.pos, 3)); geo.setIndex(ng.idx); geo.computeVertexNormals();
      const nose = new THREE.Mesh(geo, new THREE.MeshPhysicalMaterial({ color: 0x121214, roughness: .42, clearcoat: .5, clearcoatRoughness: .35 })); nose.scale.setScalar(nr); nose.position.copy(npos); add(nose, head); this.nose = nose;
      // gigi
      const tm = new THREE.MeshStandardMaterial({ color: 0xf3ecdc, roughness: .35 }), mk = (par, x, y, z, h, r, dn) => { const t = new THREE.Mesh(new THREE.ConeGeometry(r * hs, h * hs, 8), tm); t.position.set(x * hs, y * hs, z * hs); if (dn) t.rotation.x = Math.PI; add(t, par); return t; };
      const jawL = (x, y, z) => { const s = Math.sin(JAW_REST), c = Math.cos(JAW_REST), yy = y + .26, zz = z - .10; return [x, yy * c - zz * s, yy * s + zz * c]; };
      this.teeth = [];
      for (const x of [1, -1]) {
        this.teeth.push(mk(head, .115 * x, -.335, S.mEnd - .02, .13, .026, 1));
        this.teeth.push(mk(jaw, ...jawL(.085 * x, -.29, S.mEnd - .10), .11, .023, 0));
        for (let i = 0; i < 3; i++) this.teeth.push(mk(head, .025 * (i * 1.3 + .5) * x, -.315, S.mEnd + .085 - i * .012, .045, .015, 1));
      }
      // lidah
      const tg = new THREE.SphereGeometry(1, 16, 20); tg.rotateX(Math.PI / 2); this.tongueBase = tg.attributes.position.array.slice();
      this.tongue = new THREE.Mesh(tg, new THREE.MeshPhysicalMaterial({ color: 0xd9707c, roughness: .42, clearcoat: .35 })); add(this.tongue, jaw); this.setTongue(0);
    }
    setTongue(out) {
      const hs = this.d.hs, S = this.S, p = this.tongue.geometry.attributes.position, b = this.tongueBase;
      const s = Math.sin(JAW_REST), c = Math.cos(JAW_REST), front = S.mEnd - .12, len = front - .12 + out * .62;
      for (let i = 0; i < p.count; i++) {
        const t = (b[i * 3 + 2] + 1) / 2, w = (.115 + .035 * out * ss(.4, .9, t)), th = .038;
        const l = t * len, over = Math.max(0, l - (front - .10)), a = Math.min(over * 5.5, 1.35) * (out > 0 ? 1 : 0);
        let zz = .12 + Math.min(l, front - .10) + (over ? Math.sin(a) * over * .62 : 0), yy = -.285 + .03 * Math.sin(t * 3) - (over ? (1 - Math.cos(a)) * over * 1.05 : 0);
        const x = b[i * 3] * w * 1, nY = b[i * 3 + 1] * th * Math.cos(a) - .012 * (1 - Math.abs(b[i * 3])) , nZ = b[i * 3 + 1] * th * Math.sin(a);
        yy += nY + .26; zz += nZ - .10;
        p.setXYZ(i, x * hs, (yy * c - zz * s) * hs, (yy * s + zz * c) * hs);
      }
      p.needsUpdate = true; this.tongue.geometry.computeVertexNormals(); this.tongueOut = out;
    }

    /* ---------- pose: tinggi badan, kaki, leher ---------- */
    POSES() {
      const d = this.d, J = this.J, L = d.len, fz = J.fpL.z, hz = J.hpL.z, r = .15 * d.fat + .03;
      const base = { cy: J.chest.y, cz: J.chest.z, py: J.pelvis.y, dz: 0, pk: 0, ck: 0, neck: 0, head: 0, yaw: 0, roll: 0, hyaw: 0, fL: [0, 0, 0, 0], fR: [0, 0, 0, 0], hL: [0, 0, 0, 0], hR: [0, 0, 0, 0], tail: 0, wag: 0, side: 0, breathe: 1, twist: 0, curl: 0 };
      const P = o => Object.assign({}, base, o);
      const sitP = r + .055, hipDrop = J.pelvis.y - sitP;
      const down = r + .015;
      const res = {
        berdiri: P({}),
        duduk: P({ cy: J.chest.y - .03, cz: J.chest.z - .05, py: sitP, pk: .38, ck: -.30, neck: -.12, head: .22, hL: [.035, 0, hipDrop * .42 + .16, 1.05], hR: [-.035, 0, hipDrop * .42 + .16, 1.05], fL: [0, 0, -.03, 0], fR: [0, 0, -.03, 0], tail: 1.5 }),
        tiarap: P({ cy: down + .035, cz: J.chest.z - .02, py: down, neck: -.12, head: .10, fL: [.02, 0, .30 * d.leg, 1.25], fR: [-.02, 0, .30 * d.leg, 1.25], hL: [.05, 0, .30, 1.2], hR: [-.05, 0, .30, 1.2], tail: 1.6 }),
        tidur: P({ cy: down + .02, cz: J.chest.z - .02, py: down, neck: 1.2, head: -.72, fL: [.02, 0, .30 * d.leg, 1.25], fR: [-.02, 0, .30 * d.leg, 1.25], hL: [.05, 0, .30, 1.2], hR: [-.05, 0, .30, 1.2], tail: 1.7 }),
        rebah: P({ roll: 1.42, cy: J.chest.y, py: J.pelvis.y, neck: .55, head: -.1, fL: [-.03, .10, .10, .5], fR: [0, .06, .16, .4], hL: [-.03, .12, .16, .3], hR: [0, .06, .10, .2], tail: 1.6 }),
        telentang: P({ roll: 2.75, cy: J.chest.y, py: J.pelvis.y, neck: .5, head: -.4, fL: [.05, .28, .02, 1.6], fR: [-.05, .30, .04, 1.6], hL: [.10, .26, .14, .4], hR: [-.10, .24, .12, .4], tail: 1.3 }),
        ajakMain: P({ cy: down + .13, cz: J.chest.z - .04, py: J.pelvis.y - .06, neck: -.35, head: .02, fL: [.04, 0, .24, .9], fR: [-.04, 0, .24, .9], tail: -.15 }),
        melolong: P({ cy: J.chest.y - .03, cz: J.chest.z - .05, py: sitP, pk: .38, ck: -.34, neck: -.40, head: -.62, hL: [.035, 0, hipDrop * .42 + .16, 1.05], hR: [-.035, 0, hipDrop * .42 + .16, 1.05], fL: [0, 0, -.03, 0], fR: [0, 0, -.03, 0], tail: 1.5 }),
        makan: P({ cy: J.chest.y - .10, neck: 1.85, head: -.55, tail: .5, fL: [.02, 0, .02, 0], fR: [-.02, 0, -.03, 0] }),
        endus: P({ cy: J.chest.y - .12, neck: 1.8, head: -.6, tail: .2 }),
        gali: P({ cy: J.chest.y - .16, neck: .85, head: -.1, tail: -.1 }),
        pipis: P({ py: J.pelvis.y - .22, pk: .15, tail: -.2, hL: [.04, 0, .10, .35], hR: [-.04, 0, .10, .35] }),
        takut: P({ cy: J.chest.y - .12, py: J.pelvis.y - .14, neck: .45, head: -.15, tail: 2.6, hL: [0, 0, .06, .2], hR: [0, 0, .06, .2] })
      };
      return res;
    }
    copyPose(p) { const o = {}; for (const k in p) o[k] = Array.isArray(p[k]) ? p[k].slice() : p[k]; return o; }
    mixPose(p, t) {
      if (!this.pose) this.pose = this.copyPose(p); const a = this.pose;
      for (const k in p) if (Array.isArray(p[k])) for (let i = 0; i < 4; i++) a[k][i] = lerp(a[k][i], p[k][i], t); else a[k] = lerp(a[k], p[k], t);
      return a;
    }
    /* pasang pose; mod berisi tambahan sesaat (langkah, goyang, arah pandang) */
    apply(p, mod = {}) {
      const J = this.J, B = this.B, d = this.d, q = (ang, ax) => new THREE.Quaternion().setFromAxisAngle(ax || X, ang);
      const bob = mod.bob || 0, br = Math.sin((this.U.uTime.value) * (mod.breath || 1.6)) * .004 * (mod.breathAmp || 1);
      const rest = J.chest.clone().sub(J.pelvis), D = rest.length(), ra = Math.atan2(rest.y, rest.z);
      const cy = p.cy + bob + br, py = p.py + (mod.bobH !== undefined ? mod.bobH : bob) + br * .5, dy = clamp(cy - py, -D * .97, D * .97);
      const cz = p.cz + (mod.sz || 0), pz = cz - Math.sqrt(D * D - dy * dy), th = Math.asin(dy / D) - ra; // th > 0: dada lebih tinggi
      const cp = V(mod.cx || 0, cy, cz), pp = V(mod.px || 0, py, pz);
      const tw = p.twist + (mod.twist || 0), curl = (mod.curl || 0) + p.curl;
      const qP = q(-curl * .5, Y).multiply(q(-(th + p.pk))).multiply(q((mod.hipRoll || 0) + tw, Z)), qC = q(curl * .5, Y).multiply(q(-(th + p.ck))).multiply(q((mod.chRoll || 0) - tw * .3, Z)), qS = q(-th).multiply(q(((mod.hipRoll || 0) + (mod.chRoll || 0)) * .5, Z));
      const set = (n, pos, quat) => { B[n].position.copy(pos); B[n].quaternion.copy(quat); };
      set('pelvis', pp, qP); set('chest', cp, qC);
      const sp = J.spine.clone().sub(J.pelvis.clone().lerp(J.chest, .49)).applyQuaternion(qS).add(pp.clone().lerp(cp, .49)); set('spine', sp, qS);
      // leher dan kepala
      const yaw = clamp((mod.yaw || 0) + p.hyaw, -1.25, 1.25), np = J.neck.clone().sub(J.chest).applyQuaternion(qC).add(cp);
      const baseN = -(th + p.ck) * .45, qN = q(yaw * .5, Y).multiply(q(baseN + p.neck + (mod.neck || 0)));
      set('neck', np, qN);
      const hp = J.head.clone().sub(J.neck).applyQuaternion(qN).add(np);
      const qH = q(yaw, Y).multiply(q(p.neck * .55 + p.head + (mod.head || 0))).multiply(q(mod.tilt || 0, Z));
      set('head', hp, qH);
      const on = (n, extra) => set(n, this.restOf(n).clone().sub(J.head).applyQuaternion(qH).add(hp), qH.clone().multiply(extra));
      const F = this.face; on('jaw', q(F.jaw * .72 - JAW_REST - .17));
      const eb = F.earBack, ed = F.earDrop;
      on('earL', q(-eb * .9).multiply(q(-ed * 1.0 - eb * .35 + (mod.earL || 0), Z))); on('earR', q(-eb * .9).multiply(q(ed * 1.0 + eb * .35 - (mod.earR || 0), Z)));
      // kelopak
      this.lidMat.color.setScalar(lerp(.10, 1, ss(.45, .95, F.blink))); this.U.uJaw.value = ss(.06, .2, F.jaw);
      const open = .58 + .14 * ss(8, 2, d.m);
      for (const e of this.eyes) { const o = 1 - clamp(F.blink, 0, 1); e.up.rotation.x = -lerp(-.12, open - .1 * eb + F.brow, o); e.lo.rotation.x = lerp(-.12, .46, o) ; e.glint.visible = o > .5; e.ball.rotation.set(mod.eyeY || 0, (mod.eyeX || 0) - e.side * .15, 0); }
      if (Math.abs((this.tongueOut || 0) - F.tongue) > .01) this.setTongue(F.tongue);
      const showT = F.jaw > .12; this.teeth.forEach(t => t.visible = showT); this.tongue.visible = F.jaw > .06;
      // ekor
      let tp = J.tail[0].clone().sub(J.pelvis).applyQuaternion(qP).add(pp), acc = -(th + p.pk) * .6 * (p.tail > 1 ? 0 : 1);
      const down = p.tail, wag = mod.wag || 0;
      let qT = q(acc);
      for (let i = 0; i < 5; i++) {
        const open = down * [.75, .40, .22, .12, .06][i];
        qT = qT.clone().multiply(q(-open)).multiply(q(0));
        const qq = q(wag * (.35 + i * .16), Y).multiply(qT); const seg = J.tail[i + 1].clone().sub(J.tail[i]), v = seg.clone().applyQuaternion(qq), fl = .055;
        if (tp.y + v.y < fl && !p.roll) { const l = v.length(); v.y = Math.min(fl - tp.y, l * .9); const r = Math.sqrt(Math.max(1e-5, l * l - v.y * v.y)), a = Math.hypot(v.x, v.z) || 1; v.x *= r / a; v.z *= r / a; qq.setFromUnitVectors(seg.clone().normalize(), v.clone().normalize()); }
        set('tail' + i, tp, qq); tp = v.add(tp);
      }
      // kaki: IK dua ruas
      const legs = mod.legs || {};
      for (const [s, x] of [['L', 1], ['R', -1]]) {
        const a = p['f' + s], b = p['h' + s], e1 = legs['f' + s] || [0, 0, 0, 0], e2 = legs['h' + s] || [0, 0, 0, 0];
        this.leg('fs' + s, 'fe' + s, 'fw' + s, J['fs' + s].clone().sub(J.chest).applyQuaternion(qC).add(cp), J['fp' + s], a, e1, J['fw' + s], -1);
        this.leg('hs' + s, 'hk' + s, 'hh' + s, J['hs' + s].clone().sub(J.pelvis).applyQuaternion(qP).add(pp), J['hp' + s], b, e2, J['hh' + s], 1);
      }
      // berguling ke samping: seluruh badan diputar di sumbu panjang
      const r = p.roll + (mod.roll || 0), w = Math.min(1, Math.abs(r) / 1.42), hgt = J.chest.y;
      this.inner.rotation.z = r; const lift = (.15 * d.fat + .06);
      this.inner.position.set(Math.sin(r) * hgt, w > 0 ? lerp(0, lift, w) - Math.cos(r) * hgt + lerp(hgt, 0, w) : 0, 0);
    }
    leg(n1, n2, n3, A, foot, o, e, ankle, bend) {
      const J = this.J, B = this.B;
      const F = V(foot.x + o[0] + e[0], foot.y + o[1] + e[1], foot.z + o[2] + e[2]), pitch = o[3] + e[3] * (bend < 0 ? -.7 : .8);
      // pitch 0 = telapak rata; makin besar pergelangan rebah ke belakang
      const pas = ankle.clone().sub(foot), qf = new THREE.Quaternion().setFromAxisAngle(X, -pitch), T = pas.clone().applyQuaternion(qf).add(F);
      const minY = .04 * this.d.bone; if (T.y < minY && !this.pose?.roll) T.y = minY;
      const l1 = J[n1].distanceTo(J[n2]), l2 = J[n2].distanceTo(J[n3]), v = T.clone().sub(A); let L = v.length(); const max = (l1 + l2) * .997, min = Math.abs(l1 - l2) * 1.05 + .01;
      if (L > max) { T.copy(A).addScaledVector(v, max / L); L = max; } if (L < min) L = min;
      const u = v.normalize(), pole = V(0, 0, bend).addScaledVector(u, -u.z * bend).normalize();
      const a = (l1 * l1 - l2 * l2 + L * L) / (2 * L), h = Math.sqrt(Math.max(0, l1 * l1 - a * a)), K = A.clone().addScaledVector(u, a).addScaledVector(pole, h);
      const dirQ = (r0, r1, p0, p1) => new THREE.Quaternion().setFromUnitVectors(r1.clone().sub(r0).normalize(), p1.clone().sub(p0).normalize());
      B[n1].position.copy(A); B[n1].quaternion.copy(dirQ(J[n1], J[n2], A, K));
      B[n2].position.copy(K); B[n2].quaternion.copy(dirQ(J[n2], J[n3], K, T));
      const FF = pas.clone().negate().applyQuaternion(qf).add(T);
      B[n3].position.copy(T); B[n3].quaternion.copy(dirQ(ankle, foot, T, FF));
      const toe = n1[0] + 't' + n1[2]; B[toe].position.copy(FF); B[toe].quaternion.setFromAxisAngle(X, e[3] * .8);
    }
  }
  /* langkah: fase kaki untuk jalan, lari kecil, dan lari kencang */
  Dog.gait = function (type, ph, amp, lift) {
    const off = type === 'lari' ? { fL: 0, fR: .12, hL: .52, hR: .62 } : type === 'trot' ? { fL: 0, hR: .02, fR: .5, hL: .52 } : { hL: 0, fL: .25, hR: .5, fR: .75 };
    const duty = type === 'lari' ? .32 : type === 'trot' ? .5 : .62, legs = {};
    for (const k in off) { const t = (ph + off[k]) % 1; if (t < duty) { legs[k] = [0, 0, lerp(amp, -amp, t / duty), 0]; } else { const s = (t - duty) / (1 - duty), e = s * s * (3 - 2 * s); legs[k] = [0, Math.sin(s * Math.PI) * lift, lerp(-amp, amp, e), Math.sin(s * Math.PI) * .9]; } }
    return legs;
  };
  window.HuskyDog = { Dog, COATS, curve, lerp, clamp, ss };
})();
