/* Gerak dan tingkah: antrean adegan pendek yang dicampur halus, langkah kaki mengikuti kecepatan nyata. */
class Actor {
  constructor(dog, W) { this.dog = dog; this.W = W; this.x = 0; this.z = .1; this.yaw = .25; this.v = 0; this.ph = 0; this.q = []; this.cur = null; this.t = 0; this.wag = .3; this.wagT = 0; this.face = { jaw: 0, blink: 0, tongue: 0, earBack: 0, earDrop: 0, brow: 0 }; this.look = null; this.ly = 0; this.lp = 0; this.tilt = 0; this.blinkIn = 2; this.time = 0; this.pant = 0; this.hold = null; this.kv = { wag: .3 }; this.mod = {}; this.legs = null; this.poses = null; }
  get h() { return this.dog.h; }
  setAge(m, h) { this.dog.setAge(m, h); this.poses = this.dog.POSES(); this.pitch = 1 + .85 * HuskyDog.ss(8, 2, m); }
  go(list, force) { this.q = list.slice(); this.cur = null; this.t = 0; if (this.drop) this.drop(); }
  get busy() { return !!this.cur || this.q.length > 0; }
  next() { if (this.cur && this.cur.end) { const e = this.cur.end; this.cur.end = null; e(); } this.cur = this.q.shift() || null; this.t = 0; if (this.cur) { this.cur._s = 0; if (this.cur.on) this.cur.on(); } }
  headPos(v) { return this.dog.B.head.getWorldPosition(v || new THREE.Vector3()); }
  nosePos() { return this.dog.nose.getWorldPosition(new THREE.Vector3()); }
  update(dt, cam) {
    const { lerp, clamp, ss, Dog } = { ...HuskyDog, Dog: HuskyDog.Dog }, d = this.dog; this.time += dt; d.U.uTime.value = this.time;
    if (!this.cur && this.q.length) this.next(); let c = this.cur; this.t += dt;
    let pose = 'berdiri', want = 0, gait = 'jalan', arrived = false; const mod = { yaw: 0, neck: 0, head: 0, legs: {} };
    if (c) {
      if (c.at) { const p = typeof c.at === 'function' ? c.at() : c.at, dx = p[0] - this.x, dz = p[1] - this.z, dist = Math.hypot(dx, dz); arrived = dist < (c.near || .06) + this.v * .05; if (!arrived) { want = Math.min(c.v || .6, .25 + dist * 3); this.turn(Math.atan2(dx, dz), dt, 2.6 + (c.v || .6) * 2.2); gait = want > 2 ? 'lari' : want > .95 ? 'trot' : 'jalan'; pose = c.pose || 'berdiri'; if (this.t > 9) arrived = true; } if (arrived) { this.next(); c = this.cur; } }
      if (c && !c.at) { pose = c.p || 'berdiri'; if (c.face !== undefined) this.turn(typeof c.face === 'function' ? c.face() : c.face, dt, 3.2); if (c.m) c.m(this.t, mod, dt); if (this.t > c.t) this.next(); }
      if (c && c.fixedV) { want = c.fixedV; gait = c.gait || 'jalan'; }
    }
    // kecepatan dan langkah
    this.v += (want - this.v) * Math.min(1, dt * 5); const moving = this.v > .05, H = this.h;
    if (!this.treadmill) { this.x += Math.sin(this.yaw) * this.v * dt; this.z += Math.cos(this.yaw) * this.v * dt; }
    let bob = 0, bobH;
    if (moving) { const L = d.d.leg, amp = (gait === 'lari' ? .30 : gait === 'trot' ? .22 : .17) * L * clamp(this.v / H / 1.2, .45, 1.15), duty = gait === 'lari' ? .32 : gait === 'trot' ? .5 : .62; this.ph += dt * (this.v / H) * duty / (2 * amp); mod.legs = Dog.gait(gait, this.ph, amp, (gait === 'lari' ? .16 : .10) * L); const s = Math.sin(this.ph * 6.2832), s2 = Math.sin(this.ph * 12.566); if (gait === 'lari') { bob = s * .045; bobH = -s * .05; mod.neck -= s * .10; } else { bob = s2 * .012; bobH = -s2 * .010; mod.hipRoll = s * .05; mod.chRoll = -s * .04; mod.neck += s2 * .03; } mod.curl = (mod.curl || 0) + this.turnV * .12; }
    // arah pandang
    const F = c && c.f || {}, lk = c && c.look !== undefined ? c.look : this.look; let ty = 0, tp = 0;
    if (lk) { const p = lk === 'cam' ? cam.position : typeof lk === 'function' ? lk() : lk, hp = this.headPos(), a = Math.atan2(p.x - hp.x, p.z - hp.z) - this.yaw, dst = Math.hypot(p.x - hp.x, p.z - hp.z); ty = Math.atan2(Math.sin(a), Math.cos(a)); if (Math.abs(ty) > 2.1) ty = 0; ty = clamp(ty, -1.15, 1.15); tp = clamp(-Math.atan2(p.y - hp.y, dst), -.75, .6); }
    this.ly = lerp(this.ly, ty, Math.min(1, dt * 5)); this.lp = lerp(this.lp, tp, Math.min(1, dt * 5)); mod.yaw += this.ly; mod.head += this.lp * .8; mod.neck += this.lp * .25;
    this.tilt = lerp(this.tilt, c && c.tilt || 0, Math.min(1, dt * 6)); mod.tilt = this.tilt + (mod.tilt || 0);
    // muka
    const hot = this.hot || 0, pant = Math.max(hot, this.v > 1.2 ? .8 : 0, this.pant); this.pant = Math.max(0, this.pant - dt * .05);
    const asleep = pose === 'tidur' || (F.blink === 1); let jaw = F.jaw || 0, tong = F.tongue || 0; if (!asleep && F.jaw === undefined && pant > .35) { jaw = .5 + .10 * Math.sin(this.time * 15) * pant; tong = .35 + .55 * pant; if ((this.pn = (this.pn || 0) - dt) < 0) { this.pn = .42; Sound.pant(); } }
    const k = Math.min(1, dt * 9), f = this.face; f.jaw = lerp(f.jaw, jaw, Math.min(1, dt * 16)); f.tongue = lerp(f.tongue, tong, k); f.earBack = lerp(f.earBack, (F.earBack || 0) + (this.v > 2 ? .6 : 0), k); f.earDrop = lerp(f.earDrop, F.earDrop || 0, k); f.brow = lerp(f.brow, F.brow || 0, k);
    this.blinkIn -= dt; if (this.blinkIn < -.14) this.blinkIn = 1.5 + Math.random() * 4; const bl = asleep ? 1 : this.blinkIn < 0 ? 1 : (F.blink || 0); f.blink = lerp(f.blink, bl, Math.min(1, dt * (asleep ? 4 : 26))); Object.assign(d.face, f);
    if (Math.sin(this.time * .9) > .985) mod.earL = -.18; if (Math.sin(this.time * .73 + 2) > .985) mod.earR = -.18;
    // ekor
    const wg = c && c.wag !== undefined ? c.wag : asleep ? 0 : this.wag; this.kv.wag = lerp(this.kv.wag, wg, Math.min(1, dt * 3)); this.wagT += dt * (5 + this.kv.wag * 9); mod.wag = Math.sin(this.wagT) * .75 * this.kv.wag; mod.hipRoll = (mod.hipRoll || 0) + Math.sin(this.wagT) * .05 * Math.max(0, this.kv.wag - .5) * 2;
    if (asleep) { mod.breath = 1.5; mod.breathAmp = 3.2; } else if (pant > .35) { mod.breath = 15; mod.breathAmp = .9; }
    mod.bob = bob + (mod.bob || 0); if (bobH !== undefined) mod.bobH = bobH;
    const target = this.poses[pose] || this.poses.berdiri; d.mixPose(target, 1 - Math.exp(-dt * (c && c.k || 5.5)));
    // saat duduk atau rebah, kaki baru dilipat setelah badan turun
    d.apply(d.pose, mod); d.group.position.set(this.x, 0, this.z); d.group.rotation.y = this.yaw;
    const w = this.W.dogShadow; w.position.set(this.x, .006, this.z); w.scale.set(H * .85, H * 1.7, 1); w.rotation.z = this.yaw; w.material.opacity = .75;
    if (this.hold) { const n = this.nosePos(); this.hold.position.set(n.x + Math.sin(this.yaw) * .01, Math.max(.01, n.y - .045 * H / .58), n.z + Math.cos(this.yaw) * .01); this.hold.rotation.y = this.yaw + Math.PI / 2; }
  }
  turn(a, dt, sp) { let d = a - this.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); const s = HuskyDog.clamp(d * 5, -sp, sp); this.turnV = s / 3; this.yaw += s * dt; if (this.v < .05 && Math.abs(d) > .25) this.v = .12; }
  turnV = 0;
  /* --- kumpulan tingkah --- */
  A = {
    howl: () => ({ p: 'melolong', t: 3.3, k: 4, on: () => Sound.howl(this.pitch), f: { jaw: .42, blink: .55, earBack: .7 }, look: null, wag: .1, m: (t, m) => { m.head += Math.sin(t * 9) * .02; m.neck += -.05; } }),
    talk: () => ({ p: this.lastP || 'duduk', t: 1.8, look: 'cam', wag: .4, f: { earBack: .3 }, on: () => { this.cur.f = Object.assign({}, this.cur.f); this.cur.L = Sound.talk(this.pitch) || 1.4; }, m: t => { this.cur.f.jaw = t < 1.4 ? .18 + .22 * Math.abs(Math.sin(t * 13) * Math.sin(t * 5)) : 0; } }),
    bark: () => ({ p: 'berdiri', t: .55, look: 'cam', on: () => Sound.bark(this.pitch), f: { jaw: .5 }, m: (t, m) => { m.bob = t < .18 ? .03 : 0; m.neck -= t < .18 ? .15 : 0; } }),
    bow: () => ({ p: 'ajakMain', t: 1.6, look: 'cam', wag: 1, f: { jaw: .35, tongue: .2 }, k: 9 }),
    stretch: () => ({ p: 'ajakMain', t: 2.6, k: 3, look: null, f: { blink: .8, jaw: .75, tongue: .35 }, wag: 0 }),
    yawn: () => ({ p: 'duduk', t: 1.7, look: null, f: { jaw: 1, tongue: .45, blink: 1, earBack: .8 } }),
    shake: () => ({ p: 'berdiri', t: 1.3, look: null, f: { blink: .9, earBack: .4 }, wag: 0, on: () => Sound.shake(), m: (t, m) => { const e = Math.sin(Math.min(1, t / 1.2) * 3.14), s = Math.sin(t * 46); m.chRoll = s * .26 * e; m.hipRoll = -Math.sin(t * 46 - 1) * .22 * e; m.tilt = s * .5 * e; m.earL = s * .6 * e; m.earR = -s * .6 * e; } }),
    scratch: () => ({ p: 'duduk', t: 2.2, look: null, tilt: -.35, f: { blink: .7 }, m: (t, m) => { const L = this.dog.d.leg; m.legs.hL = [-.02, .42 * L + .05 * Math.sin(t * 34), .24, -.6]; m.hipRoll = -.12; m.twist = Math.sin(t * 34) * .015; } }),
    dig: n => ({ p: 'gali', t: n || 3, look: null, wag: .6, m: (t, m, dt) => { const a = t * 15, L = this.dog.d.leg; m.legs.fL = [0, .05 + .05 * Math.sin(a), .10 * Math.cos(a) * L + .06, 0]; m.legs.fR = [0, .05 - .05 * Math.sin(a), -.10 * Math.cos(a) * L + .06, 0]; m.neck += Math.sin(a) * .04; if ((this.dg = (this.dg || 0) - dt) < 0) { this.dg = .2; Sound.dig(); if (this.W.now === 'halaman') this.W.puffHair({ x: this.x - Math.sin(this.yaw) * .1, y: .08, z: this.z - Math.cos(this.yaw) * .1 }, 3, 0x6b4a30); } } }),
    eat: (t, lap) => ({ p: 'makan', t, look: null, wag: .45, k: 6, f: {}, m: (tt, m, dt) => { this.cur.f.jaw = .12 + .14 * Math.abs(Math.sin(tt * (lap ? 12 : 9))); if (lap) this.cur.f.tongue = .4 * Math.abs(Math.sin(tt * 12)); m.head += Math.sin(tt * 9) * .035; if ((this.mn = (this.mn || 0) - dt) < 0) { this.mn = lap ? .27 : .22; lap ? Sound.lap() : Sound.munch(); } } }),
    sniff: t => ({ p: 'endus', t: t || 2, look: null, wag: .3, m: (tt, m) => { m.yaw += Math.sin(tt * 1.7) * .4; m.head += Math.sin(tt * 11) * .03; } }),
    pee: () => ({ p: 'pipis', t: 3.2, look: null, wag: 0, f: { earBack: .3 } }),
    tos: t => ({ p: 'duduk', t: t || 2.2, look: 'cam', m: (tt, m) => { const e = HuskyDog.ss(0, .35, tt), L = this.dog.d.leg; m.legs.fR = [0, .34 * L * e, .22 * e, -.5 * e]; } }),
    chew: (p, t) => ({ p: 'tiarap', t: t || 5, look: null, wag: .4, f: {}, m: tt => { this.cur.f.jaw = .22 + .2 * Math.sin(tt * 10); }, m2: 0 }),
    nap: () => ({ p: this.side ? 'rebah' : 'tidur', t: 40, k: 2.2, look: null, wag: 0, f: { blink: 1 }, on: () => { this.side = Math.random() < .4; }, m: (t, m) => { if (t % 13 > 11.6) { const s = Math.sin(t * 38) * .02; m.legs.fL = [0, 0, s, 0]; m.legs.hR = [0, 0, -s, 0]; m.earL = s * 6; } if ((this.sn = (this.sn || 0) + 1) % 260 === 0) Sound.snore(); } })
  };
}
