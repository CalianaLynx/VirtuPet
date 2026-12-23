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
    const hs = c(.325, .265, .220, .206);      // ukuran kepala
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
    ell('pelvis', V(0, d.hipY + .038, -.39 * L), .128 * f, .144 * f, .175 * L, .08, .1);
    // leher
    const nb = V(0, d.cy + .07, .25 * L), nt = V(0, J.head.y - .12 * hs, J.head.z - .22 * hs);
    cap('neck', nb, nt, .150 * f, .53 * hs * lerp(1, .88, ss(8, 2, d.m)), .08);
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
      cap('hs' + s, V(H.x * .85, H.y - .015, H.z), K, .102 * f, .062 * b, .06, { side: x });
      cap('hs' + s, V(H.x * .9, H.y - .06, H.z - .06), V(K.x, K.y - .02, K.z - .07), .085 * f, .045 * b, .05, { side: x });
      cap('hk' + s, K, C, .060 * b, .031 * b, .05, { side: x });
      cap('hh' + s, C, V(G.x, G.y + .012, G.z - .02 * d.paw), .031 * b, .034 * b, .02, { side: x });
      ell('ht' + s, V(G.x, G.y - .006, G.z), .043 * d.paw, .034 * d.paw, .056 * d.paw, .018, 0, { side: x });
      for (const q of [-1.5, -.5, .5, 1.5]) ell('ht' + s, V(G.x + q * .0195 * d.paw, G.y - .010, G.z + (.044 - Math.abs(q) * .008) * d.paw), .0135 * d.paw, .024 * d.paw, .025 * d.paw, .006, 0, { side: x });
    }
    // ekor
    for (let i = 0; i < 5; i++) { const r = [.045, .040, .038, .034, .026, .012]; cap('tail' + i, J.tail[i], J.tail[i + 1], r[i], r[i + 1], .025); }
    // kepala
    const hp = (x, y, z) => V(J.head.x + x * hs, J.head.y + y * hs, J.head.z + z * hs);
    const sk = d.skull, mz = d.muz, mEnd = .46 + .53 * mz, E = (x, y, z, rx, ry, rz, k, rot, bone) => ell(bone || 'head', hp(x, y, z), rx * hs, ry * hs, rz * hs, k * hs, rot || 0);
    const C = (bone, a, b, ra, rb, k) => cap(bone, a, b, ra * hs, rb * hs, k * hs), both = f => { f(1); f(-1); };
    E(0, .12, -.17, .455 * sk, .40 * sk, .52, .05);                                   // tempurung kepala
    E(0, .165, .13, .30 * sk, .185 * sk, .22, .16);                                   // dahi, berakhir tegas di stop
    both(x => E(.190 * x * sk, .262, .205, .120, .055, .100, .08, .35));              // tulang alis
    both(x => E(.305 * x * sk, -.055, .03, .135, .090, .28, .13));                    // lengkung pipi (zigomatik)
    both(x => E(.265 * x * sk, -.21, -.06, .20 * sk, .21, .27, .14));                 // otot rahang
    C('head', hp(0, -.035, .26), hp(0, -.050, .60 * mz + .10), .205, .150, .10);      // pangkal moncong
    C('head', hp(0, -.030, .42), hp(0, -.055, mEnd), .150, .126, .07);                // punggung hidung
    both(x => C('head', hp(.100 * x, -.150, .40), hp(.082 * x, -.142, mEnd - .03), .150, .120, .05)); // bantalan kumis
    both(x => C('head', hp(.150 * x, -.250, .33), hp(.090 * x, -.222, mEnd - .06), .050, .040, .05)); // bibir atas (flews)
    E(0, -.140, mEnd + .005, .110, .158, .088, .05);
    // rahang bawah, diputar terbuka di engsel, lebih sempit supaya tersembunyi di balik bibir atas
    const jr = (x, y, z) => { const s = Math.sin(JAW_REST), c = Math.cos(JAW_REST); const yy = y + .26, zz = z - .10; return hp(x, -.26 + yy * c - zz * s, .10 + yy * s + zz * c); };
    P.push({ jawStart: 1 });
    both(x => C('jaw', jr(.110 * x, -.322, .14), jr(.036 * x, -.312, mEnd - .15), .082, .060, .06));
    { const c = jr(0, -.312, mEnd - .16); ell('jaw', c, .070 * hs, .056 * hs, .075 * hs, .04 * hs, -JAW_REST); }
    // telinga
    for (const x of [1, -1]) P.push({ t: 2, b: BI[x > 0 ? 'earL' : 'earR'], x, side: x, k: .06 * hs, ox: J.head.x + .30 * x * hs, oy: J.head.y + .36 * hs, oz: J.head.z - .16 * hs, h: .58 * hs * d.ear, w: .29 * hs * (.6 + .4 * d.ear) * sk, th: .038 * hs });
    const er = .083 * hs * lerp(1, 1.16, ss(8, 2, d.m));
    // celah mata almond: setengah lebar, tinggi atas, tinggi bawah (satuan jari-jari bola mata), dan kemiringan
    const eye = { r: er, a: .80 * er, up: lerp(.44, .56, ss(8, 2, d.m)) * er, lo: lerp(.44, .54, ss(8, 2, d.m)) * er, slant: .07, yaw: .36, sink: .66 };
    return { P, hp, jr, mEnd, eyes: [], eye, eyeR: er };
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

  /* jarak ternormalisasi ke celah almond: 1 tepat di tepi kelopak */
  function almond(E, c, x, y, z) {
    const sd = Math.sign(c.x), dx = (x - c.x) * sd, dz = z - c.z, sn = Math.sin(E.yaw), cs = Math.cos(E.yaw), ex = dx * cs - dz * sn, ey = y - c.y - ex * E.slant;
    return dx * sn + dz * cs > 0 ? Math.hypot(ex / (E.a * 1.12), ey / (ey > 0 ? E.up * 1.12 * (1 - .28 * clamp(ex / E.a, -1, 1)) : E.lo * 1.12)) : 9;
  }

  function makeField(S) {
    const A = [], B = []; let jaw = false;
    for (const p of S.P) { if (p.jawStart) { jaw = true; continue; } (p.t !== 2 && jaw ? B : A).push(p); }
    const e = S.eyes, er = S.eyeR, ph = [S.hp(0, -.17, S.mEnd + .13), S.hp(0, -.30, S.mEnd + .09)], pr = .014 * S.hs;
    return (x, y, z) => {
      let d = 9;
      for (const p of A) d = smin(d, primDist(p, x, y, z), p.k);
      let j = 9; for (const p of B) j = smin(j, primDist(p, x, y, z), p.k);
      // rahang hanya menyatu halus di dekat engsel
      const hz = (z - S.hinge.z) / S.hs;
      d = smin(d, j, lerp(.14, .012, ss(.18, .5, hz)) * S.hs);
      for (const c of e) { // kulit kelopak menyelimuti bola mata, lalu dibelah mengikuti almond
        const sph = Math.hypot(x - c.x, y - c.y, z - c.z); if (sph > er * 2.5) continue;
        d = smin(d, sph - er * 1.09, .05 * S.hs);
        d = smax(d, -Math.max(sph - er * 1.16, (almond(S.eye, c, x, y, z) - .93) * S.eye.up), .012 * S.hs);
      }
      if (z > ph[1].z - .1 * S.hs && Math.abs(x) < .1 * S.hs) { const t = clamp((y - ph[0].y) / (ph[1].y - ph[0].y), 0, 1); d = smax(d, -(Math.hypot(x, y - lerp(ph[0].y, ph[1].y, t), z - lerp(ph[0].z, ph[1].z, t)) - pr), .03 * S.hs); } // philtrum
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
    const hs = d.hs; let field = makeField(S);
    for (const x of [1, -1]) { // bola mata ditanam di balik kulit: hanya puncak kornea yang menyentuh permukaan
      const dir = V(Math.sin(S.eye.yaw) * x, .02, Math.cos(S.eye.yaw)).normalize(), p = S.hp(.160 * x * d.skull, .085, .05); let t = 0;
      for (let i = 0; i < 60; i++) { const q = field(p.x + dir.x * t, p.y + dir.y * t, p.z + dir.z * t); if (q > -1e-4) break; t += Math.max(-q * .7, 1e-4); }
      S.eyes.push(p.clone().addScaledVector(dir, t - S.eye.r * S.eye.sink));
    }
    // kepala punya bidang sendiri yang hanya memuat bagian di dekatnya, supaya bisa dipahat lebih halus
    const nearHead = Object.assign({}, S, { P: S.P.filter(p => p.jawStart || /^(head|jaw|ear|neck|chest)/.test(BONES[p.b])) }), headField = makeField(nearHead); field = makeField(S);
    S.eyeH = (S.eyes[0].y - J.head.y) / hs;
    const nd = J.head.clone().sub(J.neck).normalize(), mid = J.neck.clone().lerp(J.head, .55);
    const side = (x, y, z) => (x - mid.x) * nd.x + (y - mid.y) * nd.y + (z - mid.z) * nd.z;
    const cb = .0245 / detail, ch = .036 * hs / detail;
    const tailTop = Math.max(...J.tail.map(t => t.y)), tailZ = Math.min(...J.tail.map(t => t.z));
    const body = nets(field, V(-.30, -.03, Math.min(tailZ, -.72) - .08), V(.30, Math.max(J.head.y, tailTop + .06), .56), cb, (x, y, z) => side(x, y, z) < cb * .9);
    const head = nets(headField, V(-.85 * hs, J.head.y - 1.15 * hs, J.head.z - .95 * hs), V(.85 * hs, J.head.y + 1.35 * hs, J.head.z + 1.45 * hs), ch, (x, y, z) => side(x, y, z) > -ch * 1.5);
    const pos = body.pos.concat(head.pos), off = body.pos.length / 3, idx0 = body.idx.concat(head.idx.map(i => i + off));
    // buang titik yang tidak dipakai
    const map = new Int32Array(pos.length / 3).fill(-1), P = [], idx = []; let n = 0;
    for (const i of idx0) { if (map[i] < 0) { map[i] = n++; P.push(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]); } idx.push(map[i]); }
    const N = new Float32Array(n * 3), si = new Uint16Array(n * 4), sw = new Float32Array(n * 4), aux = new Float32Array(n * 4), flow = new Float32Array(n * 3), kind = new Float32Array(n * 3);
    const allP = S.P.filter(p => !p.jawStart), headP = nearHead.P.filter(p => !p.jawStart), bodyField = field, headFrom = off;
    const old = []; map.forEach((v, i) => { if (v >= 0) old[v] = i; });
    for (let v = 0; v < n; v++) {
      let x = P[v * 3], y = P[v * 3 + 1], z = P[v * 3 + 2], gx, gy, gz; const hd = old[v] >= headFrom, field = hd ? headField : bodyField, prims = hd ? headP : allP, e = hd ? .012 * hs : .0025;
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
      let mask = 0, len = .05, kd = 0, mouth = 0, lidTop = 0, fx = 0, fy = -.25, fz = -1;
      if (bone === 'head' || bone === 'jaw' || bone.startsWith('ear')) {
        mask = paintHead(hx, hy, hz, d, S);
        // pendek dan rapat di moncong, menebal di pipi, terpanjang di pertemuan dengan leher
        len = lerp(.030, .062, ss(.62, .30, hz)); len = Math.max(len, .20 * ss(-.05, -.42, hz) * ss(.16, -.22, hy)); len = Math.max(len, .18 * ss(-.35, -.62, hz)); len += .04 * ss(-.18, -.36, hy) * ss(.25, -.1, hz); if (bone === 'jaw') len = Math.min(len, .045);
        len *= hs * lerp(1, 1.25, ss(6, 2, d.m));
        fz = -1; fy = lerp(-.10, .35, ss(.10, .35, hy) * ss(-.2, .3, hz)) - .55 * ss(.05, -.25, hy) * ss(.45, .1, hz); fx = .35 * Math.sign(hx) * ss(.5, .1, hz);
        const muz = ss(.45, .8, hz); let em = 9;
        for (const c of S.eyes) { // jarak ke celah almond; bulu menyibak menjauhi mata
const sd = Math.sign(c.x), q = almond(S.eye, c, x, y, z), ex = (x - c.x) * sd, ey = y - c.y;
          if (q < em) em = q; if (q < 2.6) { const k = ss(2.6, 1.1, q) * .9; fx += k * ex * sd / S.eyeR; fy += k * ey / S.eyeR; }
        }
        len *= lerp(.22, 1, ss(1.1, 2.6, em)); len *= lerp(.40, 1, ss(.12, .24, Math.hypot(hx, hy + .04, hz - S.mEnd - .10))); { const m0 = mask; mask = Math.max(mask, 2 * ss(1.26, 1.06, em)); lidTop = hy > S.eyeH ? m0 - mask : 0; } // celak tipis mengikuti almond
        const inward = bone === 'jaw' ? gy : -gy;
        if (bone === 'head' ? hy < -.235 && Math.abs(hx) < .24 : bone === 'jaw') { mouth = ss(.05, .95, inward) * (bone === 'jaw' ? 1 - ss(.25, .6, gz) : 1) * ss(.24, .36, hz); len *= 1 - ss(.15, .4, mouth); }
        if (bone.startsWith('ear')) {
          const p = prims.find(q => q.t === 2 && q.b === BI[bone]), [u, vv, w] = earLocal(p, x, y, z), t = vv / p.h;
          const facing = -Math.sin(.35) * gx * p.x + Math.cos(.35) * gz; fz = 0; fy = 1; fx = 0;
          if (facing > .15 && Math.abs(u) < p.w * Math.pow(Math.max(0, 1 - t), .80) * .95) { mask = 0; kd = t < .85 && Math.abs(u) < p.w * .55 * (1 - t) + .002 ? 1 : 0; len = .10 * hs * (1 - t * .6); }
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
        len = .048 + .020 * ss(-.1, .4, z) * ss(.45, .1, Math.abs(h)) + .012 * up;
        if (bone === 'neck') { len = lerp(.20 * hs, .058, ss(.0, -.15, side(x, y, z))); mask = (.86 + .2 * gy) * ss(.50, .0, -.45 * gy + .88 * gz); mask = Math.max(mask, .40 * ss(.075, .0, Math.abs(y - J.neck.y - .02 + .10 * Math.abs(x) / .15))); }
        else mask *= .76 + .30 * ss(.35, .95, gy);
        if (bone === 'pelvis') len = .060;
        if (gy < -.6) len *= .7;
        const legB = /^(f[sewt]|h[skht])/.exec(bone);
        if (legB) {
          const t = legB[1][1], frontLeg = legB[1][0] === 'f'; fy = -1; fz = -.25;
          if (t === 's') { len = frontLeg ? .040 : .046; const hh = y / (frontLeg ? d.shY : d.hipY); mask = ss(frontLeg ? .80 : .62, frontLeg ? 1.08 : .98, hh + .1 * Math.abs(gx)) * (frontLeg ? .5 : .74 + .32 * ss(.3, .95, gy)); if (gz < -.3 && !frontLeg) len = .056; }
          else { mask = 0; len = t === 'e' || t === 'k' ? lerp(.018, .042, ss(.12, .42, y)) + (gz < -.4 ? .012 : 0) : .015; if (y < .10 * d.paw) len = .014 * d.paw; }
          if (y < .018 * d.paw && gy < -.6) { kd = 4; len = .001; }
        }
      }
      if (!bone.startsWith('tail') && !isHead) len *= d.fluff;
      const dt = fx * gx + fy * gy + fz * gz; fx -= gx * dt; fy -= gy * dt; fz -= gz * dt; const fl = Math.hypot(fx, fy, fz) || 1;
      flow[v * 3] = fx / fl; flow[v * 3 + 1] = fy / fl; flow[v * 3 + 2] = fz / fl;
      aux[v * 4] = clamp(mask, 0, 2); aux[v * 4 + 1] = Math.max(0, len); aux[v * 4 + 2] = ao; aux[v * 4 + 3] = isHead ? 1 : 0; kind[v * 3] = kd === 1 ? 1 : 0; kind[v * 3 + 1] = mouth; kind[v * 3 + 2] = kd === 4 ? 1 : lidTop;
    }
    // ratakan panjang bulu di badan supaya tidak ada undakan antar bagian
    for (let it = 0; it < 7; it++) {
      const a = new Float32Array(n), c = new Float32Array(n);
      for (let t = 0; t < idx.length; t += 3) for (let k = 0; k < 3; k++) { const i = idx[t + k], j = idx[t + (k + 1) % 3]; a[i] += aux[j * 4 + 1]; a[j] += aux[i * 4 + 1]; c[i]++; c[j]++; }
      for (let v = 0; v < n; v++) if (old[v] < headFrom && kind[v * 3 + 2] <= 0 && c[v]) aux[v * 4 + 1] = lerp(aux[v * 4 + 1], a[v] / c[v], .6);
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
  const NOISE = `
    vec3 h3(vec3 p){ p=fract(p*vec3(.1031,.1030,.0973)); p+=dot(p,p.yxz+33.33); return fract((p.xxy+p.yxx)*p.zyx); }
    float n3(vec3 p){ vec3 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
      float a=mix(mix(h3(i).x,h3(i+vec3(1,0,0)).x,f.x),mix(h3(i+vec3(0,1,0)).x,h3(i+vec3(1,1,0)).x,f.x),f.y);
      float b=mix(mix(h3(i+vec3(0,0,1)).x,h3(i+vec3(1,0,1)).x,f.x),mix(h3(i+vec3(0,1,1)).x,h3(i+vec3(1,1,1)).x,f.x),f.y); return mix(a,b,f.z); }`;
  // warna satu helai: s = posisi dari pangkal (0) ke ujung (1)
  const COAT = `
    vec3 coat(float s, vec3 rnd, float clump, float patchy){
      float mk = smoothstep(.30,.70, vAux.x + (rnd.x-.5)*.34 + (clump-.5)*.24);
      vec3 white = mix(uWhite, uWhite*vec3(.93,.89,.82), patchy*.55);
      float core = smoothstep(.72,1.02, vAux.x + (clump-.5)*.25);
      vec3 tip = mix(white, uTip, mk); tip = mix(mix(tip, uRoot, .42*mk), tip, core);
      vec3 root = mix(white*.86, uRoot*mix(.62,.95,patchy), mk);
      float band = smoothstep(.12,.80, s + (rnd.y-.5)*.5);
      vec3 c = mix(mix(root, tip, .65*core), tip, max(band, core*.75));
      c = mix(c, c*vec3(1.10,.93,.76), uWarm*mk);
      c = mix(c, c*vec3(.62,.50,.38), uDirt*smoothstep(.55,.0,vRest.y)*(.5+.5*clump));
      c = mix(c, vec3(.028,.024,.024), smoothstep(1.15,1.6,vAux.x)); // celak selalu hitam, apa pun warna bulunya
      return c * (.80 + .36*rnd.z) * (1.-.35*uWet);
    }
    // kilap serat (Kajiya-Kay): dua pita, kasar dan halusnya berubah menurut petak bulu
    vec3 sheen(vec3 T, vec3 V, float rough, float shift, vec3 tint){
      vec3 acc = vec3(0.);
      #if NUM_DIR_LIGHTS > 0
        vec3 L = directionalLights[0].direction; vec3 H = normalize(L+V); float th = dot(T,H)+shift; float sn = sqrt(max(0.,1.-th*th));
        float lit = smoothstep(-.25,.35,dot(normalize(vNormal),L));
        acc = directionalLights[0].color * lit * (pow(sn, mix(90.,26.,rough))*.085*mix(1.,.45,rough) + tint*pow(sn,9.)*.055);
      #endif
      return acc; }`;
  const HEAD = `uniform vec3 uRoot, uTip, uWhite; uniform float uDens, uWarm, uDirt, uWet, uJaw; varying vec3 vRest, vTan; varying float vS; varying vec3 vKind; varying vec4 vAux;`;
  const NORMAL = '#include <normal_fragment_begin>', FLAT = 'vec3 normal = normalize( vNormal ); vec3 nonPerturbedNormal = normal;';
  function furMaterial(U) {
    const m = new THREE.MeshLambertMaterial({ color: 0xffffff, alphaToCoverage: true });
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, U);
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
        attribute float aShell; attribute vec4 aux; attribute vec3 flow; attribute vec3 kind;
        uniform float uTime, uFluff, uWind, uLen, uBlink; varying vec3 vRest, vTan; varying float vS; varying vec3 vKind; varying vec4 vAux;`)
        .replace('#include <begin_vertex>', `vec3 transformed = position;
        vS = aShell; vAux = aux; vAux.x += min(kind.z,0.)*uBlink; vKind = kind; vRest = position;
        float L = min(aux.y, .034 + aux.y*.35) * uFluff;           // lapisan dasar; bulu panjang ditangani helai lepas
        vec3 dir = normalize(normal*(1.-.45*aShell) + flow*(.35+.75*aShell));
        transformed += dir * L * aShell;`)
        .replace('#include <project_vertex>', `#include <project_vertex>
        vTan = normalize(normalMatrix * (skinMatrix * vec4(normalize(normal*.35 + flow),0.)).xyz);`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + HEAD + NOISE).replace('#include <lights_lambert_pars_fragment>', '#include <lights_lambert_pars_fragment>\n' + COAT)
        .replace(NORMAL, FLAT)
        .replace('#include <color_fragment>', `
        float dens = uDens * mix(1., 1.35, vAux.w);
        vec3 q = vRest*dens; vec3 r = h3(floor(q)+17.);
        float d = length(fract(q)-.5-(r-.5)*.45), px = length(fwidth(q));
        float clump = n3(vRest*dens*.13), patchy = n3(vRest*9.);
        float alpha = 1.;
        if (vS > .001) {
          float hgt = mix(.55,1.,r.x)*mix(.70,1.08,clump);
          float rad = mix(.78,.14, pow(clamp(vS/hgt,0.,1.),1.1));
          if (vS > hgt || vAux.y < .0015) discard;
          float soft = clamp(px*.6,.14,.9); alpha = mix(smoothstep(rad+soft*.5, rad-soft*.5, d), 1.-vS*.75, clamp(px-.9,0.,1.));
          if (alpha < .2) discard;
        }
        vec3 col = coat(vS, r, clump, patchy);
        col *= mix(.46, 1.05, pow(vS,.6)) * mix(.38,1.,vAux.z) * mix(.86,1.06,clump);
        float skin = max(smoothstep(.50,.62,vKind.y), smoothstep(.4,.7,vKind.z));
        col = mix(col, vec3(.60,.36,.32), .75*(1.-.65*vS)*vKind.x);
        col = mix(col, vec3(.030,.027,.028), smoothstep(.56,.70,vKind.y));
        col = mix(col, mix(vec3(.02),vec3(.34,.10,.11)*mix(.35,1.,vAux.z),uJaw), smoothstep(.76,.88,vKind.y));
        col = mix(col, vec3(.07,.06,.065)*(.7+.6*n3(vRest*320.)), smoothstep(.4,.7,vKind.z));
        diffuseColor.rgb = col; diffuseColor.a = alpha;`)
        .replace('#include <opaque_fragment>', `
        vec3 vv = normalize(vViewPosition);
        outgoingLight += sheen(normalize(vTan), vv, clamp(patchy*.7+clump*.5,0.,1.)*(1.-.6*uWet), (r.y-.5)*.25, col) * vS * (1.-skin) * vAux.z;
        outgoingLight += diffuseColor.rgb * pow(1.-abs(dot(vv,normalize(vNormal))),3.) * .16 * vS;
        #include <opaque_fragment>`);
    };
    return m;
  }

  /* helai lepas: ribuan jumbai tipis melengkung yang memecah siluet */
  function tuftTexture() {
    const c = document.createElement('canvas'), W = 512, H = 256; c.width = W; c.height = H; const g = c.getContext('2d'); let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let k = 0; k < 4; k++) for (let i = 0; i < 64; i++) { // merah: gelap terangnya helai, alfa: bentuk
      const u = rnd(), x0 = k * 128 + 10 + u * 108, tip = x0 + (.5 - u) * 34 + (rnd() - .5) * 34, h = H * (.42 + .56 * rnd()) * (1 - .5 * Math.pow(Math.abs(u - .5) * 2, 2)), v = 120 + rnd() * 135 | 0, w = 1.1 + rnd() * 1.3, bend = (rnd() - .5) * 18;
      g.fillStyle = `rgb(${v},${v},${v})`; g.beginPath(); g.moveTo(x0 - w, H); g.quadraticCurveTo((x0 + tip) / 2 + bend - w * .6, H - h * .55, tip, H - h); g.quadraticCurveTo((x0 + tip) / 2 + bend + w * .6, H - h * .55, x0 + w, H); g.fill(); }
    const t = new THREE.CanvasTexture(c); t.anisotropy = 4; t.generateMipmaps = true; return t;
  }
  function tuftMaterial(U) {
    const m = new THREE.MeshLambertMaterial({ color: 0xffffff, side: THREE.DoubleSide, alphaToCoverage: true });
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, U, { uTuft: { value: tuftTexture() } });
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
        attribute vec4 aux; attribute vec3 off; attribute vec3 tan3; attribute vec2 cuv; attribute vec3 rnd3; uniform float uTime, uFluff, uWind;
        varying vec3 vRest, vTan, vRnd; varying float vS; varying vec3 vKind; varying vec4 vAux; varying vec2 vCuv;`)
        .replace('#include <begin_vertex>', `float sway = sin(uTime*1.6 + position.z*8. + rnd3.x*3.)*uWind;
        vec3 transformed = position + off*vec3(uFluff) + vec3(sway,0.,sway*.5)*cuv.y*cuv.y*length(off);
        vS = cuv.y; vAux = aux; vKind = vec3(0.); vRest = position; vCuv = cuv; vRnd = rnd3;`)
        .replace('#include <project_vertex>', `#include <project_vertex>
        vTan = normalize(normalMatrix * (skinMatrix * vec4(tan3,0.)).xyz);`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uTuft; varying vec2 vCuv; varying vec3 vRnd;' + HEAD + NOISE).replace('#include <lights_lambert_pars_fragment>', '#include <lights_lambert_pars_fragment>\n' + COAT)
        .replace(NORMAL, FLAT)
        .replace('#include <color_fragment>', `
        vec4 tx = texture2D(uTuft, vec2((floor(vRnd.y*3.99)+clamp(vCuv.x,.01,.99))*.25, vCuv.y));
        float alpha = smoothstep(.12,.80,tx.a)*smoothstep(1.02,.80,vS); if (alpha < .12) discard;
        float clump = n3(vRest*uDens*.13), patchy = n3(vRest*9.), hair = tx.r/max(tx.a,.2);
        vec3 col = coat(.25+.75*vS, vec3(mix(vRnd.x,hair,.6), mix(vRnd.z,hair,.7), clamp(hair*1.25-.35,0.,1.)), clump, patchy);
        col *= mix(.58, 1.08, smoothstep(0.,.65,vS)) * mix(.42,1.,vAux.z);
        diffuseColor.rgb = col; diffuseColor.a = alpha;`)
        .replace('#include <opaque_fragment>', `
        vec3 vv = normalize(vViewPosition);
        outgoingLight += sheen(normalize(vTan), vv, clamp(patchy*.7+clump*.5,0.,1.)*(1.-.6*uWet), (hair-.7)*.3, col) * vAux.z;
        outgoingLight += diffuseColor.rgb * pow(1.-abs(dot(vv,normalize(vNormal))),3.) * .22 * vS;
        #include <opaque_fragment>`);
    };
    return m;
  }
  /* sebar jumbai: jumlahnya mengikuti luas permukaan, ukurannya mengikuti panjang bulu di titik itu */
  function buildTufts(G, J, budget) {
    const A = G.attrs, P = A.position[0], N = A.normal[0], X4 = A.aux[0], Fl = A.flow[0], Kd = A.kind[0], SI = A.skinIndex[0], SW = A.skinWeight[0], T = G.idx, nt = T.length / 3;
    let seed = 12345; const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647, cdf = new Float32Array(nt); let sum = 0;
    for (let t = 0; t < nt; t++) { const [a, b, c] = [T[t * 3], T[t * 3 + 1], T[t * 3 + 2]], ux = P[b * 3] - P[a * 3], uy = P[b * 3 + 1] - P[a * 3 + 1], uz = P[b * 3 + 2] - P[a * 3 + 2], vx = P[c * 3] - P[a * 3], vy = P[c * 3 + 1] - P[a * 3 + 1], vz = P[c * 3 + 2] - P[a * 3 + 2]; const area = Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) / 2, L = (X4[a * 4 + 1] + X4[b * 4 + 1] + X4[c * 4 + 1]) / 3, bad = Kd[a * 3 + 1] > .1 || Kd[a * 3 + 2] > .1 || L < .0045; sum += bad ? 0 : area / Math.pow(Math.max(L, .010), 1.05); cdf[t] = sum; }
    const M = budget, SEG = 3, vn = (SEG + 1) * 2, pos = new Float32Array(M * vn * 3), nor = new Float32Array(M * vn * 3), off = new Float32Array(M * vn * 3), tan = new Float32Array(M * vn * 3), aux = new Float32Array(M * vn * 4), si = new Uint16Array(M * vn * 4), sw = new Float32Array(M * vn * 4), uv = new Float32Array(M * vn * 2), rn = new Float32Array(M * vn * 3), idx = new Uint32Array(M * SEG * 6);
    const p = V(), n = V(), f = V(), w = V(), dir = V(), o = V(), tn = V(), nn = V();
    for (let k = 0; k < M; k++) {
      const q = (k + rnd()) / M * sum; let lo = 0, hi = nt - 1; while (lo < hi) { const m = lo + hi >> 1; cdf[m] < q ? lo = m + 1 : hi = m; }
      let u = rnd(), v = rnd(); if (u + v > 1) { u = 1 - u; v = 1 - v; } const id = [T[lo * 3], T[lo * 3 + 1], T[lo * 3 + 2]], bw = [1 - u - v, u, v], mix = (arr, st, c) => arr[id[0] * st + c] * bw[0] + arr[id[1] * st + c] * bw[1] + arr[id[2] * st + c] * bw[2], near = id[bw.indexOf(Math.max(...bw))];
      p.set(mix(P, 3, 0), mix(P, 3, 1), mix(P, 3, 2)); n.set(mix(N, 3, 0), mix(N, 3, 1), mix(N, 3, 2)).normalize(); f.set(mix(Fl, 3, 0), mix(Fl, 3, 1), mix(Fl, 3, 2)).normalize();
      const ax = [0, 1, 2, 3].map(c => mix(X4, 4, c)), len = ax[1], long = ss(.02, .06, len), L = len * (.95 + .75 * rnd()) * lerp(.95, 1.0, long), W = L * lerp(.60, .46, long) * (.8 + .5 * rnd());
      f.addScaledVector(w.crossVectors(n, f).normalize(), (rnd() - .5) * .75).normalize(); // arah sedikit acak
      w.crossVectors(n, f).normalize(); const lift = lerp(.30, .52, long) + rnd() * .30, tw = (rnd() - .5) * 1.3; w.multiplyScalar(Math.cos(tw)).addScaledVector(n, Math.sin(tw)).normalize();
      const r3 = [rnd(), rnd(), rnd()]; o.set(0, 0, 0); let base = k * vn;
      for (let j = 0; j <= SEG; j++) {
        const t = j / SEG; dir.copy(n).multiplyScalar(lift * (1 - .75 * t)).addScaledVector(f, .55 + .5 * t); dir.y -= .22 * t * long; tn.copy(dir).normalize(); if (j) o.addScaledVector(tn, L / SEG);
        for (let e = 0; e < 2; e++) { const i = base + j * 2 + e, x = (e - .5) * W; pos.set([p.x, p.y, p.z], i * 3); off.set([o.x + w.x * x - n.x * .004, o.y + w.y * x - n.y * .004, o.z + w.z * x - n.z * .004], i * 3); nn.copy(n).addScaledVector(w, (e - .5) * .5).normalize(); nor.set([nn.x, nn.y, nn.z], i * 3); tan.set([tn.x, tn.y, tn.z], i * 3); aux.set(ax, i * 4); uv.set([e, t], i * 2); rn.set(r3, i * 3); for (let c = 0; c < 4; c++) { si[i * 4 + c] = SI[near * 4 + c]; sw[i * 4 + c] = SW[near * 4 + c]; } }
        if (j < SEG) idx.set([base + j * 2, base + j * 2 + 1, base + j * 2 + 3, base + j * 2, base + j * 2 + 3, base + j * 2 + 2], (k * SEG + j) * 6);
      }
    }
    const g = new THREE.BufferGeometry(); for (const [k, a, z] of [['position', pos, 3], ['normal', nor, 3], ['off', off, 3], ['tan3', tan, 3], ['aux', aux, 4], ['skinIndex', si, 4], ['skinWeight', sw, 4], ['cuv', uv, 2], ['rnd3', rn, 3]]) g.setAttribute(k, new THREE.BufferAttribute(a, z)); g.setIndex(new THREE.BufferAttribute(idx, 1)); return g;
  }

  /* pantulan untuk mata dan hidung: ruangan sederhana dengan jendela terang */
  let ENV = null;
  function makeEnv(renderer) {
    const sc = new THREE.Scene(), add = (c, i, w, h, x, y, z) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(i), side: THREE.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); sc.add(m); };
    sc.background = new THREE.Color(.16, .15, .14); add('#ffffff', 14, 1.5, 2.1, -2.2, 2.4, 3.2); add('#ffffff', 14, 1.5, 2.1, -.5, 2.4, 3.6); add('#fff0dd', 2.2, 5, 4, 5, 1.5, 0); add('#8d857b', .8, 12, 12, 0, -3, 0); add('#cfe0ee', 1.1, 12, 12, 0, 6, 0);
    const pm = new THREE.PMREMGenerator(renderer); ENV = pm.fromScene(sc, .02, .1, 40).texture; pm.dispose(); return ENV;
  }

  /* iris digambar sekali, lalu diletakkan di dalam bola mata dan dibiaskan oleh kornea */
  function eyeTexture(kind) {
    const c = document.createElement('canvas'); c.width = c.height = 512; const g = c.getContext('2d'), M = 256, R = 200, B = kind === 'biru';
    const col = B ? ['#4f7d9e', '#86b4cf', '#5e93b8', '#2c5a7d', '#0e202e'] : ['#2a160a', '#5a3519', '#432510', '#241206', '#0b0503'];
    g.fillStyle = B ? '#40342f' : '#1d1410'; g.fillRect(0, 0, 512, 512);
    const gr = g.createRadialGradient(M, M, 40, M, M, R); [0, .28, .62, .86, 1].forEach((p, i) => gr.addColorStop(p, col[i])); g.fillStyle = gr; g.beginPath(); g.arc(M, M, R, 0, 7); g.fill();
    g.save(); g.beginPath(); g.arc(M, M, R - 8, 0, 7); g.clip(); let a = 0;
    for (let i = 0; i < 900; i++) { a = Math.random() * 6.2832; const r0 = 58 + Math.random() * 40, r1 = r0 + 30 + Math.random() * 95, b = a + (Math.random() - .5) * .10, l = Math.random(); g.strokeStyle = l > .5 ? (B ? `rgba(226,243,250,${.05 + .16 * Math.random()})` : `rgba(150,96,50,${.05 + .14 * Math.random()})`) : `rgba(8,18,28,${.05 + .15 * Math.random()})`; g.lineWidth = .7 + Math.random() * 1.8; g.beginPath(); g.moveTo(M + Math.cos(a) * r0, M + Math.sin(a) * r0); g.quadraticCurveTo(M + Math.cos((a + b) / 2 + .03) * (r0 + r1) / 2, M + Math.sin((a + b) / 2 + .03) * (r0 + r1) / 2, M + Math.cos(b) * r1, M + Math.sin(b) * r1); g.stroke(); }
    g.restore(); const pr = B ? 104 : 112, pg = g.createRadialGradient(M, M, pr * .82, M, M, pr * 1.18); pg.addColorStop(0, '#020203'); pg.addColorStop(.6, 'rgba(2,2,3,.9)'); pg.addColorStop(1, 'rgba(2,2,3,0)'); g.fillStyle = pg; g.beginPath(); g.arc(M, M, pr * 1.18, 0, 7); g.fill();
    const lg = g.createRadialGradient(M, M, R * .86, M, M, R * 1.08); lg.addColorStop(0, 'rgba(6,10,14,0)'); lg.addColorStop(.6, 'rgba(6,10,14,.75)'); lg.addColorStop(1, 'rgba(6,10,14,0)'); g.fillStyle = lg; g.beginPath(); g.arc(M, M, R * 1.08, 0, 7); g.fill();
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
  }
  function eyeMaterial(r, kind) {
    const m = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: .035, envMap: ENV, envMapIntensity: 1.0, specularIntensity: 1, ior: 1.376 }), u = m.userData.u = { uIris: { value: eyeTexture(kind) }, uR: { value: r }, uLid: { value: new THREE.Vector2(.5, .4) } };
    m.onBeforeCompile = s => { Object.assign(s.uniforms, u);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vEp, vEv;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvEp = position; vEv = (inverse(modelMatrix)*vec4(cameraPosition,1.)).xyz - position;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vEp, vEv; uniform sampler2D uIris; uniform float uR; uniform vec2 uLid;').replace('#include <color_fragment>', `
        vec3 eN = normalize(vEp), eD = refract(-normalize(vEv), eN, 1./1.376); vec3 ep = vEp/uR; float zi = .74; vec2 ip = ep.xy; // bidang iris di belakang kornea
        if (ep.z > zi) ip += eD.xy * ((zi-ep.z)/min(eD.z,-.15));
        float rr = length(ip)/.80; vec3 ic = texture2D(uIris, .5 + ip/.80*.390625).rgb;
        vec3 scl = vec3(.10,.070,.060)*(1.-.45*smoothstep(.55,.95,length(ep.xy)));
        diffuseColor.rgb = mix(ic, scl, smoothstep(.98,1.10,rr));
        diffuseColor.rgb *= mix(.28,1.,smoothstep(uLid.x, uLid.x-.34, ep.y)) * mix(.62,1.,smoothstep(-uLid.y, -uLid.y+.16, ep.y)); // bayangan kelopak`); };
    return m;
  }
  /* hidung: butiran rinarium dari noise Voronoi, basah tapi tidak rata */
  function noseMaterial() {
    const m = new THREE.MeshPhysicalMaterial({ color: 0x1a1718, roughness: .55, clearcoat: .45, clearcoatRoughness: .38, envMap: ENV, envMapIntensity: .40 });
    m.onBeforeCompile = s => {
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vNp;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvNp = position;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vNp;' + NOISE + `
        float vor(vec3 p){ vec3 i=floor(p),f=fract(p); float a=9.,b=9.; for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++)for(int z=-1;z<=1;z++){ vec3 g=vec3(x,y,z); vec3 o=h3(i+g+31.); float d=length(g+o-f); if(d<a){b=a;a=d;} else b=min(b,d); } return smoothstep(.02,.34,b-a); }`)
        .replace('#include <color_fragment>', 'float pb = vor(vNp*9.5); diffuseColor.rgb *= mix(.45,1.15,pb)*(.8+.4*n3(vNp*3.)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.12,.075,.075), .35*smoothstep(.35,.8,vNp.y));')
        .replace('#include <normal_fragment_maps>', `vec3 dpx=dFdx(-vViewPosition), dpy=dFdy(-vViewPosition); vec3 r1=cross(dpy,normal), r2=cross(normal,dpx); float det=dot(dpx,r1); float bs=.0011*length(dpx)/max(length(dFdx(vNp)),1e-6)*22.; vec3 gd=sign(det)*(dFdx(pb)*r1+dFdy(pb)*r2)*bs*.45; normal=normalize(abs(det)*normal-gd);`)
        .replace('#include <clearcoat_normal_fragment_maps>', '#ifdef USE_CLEARCOAT\n clearcoatNormal = normalize(mix(clearcoatNormal, normal, .55));\n#endif')
        .replace('#include <opaque_fragment>', `vec3 np = vec3(abs(vNp.x),vNp.yz);
        float hole = min(length((np-vec3(.44,-.06,.62))/vec3(.21,.25,.34)), length((np-vec3(.80,-.26,.42))/vec3(.38,.10,.46)));
        outgoingLight *= mix(.05,1.,smoothstep(.80,1.18,hole)); // lubang hidung menelan cahaya
        #include <opaque_fragment>`)
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(.72,.38,pb)*(.8+.4*n3(vNp*4.));');
    };
    return m;
  }

  /* ---------- kelas anjing ---------- */
  class Dog {
    constructor(opt = {}) {
      this.group = new THREE.Group(); this.inner = new THREE.Group(); this.group.add(this.inner);
      this.opt = Object.assign({ coat: 'abu', eyeR: 'biru', eyeL: 'cokelat', shells: 16, tufts: 22000, detail: 1 }, opt);
      this.U = { uTime: { value: 0 }, uFluff: { value: 1 }, uWind: { value: .03 }, uRoot: { value: new THREE.Color() }, uTip: { value: new THREE.Color() }, uWhite: { value: new THREE.Color() }, uDens: { value: 150 }, uWarm: { value: 0 }, uDirt: { value: 0 }, uWet: { value: 0 }, uJaw: { value: 0 }, uBlink: { value: 0 } };
      this.mat = furMaterial(this.U); this.tmat = tuftMaterial(this.U);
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
      if (this.mesh) { this.mesh.geometry.dispose(); this.shadow.geometry.dispose(); this.tufts.geometry.dispose(); this.inner.remove(this.mesh, this.shadow, this.tufts); this.parts.forEach(p => p.parent && p.parent.remove(p)); }
      const inv = BONES.map((b, i) => { const p = this.restOf(b); this.bones[i].position.copy(p); this.bones[i].quaternion.identity(); return new THREE.Matrix4().makeTranslation(-p.x, -p.y, -p.z); });
      const sk = this.skeleton = new THREE.Skeleton(this.bones, inv);
      this.mesh = new THREE.SkinnedMesh(geo, this.mat); this.mesh.frustumCulled = false; this.mesh.bind(sk, new THREE.Matrix4());
      this.shadow = new THREE.SkinnedMesh(plain, new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false })); this.shadow.castShadow = true; this.shadow.frustumCulled = false; this.shadow.bind(sk, new THREE.Matrix4());
      this.tufts = new THREE.SkinnedMesh(buildTufts(G, J, this.opt.tufts), this.tmat); this.tufts.frustumCulled = false; this.tufts.bind(sk, new THREE.Matrix4()); this.mesh.receiveShadow = this.tufts.receiveShadow = true;
      this.inner.add(this.mesh, this.shadow, this.tufts);
      // kerapatan helai mengikuti ukuran nyata, dibatasi supaya tidak berkedip
      this.U.uDens.value = clamp(heightM * 720, 190, 400);
      this.U.uWarm.value = ss(9, 2, months) * .8;
      this.setLook(this.opt); this.buildFace(d, J, S);
      this.tri = G.idx.length / 3; this.verts = G.n;
      this.pose = null; this.apply(this.POSES().berdiri);
    }
    restOf(b) { const J = this.J; return b.startsWith('tail') ? J.tail[+b[4]] : b[1] === 't' ? J[b[0] + 'p' + b[2]] : J[b]; }
    setLook(o) {
      Object.assign(this.opt, o); const c = COATS[this.opt.coat] || COATS.abu;
      this.U.uRoot.value.set(c.root); this.U.uTip.value.set(c.tip); this.U.uWhite.value.set(c.white);
      if (this.eyes) this.eyes.forEach(e => { e.u.uIris.value = eyeTexture(e.side > 0 ? this.opt.eyeL : this.opt.eyeR); });
    }
    buildFace(d, J, S) {
      const hs = d.hs, head = this.B.head, jaw = this.B.jaw; this.parts = []; this.eyes = []; this.lids = [];
      const add = (o, p) => { p.add(o); this.parts.push(o); return o; };
      const lidMat = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: .6, specularIntensity: .35, side: THREE.DoubleSide, envMap: ENV, envMapIntensity: .25 }); lidMat.onBeforeCompile = s => { // kelopak berambut halus: matikan kilap dan beri serat di bagian yang terang
        s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vLp;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvLp = position;');
        s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vLp; uniform float uLr;' + NOISE).replace('#include <color_fragment>', '#include <color_fragment>\nfloat hairy = smoothstep(.04,.16,diffuseColor.r), st = n3(vec3(vLp.x*46., vLp.y*9., 3.)/uLr) * .65 + .35*n3(vec3(vLp.x*90., vLp.y*16., 8.)/uLr); diffuseColor.rgb *= mix(1., .45 + .95*st, hairy);').replace('#include <opaque_fragment>', '#include <opaque_fragment>'); s.uniforms.uLr = { value: S.eyeR };
      };
      const wet = new THREE.MeshPhysicalMaterial({ color: 0x5a2f2c, roughness: .22, clearcoat: .8, envMap: ENV });
      S.eyes.forEach((c, i) => {
        const x = i ? -1 : 1, r = S.eyeR, g = new THREE.Group(); g.position.copy(c).sub(J.head); g.rotation.set(0, S.eye.yaw * x, 0); add(g, head);
        const mat = eyeMaterial(r, x > 0 ? this.opt.eyeL : this.opt.eyeR), ball = new THREE.Mesh(new THREE.SphereGeometry(r, 40, 30), mat); ball.rotation.y = .60 * x; g.add(ball);
        const n = 56, rings = 6, geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * rings * 3), 3)); geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * rings * 3), 3)); const id = [];
        for (let a = 0; a < rings - 1; a++) for (let b = 0; b < n; b++) { const p = a * n + b, q = a * n + (b + 1) % n; x > 0 ? id.push(p, q + n, q, p, p + n, q + n) : id.push(p, q, q + n, p, q + n, p + n); } geo.setIndex(id); const lid = new THREE.Mesh(geo, lidMat); lid.frustumCulled = false; g.add(lid);
        const duct = new THREE.Mesh(new THREE.SphereGeometry(r * .13, 12, 10), wet); duct.scale.set(1.25, .62, .6); { const px = -S.eye.a * .98, py = -S.eye.a * S.eye.slant * .98; duct.position.set(px * x, py, Math.sqrt(r * r * 1.0 - px * px - py * py)); } g.add(duct);
        this.eyes.push({ side: x, g, ball, lid, u: mat.userData.u, last: -1 });
      });
      // hidung
      const nr = lerp(.108, .118, ss(8, 2, d.m)) * hs, npos = V(0, -.040 * hs, (S.mEnd + .100) * hs);
      const nf = (x, y, z) => { const ax = Math.abs(x);
        const el = (cx, cy, cz, rx, ry, rz) => { const a = (ax - cx) / rx, b = (y - cy) / ry, c = (z - cz) / rz, k = Math.hypot(a, b, c); return (k - 1) * Math.min(rx, ry, rz); };
        let q = el(0, .10, -.10, .98, .66, .74); q = smin(q, el(.58, -.10, .02, .52, .50, .56), .30); q = smin(q, el(0, -.42, .06, .40, .46, .50), .28);
        q = smax(q, -el(.44, -.06, .66, .19, .23, .30), .08); q = smax(q, -el(.80, -.26, .42, .36, .085, .42), .09); q = smax(q, -el(0, -.42, .66, .035, .75, .22), .07); return q; };
      const ng = nets(nf, V(-1.4, -1.2, -1.1), V(1.4, 1.1, 1.1), .055), geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(ng.pos, 3)); geo.setIndex(ng.idx); geo.computeVertexNormals();
      const nose = new THREE.Mesh(geo, noseMaterial()); nose.scale.setScalar(nr); nose.position.copy(npos); add(nose, head); this.nose = nose;
      // kumis
      const wp = [], wn = 11; for (const x of [1, -1]) for (let i = 0; i < wn; i++) { const row = i % 3, u = Math.floor(i / 3) / 3, a = V(.165 * x, -.12 - row * .045, S.mEnd - .10 - u * .16).multiplyScalar(hs), l = (.34 + .22 * u) * hs, d0 = V(x * .9, -.10 - row * .14, .28 - u * .7).normalize(), side = V(0, 1, 0).cross(d0).normalize().multiplyScalar(.0032 * hs), up = V(0, .0032 * hs, 0); let q = a.clone(); for (let j = 0; j < 4; j++) { const e = q.clone().addScaledVector(d0, l / 4); d0.y -= .07; d0.z -= .06; const w0 = 1 - j / 4, w1 = 1 - (j + 1) / 4; for (const s of [side, up]) { const A = q.clone().addScaledVector(s, w0), B = q.clone().addScaledVector(s, -w0), C = e.clone().addScaledVector(s, w1), D = e.clone().addScaledVector(s, -w1); wp.push(...A, ...B, ...C, ...B, ...D, ...C); } q = e; } }
      const wg = new THREE.BufferGeometry(); wg.setAttribute('position', new THREE.Float32BufferAttribute(wp, 3)); add(new THREE.Mesh(wg, new THREE.MeshBasicMaterial({ color: 0xd9d5cf, side: THREE.DoubleSide, transparent: true, opacity: .75 })), head);
      // gigi
      const tm = new THREE.MeshStandardMaterial({ color: 0xf3ecdc, roughness: .35 }), mk = (par, x, y, z, h, r, dn) => { const t = new THREE.Mesh(new THREE.ConeGeometry(r * hs, h * hs, 8), tm); t.position.set(x * hs, y * hs, z * hs); if (dn) t.rotation.x = Math.PI; add(t, par); return t; };
      const jawL = (x, y, z) => { const s = Math.sin(JAW_REST), c = Math.cos(JAW_REST), yy = y + .26, zz = z - .10; return [x, yy * c - zz * s, yy * s + zz * c]; };
      this.teeth = [];
      for (const x of [1, -1]) {
        this.teeth.push(mk(head, .108 * x, -.298, S.mEnd - .02, .105, .023, 1));
        this.teeth.push(mk(jaw, ...jawL(.062 * x, -.288, S.mEnd - .13), .085, .020, 0));
        for (let i = 0; i < 3; i++) this.teeth.push(mk(head, .025 * (i * 1.3 + .5) * x, -.262, S.mEnd + .070 - i * .012, .034, .013, 1));
      }
      // lidah
      const tg = new THREE.SphereGeometry(1, 16, 20); tg.rotateX(Math.PI / 2); this.tongueBase = tg.attributes.position.array.slice(); { const b = this.tongueBase, cl = []; for (let i = 0; i < b.length; i += 3) { const v = lerp(.62, 1, ss(.0, .28, Math.abs(b[i]))) * lerp(.72, 1, ss(-1, .6, b[i + 2])); cl.push(v, v * .95, v * .95); } tg.setAttribute('color', new THREE.Float32BufferAttribute(cl, 3)); }
      this.tongue = new THREE.Mesh(tg, new THREE.MeshPhysicalMaterial({ color: 0x9c4650, vertexColors: true, roughness: .62, clearcoat: .35, clearcoatRoughness: .3, envMap: ENV, envMapIntensity: .5 })); add(this.tongue, jaw); this.setTongue(0);
    }
    /* kelopak: enam cincin dari tepi basah, bibir kelopak yang tebal, sampai masuk ke bawah bulu */
    setLids(e, open, brow) {
      const S = this.S, E = S.eye, r = E.r, P = e.lid.geometry.attributes.position, C = e.lid.geometry.attributes.color, n = 56, x = e.side;
      const shape = (th, grow) => { const c = Math.cos(th), sn = Math.sin(th), med = c < 0 ? 1 + .16 * Math.pow(-c, 6) : 1, X = c * E.a * med, k = Math.min(1, Math.abs(c)), arch = sn > 0 ? 1 - Math.pow(k, 2.1) : 1 - Math.pow(k, 2.6), lo = -E.lo * arch, up = lerp(lo + E.up * .04 * arch, E.up * arch * (1 - .28 * c) * (1 + brow), open); return [X, (sn >= 0 ? (sn === 0 ? 0 : up) : lo) + X * E.slant - (c < -.8 ? (-c - .8) * .16 * r : 0)]; };
      // jarak ke luar celah, jari-jari bola, gelap terang
      const R = [[-.02, .985, .16], [.0, 1.045, .10], [.055, 1.085, .055], [.075, 1.09, .035], [.20, 1.09, .035], [.44, 1.055, .04]];
      for (let a = 0; a < R.length; a++) for (let b = 0; b < n; b++) {
        const th = b / n * 6.28318, [sx, sy] = shape(th), wide = Math.sin(th) > 0 ? E.up * (1 - Math.pow(Math.abs(Math.cos(th)), 2.1)) * (1 - .28 * Math.cos(th)) + sx * E.slant - sy : 0, c = Math.cos(th), sn = Math.sin(th), g = R[a][0] * r, corner = 1 + .5 * Math.pow(Math.abs(c), 4), px = sx + c * g * corner, py = sy + Math.max(0, wide) * [0, .16, .38, .7, 1][Math.max(0, a - 1)] + (sn >= 0 ? 1 : -1) * Math.pow(Math.abs(sn), .7) * g * (sn > 0 ? 1.0 : .8), q = R[a][1] * r, z = Math.sqrt(Math.max(.02 * r * r, q * q - px * px - py * py)), i = a * n + b; P.setXYZ(i, px * x, py, z);
        const fur = sn > .05 && a >= 2 ? (1 - open) * [0, 0, .01, .05, .36, .44][a] * ss(.0, .5, sn) : 0, v = Math.max(a < 2 ? lerp(.02, R[a][2], open) : R[a][2], fur); C.setXYZ(i, v * (a < 2 ? 1.25 : 1), v * .92, v * .9);
      }
      P.needsUpdate = C.needsUpdate = true; e.lid.geometry.computeVertexNormals(); if (open < .6) { const N = e.lid.geometry.attributes.normal, k = .8 * ss(.6, .2, open); for (let i = 0; i < N.count; i++) N.setXYZ(i, N.getX(i) * (1 - k), lerp(N.getY(i), .35, k), lerp(N.getZ(i), .94, k)); } this.U.uBlink.value = 1 - open; e.u.uLid.value.set(lerp(-E.lo, E.up, open) / r + .06, E.lo / r + .04);
    }
    setTongue(out) {
      const hs = this.d.hs, S = this.S, p = this.tongue.geometry.attributes.position, b = this.tongueBase;
      const s = Math.sin(JAW_REST), c = Math.cos(JAW_REST), front = S.mEnd - .12, len = front - .12 + out * .62;
      for (let i = 0; i < p.count; i++) {
        const t = (b[i * 3 + 2] + 1) / 2, w = (.115 + .035 * out * ss(.4, .9, t)), th = .044;
        const l = t * len, over = Math.max(0, l - (front - .10)), a = Math.min(over * 5.5, 1.35) * (out > 0 ? 1 : 0);
        let zz = .12 + Math.min(l, front - .10) + (over ? Math.sin(a) * over * .62 : 0), yy = -.262 + .03 * Math.sin(t * 3) - (over ? (1 - Math.cos(a)) * over * 1.05 : 0);
        const ring = Math.sqrt(Math.max(0, 1 - b[i * 3 + 2] * b[i * 3 + 2])), x = b[i * 3] * w / Math.max(.25, Math.pow(ring, .55)), // ujung lidah membulat lebar, bukan lancip
           nY = b[i * 3 + 1] * th * Math.cos(a) - .012 * (1 - Math.abs(b[i * 3])) , nZ = b[i * 3 + 1] * th * Math.sin(a);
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
      // kelopak hanya dihitung ulang saat berubah
      this.U.uJaw.value = ss(.06, .2, F.jaw);
      for (const e of this.eyes) { const o = 1 - clamp(F.blink, 0, 1), key = Math.round(o * 40) + Math.round((F.brow - eb * .12) * 40) * 100; if (key !== e.last) { e.last = key; this.setLids(e, o, F.brow - eb * .12); } e.ball.rotation.set(mod.eyeY || 0, (mod.eyeX || 0) - e.side * .27, 0); }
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
  window.HuskyDog = { Dog, makeEnv, COATS, curve, lerp, clamp, ss };
})();
