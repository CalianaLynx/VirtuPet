/* =====================================================================
   8. BODY LANGUAGE: whole-body poses, gaits and the per-frame rig
      A pose only says how low the hips and shoulders are and where the paws go;
      two-bone IK finds the joint angles, so every pose works at every age.
   ===================================================================== */
const POSE0 = { dr: 0, df: 0, nk: 0, hd: 0, hz: 0, hk: 0, fz: 0, wr: 0, bend: 0, tl: 0, sz: 0, rl: 0, up: 0 };
/* dr, df: rear and front drop (0 standing .. 1 belly on the ground) | nk, hd: neck and head pitch, down is + | hz, fz: hind and front paws forward
   hk, wr: 1 lays the hock / wrist flat on the ground | bend: sideways curl | tl: tail lowered | sz: body slides forward | rl, up: rolls onto the side, and how high the ribs then lie */
const POSES = {
  stand: {},
  sit:    { dr: .80, df: .03, hz: .17, hk: .95, nk: .10, tl: .35 },
  lie:    { dr: .97, df: .95, hz: .15, hk: 1, fz: .25, wr: 1, nk: -.12, tl: .5 },
  rest:   { dr: .97, df: 1.17, hz: .15, hk: 1, fz: .27, wr: 1, nk: 1.72, hd: -1.42, tl: .9 },          // chin on the paws
  curl:   { dr: 1, df: 1.17, hz: .22, hk: 1, fz: .08, wr: 1, nk: 1.72, hd: -1.12, bend: 1, tl: 1.1 },    // the "Siberian swirl"
  flop:   { dr: .30, df: .30, fz: .10, hz: .06, nk: .30, hd: -.05, tl: .7, rl: 1.42, up: .15 },          // flat on the side, deep sleep
  bow:    { dr: 0, df: .74, fz: .24, wr: .95, nk: -.42, hd: -.10, tl: -.15 },
  eat:    { dr: .02, df: .66, fz: .20, wr: .35, nk: 1.22, hd: -.10 },
  sniff:  { dr: .04, df: .42, fz: .09, nk: 1.02, hd: -.25 },
  howl:   { dr: .80, df: .0, hz: .17, hk: .95, nk: -.62, hd: -.62, tl: .35 },
  howlUp: { nk: -.62, hd: -.58 },
  crouch: { dr: .34, df: .50, nk: .12, hd: -.16, fz: .06, tl: .35 },
  squat:  { dr: .52, hz: .13, hk: .35, nk: .02, tl: -.35 },
  dig:    { dr: 0, df: .46, fz: .14, nk: .62, hd: .05 },
  tug:    { dr: .30, df: .26, fz: .18, hz: .02, nk: .22, hd: -.10, sz: -.07 },
  lens:   { nk: .10, hd: -.10, sz: .05 },
};
const NOSEDOWN = new Set(['eat', 'sniff']); // a grown dog has a smaller head on longer legs, so the chest dips a little more to bring the nose to the bowl
const body = { pose: 'stand', cur: { ...POSE0 }, rate: 5, x: 0, z: 0, yaw: .4, v: 0, turn: 0, phase: 0, jump: 0, vy: 0, dig: 0, dream: 0, chew: 0, shake: 0, heli: 0, gaze: null, gz: [0, 0], roll: 0, step: 0 };
const voice = { jaw: 0, t: 9, syl: [], shaking: 0 };
const A = { breath: 0, wag: 0, blinkT: 2, blink: -1, look: [0, 0, 0], lookTo: [0, 0, 0], lookT: 2, ear: { L: [0, 0], R: [0, 0] }, earT: 1.5, bob: 0 };
const flick = (s, k = 9) => { A.ear[s || (Math.random() < .5 ? 'L' : 'R')][1] += (Math.random() < .5 ? -1 : 1) * k; };

/* gait: where each paw is in its step. Returns [forward offset, lift] in leg space */
const GAIT = { hL: [0, 0, 0], fL: [.25, .5, .52], hR: [.5, .5, .10], fR: [.75, 0, .62] }; // phase in walk, trot, gallop
function step(leg, v, swing) {
  const w1 = smoothstep(v, .75, 1.15), w2 = smoothstep(v, 1.9, 2.5), g = GAIT[leg], ph = (body.phase + lerp(lerp(g[0], g[1], w1), g[2], w2)) % 1, duty = lerp(lerp(.64, .50, w1), .42, w2), S = Math.min(.66, v / Math.max(.6, gaitHz(v)) * duty), on = Math.min(1, v / .25 + swing);
  if (ph < duty) return [S * (.5 - ph / duty), 0]; const u = (ph - duty) / (1 - duty); return [S * (u * u * (3 - 2 * u) - .5), Math.sin(Math.PI * u) * lerp(.07, .17, smoothstep(v, .4, 2.4)) * on];
}
const gaitHz = v => .85 + .66 * v - .10 * Math.max(0, v - 1.2) ** 2;

