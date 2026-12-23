{
const $ = s => document.querySelector(s), esc = t => String(t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const { clamp, lerp, ss } = HuskyDog, rnd = (a, b) => a + Math.random() * (b - a), pick = a => a[Math.random() * a.length | 0], fmt = (x, d = 1) => x.toFixed(d).replace('.', ',');
const KEY = 'husky-di-rumah-v1'; let S = null, tab = 'rawat', scene = 'rumah', mode = null, askOpen = null, dirty = false, preview = null, builtM = -1, builtLook = '';
const nowMs = () => Date.now();

/* ---------- panggung 3D ---------- */
const stage = $('#stage'), R = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' }); stage.prepend(R.domElement);
R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFSoftShadowMap; R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = 1.0;
let dpr = Math.min(2, devicePixelRatio || 1); const sc = new THREE.Scene(); sc.background = new THREE.Color('#d8d2c9'); sc.fog = new THREE.Fog('#d8d2c9', 7, 15);
const cam = new THREE.PerspectiveCamera(34, 1, .05, 40), hemi = new THREE.HemisphereLight(0xffffff, 0xa89c90, 1.6), sun = new THREE.DirectionalLight(0xfff0dc, 2.4); sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); Object.assign(sun.shadow.camera, { left: -1.8, right: 1.8, top: 1.8, bottom: -1.8, near: .5, far: 9 }); sun.shadow.bias = -.0006; sun.shadow.normalBias = .02; sc.add(hemi, sun, sun.target);
HuskyDog.makeEnv(R); // pantulan mata dan hidung, harus ada sebelum anjing dibuat
const W = World.build(sc), dog = new HuskyDog.Dog(), A = new Actor(dog, W); sc.add(dog.group);
const view = { yaw: -.25, pitch: .13, zoom: 1, x: 0, z: 0, d: 2 };
function size() { const w = stage.clientWidth, h = stage.clientHeight; if (!w || !h) return; R.setPixelRatio(dpr); R.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); R.render(sc, cam); }
const ro = new ResizeObserver(size); ro.observe(stage);
function light() {
  const h = Life.hour(nowMs()), dayl = ss(5, 7.2, h) * ss(18.6, 17.4, h), gold = Math.max(ss(5, 6.3, h) * ss(8.2, 6.8, h), ss(16.2, 17.4, h) * ss(18.7, 17.8, h)), inn = scene === 'rumah';
  const sky = new THREE.Color('#1c2436').lerp(new THREE.Color('#b9d8ea'), dayl).lerp(new THREE.Color('#f3c39b'), gold * .6);
  sc.background.copy(inn ? new THREE.Color('#e4dccf').multiplyScalar(lerp(.62, 1, dayl)) : sky); sc.fog.color.copy(sc.background); 
  hemi.intensity = inn ? lerp(1.05, 1.55, dayl) : lerp(1.05, 1.6, dayl); hemi.color.set(inn && dayl < .4 ? '#ffe2bd' : '#ffffff'); sun.color.set(dayl < .3 ? (inn ? '#ffd3a0' : '#a9bde6') : '#fff0dc').lerp(new THREE.Color('#ffb877'), gold * .7);
  sun.intensity = inn ? lerp(1.5, 2.4, dayl) : lerp(1.5, 2.9, dayl); W.window.material.color.copy(new THREE.Color('#1a2338').lerp(new THREE.Color('#ffffff'), dayl).lerp(new THREE.Color('#ffd0a0'), gold * .5));
}
function rebuild(m, force) { const s = S || draft, look = s.coat + s.eyeR + s.eyeL; if (!force && Math.abs(m - builtM) < (m < 6 ? .08 : .2) && look === builtLook) return; const t = nowMs(); Object.assign(dog.opt, { coat: s.coat, eyeR: s.eyeR, eyeL: s.eyeL }); A.setAge(m, Life.height(Object.assign({ breed: 'husky', size: 1 }, s), m)); builtM = m; builtLook = look; return nowMs() - t; }

/* ---------- simpan: di perangkat ini, dan di akun bila tersedia ---------- */
let doc = null, docReady = false, saving = false, lastCloud = 0;
const local = { get() { try { return JSON.parse(localStorage.getItem(KEY)); } catch (e) { return null; } }, set(v) { try { localStorage.setItem(KEY, JSON.stringify(v)); } catch (e) { } } };
function save() { if (!S) return; S.saved = nowMs(); S.scene = scene; local.set(S); dirty = true; }
async function cloud() { if (!doc || !docReady || !dirty || saving || !S) return; saving = true; dirty = false; try { await doc.set({ json: JSON.stringify(S), saved: S.saved }); lastCloud = nowMs(); } catch (e) { dirty = true; } saving = false; }
async function connect() { try { if (!window.claude || !claude.use) return; const [db, user] = await Promise.all([claude.use('db'), claude.use('user')]); if (!db || !user) return; const id = await user.id(); if (!id) return; doc = db.doc('data/users/' + id + '/husky'); const sn = await doc.get(); if (sn.exists) { const d = sn.data(); let v = null; try { v = JSON.parse(d.json); } catch (e) { } if (v && v.v === 1 && (!S || v.home !== S.home ? !S || v.home < S.home : v.saved > S.saved)) { S = v; draft && (draft = null); begin(true); } } if (!sn.metadata || !sn.metadata.fromCache) docReady = true; } catch (e) { } }
setInterval(cloud, 45000);

/* ---------- teks dan pertanyaan ---------- */
const timers = []; const later = (f, ms) => timers.push([ms / 1000, f]); // penundaan ikut waktu permainan, batal saat pindah tempat
let capT = 0; function say(t, dur = 5) { const p = $('#cap p'); p.textContent = t; p.hidden = false; capT = dur; }
function ask(q, opts, wait) { askOpen = { opts, wait }; $('#ask p').textContent = q; $('#ask div').innerHTML = opts.map((o, i) => `<button data-i="${i}">${esc(o[0])}</button>`).join(''); $('#ask').hidden = false; $('#cap').hidden = true; }
function closeAsk() { askOpen = null; $('#ask').hidden = true; $('#cap').hidden = false; }
$('#ask').onclick = e => { const b = e.target.closest('button'); if (!b || !askOpen) return; const f = askOpen.opts[b.dataset.i][1]; closeAsk(); f && f(); save(); draw(); };

/* ---------- lokasi ---------- */
const DOOR = [1.25, .5];
function goScene(n) { timers.length = 0; if (A.hold) putdown(); W.ball.visible = false; scene = n; if (S) S.scene = n; W.show(n); A.treadmill = n === 'jalan'; W.leash.visible = n === 'jalan'; A.x = n === 'rumah' ? .6 : 0; A.z = n === 'halaman' ? .7 : .1; A.yaw = n === 'jalan' ? Math.PI / 2 : n === 'halaman' ? 2.6 : -.4; A.v = 0; view.x = A.x; view.z = A.z; view.yaw = n === 'jalan' ? .5 : -.25; A.go([]); light(); }
const inside = (r = 1) => [rnd(-.95, .95) * r, rnd(-.45, .6) * r], yardP = () => [rnd(-1.1, 1), rnd(-1.5, .7)];
function pickup(o) { A.hold = o; o.visible = true; } function putdown() { if (!A.hold) return; const o = A.hold; A.hold = null; if (o === W.props.sandal) { o.position.set(clamp(o.position.x, -1.3, 1.3), 0, clamp(o.position.z, -.7, .8)); o.rotation.set(0, rnd(0, 6), 0); } else o.visible = false; }