function solveLeg(names, rest, S, th, paw, flat, bend) { // S: shoulder or hip [y,z]; th: body pitch; paw [y,z]; flat: how far the last segment lies down
  const [u, m, e, f] = rest, k = P.leg, l1 = Math.hypot(m.y - u.y, m.z - u.z) * k, l2 = Math.hypot(e.y - m.y, e.z - m.z) * k, a = -flat, ca = Math.cos(a), sa = Math.sin(a), py = (e.y - f.y) * k, pz = (e.z - f.z) * k;
  const wy = paw[0] + py * ca - pz * sa - S[0], wz = paw[1] + py * sa + pz * ca - S[1], ct = Math.cos(-th), st = Math.sin(-th), dy = wy * ct - wz * st, dz = wy * st + wz * ct;
  const d = clamp(Math.hypot(dy, dz), Math.abs(l1 - l2) * 1.04, (l1 + l2) * .9995), ang = Math.atan2(dz, dy), q = Math.acos(clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1)) * bend, a1 = ang + q, ky = Math.cos(a1) * l1, kz = Math.sin(a1) * l1, a2 = Math.atan2(Math.sin(ang) * d - kz, Math.cos(ang) * d - ky), r1 = Math.atan2(m.z - u.z, m.y - u.y), r2 = Math.atan2(e.z - m.z, e.y - m.y);
  joint[names[0]].rotation.x = a1 - r1; joint[names[1]].rotation.x = (a2 - r2) - (a1 - r1); joint[names[2]].rotation.x = a - th - (a2 - r2); joint[names[3]].rotation.x = -a;
}
const LEGS = [['fL', 'arm', 'L', 1], ['fR', 'arm', 'R', 1], ['hL', 'leg', 'L', -1], ['hR', 'leg', 'R', -1]].map(([id, n, s, bend]) => { const N = [n + 'U' + s, n + 'L' + s, n + 'P' + s, 'paw' + id[0].toUpperCase() + s]; return { id, bend, N, rest: N.map(k => REST[k]), front: n === 'arm', s: s === 'L' ? 1 : -1 }; });