/* ---------- tingkah sendiri ---------- */
let idleIn = 1, wildIn = 60; const P = () => S.n;
function wake(cb) { if (!S.tidur) { cb && cb(); return true; } S.tidur = false; A.go([Object.assign(A.A.yawn(), { p: 'tiarap' }), A.A.stretch(), { p: 'berdiri', t: .3, end: cb }]); return true; }
function idle() {
  const a = A.A, n = S.n, m = Life.months(S), L = [], add = (w, f) => w > 0 && L.push([w, f]), toCam = () => Math.atan2(cam.position.x - A.x, cam.position.z - A.z), t = S.tr, wh = scene === 'halaman' ? yardP : inside;
  if (S.tidur) { const b = W.props.bed.position; return A.go(scene === 'rumah' && Math.hypot(A.x - b.x, A.z - b.z) > .15 && !A.napped ? [{ at: [b.x, b.z], v: .5, near: .1 }, { p: 'berdiri', t: .6, face: .7, m: (q, mo) => { mo.curl = .3; } }, a.nap()] : [a.nap()], A.napped = true); } A.napped = false;
  add(3, () => [{ p: 'duduk', t: rnd(3, 6), look: 'cam', face: toCam, tilt: Math.random() < .35 ? pick([-.35, .35]) : 0 }]);
  add(2, () => [{ at: wh(), v: rnd(.35, .6) }, a.sniff(rnd(1.5, 3))]);
  add(2, () => [{ p: 'tiarap', t: rnd(5, 10), look: Math.random() < .6 ? 'cam' : null, face: () => toCam() + .5 }]);
  add(1, () => [a.stretch(), a.shake()]); add(.7, () => [a.scratch()]); add(m < 5 ? .8 : .4, () => [{ p: 'telentang', t: 4, look: null, wag: .6, f: { jaw: .4, tongue: .3 }, m: (q, mo) => { mo.twist = Math.sin(q * 5) * .12; mo.legs.fL = [0, .03 * Math.sin(q * 6), 0, 0]; mo.legs.hR = [0, .03 * Math.sin(q * 5), 0, 0]; } }, a.shake()]);
  add(t.vokal * 1.3, () => [{ p: 'duduk', t: .5, face: toCam, look: 'cam' }, a.talk()]); add(t.vokal * .5, () => [a.howl()]);
  const zoom = clamp((75 - n.gerak) / 40, 0, 1.6) * t.energi * (n.energi > 30 ? 1 : 0) * (n.panas > 60 ? .2 : 1);
  add(zoom, () => { say(`${S.name} mendadak lari keliling ruangan. Energinya belum tersalurkan.`); n.gerak = clamp(n.gerak + 6, 0, 100); n.energi -= 4; const y = scene === 'halaman' ? -.4 : 0; return [a.bow(), ...[0, 1, 2, 3, 4, 5, 6].map(i => ({ at: [Math.cos(i * 2.3) * .95, y + Math.sin(i * 2.3) * .55], v: 2.5, near: .22 })), Object.assign(a.bow(), { t: 1 }), { p: 'berdiri', t: 1.5, look: 'cam', wag: .8 }]; });
  if (scene === 'rumah') {
    add(n.minum < 45 ? 4 : .3, () => [{ at: [1.28, -.36], v: .5 }, Object.assign(a.eat(3.5, 1), { face: Math.PI, end: () => { n.minum = clamp(n.minum + 45, 0, 100); n.pipis += 10; } }), { p: 'berdiri', t: 1, look: 'cam' }]);
    add(n.makan < 35 ? 4 : 0, () => { say(`${S.name} menunggu di depan mangkuk kosong dan menatapmu.`); return [{ at: [.98, -.35], v: .7 }, { p: 'duduk', t: 1.5, face: Math.PI }, { p: 'duduk', t: 3, face: toCam, look: 'cam' }, a.talk()]; });
    add(n.pipis > 78 ? 7 : 0, () => { say(`${S.name} mondar-mandir dan mengendus lantai. Ini tanda ia perlu keluar.`); return [{ at: DOOR, v: .7 }, a.sniff(1.4), { at: inside(), v: .6 }, a.sniff(1.4), { at: DOOR, v: .7 }, { p: 'duduk', t: 2, look: 'cam', on: () => Sound.whine(A.pitch) }]; });
  } else if (scene === 'halaman') add(t.kabur, () => [{ at: [-.9, -1.05], v: .7 }, Object.assign(a.dig(2.5), { face: 2.6 }), a.sniff(1.5)]);
  let r = Math.random() * L.reduce((q, x) => q + x[0], 0); for (const [w, f] of L) if ((r -= w) <= 0) return A.go(f());
}
/* kekacauan saat kamu ada di sana: pemain memilih cara menanggapi */
function chaos(k) {
  const n = S.name, a = A.A; Life.log(S, nowMs(), Life.CHAOS[k].say(n), 'kacau'); S.n.pikiran = clamp(S.n.pikiran + 12, 0, 100);
  const react = (q, fix) => ask(q, [
    ['Alihkan ke mainannya', () => { putdown(); fix(); Life.bond(S, 1); Life.learn(S, 'lepas', 1.6); S.n.pikiran = clamp(S.n.pikiran + 15, 0, 100); pickup(W.rope); A.go([{ p: 'berdiri', t: .6, look: 'cam', wag: .8 }, a.bow(), { p: 'tiarap', t: 4, wag: .7, f: { jaw: .25 }, end: putdown }]); say(`Bagus. ${n} belajar apa yang boleh digigit, bukan hanya apa yang dilarang.`, 7); }],
    ['Marahi', () => { putdown(); fix(); Life.bond(S, -3); S.fear = clamp(S.fear + 8, 0, 100); A.go([{ p: 'takut', t: 3.4, look: null, wag: 0, f: { earBack: 1 }, on: () => Sound.whine(A.pitch) }, { at: [W.props.bed.position.x, W.props.bed.position.z], v: .5 }, { p: 'tiarap', t: 5, look: null, f: { earBack: .9 }, wag: 0 }]); say(`${n} tidak tahu kenapa kamu marah. Ia hanya belajar bahwa kamu bisa menakutkan.`, 7); }],
    ['Biarkan', () => { S.skill.lepas = Math.max(0, S.skill.lepas - 1.2); say(k === 'lolong' ? `${n} melolong sampai puas.` : `${n} menikmatinya. Kebiasaan ini sekarang sedikit lebih kuat.`); later(putdown, 4000); }]
  ], 25);
  if (k === 'sandal') { const p = W.props.sandal.position; A.go([{ at: () => [p.x, p.z], v: 1.1, near: .30 * dog.h / .4 }, { p: 'makan', t: .7, end: () => pickup(W.props.sandal) }, { at: [rnd(-.3, .5), .4], v: 1.4 }, { p: 'tiarap', t: 26, wag: .5, f: { jaw: .25 }, m: q => { A.cur.f.jaw = .2 + .15 * Math.sin(q * 9); }, look: null, face: .5 }]); later(() => react(`${n} menyambar sandal pink dan menggigitinya.`, () => { }), 2600); }
  if (k === 'air') { A.go([{ at: [1.28, -.36], v: .9 }, Object.assign(a.dig(6), { face: Math.PI, end: () => { } }), a.shake()]); later(() => { S.mess.push({ k: 'air' }); Sound.water(); react(`${n} menggali mangkuk airnya. Lantai banjir.`, () => { }); }, 2600); }
  if (k === 'lubang') { A.go([{ at: [-.9, -.95], v: 1.2 }, Object.assign(a.dig(14), { face: 3.0 })]); later(() => { S.mess.push({ k: 'lubang' }); react(`${n} menggali lubang dekat pagar. Husky memang ahli kabur.`, () => { }); }, 3200); }
  if (k === 'lolong') { A.go([a.howl(), a.howl(), a.howl()]); later(() => react(`Ada sirene di kejauhan. ${n} ikut melolong.`, () => { }), 2400); }
}

/* ---------- aksi ---------- */
const deny = t => { say(t); }, need = (k, v) => { S.n[k] = clamp(S.n[k] + v, 0, 100); };
function feed(size) {
  wake(() => {
    const m = Life.months(S), b = Life.breed(S), full = S.n.makan > 82; if (full) { A.go([A.A.sniff(1.2), { p: 'berdiri', t: 1.5, look: 'cam' }]); return say(`${S.name} mengendus lalu berpaling. Husky biasa berhenti makan saat kenyang.`); }
    if (scene !== 'rumah') goScene('rumah'); W.props.food.fill.visible = true; const amt = { sedikit: .6, pas: 1, banyak: 1.5 }[size]; S.today.makan++;
    A.go([{ at: [1.0, -.40], v: 1.3 }, Object.assign(A.A.eat(6), { face: Math.PI, end: () => { W.props.food.fill.visible = false; need('makan', 78 * amt); S.n.pipis += 22; S.bc = clamp(S.bc + (size === 'banyak' ? .10 : size === 'sedikit' ? -.08 : (5 - S.bc) * .06) + (S.today.makan > b.meals(m) ? .06 : 0), 2, 9); save(); say(S.today.makan > b.meals(m) ? `Ini makan ke-${S.today.makan} hari ini, lebih dari jatahnya. Berat badannya akan naik.` : `Habis dalam sekejap. Dalam beberapa menit ia biasanya perlu keluar.`); } }), { p: 'berdiri', t: 2, look: 'cam', wag: .7, f: { tongue: .3, jaw: .2 } }]);
    say(`${Math.round(Life.portion(S) * amt)} gram untuk ${S.name}.`);
  });
}
function outside() {
  if (scene === 'halaman') { goScene('rumah'); save(); return; }
  wake(() => { goScene('halaman'); const p = [rnd(-.8, .4), rnd(-1.2, -.3)];
    if (S.n.pipis > 22) A.go([{ at: p, v: .7 }, A.A.sniff(2.4), { p: 'berdiri', t: .8, m: (q, m) => { m.curl = q; } }, Object.assign(A.A.pee(), { end: () => { S.n.pipis = 0; S.potty = nowMs(); say('Sekarang. Puji ia saat ini juga, bukan nanti di dalam.', 4); draw(); later(() => { if (S.potty) { S.potty = 0; Life.learn(S, 'toilet', .4); draw(); } }, 4500); } }), { p: 'berdiri', t: 4, look: 'cam', wag: .5 }]);
    else { say(`${S.name} belum perlu pipis. Ia mengendus-endus saja.`); need('pikiran', 6); A.go([{ at: p, v: .6 }, A.A.sniff(3)]); } });
}
function praise() { if (S.potty) { S.potty = 0; const g = Life.learn(S, 'toilet', 3.2); Life.bond(S, .8); say(`${S.name} mulai mengaitkan rumput dengan pipis.`); } else { Life.bond(S, .2); say(`Anak pintar, ${S.name}.`); } need('sosial', 6); Sound.yip(A.pitch); A.go([{ p: 'berdiri', t: 2, look: 'cam', wag: 1, f: { jaw: .4, tongue: .3 } }]); }
function clean() { const k = S.mess.length; S.mess = []; say(k > 1 ? 'Semua bersih. Sampai nanti.' : 'Bersih lagi.'); }
function brush() { wake(() => { mode = 'sikat'; say('Usap badannya untuk menyisir. Ikuti arah tumbuh bulunya.', 6); A.go([{ p: 'berdiri', t: 60, look: null, wag: .3 }]); }); }
function bath() {
  if (nowMs() - S.lastBath < 21 * Life.D) return deny('Baru saja mandi. Terlalu sering mandi menghilangkan minyak alami bulunya.');
  wake(() => { S.lastBath = nowMs(); let w = 0; Sound.water(); say(`${S.name} mengomel sepanjang mandi. Husky sering dramatis soal air.`, 6); A.go([{ p: 'takut', t: 5, look: 'cam', f: { earBack: 1 }, wag: 0, m: (q, m, dt) => { w = Math.min(1, w + dt * .4); dog.U.uWet.value = w; dog.U.uFluff.value = lerp(1, .45, w); if (Math.random() < dt * 1.5) Sound.talk(A.pitch); if (Math.random() < dt * 2) Sound.water(); } }, Object.assign(A.A.shake(), { t: 2 }), Object.assign(A.A.shake(), { end: () => { need('bersih', 100); need('bulu', 25); A.dry = 20; save(); } })]); });
}
const throwBall = () => wake(() => {
  if (S.n.panas > 72) return deny(`${S.name} terlalu kepanasan untuk berlari.`); S.fetch = (S.fetch || 0) + 1; const lim = scene === 'halaman' ? 1.1 : .85, from = new THREE.Vector3(view.x + .1, .45, 1.1), to = new THREE.Vector3(rnd(-lim, lim), .033, rnd(scene === 'halaman' ? -1.8 : -.7, -.3)); let q = 0; W.ball.visible = true; ballFx = dt => { q += dt; const u = Math.min(1, q / .7); W.ball.position.lerpVectors(from, to, u); W.ball.position.y = .033 + Math.abs(Math.sin(u * 3.14 * (u < .75 ? 1.33 : 4))) * .5 * (1 - u); W.ball.rotation.x -= dt * 12 * (1 - u); if (u >= 1) ballFx = null; };
  const tired = Math.random() < .16 * S.fetch + .1 * S.tr.keras, back = [view.x + rnd(-.2, .2), .75]; need('gerak', 5); need('pikiran', 4); need('sosial', 5); S.n.energi -= 2.5; S.n.panas = clamp(S.n.panas + 4, 0, 100); Life.bond(S, .25);
  if (tired) { S.fetch = 0; A.go([{ p: 'berdiri', t: 1.1, look: () => W.ball.position }, { p: 'duduk', t: 2, look: 'cam', tilt: .3 }, A.A.talk()]); return say(`${S.name} melihat bola, lalu melihatmu. "Kamu yang lempar, kamu yang ambil." Husky cepat bosan main ambil bola.`, 6); }
  A.go([{ at: () => [W.ball.position.x, W.ball.position.z], v: 2.6, near: .33 * dog.h / .5 }, { p: 'makan', t: .45, k: 12, end: () => pickup(W.ball) }, ...(Math.random() < .5 ? [{ at: inside(), v: 1.8 }, { p: 'ajakMain', t: 1.2, look: 'cam', wag: 1 }] : []), { at: back, v: 1.6 }, { p: 'berdiri', t: .5, look: 'cam', wag: .9, end: () => { A.hold = null; W.ball.position.y = .033; } }, { p: 'berdiri', t: 2, look: 'cam', wag: .9 }]);
});
let ballFx = null;
function chase() { wake(() => { if (S.n.panas > 72) return deny(`${S.name} terlalu kepanasan untuk berlari.`); say('Kejar-kejaran. Permainan yang jauh lebih cocok untuk Husky.'); need('gerak', 14); need('pikiran', 6); need('sosial', 10); S.n.energi -= 7; S.n.panas = clamp(S.n.panas + 9, 0, 100); Life.bond(S, .6); const w = scene === 'halaman' ? yardP : inside; A.go([A.A.bow(), A.A.bark(), ...Array.from({ length: 6 }, () => ({ at: w(), v: 2.7, near: .25 })), A.A.bow(), { at: w(), v: 2.6, near: .25 }, { p: 'berdiri', t: 3, look: 'cam', wag: 1 }]); }); }
function tug() { wake(() => { pickup(W.rope); need('gerak', 7); need('pikiran', 9); need('sosial', 8); S.n.energi -= 4; Life.bond(S, .5); say(`${S.name} menarik dengan seluruh badan. Ini memang pekerjaan nenek moyangnya.`); A.go([{ p: 'ajakMain', t: 5, look: 'cam', wag: .9, face: 0, m: (q, m) => { m.sz = -.05 * Math.abs(Math.sin(q * 5)); m.tilt = Math.sin(q * 9) * .2; m.yaw = Math.sin(q * 7) * .3; if (Math.random() < .01) Sound.talk(A.pitch * .8); }, f: { jaw: .15 } }, { p: 'berdiri', t: 1.5, look: 'cam', wag: 1, end: putdown }]); }); }
function howl() { wake(() => { need('sosial', 12); need('pikiran', 4); Life.bond(S, .4); if (!S.done.howl) { S.done.howl = 1; Life.log(S, nowMs(), `Lolongan pertama bersama ${S.name}.`, 'penting'); } Sound.howl(.62); if (Math.random() < .35 + S.tr.vokal * .6) { A.go([{ p: 'duduk', t: 1.3, look: 'cam', tilt: .35 }, A.A.howl(), ...(Math.random() < S.tr.vokal ? [A.A.howl()] : []), A.A.talk()]); say(`${S.name} ikut melolong.`); } else { A.go([{ p: 'duduk', t: 3, look: 'cam', tilt: -.38 }]); say(`${S.name} memiringkan kepala dan menatapmu heran.`); } }); }
function puzzle() { wake(() => { S.n.pikiran = clamp(S.n.pikiran + 32, 0, 100); need('makan', 6); say('Camilan disembunyikan di sekitar ruangan. Lima belas menit mengendus bisa sama melelahkannya dengan jalan kaki.', 7); S.n.energi -= 4; A.go([0, 1, 2, 3].flatMap(() => [{ at: scene === 'halaman' ? yardP() : inside(), v: .55 }, A.A.sniff(1.8), A.A.eat(.8)])); }); }

/* sosialisasi */
function expose(id) {
  const e = EXPOSE.find(x => x[0] === id), w = Life.weeks(S), scared = Math.random() > .35 + S.tr.berani * .7 - (w > 9 && w < 11 ? .15 : 0); closeSheet(); if (scene === 'jalan') return; 
  wake(() => { if (!scared) { S.soc[id] = 1; need('pikiran', 10); Life.bond(S, .5); A.go([{ p: 'berdiri', t: 2.4, look: 'cam', tilt: .3 }, A.A.sniff(1.6), { p: 'berdiri', t: 2, look: 'cam', wag: .8 }]); say(`${e[1]}: ${S.name} penasaran, mendekat, lalu santai. Satu hal lagi yang aman di dunianya.`, 7); save(); return; }
    A.go([{ p: 'takut', t: 30, look: 'cam', wag: 0, f: { earBack: 1 }, on: () => Sound.whine(A.pitch) }]);
    ask(`${e[1]}: ${S.name} menunduk, telinganya ke belakang. Ia takut.`, [
      ['Mundur, beri camilan', () => { S.soc[id] = 1; S.fear = Math.max(0, S.fear - 5); Life.bond(S, 1.2); S.tr.berani = clamp(S.tr.berani + .012, 0, 1); A.go([{ p: 'berdiri', t: 1.5, look: 'cam' }, A.A.eat(1), { p: 'duduk', t: 3, look: 'cam', wag: .5 }]); say('Tepat. Dari jarak yang aman, hal menakutkan itu berubah jadi pertanda camilan.', 7); }],
      ['Paksa mendekat', () => { S.fear = clamp(S.fear + 14, 0, 100); S.tr.berani = clamp(S.tr.berani - .05, .05, 1); Life.bond(S, -2.5); A.go([{ p: 'takut', t: 3, f: { earBack: 1 }, wag: 0, look: null }, { at: [-1.1, -.6], v: 1.6 }, { p: 'takut', t: 5, f: { earBack: 1 }, wag: 0 }]); say('Ia kabur ke sudut. Rasa takut di umur ini bisa menetap sampai dewasa.', 7); }]]); });
}

/* ---------- latihan ---------- */
let T = null;
function trainStart(id) { timers.length = 0; if (scene === 'jalan') return; wake(() => { if (scene === 'jalan') return; T = { id, left: Life.focus(S), rep: 0, st: 'siap', good: 0, calls: 0 }; mode = 'latih'; tab = 'latih'; if (id === 'panggil') A.go([{ at: [-.9, -.7], v: 1 }, { p: 'berdiri', t: 60, look: null }]); else A.go([{ at: [0, .25], v: 1 }, { p: 'berdiri', t: 60, look: 'cam', wag: .6, face: 0 }]); if (id === 'lepas') { W.props.sandal.position.set(.12, 0, .62); } say(SKILLS.find(k => k.id === id).how, 7); draw(); }); }
function trainEnd(why) { const t = T; T = null; mode = null; if (!t) return; S.today.latih++; const n = S.name; if (t.rep) Life.log(S, nowMs(), `Latihan ${SKILLS.find(k => k.id === t.id).name.toLowerCase()}: ${t.good} dari ${t.rep} ulangan tepat.`); say(why || `Sesi selesai, ${t.good} dari ${t.rep} tepat. Beri jeda. Otaknya menyimpan pelajaran saat istirahat.`, 6); A.go([A.A.shake()]); save(); draw(); }
function cue(lure) {
  if (!T || T.st === 'patuh') return; const id = T.id, a = A.A, rep = T.st === 'tunggu' ? ++T.calls : (T.calls = 0); if (T.st !== 'tunggu') T.rep++; T.st = 'tunggu'; T.lure = lure; need('pikiran', 3); need('sosial', 1); const ok = Math.random() < Life.obey(S, id, { repeat: rep, lure }), delay = rnd(.35, 1.1) + S.tr.keras * .5, tk = T.tk = (T.tk || 0) + 1, look = 'cam';
  if (rep) say('Kamu mengulang perintah. Ia belajar bahwa kata pertama boleh diabaikan.', 4);
  const stand = { p: 'berdiri', t: delay, look: id === 'nama' ? null : look, face: id === 'panggil' ? undefined : 0, wag: .5 }, good = { duduk: { p: 'duduk', t: 2.6, look, wag: .5, face: 0 }, tiarap: { p: 'tiarap', t: 2.8, look, wag: .4, face: 0 }, tos: a.tos(2.4), nama: { p: 'berdiri', t: 1.8, look, wag: .8, f: { brow: .1 } }, tunggu: { p: 'duduk', t: rnd(2.4, 3.6), look, wag: .1, face: 0 }, lepas: { p: 'duduk', t: 2.4, look, face: 0 }, panggil: { at: [0, .55], v: 2.2 } }[id];
  if (ok) A.go([stand, Object.assign({ on: () => { if (T && T.tk === tk) { T.st = 'patuh'; T.at = nowMs() + (id === 'panggil' ? 900 : id === 'tunggu' ? 700 : 350); T.end = T.at + (id === 'tunggu' ? 1500 : id === 'panggil' ? 1700 : 1500); draw(); } } }, good), ...(id === 'panggil' ? [{ p: 'duduk', t: 2, look, wag: 1 }] : []), { p: 'berdiri', t: 60, look, wag: .5 }]);
  else { const f = pick(['abai', 'abai', 'omel', 'endus', id === 'duduk' || id === 'tiarap' ? 'salah' : 'abai', S.n.gerak < 35 ? 'liar' : 'omel']); A.go([Object.assign({}, stand, { t: delay * .6 }), ...(f === 'omel' ? [Object.assign(a.talk(), { p: 'berdiri' })] : f === 'endus' ? [a.sniff(2)] : f === 'salah' ? [{ p: id === 'duduk' ? 'tiarap' : 'ajakMain', t: 1.8, look }] : f === 'liar' ? [a.bow(), { at: [.7, 0], v: 2.4 }, { at: [-.7, .1], v: 2.4 }, { at: [0, .25], v: 1.5 }] : [{ p: 'berdiri', t: 2, look: [3, .3, -1] }]), { p: 'berdiri', t: 60, look: 'cam', face: 0 }]); later(() => { if (T && T.tk === tk && T.st === 'tunggu') say({ omel: `${S.name} membantah dengan suara panjang. Ia dengar. Ia hanya tidak setuju.`, endus: 'Ia menemukan bau yang lebih menarik.', salah: 'Nyaris, tapi bukan itu. Jangan ditandai.', liar: 'Terlalu banyak energi untuk belajar. Coba setelah jalan.', abai: 'Tidak ada tanggapan. Tunggu sebentar, atau pancing dengan camilan.' }[f], 4); }, delay * 600 + 500); later(() => { if (T && T.tk === tk && T.st === 'tunggu') repDone(); }, 5200); }
  draw();
}
function repDone() { if (!T) return; T.st = 'siap'; if (--T.left <= 0) trainEnd(`${S.name} sudah bosan, sesi berakhir. ${T.good} dari ${T.rep} tepat.`); draw(); }
function mark() {
  if (!T) return; Sound.click(); const t = nowMs(), id = T.id;
  if (T.st === 'patuh' && t >= T.at - 150 && t <= T.end) { const q = 1 - clamp((t - T.at) / (T.end - T.at), 0, 1), g = Life.learn(S, id, (T.lure ? 1.1 : 1.9) * (.6 + .6 * q)); T.good++; need('makan', 1.5); Life.bond(S, .3); if (S.skill[id] >= 50 && !S.done['s' + id]) { S.done['s' + id] = 1; Life.log(S, nowMs(), `${S.name} mulai menguasai "${SKILLS.find(k => k.id === id).name}".`, 'penting'); } say(q > .55 ? 'Tepat waktu.' : 'Agak lambat, tapi ia mengerti.', 2.5); A.go([A.A.eat(.7), { p: 'berdiri', t: 60, look: 'cam', wag: 1, face: 0 }]); }
  else { S.skill[id] = Math.max(0, S.skill[id] - .8); say(T.st === 'patuh' ? 'Meleset. Yang kamu hadiahi adalah apa yang ia lakukan pada detik itu.' : 'Kamu menghadiahi perilaku yang salah. Ia akan mengulanginya.', 4); A.go([A.A.eat(.7), { p: 'berdiri', t: 60, look: 'cam', wag: .7, face: 0 }]); }
  repDone();
}