function animate(dt) {
  blendFace(dt); const sp = CONFIG.speed, c = body.cur, k = 1 - Math.exp(-dt * body.rate), T = POSES[body.pose]; for (const n in c) c[n] += (((T[n] || 0) + (n === 'df' && NOSEDOWN.has(body.pose) ? P.dip : 0)) * (n === 'bend' || n === 'rl' ? body.side || 1 : 1) - c[n]) * k;
  A.breath += dt * P.breath * X.breath * sp.breath * 1.35; A.wag += dt * P.wag * X.wagS * sp.tail * (1 + body.heli * .8); A.bob += dt * 7.5;
  const vl = body.v / P.size, down = Math.max(c.dr, c.df); body.phase = (body.phase + dt * (vl > .02 ? gaitHz(vl) : Math.min(1.6, Math.abs(body.turn) * 1.1))) % 1; const swing = Math.min(1, Math.abs(body.turn) * .9), run = smoothstep(vl, 1.9, 2.5);
  // the voice: jaw follows the syllables
  voice.t += dt; let env = 0; for (const [a, b, g] of voice.syl) if (voice.t > a && voice.t < b) env = Math.max(env, g * Math.sin(Math.PI * Math.pow((voice.t - a) / (b - a), .7))); if (voice.env) { if (voice.t < voice.end) env = voice.env(voice.t); else voice.env = null; } voice.jaw += (env * .26 - voice.jaw) * (1 - Math.exp(-dt * 26));
  // 1. breathing: the ribcage swells, the head counters softly
  const calm = 1 - smoothstep(X.lid, .1, .6), b = Math.sin(A.breath), br = b * P.breathAmp * (down > .8 ? 1.5 : 1); shape.chest.scale.set(P.chestW * (1 + br * 1.4), P.chestH * (1 + br), 1 + br * .4);
  const bounce = Math.pow(Math.abs(Math.sin(A.bob * .5)), 1.6) * P.bob * .020 * calm * (1 - down) * (vl < .05 ? 1 : 0) + br * .16 + (vl > .05 ? Math.sin(body.phase * 12.566) * .010 * Math.min(1, vl) + run * Math.sin(body.phase * 6.283 + 1) * .05 : 0), by = bounce - .010 - P.bob * .016;
  // 2. body: hips and shoulders at their pose height give the pitch of the trunk
  const js = joint.spine.position, jc = joint.chest.position, ja = joint.armUL.position, jh = joint.legUL.position, sy = js.y + jc.y + ja.y, sz = js.z + jc.z + ja.z, stand = REST.pelvis.y + P.bodyY;
  const hip = lerp(stand + jh.y, .165, c.dr) + by * (1 - c.dr), sho = lerp(stand + sy, .25 * P.chestH - .12, c.df) + by * (1 - c.df) + br * .1, dy = sy - jh.y, dz = sz - jh.z, R = Math.hypot(dy, dz), th = Math.acos(clamp((sho - hip) / R, -.9, .9)) - Math.atan2(dz, dy) + run * Math.sin(body.phase * 6.283 - .6) * .13;
  const ct = Math.cos(th), st = Math.sin(th), shoZ = REST.pelvis.z * P.trunk + sz + c.sz, py = hip - (jh.y * ct - jh.z * st), pz = shoZ - (sy * st + sz * ct); joint.pelvis.position.set(0, py, pz);
  const side = c.bend, turnBend = clamp(body.turn * .10, -.22, .22); joint.pelvis.rotation.set(th, -side * .30, 0); joint.spine.rotation.set(0, side * .62 + turnBend, 0); joint.chest.rotation.set(0, side * .75 + turnBend, 0);
  body.shake = Math.max(0, body.shake - dt); const shk = body.shake > 0 ? Math.sin(body.shake * 34) * Math.min(1, body.shake * 3) : 0; root.rotation.z = shk * .13 + body.roll + c.rl; joint.spine.rotation.z = -shk * .16;
  // 3. head: idle glances, or a target to follow
  if ((A.lookT -= dt) < 0) { A.lookT = 1.8 + Math.random() * 3.2; A.lookTo = Math.random() < .4 ? [0, 0, 0] : [(Math.random() - .5) * .75, (Math.random() - .5) * .16, (Math.random() - .5) * .30]; }
  let to = A.lookTo.map((v, i) => v * P.idle * (i === 2 ? P.idle : 1)); if (body.gaze) { const dx = body.gaze.x - body.x, dz2 = body.gaze.z - body.z; let a = Math.atan2(dx, dz2) - body.yaw; a = Math.atan2(Math.sin(a), Math.cos(a)); const h = joint.head.getWorldPosition(tmp).y; to = [clamp(a, -1.15, 1.15), clamp(-(body.gaze.y - h) / Math.max(.4, Math.hypot(dx, dz2)) * .9, -.5, .6), 0]; }
  for (let i = 0; i < 3; i++) A.look[i] += (to[i] - A.look[i]) * (1 - Math.exp(-dt * (body.gaze ? 6 : 4.2) * lerp(.6, 1.3, P.idle / 1.5)));
  const still = body.gaze ? 1 : (1 - .75 * Math.min(1, X.wide + X.arc)) * lerp(.35, 1, calm), Lp = pet.lean, back = -th * lerp(.85, .55, c.df), chew = body.chew;
  joint.neck.rotation.set(back + c.nk + P.headDrop * (1 - down) + X.lean + b * .010 * P.idle + Lp[1] * .4 + (vl > .05 ? .12 * Math.min(1, vl) + Math.sin(body.phase * 12.566) * .03 : 0), A.look[0] * .45 * still + Lp[0] * .4 + side * .8, Lp[2] * .3 - shk * .2);
  joint.head.rotation.set(-P.headDrop * .55 * (1 - down) - X.lean * .5 + X.pitch + c.hd - b * .016 * P.idle + A.look[1] * still + Lp[1] - voice.jaw * .5 + chew * .4, A.look[0] * .55 * still + Lp[0] + side * .5, A.look[2] * still + X.roll + Lp[2] + shk * .5);
  U.uGaze.value.set(clamp((to[0] - A.look[0]) * .2 + body.gz[0], -.16, .16), clamp(-(to[1] - A.look[1]) * .2 + body.gz[1], -.06, .06));
  // 4. blinking every 3 to 5 seconds
  if (A.blink < 0 && X.arc < .1 && (A.blinkT -= dt * sp.blink) < 0) A.blink = 0; if (A.blink >= 0) { A.blink += dt / P.blinkLen; if (A.blink >= 1) { A.blink = -1; A.blinkT = 3 + Math.random() * 2; } }
  const lid = Math.max(A.blink < 0 ? 0 : Math.pow(Math.sin(Math.PI * Math.min(1, A.blink)), .6) * 1.04, lerp(.0, .04, smoothstep(ageInYears, .5, 2.4)) + P.frost * .10 + X.lid, X.lid, smoothstep(X.arc, 0, .45) * 1.04); lidU.L.value = lidU.R.value = lid;
  // 5. tail: a wave from base to tip; "helicopter" swings the whole tail in circles
  for (let i = 1; i < 6; i++) { const w = Math.sin(A.wag - i * .62) * Math.min(P.wagAmp * X.wagA, lerp(P.wagAmp, .52, smoothstep(X.wagA, 1, 2.5))) * (i === 1 ? .8 : .55), j = joint['tail' + i], h = body.heli * (i === 1 ? .75 : .12); j.rotation.set(P.tailCurl * (i > 1 ? -.55 : -.2) - (i === 1 ? P.tailDrop + c.tl + Math.abs(side) * .9 : i === 2 ? P.tailDrop * .35 : -P.tailDrop * .10) + Math.cos(A.wag) * h * .7 - (i === 1 ? th * .5 + h * .3 : 0), w * .5 + side * (i === 1 ? -1.0 : i < 5 ? -.55 : 0), w + Math.sin(A.wag) * h); }
  // 6. ears: independent twitches on a damped spring
  if ((A.earT -= dt * sp.ears) < 0) { A.earT = P.earRate * (.5 + Math.random()); flick(null, 7); }
  for (const [s, x] of [['L', 1], ['R', -1]]) { const e = A.ear[s], h = Math.min(dt, .02); for (let q = dt; q > 1e-5; q -= h) { e[1] += (-e[0] * 260 - e[1] * 17) * Math.min(h, q); e[0] += e[1] * Math.min(h, q); } const up = X.earAsym * (x > 0 ? .10 : -.21), fl = run * .30; joint['ear' + s].rotation.set(P.earBack - .06 + e[0] * .5 + X.earBack - fl, x * (.30 + e[0] * .9 - X.earBack * .6), -x * (.13 + P.earOut + X.earOut - up) - e[0] * .5); joint['ear' + s].scale.y = 1 + X.earAsym * (x > 0 ? .07 : -.02); }
  // 7. legs: planted paws, steps, digging strokes and dream twitches
  for (const L of LEGS) { const [f, l] = step(L.id, vl, swing), air = body.jump > .01 ? 1 : 0; let zz = (L.front ? c.fz : c.hz) * P.leg / .84, y = L.rest[3].y * P.paw, fold = L.front ? c.wr : c.hk;
    if (body.dig && L.front) { const q = Math.sin(body.dig * 15 + (L.s > 0 ? 0 : Math.PI)); zz += q * .10; y += Math.max(0, Math.cos(body.dig * 15 + (L.s > 0 ? 0 : Math.PI))) * .12; }
    if (body.dream) { const q = Math.max(0, Math.sin(body.dream * 9 + L.s * 1.3 + (L.front ? 0 : 2)) - .3) * Math.max(0, Math.sin(body.dream * 1.7)); zz += q * .07; y += q * .03; }
    if (body.reach && L.id === body.reach) { zz += .20; y += .22; }
    solveLeg(L.N, L.rest, L.front ? [py + sy * ct - sz * st, pz + sy * st + sz * ct] : [hip, pz + jh.y * st + jh.z * ct], th, [y + l + air * .10, L.rest[3].z * P.leg + (L.front ? 0 : 0) + restShift(L) + zz + f + air * (L.front ? .16 : -.16)], Math.max(fold * 1.40, 0) + (l > 0 ? l * 3.2 : 0) + air * .7, L.bend); }
  // 8. place the dog on the meadow
  const slide = Math.sin(c.rl) * .55 * P.size; dog.position.set(body.x + Math.cos(body.yaw) * slide, body.jump + c.up * P.size, body.z - Math.sin(body.yaw) * slide); dog.rotation.y = body.yaw;
}
const tmp = V(0, 0, 0), restShift = L => { const j = joint[L.N[0]].position; return L.front ? (REST.pelvis.z * P.trunk + joint.spine.position.z + joint.chest.position.z + j.z) - L.rest[0].z * P.leg : (REST.pelvis.z * P.trunk + j.z) - L.rest[0].z * P.leg; }; // paws rest below their own shoulder or hip