/* ---------- jalan ---------- */
let K = null;
function walkStart(carry) {
  const hot = Life.outTemp(nowMs()); const go = () => wake(() => { goScene('jalan'); K = { min: 0, carry, tense: 0, stop: false, pull: false, nextE: 5, goal: Life.breed(S).walk(Life.months(S)), pulls: 0, good: 0 }; mode = 'jalan'; tab = 'jalan'; say(carry ? `Vaksinnya belum lengkap, jadi hanya jalan pendek di tempat bersih dekat rumah. Yang penting ia melihat dunia.` : 'Berhenti setiap kali tali menegang. Jalan lagi saat kendur.', 7); A.go([walkAct()]); draw(); });
  if (hot > 31 && !carry) ask(`Di luar ${Math.round(hot)} derajat. Aspal bisa membakar telapaknya dan Husky cepat kepanasan.`, [['Tunggu sore', () => say('Pilihan yang baik. Pagi dan malam jauh lebih aman.')], ['Tetap jalan', go]]); else go();
}
const walkAct = () => ({ p: 'berdiri', t: 1e9, face: Math.PI / 2, look: null, wag: .5 });
function walkEnd() { if (!K) return; const k = K, m = Math.round(k.min); K = null; mode = null; S.today.jalan += m; const lim = Life.breed(S).walk(Life.months(S)), over = Life.months(S) < 12 && S.today.jalan > lim * 1.6; if (m > 1) Life.log(S, nowMs(), `Jalan ${m} menit. ${k.good} kali tali dikendurkan dari ${k.pulls} tarikan.`); goScene('rumah'); if (over) { S.bc = S.bc; say(`Total ${S.today.jalan} menit hari ini terlalu jauh untuk umurnya. Sendinya masih tumbuh.`, 7); need('energi', -15); } else say(m > 1 ? `Pulang setelah ${m} menit.` : 'Kembali ke rumah.'); A.go([{ at: [1.28, -.36], v: .9 }, Object.assign(A.A.eat(3, 1), { face: Math.PI, end: () => need('minum', 50) })]); save(); draw(); }
const EV = [
  ['kucing', () => `Seekor kucing melintas. Naluri berburu ${S.name} menyala.`, .95], ['bau', () => `${S.name} menemukan bau yang sangat penting.`, 0], ['anjing', () => `Anjing lain di seberang jalan. ${S.name} ingin menyapa.`, .8], ['burung', () => 'Burung-burung beterbangan.', .7], ['orang', () => `Seorang anak bertanya, "Boleh dipegang?"`, 0]];
function walkStep(dt) {
  const k = K; k.min += k.stop ? 0 : dt * .5; const speed = Life.months(S) < 4 ? .7 : 1.15; k.nextE -= dt;
  if (k.nextE < 0 && !askOpen) { k.nextE = rnd(7, 13); const e = pick(EV); if (e[0] === 'bau') { say(e[1]()); k.sniff = 4; need('pikiran', 9); } else if (e[0] === 'orang') { if (S.n.sosial < 98) { say(`${e[1]()} ${S.tr.ramah > .5 ? `${S.name} langsung merebahkan diri untuk dielus.` : `${S.name} menyapa sebentar lalu berpaling.`}`, 6); need('sosial', 14); S.soc.anak = 1; k.sniff = 0; } } else if (Math.random() < e[2] * (1.15 - S.skill.tali / 130)) { say(e[1]() + ' Tali menegang.'); k.pull = true; k.pulls++; } else { say(e[1]() + ` ${S.name} melihat, lalu kembali kepadamu.`); need('pikiran', 4); if (e[0] === 'kucing' || e[0] === 'anjing') S.soc[e[0]] = 1; } }
  if (!k.pull && Math.random() < dt * .10 * (1.3 - S.skill.tali / 100) * (.6 + S.tr.keras)) { k.pull = true; k.pulls++; say(`${S.name} mulai menarik.`, 3); }
  if (k.pull) { if (k.stop) { k.hold = (k.hold || 0) + dt; if (k.hold > 1.6 + S.tr.keras * 1.5 * (1 - S.skill.tali / 130)) { k.pull = false; k.hold = 0; k.good++; k.ready = 2.6; say('Talinya kendur dan ia menoleh padamu. Jalan lagi, itulah hadiahnya.', 4); Life.learn(S, 'tali', 1.7); Life.bond(S, .25); draw(); } } else { k.pay = (k.pay || 0) + dt; if (k.pay > 3) { k.pay = 0; S.skill.tali = Math.max(0, S.skill.tali - .5); } } }
  k.tense = lerp(k.tense, k.pull ? 1 : 0, dt * 4); if (k.sniff > 0) k.sniff -= dt;
  const go = k.stop || k.sniff > 0 ? 0 : speed * (k.pull ? 1.35 : 1); A.cur || A.go([walkAct()]); const c = A.cur; if (c) { c.fixedV = go; c.gait = go > .9 ? 'trot' : 'jalan'; c.p = k.sniff > 0 ? 'endus' : 'berdiri'; c.look = !k.pull && k.stop ? 'cam' : null; c.m = k.pull ? (q, m) => { m.neck += .28; m.sz = .06; } : null; }
  W.scrollBy(A.v * dt); need('gerak', go ? dt * .5 / k.goal * 100 : 0); S.n.energi = clamp(S.n.energi - dt * .16, 0, 100); need('pikiran', dt * .25); const T0 = Life.outTemp(nowMs()); S.n.panas = clamp(S.n.panas + dt * clamp((T0 - 22) * .12, 0, 1.4), 0, 100); S.n.pipis = Math.max(0, S.n.pipis - dt * 4);
  if (S.n.panas > 88 && !k.warn) { k.warn = 1; Life.log(S, nowMs(), `${S.name} kepanasan saat jalan.`, 'kacau'); ask(`${S.name} terengah berat dan melambat. Ia kepanasan.`, [['Pulang dan dinginkan', () => { S.ac = true; S.n.panas = 60; walkEnd(); }], ['Berteduh sebentar', () => { S.n.panas = 62; k.warn = 0; k.stop = true; draw(); }]]); }
  if (k.min > k.goal && !k.tgt) { k.tgt = 1; say(Life.months(S) < 12 ? `Sudah ${k.goal} menit, cukup untuk umurnya. Lebih dari ini membebani sendi.` : `Target ${k.goal} menit hari ini tercapai.`, 7); }
  leash();
}
function leash() { const n = dog.B.neck.getWorldPosition(new THREE.Vector3()), a = new THREE.Vector3(n.x - .02, n.y + .1 * dog.h, n.z + .10 * dog.h), b = new THREE.Vector3(-.75 * dog.h - .45, 1.0, .75), sag = lerp(.32, .0, K ? K.tense : 0), c = new THREE.QuadraticBezierCurve3(a, new THREE.Vector3((a.x + b.x) / 2, Math.max(.05, (a.y + b.y) / 2 - sag * 1.6), (a.z + b.z) / 2), b); W.leash.geometry.dispose(); W.leash.geometry = new THREE.TubeGeometry(c, 20, .006, 6); }

/* ---------- mengelus dan menyisir ---------- */
const ray = new THREE.Raycaster(), ptr = new THREE.Vector2(); let drag = null, petT = 0, biteOff = 0; const pts = new Map(); let pinch = 0;
const ZONES = [['head', .30, 'kepala'], ['neck', .24, 'leher'], ['chest', .30, 'dada'], ['spine', .30, 'punggung'], ['pelvis', .28, 'pinggul'], ['ftL', .11, 'kaki'], ['ftR', .11, 'kaki'], ['tail2', .16, 'ekor']];
function hit(e) { const r = R.domElement.getBoundingClientRect(); ptr.set((e.clientX - r.left) / r.width * 2 - 1, 1 - (e.clientY - r.top) / r.height * 2); ray.setFromCamera(ptr, cam); let best = null; const p = new THREE.Vector3(), q = new THREE.Vector3(); for (const [b, rr, n] of ZONES) { dog.B[b].getWorldPosition(p); if (b === 'head') p.y += .03 * dog.h; const s = new THREE.Sphere(p, rr * dog.h * (b === 'head' ? dog.d.hs / .2 : 1)); if (ray.ray.intersectSphere(s, q)) { const d = q.distanceTo(cam.position); if (!best || d < best.d) best = { d, n, p: q.clone() }; } } return best; }
R.domElement.addEventListener('pointerdown', e => { Sound.boot(); pts.set(e.pointerId, [e.clientX, e.clientY]); if (!S || preview) { drag = { view: 1, x: e.clientX, y: e.clientY }; return; } const h = hit(e); drag = { pet: !!h, view: !h, x: e.clientX, y: e.clientY, n: 0, zone: h && h.n }; try { R.domElement.setPointerCapture(e.pointerId); } catch (er) { } if (h) pet(h, .15); });
R.domElement.addEventListener('pointermove', e => { if (!pts.has(e.pointerId)) return; pts.set(e.pointerId, [e.clientX, e.clientY]); if (pts.size === 2) { const [a, b] = [...pts.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch) view.zoom = clamp(view.zoom * pinch / d, .5, 1.7); pinch = d; return; } if (!drag) return; const dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag.x = e.clientX; drag.y = e.clientY; if (drag.view) { view.yaw = clamp(view.yaw - dx * .006, -1.1, 1.1); view.pitch = clamp(view.pitch + dy * .004, .04, .75); } else { const h = hit(e); if (h) pet(h, Math.hypot(dx, dy) * .006); } });
const up = e => { pts.delete(e.pointerId); pinch = 0; if (!pts.size) { if (drag && drag.pet) { petEnd(); } drag = null; } }; R.domElement.addEventListener('pointerup', up); R.domElement.addEventListener('pointercancel', up);
R.domElement.addEventListener('wheel', e => { e.preventDefault(); view.zoom = clamp(view.zoom * (1 + e.deltaY * .001), .5, 1.7); }, { passive: false });
let bite = 0;
function pet(h, amt) {
  drag.zone = h.n; if (mode === 'jalan' || mode === 'latih') return; 
  if (mode === 'sikat') { need('bulu', amt * 5); Life.bond(S, amt * .04); if (Math.random() < amt * 2.4) { Sound.brush(); W.puffHair(h.p, Life.blow(S) ? 6 : 2); if (Life.blow(S)) S.fluff = Math.min(60, (S.fluff || 0) + .4); } if (S.n.bulu > 97) { mode = null; say(`Bulunya rapi. ${S.name} berkibas dan bulu halus beterbangan.`); A.go([A.A.shake()]); draw(); save(); } return; }
  if (S.tidur) { petT += amt; if (petT > 1.4) { petT = 0; S.tidur = false; say(`${S.name} terbangun pelan.`); A.go([A.A.yawn(), A.A.stretch()]); } return; }
  petT += amt; need('sosial', amt * 3); Life.bond(S, amt * .12); const m = Life.months(S);
  if (bite && nowMs() < bite) { S.skill.gigit = Math.max(0, S.skill.gigit - amt * .8); return; }
  const mouthy = ss(7.5, 2.5, m) * (1 - S.skill.gigit / 110) * (h.n === 'kaki' || h.n === 'ekor' ? 2.2 : h.n === 'dada' ? .3 : .8);
  if (petT > .7 && Math.random() < amt * mouthy * .35) { petT = 0; bite = nowMs() + 3000; Sound.yip(A.pitch); A.go([{ p: 'berdiri', t: 3, look: 'cam', wag: .9, f: {}, m: q => { A.cur.f.jaw = .3 + .3 * Math.sin(q * 16); } }]); say('Aduh, giginya seperti jarum. Angkat tanganmu tiga detik.', 3); later(() => { if (!drag || !drag.pet) { Life.learn(S, 'gigit', 2.2); say(`Bagus. Bagi ${S.name}, menggigit berarti permainan berhenti.`, 4); } else say('Tanganmu tetap di sana, jadi baginya menggigit itu seru.', 4); draw(); save(); }, 3050); return; }
  if (!A.petting && (!A.busy || A.cur && A.cur.t < 100)) { A.petting = true; const belly = S.dekat > 30 && Math.random() < .35, side = h.n; A.go([{ p: h.n === 'dada' && belly ? 'telentang' : h.n === 'kepala' || h.n === 'leher' ? 'duduk' : 'berdiri', t: 40, look: h.n === 'kepala' ? null : 'cam', wag: .8, tilt: h.n === 'kepala' ? .25 : 0, f: { blink: h.n === 'kepala' || h.n === 'leher' ? .75 : .2, earBack: .45, jaw: .15 } }]); if (belly && h.n === 'dada') say(`${S.name} memperlihatkan perutnya. Itu tanda percaya.`); }
}
function petEnd() { if (A.petting) { A.petting = false; if (petT > 2) say(pick([`${S.name} bersandar ke tanganmu.`, `Ekor ${S.name} bergoyang pelan.`, `${S.name} menyenggol tanganmu. Lagi.`]), 3); petT = 0; A.go([{ p: 'berdiri', t: 1.6, look: 'cam', wag: .9 }]); save(); } }

/* ---------- panel ---------- */
const TABS = [['rawat', 'Rawat'], ['main', 'Main'], ['latih', 'Latih'], ['jalan', 'Jalan'], ['tumbuh', 'Tumbuh']];
$('#nav').innerHTML = TABS.map(([k, n]) => `<button data-t="${k}">${n}</button>`).join('');
$('#nav').onclick = e => { const b = e.target.closest('button'); if (!b || !S) return; Sound.boot(); if (T) trainEnd(); if (K && b.dataset.t !== 'jalan') walkEnd(); if (mode === 'sikat') { mode = null; A.go([]); } if (b.dataset.t === 'tumbuh') return openGrow(); tab = b.dataset.t; draw(); };
const B = (id, name, sub, cls, dis) => `<button data-a="${id}" class="${cls || ''}" ${dis ? 'disabled' : ''}>${esc(name)}${sub ? `<small>${esc(sub)}</small>` : ''}</button>`;
let lastHtml = '';
function draw() {
  if (!S) return; const n = S.n, m = Life.months(S), w = Life.weeks(S), b = Life.breed(S); $('#nm').textContent = S.name; const d = Life.ageDays(S);
  $('#age').textContent = `${m < 6 ? Math.floor(w) + ' minggu' : m < 24 ? Math.floor(m) + ' bulan' : Math.floor(m / 12) + ' tahun ' + Math.floor(m % 12) + ' bulan'}, ${fmt(Life.weight(S))} kg, ${S.tidur ? 'sedang tidur' : { puppy: 'puppy', gigi: 'tumbuh gigi', remaja: 'remaja', muda: 'dewasa muda', dewasa: 'dewasa', senior: 'senior' }[Life.stage(S).id]}`;
  const N = [['Kenyang', n.makan], ['Pipis', 100 - n.pipis], ['Tenaga', n.energi], ['Gerak', n.gerak], ['Pikiran', n.pikiran], ['Sejuk', 100 - n.panas]]; $('#needs').innerHTML = N.map(([k, v]) => `<div class="${v < 28 ? 'low' : ''}"><i><b style="width:${clamp(v, 3, 100)}%"></b></i>${k}</div>`).join('');
  document.querySelectorAll('#nav button').forEach(x => x.setAttribute('aria-pressed', x.dataset.t === tab));
  let h = ''; const out = scene === 'halaman', meals = b.meals(m), nMess = S.mess.length;
  if (T) { const k = SKILLS.find(x => x.id === T.id); h = `<div class="meter"><span>${esc(k.name)}, ${Math.round(S.skill[T.id])}%</span><span>Fokus tersisa: ${T.left} ulangan</span></div>` + B('cue', T.id === 'nama' ? `"${S.name}!"` : T.id === 'panggil' ? `"${S.name}, sini!"` : `"${k.name}!"`, T.st === 'tunggu' ? 'Tunggu tanggapannya' : 'Sebut sekali saja', '', T.st === 'patuh') + B('mark', 'Ya!', 'Tandai dan hadiahi', 'hot') + B('lure', 'Pancing', 'Pakai camilan', '', T.st === 'patuh') + `<button data-a="tend" class="wide">Akhiri sesi</button>`; }
  else if (K) { h = `<div class="meter"><span>${Math.floor(K.min)} dari ${K.goal} menit</span><span>Di luar ${Math.round(Life.outTemp(nowMs()))} derajat</span></div>` + B('stop', K.stop ? 'Jalan' : 'Berhenti', K.stop ? (K.pull ? 'Tunggu tali kendur' : 'Tali sudah kendur') : 'Saat tali menegang', 'big ' + (K.pull !== K.stop ? 'hot' : '')) + B('wpraise', 'Puji', 'Saat ia menoleh', 'big') + B('home', 'Pulang', '', 'big'); }
  else if (mode === 'sikat') h = `<div class="meter"><span>Bulu ${Math.round(n.bulu)}%</span><span>${Life.blow(S) ? 'Musim rontok besar' : ''}</span></div>` + B('done', 'Selesai menyisir', '', 'wide');
  else if (mode === 'porsi') h = `<div class="meter"><span>Jatah sekali makan ${Life.portion(S)} gram, ${meals} kali sehari</span></div>` + B('f1', 'Sedikit', Math.round(Life.portion(S) * .6) + ' gram') + B('f2', 'Pas', Life.portion(S) + ' gram', 'hot') + B('f3', 'Banyak', Math.round(Life.portion(S) * 1.5) + ' gram') + B('done', 'Batal', '', 'wide');
  else if (tab === 'rawat') h = (S.potty ? B('praise', 'Puji sekarang', 'Hanya beberapa detik', 'hot') : B('out', out ? 'Masuk rumah' : 'Ajak ke luar', out ? 'Kembali ke dalam' : n.pipis > 70 ? 'Ia perlu pipis' : 'Pipis di rumput', n.pipis > 70 && !out ? 'hot' : '')) + B('feed', 'Beri makan', `${Math.min(S.today.makan, 9)} dari ${meals} hari ini`, n.makan < 30 ? 'hot' : '') + (nMess ? B('clean', 'Bersihkan', nMess + ' kekacauan', 'hot') : B('sleep', S.tidur ? 'Bangunkan' : 'Tidurkan', S.tidur ? 'Butuh ' + Math.round(b.sleep(m)) + ' jam sehari' : 'Lampu redup')) + B('brush', 'Sisir', Life.blow(S) ? 'Rontok besar' : `Bulu ${Math.round(n.bulu)}%`, n.bulu < 30 ? 'hot' : '') + B('ac', S.ac ? 'Matikan AC' : 'Nyalakan AC', `Di dalam ${Math.round(Life.temp(S, 'rumah'))} derajat`, n.panas > 65 && !S.ac ? 'hot' : '') + B('vet', 'Dokter', Life.vaccDue(S).length ? 'Vaksin menunggu' : 'Vaksin, berat', Life.vaccDue(S).length ? 'hot' : '');
  else if (tab === 'main') h = B('chase', 'Kejar-kejaran', 'Favorit Husky') + B('ball', 'Lempar bola', 'Selama ia mau') + B('tug', 'Tarik tambang', 'Tenaga dan sabar') + B('howl', 'Melolong bareng', 'Auuuu') + B('puzzle', 'Cari camilan', 'Mengasah pikiran', n.pikiran < 30 ? 'hot' : '') + B('bath', 'Mandi', S.lastBath ? `${Math.floor((nowMs() - S.lastBath) / Life.D)} hari lalu` : 'Belum pernah');
  else if (tab === 'latih') h = SKILLS.map(k => w >= k.week ? B('t:' + k.id, k.name, Math.round(S.skill[k.id]) + '%') : B('x', k.name, `Mulai ${k.week} minggu`, '', true)).join('');
  else if (tab === 'jalan') { const lim = b.walk(m); h = `<div class="meter"><span>Hari ini ${S.today.jalan} dari ${lim} menit</span><span>Di luar ${Math.round(Life.outTemp(nowMs()))} derajat</span></div>` + (Life.publicOK(S) ? B('walk', 'Jalan dengan tali', m < 12 ? 'Lari jauh menunggu 1 tahun' : 'Jauh dan cepat', 'big hot') : B('carry', 'Jalan pendek', 'Dekat rumah, vaksin belum lengkap', 'big')) + B('soc', 'Kenalkan dunia', w < 14 ? `${Object.keys(S.soc).length} dari ${EXPOSE.length}, sampai 14 minggu` : `${Object.keys(S.soc).length} dari ${EXPOSE.length} hal`, w < 14 ? 'big hot' : 'big'); }
  $('#acts').className = tab === 'jalan' && !K && !T ? 'two' : ''; if (h !== lastHtml) { $('#acts').innerHTML = h; lastHtml = h; }
}
const ACT = {
  out: outside, feed: () => { mode = 'porsi'; }, f1: () => { mode = null; feed('sedikit'); }, f2: () => { mode = null; feed('pas'); }, f3: () => { mode = null; feed('banyak'); }, praise, clean, brush, bath, chase, ball: throwBall, tug, howl, puzzle, vet: () => openVet(), soc: () => openSoc(),
  done: () => { mode = null; A.go([]); }, sleep: () => { if (S.tidur) { if (S.n.energi < 45 && Life.months(S) < 6) say(`${S.name} belum cukup tidur. Puppy yang kurang tidur jadi lebih rewel dan lebih suka menggigit.`, 6); wake(); } else if (S.n.energi > 88) { A.go([{ p: 'tiarap', t: 2.5, look: 'cam' }, { p: 'berdiri', t: 1, wag: .8, look: 'cam' }, A.A.bow()]); say(`${S.name} sama sekali tidak mengantuk.`); } else { if (scene !== 'rumah') goScene('rumah'); S.tidur = true; A.go([]); say(`${S.name} mencari posisi, berputar, lalu merebahkan diri.`); } },
  ac: () => { S.ac = !S.ac; say(S.ac ? 'Ruangan mulai sejuk. Husky dibuat untuk dingin.' : 'AC mati.'); }, cue: () => cue(false), lure: () => cue(true), mark, tend: () => trainEnd(),
  walk: () => walkStart(false), carry: () => walkStart(true), stop: () => { K.stop = !K.stop; }, home: walkEnd, wpraise: () => { if (K.ready > 0) { K.ready = 0; Life.learn(S, 'tali', 1); say('Ia menoleh dan mendapat pujian. Menoleh padamu jadi berharga.'); } else say(K.pull ? 'Jangan dipuji saat menarik.' : `Anak pintar, ${S.name}.`, 3); need('sosial', 3); }
};
$('#acts').onclick = e => { const b = e.target.closest('button'); if (!b || b.disabled || askOpen || !S) return; Sound.boot(); const a = b.dataset.a; if (a.startsWith('t:')) trainStart(a.slice(2)); else ACT[a] && ACT[a](); S.fetch = a === 'ball' ? S.fetch : 0; save(); draw(); };
$('#snd').onclick = () => { Sound.boot(); Sound.set(!Sound.on); $('#snd').textContent = Sound.on ? 'Suara nyala' : 'Suara mati'; };

/* ---------- lembar ---------- */
const sheet = $('#sheet'); let sheetClick = null;
function openSheet(title, html, on) { sheet.firstElementChild.innerHTML = `<header><h2>${esc(title)}</h2><button class="close" data-x>Tutup</button></header>${html}`; sheet.hidden = false; sheet.scrollTop = 0; sheetClick = on; }
function closeSheet() { sheet.hidden = true; }
sheet.onclick = e => { if (e.target.closest('[data-x]')) return closeSheet(); const b = e.target.closest('[data-k]'); if (b && sheetClick) sheetClick(b.dataset.k, b); }; addEventListener('keydown', e => { if (e.key === 'Escape' && !sheet.hidden) closeSheet(); });
const date = t => new Date(t).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' });
function openVet() {
  const w = Life.weeks(S), m = Life.months(S), ideal = Life.weightAt(S, m), minS = S.sex === 'jantan' ? 6 : 12, bc = S.bc < 4.2 ? 'terlalu kurus, tambah porsinya' : S.bc > 6 ? 'terlalu gemuk, kurangi porsinya' : 'ideal, rusuk teraba dan pinggang terlihat';
  openSheet('Dokter hewan', `<p>${esc(S.name)} ditimbang: ${fmt(Life.weight(S))} kg. Untuk ${S.sex} seumurnya sekitar ${fmt(ideal)} kg. Kondisi badan ${bc}.</p><h3>Vaksin</h3>` + VACC.map(v => `<div class="row"><b>${v.name}</b>${S.vac[v.id] ? `<span class="dim">Sudah</span>` : w >= v.week ? `<button data-k="${v.id}">Berikan</button>` : `<span class="dim">Umur ${v.week} minggu</span>`}${v.note ? `<small>${v.note}</small>` : ''}</div>`).join('') + `<h3>Steril</h3><div class="row"><span>${S.steril ? 'Sudah steril' : `Untuk Husky ${S.sex}, tidak sebelum ${minS} bulan`}</span>${!S.steril && m >= minS ? '<button data-k="steril">Jadwalkan</button>' : ''}</div><p class="dim" style="margin-top:22px">Ini permainan. Untuk hewan sungguhan, ikuti anjuran dokter hewanmu.</p>`,
    k => { if (k === 'steril') S.steril = true; else S.vac[k] = Life.day(nowMs()); Life.log(S, nowMs(), k === 'steril' ? `${S.name} disteril dan pulih dengan baik.` : `${VACC.find(v => v.id === k).name} diberikan.`, 'penting'); Sound.yip(A.pitch); save(); draw(); openVet(); if (k === 'v3') say(`Vaksin inti lengkap. ${S.name} boleh jalan di tempat umum.`, 7); });
}
function openSoc() { const w = Life.weeks(S); openSheet('Kenalkan dunia', `<p>${w < 14 ? `Masih ${Math.ceil(14 - w)} minggu lagi sebelum jendela sosialisasi menutup. Hal yang ia kenal sekarang terasa aman seumur hidupnya.` : 'Jendela utamanya sudah menutup, tetapi pengenalan yang pelan tetap membantu.'} Perhatikan telinga dan badannya. Kalau ia takut, mundur.</p><div style="margin-top:16px">` + EXPOSE.map(([k, n]) => `<div class="row"><b>${n}</b>${S.soc[k] ? '<span class="dim">Sudah kenal</span>' : `<button data-k="${k}">Kenalkan</button>`}</div>`).join('') + '</div>', k => expose(k)); }
function chart() { // kurva berat
  const Wd = Math.min(644, stage.clientWidth - 36), Ht = 210, mx = 18, m = Life.months(S), top = Math.ceil(Life.weightAt(S, 18) / 5) * 5 + 2, X = q => 34 + (q - 2) / (mx - 2) * (Wd - 50), Y = v => Ht - 28 - v / top * (Ht - 48), p = []; for (let q = 2; q <= mx; q += .25) p.push(`${X(q).toFixed(1)},${Y(Life.weightAt(S, q)).toFixed(1)}`); const mm = Math.min(m, mx), cx = X(mm), cy = Y(Life.weight(S));
  return `<svg width="${Wd}" height="${Ht}" role="img" aria-label="Kurva berat badan">${[0, 5, 10, 15, 20, 25].filter(v => v < top).map(v => `<line x1="34" x2="${Wd - 12}" y1="${Y(v)}" y2="${Y(v)}" stroke="#3b3b44"/><text x="26" y="${Y(v) + 4}" text-anchor="end">${v}</text>`).join('')}<polyline points="${p.join(' ')}" fill="none" stroke="#a6d5ec" stroke-width="3"/><circle cx="${cx}" cy="${cy}" r="7" fill="#f2557f"/><text x="${clamp(cx + 12, 40, Wd - 120)}" y="${cy + (mm < 12 ? 20 : 26)}" style="fill:#f6f4f1;font-weight:600">${esc(S.name)}, ${fmt(Life.weight(S))} kg</text>${[2, 6, 10, 14, 18].map(q => `<text x="${X(q)}" y="${Ht - 8}" text-anchor="middle">${q}</text>`).join('')}</svg><small>Berat dalam kg menurut umur dalam bulan</small>`;
}
const TR = [['vokal', 'Cerewet', 'pendiam', 'tukang orasi'], ['energi', 'Energi', 'kalem', 'tak habis-habis'], ['keras', 'Keras kepala', 'penurut', 'punya pendapat sendiri'], ['ramah', 'Ramah pada orang', 'menjaga jarak', 'semua orang teman'], ['berani', 'Keberanian', 'penakut', 'pemberani'], ['buru', 'Naluri buru', 'cuek', 'sangat kuat'], ['kabur', 'Bakat kabur', 'anak rumahan', 'ahli meloloskan diri']];
function openGrow() {
  const st = Life.stage(S), m = Life.months(S), w = Life.weeks(S), nx = Life.MILES.filter(x => x[0] > w).slice(0, 3), days = Math.floor((nowMs() - S.home) / Life.D);
  openSheet('Tumbuh', `<p class="dim">${days ? days + ' hari bersamamu' : 'Hari pertama bersamamu'}</p><h3 style="margin-top:14px">${esc(st.name)}</h3><p>${esc(st.note)}</p><button class="go" data-k="peek" style="background:var(--ice);color:#10212b">Lihat wujudnya di umur lain</button><h3>Berat badan</h3>${chart()}
  <h3>Kedekatan</h3><div class="bar"><b style="width:${S.dekat}%"></b></div><p class="dim" style="margin-top:8px">${S.dekat < 15 ? 'Ia masih mengenalmu.' : S.dekat < 40 ? 'Ia mulai mencarimu saat kamu datang.' : S.dekat < 70 ? 'Kamu orangnya.' : 'Ia tahu langkah kakimu dari jauh.'} Kedekatan tumbuh sedikit setiap hari dan tidak bisa dikebut.</p>
  <h3>Watak ${esc(S.name)}</h3><p class="dim">Lahir berbeda dari Husky lain, dan sedikit dibentuk olehmu.</p>${TR.map(([k, n, a, b]) => `<div class="row"><b>${n}</b><span class="dim">${S.tr[k] < .4 ? a : S.tr[k] > .72 ? b : 'sedang'}</span><div class="bar"><b style="width:${S.tr[k] * 100}%"></b></div></div>`).join('')}
  <h3>Kepintaran</h3>${[...SKILLS, ...PASSIVE].map(k => `<div class="row"><b>${k.name}</b><span class="dim">${Math.round(S.skill[k.id])}%</span><div class="bar"><b style="width:${S.skill[k.id]}%"></b></div><small>${k.how}</small></div>`).join('')}
  <h3>Yang akan datang</h3>${nx.map(([k, x]) => `<div class="row"><span>${esc(x)}</span><small>Umur ${k < 27 ? k + ' minggu' : Math.round(k / 4.345) + ' bulan'}${S.pace ? ', sekitar ' + date(nowMs() + (k * 7 - Life.ageDays(S)) / S.pace * Life.D) : ''}</small></div>`).join('')}
  <h3>Jurnal</h3>${S.log.slice(0, 40).map(l => `<div class="log ${esc(l.k)}"><time>${date(l.t)}, umur ${Math.floor(l.a / 7)} minggu</time>${esc(l.x)}</div>`).join('')}
  <h3>Tempo umur</h3><p class="dim">Kebutuhan harian selalu berjalan dengan waktu nyata. Tempo hanya mengatur seberapa cepat ia bertambah umur.</p><div class="seg" style="margin-top:10px">${PACES.map(([p, n, s]) => `<button data-k="p${p}" aria-pressed="${S.pace === p}">${n}<small>${s}</small></button>`).join('')}</div>
  <h3>Dasar ilmiahnya</h3>${SCIENCE.map(([t, x, s, u]) => `<div class="row" style="display:block"><b>${t}</b><p style="font-size:15px;margin:3px 0">${x}</p><a href="${u}" target="_blank" rel="noopener" style="font-size:14px">${s}</a></div>`).join('')}
  <h3>Kode cadangan</h3><p class="dim">Simpan kode ini, atau pakai untuk memindahkan ${esc(S.name)} ke ponsel atau versi lain. Siapa pun yang memegang kode ini bisa membuka salinannya.</p><div class="seg" style="margin-top:10px"><button data-k="copy">Salin kode ${esc(S.name)}</button><button data-k="paste">Pakai kode lain</button></div><div id="codeBox"></div>
  <h3>Mulai lagi</h3><button class="close" data-k="reset">Adopsi puppy baru</button>`, (k, b) => {
    if (k === 'peek') { closeSheet(); openPeek(); } else if (k === 'copy') copyCode(b); else if (k === 'paste') pasteBox($('#codeBox'));  else if (k[0] === 'p') { Life.setPace(S, +k.slice(1)); save(); draw(); const y = sheet.scrollTop; openGrow(); sheet.scrollTop = y; }
    else if (k === 'reset') { if (b.dataset.sure) { S = null; dirty = false; try { localStorage.removeItem(KEY); } catch (e) { } if (doc) doc.delete().catch(() => { }); closeSheet(); intro(); } else { b.dataset.sure = 1; b.textContent = `Ketuk lagi untuk melepas ${S.name}. Tidak bisa dibatalkan.`; } } });
}
/* cadangan: seluruh data satu Husky dalam satu baris teks */
const encode = s => 'HUSKY1.' + btoa(Array.from(new TextEncoder().encode(JSON.stringify(Object.assign({}, s, { log: s.log.slice(0, 60) }))), c => String.fromCharCode(c)).join(''));
function decode(t) {
  try {
    t = t.replace(/\s+/g, ''); if (!t.startsWith('HUSKY1.')) return null; const v = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(t.slice(7)), c => c.charCodeAt(0))));
    const num = o => o && typeof o === 'object' && Object.values(o).every(Number.isFinite), base = Life.create({ name: 'x', sex: 'betina', coat: 'abu', eyeR: 'biru', eyeL: 'cokelat' });
    const ok = v && v.v === 1 && BREEDS[v.breed] && typeof v.name === 'string' && v.name && ['jantan', 'betina'].includes(v.sex) && HuskyDog.COATS[v.coat] && num(v.n) && num(v.tr) && num(v.skill) && [v.home, v.ageBase, v.ageAt, v.last, v.pace, v.size, v.bc, v.dekat].every(Number.isFinite) && Array.isArray(v.log) && Array.isArray(v.mess);
    if (!ok) return null; const out = Object.assign(base, v, { name: v.name.slice(0, 14), last: Math.min(v.last, nowMs()) }); for (const k of ['n', 'tr', 'skill']) out[k] = Object.assign({}, Life.create({ name: 'x', sex: 'betina' })[k], v[k]); return out;
  } catch (e) { return null; }
}
function copyCode(b) { const c = encode(S), show = () => { $('#codeBox').innerHTML = '<label class="f" for="cOut">Salin semua teks ini</label><textarea id="cOut" readonly></textarea>'; $('#cOut').value = c; $('#cOut').select(); }; try { navigator.clipboard.writeText(c).then(() => { b.textContent = 'Kode tersalin'; }, show); } catch (e) { show(); } }
function pasteBox(el) { el.innerHTML = `<label class="f" for="cIn">Tempel kode cadangan</label><textarea id="cIn"></textarea><p class="dim" id="cMsg">${S ? 'Husky yang sekarang akan diganti. Salin dulu kodenya bila ingin menyimpannya.' : ''}</p><button class="go" id="cGo">Buka Husky dari kode</button>`; $('#cGo').onclick = () => { const v = decode($('#cIn').value); if (!v) { $('#cMsg').textContent = 'Kode ini tidak lengkap atau bukan kode Husky.'; return; } S = v; draft = null; save(); closeSheet(); begin(); }; $('#cIn').focus(); }
const PACES = [[1, 'Waktu nyata', 'Dewasa dalam 14 bulan'], [7, '1 hari = 1 minggu', 'Dewasa dalam 2 bulan'], [30, '1 hari = 1 bulan', 'Dewasa dalam 2 minggu']];
function openPeek() { const m = Life.months(S), el = $('#peek'); if (scene !== 'rumah') goScene('rumah'); preview = clamp(m, 2, 18); A.go([{ p: 'berdiri', t: 1e9, look: 'cam', face: .9, wag: .5 }]); A.yaw = .9; A.x = 0; A.z = .1; view.yaw = -.2; $('#panel').hidden = true; el.hidden = false; el.innerHTML = `<div><b id="pkl" style="font-size:20px"></b><input type="range" id="pk" min="2" max="18" step=".5" value="${preview}" aria-label="Umur dalam bulan"><button class="go" id="pkx" style="margin-top:4px">Kembali ke sekarang</button></div>`; const lab = () => { $('#pkl').textContent = `Umur ${fmt(preview, preview % 1 ? 1 : 0)} bulan, ${fmt(Life.weightAt(S, preview))} kg, tinggi pundak ${Math.round(Life.height(S, preview) * 100)} cm`; }; lab(); let t; $('#pk').oninput = e => { preview = +e.target.value; lab(); clearTimeout(t); t = setTimeout(() => rebuild(preview, true), 120); }; $('#pkx').onclick = () => { preview = null; el.hidden = true; $('#panel').hidden = false; rebuild(Life.months(S), true); A.go([]); }; }

/* ---------- awal ---------- */
let draft = null;
function intro() {
  draft = { name: '', sex: 'betina', coat: 'abu', eyeR: 'biru', eyeL: 'cokelat', pace: 1, breed: 'husky', size: 1 }; $('#panel').hidden = true; $('#top').hidden = true; $('#start').hidden = false; goScene('rumah'); rebuild(2, true); A.x = 0; A.z = .2; view.x = 0; view.z = .16; A.go([{ p: 'duduk', t: 1e9, look: 'cam', face: 0, wag: .7, tilt: .2 }]); view.yaw = -.15;
  const seg = (k, o) => `<div class="seg" data-s="${k}">${o.map(([v, n, s]) => `<button data-v="${v}" aria-pressed="${String(draft[k]) === String(v)}">${n}${s ? `<small>${s}</small>` : ''}</button>`).join('')}</div>`, eye = { x: 'Mata' }; draft.mata = 'biru-cokelat';
  $('#start').firstElementChild.innerHTML = `<h2>Husky kecil ini 8 minggu</h2><p>Ia akan tumbuh, belajar, membantah, dan mengacau bersamamu selama bertahun-tahun. Siapa namanya?</p><label class="f" for="fn">Nama</label><input type="text" id="fn" maxlength="14" autocomplete="off" placeholder="Nama puppy"><label class="f">Jenis kelamin</label>${seg('sex', [['betina', 'Betina'], ['jantan', 'Jantan']])}<label class="f">Warna bulu</label>${seg('coat', Object.entries(HuskyDog.COATS).map(([k, c]) => [k, c.name]))}<label class="f">Mata</label>${seg('mata', [['biru-cokelat', 'Biru dan cokelat'], ['biru-biru', 'Biru'], ['cokelat-cokelat', 'Cokelat']])}<label class="f">Kecepatan umur</label>${seg('pace', PACES)}<button class="go" id="adopt">Bawa pulang</button><button id="haveCode" style="width:100%;margin-top:8px;color:var(--ice)">Saya punya kode cadangan</button><div id="codeBox2"></div>`; if (window.installHint) installHint($('#start').firstElementChild); $('#haveCode').onclick = () => pasteBox($('#codeBox2'));
}
$('#start').onclick = e => { const b = e.target.closest('[data-v]'); if (b) { const k = b.parentNode.dataset.s, v = b.dataset.v; draft[k] = k === 'pace' ? +v : v; if (k === 'mata') [draft.eyeR, draft.eyeL] = v.split('-'); b.parentNode.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b)); if (k === 'coat' || k === 'mata') { dog.setLook({ coat: draft.coat, eyeR: draft.eyeR, eyeL: draft.eyeL }); builtLook = ''; } }
  if (e.target.id === 'adopt') { Sound.boot(); const nm = $('#fn').value.trim(); if (!nm) { $('#fn').focus(); $('#fn').placeholder = 'Beri nama dulu'; return; } S = Life.create(Object.assign({}, draft, { name: nm })); draft = null; save(); begin(); say(`${nm} mengendus lantai rumah barunya. Mulailah dengan mengajaknya ke luar untuk pipis.`, 9); } };
function begin(fromCloud) {
  $('#start').hidden = true; $('#panel').hidden = false; $('#top').hidden = false; const ev = Life.tick(S, nowMs(), false), away = (nowMs() - (S.seen || S.last)) / Life.H; S.seen = nowMs(); goScene('rumah'); rebuild(Life.months(S)); A.go([]); size();
  const bad = ev.filter(e => e.k === 'kacau' || e.k === 'pipis'), help = ev.some(e => e.k === 'tetangga');
  if (S.tidur && !Life.night(nowMs()) && S.n.energi > 40) S.tidur = false;
  if (!S.tidur && away > .5) { const g = S.dekat > 25; A.z = -.5; A.go([{ at: [0, .6], v: g ? 2.2 : 1.2 }, { p: 'berdiri', t: 2.5, look: 'cam', wag: 1, f: { jaw: .4, tongue: .4, earBack: .5 }, on: () => Sound.yip(A.pitch) }, ...(S.tr.vokal > .5 ? [A.A.talk()] : []), ...(g ? [A.A.bow()] : [])]); }
  if (away > .5) { if (bad.length) { const c = bad.find(e => e.k === 'kacau'); say(c ? Life.CHAOS[c.c].away(S.name) : `Ada genangan di lantai. ${S.name} pura-pura tidak tahu.`, 9); } else if (help) say(`Kamu lama tidak datang. Tetangga menjaga ${S.name}.`, 8); else say(S.tidur ? `${S.name} sedang tidur.` : `${S.name} menyambutmu di pintu.`, 6); }
  save(); draw();
}
let evs = []; const onEvent = e => { if (e.k === 'pipis' && !K) { A.go([A.A.pee(), { p: 'berdiri', t: 2, look: 'cam', f: { earBack: .5 } }]); later(() => ask(`${S.name} pipis di lantai.`, [['Bersihkan dengan tenang', () => { S.mess = S.mess.filter(x => x.k !== 'pipis'); say(`Tidak apa-apa. Ajak keluar lebih sering, kira-kira tiap ${Math.max(1, Math.round(Life.breed(S).hold(Life.months(S)) * .7))} jam.`, 7); }], ['Marahi', () => { Life.bond(S, -3); S.fear += 6; S.skill.toilet = Math.max(0, S.skill.toilet - 1.5); A.go([{ p: 'takut', t: 4, look: null, wag: 0, f: { earBack: 1 }, on: () => Sound.whine(A.pitch) }]); say('Ia belajar bersembunyi saat pipis, bukan pipis di luar.', 7); }]]), 1800); } else if (e.k === 'pintu') { say(`${S.name} berdiri di dekat pintu dan merengek. Ia menahannya untukmu.`, 7); Sound.whine(A.pitch); A.go([{ at: DOOR, v: 1 }, { p: 'duduk', t: 6, look: 'cam' }]); } else if (e.k === 'tahap') say(e.x, 9); };

/* ---------- putaran utama ---------- */
let last = performance.now(), slow = 0, acc = 0, tickAcc = 0, frames = 0, ft = 0; const tgt = new THREE.Vector3(), cp = new THREE.Vector3();
function step(dt) {
  if (capT > 0 && (capT -= dt) <= 0) $('#cap p').hidden = true;
  for (let i = timers.length - 1; i >= 0; i--) if ((timers[i][0] -= dt) <= 0) { const f = timers.splice(i, 1)[0]; f && f[1](); }
  if (S) {
    if ((tickAcc += dt) > 1) { tickAcc = 0; const wasT = S.tidur; if (K || T || askOpen) { S.last = nowMs(); } else for (const e of Life.tick(S, nowMs(), true)) onEvent(e); S.seen = nowMs(); if (S.tidur && !wasT && A.busy && !K) A.go([]); if (!preview) rebuild(Life.months(S)); draw(); light(); if ((acc += 1) > 10) { acc = 0; save(); } }
    if (askOpen && askOpen.wait && (askOpen.wait -= dt) <= 0) { const o = askOpen.opts[askOpen.opts.length - 1]; closeAsk(); o[1](); }
    if (K && !askOpen) { walkStep(dt); if (K && K.ready > 0) K.ready -= dt; }
    if (!A.busy && !K && !T && !preview && mode !== 'sikat' && !A.petting) { if ((idleIn -= dt) < 0) { idleIn = rnd(.2, 1.6); idle(); } }
    if (!K && !T && !askOpen && !S.tidur && !mode && !preview && sheet.hidden && (wildIn -= dt) < 0) { wildIn = rnd(70, 170) / clamp(Life.chaosRate(S) * 7, .5, 2.4); if (Math.random() < .75) { const has = k => S.mess.some(x => x.k === k); chaos(pick(scene === 'halaman' ? (has('lubang') ? ['lolong'] : ['lubang', 'lubang', 'lolong']) : ['sandal', 'sandal', 'lolong', ...(has('air') ? [] : ['air'])])); } }
    if (T && T.st === 'patuh' && nowMs() > T.end + 400) { say('Kesempatannya lewat. Ia menunggu tanda darimu.', 3); repDone(); }
    A.hot = ss(55, 90, S.n.panas); A.wag = .15 + .5 * S.n.sosial / 100 * (S.n.energi > 15 ? 1 : .3);
    if (A.dry > 0) { A.dry -= dt; const w = clamp(A.dry / 20, 0, 1); dog.U.uWet.value = w; dog.U.uFluff.value = lerp(1, .45, w); }
    dog.U.uDirt.value = clamp((60 - S.n.bersih) / 60, 0, 1);
    const has = k => S.mess.some(x => x.k === k); W.props.hole.visible = has('lubang'); W.props.spill.visible = has('air'); W.props.pot.rotation.z = has('pot') ? 1.45 : 0; W.props.pot.position.y = has('pot') ? .22 : 0; W.fluff.count = has('busa') ? 60 : Math.floor((S.n.bulu < 40 && Life.months(S) > 9) ? (40 - S.n.bulu) * .8 : 0); const pu = S.mess.filter(x => x.k === 'pipis'); W.puddles.forEach((p, i) => { p.visible = !!pu[i]; if (pu[i]) { p.position.x = pu[i].x; p.position.z = pu[i].z; } }); W.props.food.fill.visible = W.props.food.fill.visible && scene === 'rumah';
  }
  if (ballFx) ballFx(dt); A.update(dt, cam); W.stepHair(dt);
  // kamera
  const H = dog.h || .3, port = cam.aspect < .8, hh = H * (draft ? .85 : .62), want = (lerp(.95, 1.25, ss(.2, .6, H)) + H * 2.1) * (port ? 1.12 : .92) * view.zoom * (draft ? .9 : preview ? 1.32 : S && S.tidur ? .78 : 1); view.d = lerp(view.d, want, Math.min(1, dt * 2)); view.x = lerp(view.x, K ? .1 : A.x * .85, Math.min(1, dt * 2.2)); view.z = lerp(view.z, K ? 0 : A.z * .8, Math.min(1, dt * 2.2));
  tgt.set(view.x, hh + (draft ? -H * (port ? 1.0 : 1.05) : preview ? -.02 : port ? .10 + H * .05 : .02), view.z); view.naik = lerp(view.naik || 0, S && S.tidur && !preview && !draft ? .66 : 0, Math.min(1, dt * 1.5)); const pt = Math.min(1.1, view.pitch + view.naik), cy = Math.cos(pt); // naik sedikit saat ia tidur di dalam ranjangnya
  cp.set(tgt.x + Math.sin(view.yaw) * cy * view.d, tgt.y + Math.sin(pt) * view.d + .06, tgt.z + Math.cos(view.yaw) * cy * view.d); cp.y = Math.max(.12, cp.y); if (scene !== 'jalan') cp.x = clamp(cp.x, -2.7, 2.7); cam.position.copy(cp); cam.lookAt(tgt);
  sun.position.set(view.x + (scene === 'rumah' ? 1.5 : -1.7), 3, view.z + 1.9); sun.target.position.set(view.x, 0, view.z);
}
function frame(t) { const dt = Math.min(.05, (t - last) / 1000); ft += t - last; last = t; step(dt); R.render(sc, cam); if (++frames === 50) { const avg = ft / 50; if (avg > 34 && dpr > 1) { dpr = Math.max(1, dpr - .35); size(); } else if (avg > 40 && dog.opt.shells > 12) { dog.opt.shells = 12; dog.opt.tufts = 12000; rebuild(builtM, true); } frames = 0; ft = 0; } if (!window.__stop) requestAnimationFrame(frame); }
document.addEventListener('visibilitychange', () => { if (document.hidden) { save(); cloud(); } else if (S) { last = performance.now(); if (nowMs() - S.last > 15 * 60e3 && !K && !T) begin(); } });
addEventListener('pagehide', () => { save(); cloud(); });
window.__husky = { get S() { return S; }, set S(v) { S = v; }, A, Life, step, R, sc, cam, draw, goScene, chaos, idle, view, dog, W, begin, save, closeAsk, get T() { return T; }, get K() { return K; }, set wild(v) { wildIn = v; } };
size(); W.show('rumah'); light(); S = local.get(); if (S && S.v !== 1) S = null; if (S) begin(); else intro(); $('#load').hidden = true; connect(); requestAnimationFrame(frame);
}
