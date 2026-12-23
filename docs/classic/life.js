/* Simulasi hidup: murni data, tanpa tampilan. Kebutuhan berjalan dengan waktu nyata, umur berjalan sesuai tempo yang dipilih. */
const Life = (() => {
  const H = 3600e3, D = 24 * H, MONTH = 30.44, { clamp, lerp, ss, curve } = HuskyDog;
  const rnd = (a, b) => a + Math.random() * (b - a), bell = () => (Math.random() + Math.random() + Math.random()) / 3 - .5;
  const day = t => { const d = new Date(t); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
  const hour = t => { const d = new Date(t); return d.getHours() + d.getMinutes() / 60; };
  const breed = s => BREEDS[s.breed];
  function create(o, now = Date.now()) {
    const tr = {}; for (const [k, v] of Object.entries(BREEDS[o.breed || 'husky'].traits)) tr[k] = clamp(v + bell() * .55, .08, 1);
    const s = {
      v: 1, breed: 'husky', name: o.name, sex: o.sex, coat: o.coat, eyeR: o.eyeR, eyeL: o.eyeL, pace: o.pace || 1, home: now, ageBase: 56, ageAt: now, last: now, seen: now, saved: now,
      tr, size: 1 + bell() * .16, bc: 5, tidur: false, ac: hour(now) > 9 && hour(now) < 17,
      n: { makan: 58, minum: 70, pipis: 45, energi: 78, gerak: 60, pikiran: 55, sosial: 60, bersih: 90, bulu: 85, panas: 10 },
      dekat: 8, skill: Object.fromEntries([...SKILLS, ...PASSIVE].map(k => [k.id, 0])), prac: {}, soc: {}, fear: 0, vac: { v1: day(now) }, steril: false, sakit: 0,
      mess: [], today: { d: day(now), makan: 0, jalan: 0, dekat: 0, latih: 0, mandi: 0 }, lastBath: 0, log: [], done: {}, spayAsk: false
    };
    log(s, now, `${s.name} pulang ke rumah. Umurnya 8 minggu, semuanya masih asing.`, 'penting'); return s;
  }
  function log(s, t, text, kind) { s.log.unshift({ t, a: Math.round(ageDays(s, t)), x: text, k: kind || '' }); if (s.log.length > 160) { let i = s.log.length - 1; while (i > 60 && s.log[i].k === 'penting') i--; s.log.splice(i, 1); } }
  const ageDays = (s, t = Date.now()) => s.ageBase + (t - s.ageAt) / D * s.pace;
  const months = (s, t) => ageDays(s, t) / MONTH, weeks = (s, t) => ageDays(s, t) / 7;
  const stage = s => breed(s).stages.find(x => months(s) < x.to);
  const setPace = (s, p) => { const now = Date.now(); s.ageBase = ageDays(s, now); s.ageAt = now; s.pace = p; };
  const weightAt = (s, m) => curve(breed(s).weight[s.sex], m) * s.size;
  const weight = s => weightAt(s, months(s)) * (1 + (s.bc - 5) * .07);
  const height = (s, m = months(s)) => curve(breed(s).height, m) * (s.sex === 'betina' ? .945 : 1) * (1 + (s.size - 1) * .5);
  const night = t => { const h = hour(t); return h >= 21.5 || h < 5.5; };
  const outTemp = t => 28.5 + 4.6 * Math.cos((hour(t) - 14) / 24 * 6.2832); // iklim tropis, terpanas pukul 14
  const temp = (s, scene, t = Date.now()) => scene && scene !== 'rumah' ? outTemp(t) : s.ac ? 23 : outTemp(t) - 1;
  // peluang patuh: naik dengan latihan, turun di masa remaja (puncak 8 bulan)
  const teen = s => { const m = months(s); return ss(5.2, 8, m) * ss(12.5, 9, m); };
  const blow = s => { const m = months(s); return m > 9 && (m % 6) < 1.1; }; // rontok besar, dua kali setahun
  const portion = s => Math.round(breed(s).kcal(weightAt(s, months(s)), months(s)) / KCAL_PER_G / breed(s).meals(months(s)) / 5) * 5;
  const roll = (s, t) => { const d = day(t); if (s.today.d !== d) s.today = { d, makan: 0, jalan: 0, dekat: 0, latih: 0, mandi: 0 }; };
  const bond = (s, x) => { roll(s, Date.now()); if (x > 0) { const room = Math.max(0, 5 - s.today.dekat); x = Math.min(x, room) * (1 - s.dekat / 140); s.today.dekat += x; } s.dekat = clamp(s.dekat + x, 0, 100); };
  const learn = (s, id, base) => { // sesi berdempetan memberi hasil makin kecil
    const p = s.prac[id] || (s.prac[id] = { d: '', n: 0 }), d = day(Date.now()); if (p.d !== d) { p.d = d; p.n = 0; } p.n++;
    const def = SKILLS.find(k => k.id === id), g = .7 * base * (def ? def.ease : 1) * (p.n <= 6 ? 1 : p.n <= 14 ? .5 : .15) * (1 - s.skill[id] / 125) * (1 - .25 * s.tr.keras);
    s.skill[id] = clamp(s.skill[id] + g, 0, 100); return g;
  };
  const obey = (s, id, ctx = {}) => {
    const def = SKILLS.find(k => k.id === id); let p = .24 + .74 * Math.pow(s.skill[id] / 100, .75); p += .08 * (def ? def.ease - .8 : 0);
    p *= 1 - .18 * s.tr.keras; p *= 1 - .45 * teen(s); p *= s.n.energi < 15 ? .5 : 1; p *= s.n.gerak < 25 ? .75 : 1; p *= .82 + .18 * s.dekat / 100; if (s.n.makan < 55) p *= 1.12;
    p /= 1 + .7 * (ctx.repeat || 0); if (ctx.lure) p = 1 - (1 - p) * .35; return clamp(p, .03, .97);
  };
  const focus = s => Math.round(curve([[2, 5], [4, 8], [8, 9], [14, 14], [24, 18]], months(s)) * (s.n.energi < 25 ? .6 : 1) * (s.n.gerak < 20 ? .7 : 1)); // jumlah ulangan sebelum bosan
  const vaccDue = s => VACC.filter(v => !s.vac[v.id] && weeks(s) >= v.week);
  const publicOK = s => !!s.vac.v3;

  const CHAOS = {
    sandal: { say: n => `${n} menggigiti sandal pink sampai basah.`, away: n => `${n} mengunyah sandal pink. Satu talinya putus.` },
    air: { say: n => `${n} menggali mangkuk airnya sendiri. Lantai banjir.`, away: n => `${n} menggali mangkuk airnya sampai lantai basah.`, mess: 'air' },
    lubang: { say: n => `${n} menggali lubang di halaman.`, away: n => `${n} menggali lubang di dekat pagar. Cukup besar untuk mencoba kabur.`, mess: 'lubang' },
    pot: { say: n => `${n} menggulingkan pot tanaman.`, away: n => `Pot hijau terguling. ${n} duduk di sebelahnya dengan hidung penuh tanah.`, mess: 'pot' },
    kasur: { say: n => `${n} mencabik tempat tidurnya. Isinya ke mana-mana.`, away: n => `${n} mencabik tempat tidurnya sendiri. Isinya berserakan.`, mess: 'busa' },
    lolong: { say: n => `${n} melolong.`, away: n => `Tetangga bilang ${n} melolong panjang selama kamu pergi.` }
  };
  const chaosRate = s => { const m = months(s), age = m < 3 ? .7 : m < 7 ? 1.25 : m < 13 ? 1.35 : m < 24 ? .7 : .4; return .055 * age * (.5 + s.tr.energi) * (1 + clamp((70 - s.n.gerak) / 35, 0, 2) + clamp((60 - s.n.pikiran) / 40, 0, 1.5)); };

  function tick(s, now = Date.now(), present = true) {
    const ev = []; let t = s.last; if (now <= t) return ev; const start = t, total = (now - t) / H, step = total > 24 * 20 ? .5 : .1; let chaosN = 0, helped = false;
    while (t < now) {
      const dt = Math.min(step, (now - t) / H); t += dt * H; roll(s, t); const n = s.n, m = months(s, t), b = breed(s), nt = night(t), away = !present && (t - start) / H > .4;
      const slp = s.tidur, wakeH = curve([[2, 1.3], [4, 2.2], [8, 4], [14, 6]], m), f = b.sleep(m) / 24, dr = 100 / wakeH;
      n.makan = clamp(n.makan - dt * 100 / (24 / b.meals(m) * 1.45) * (slp ? .75 : 1), 0, 100);
      n.minum = clamp(n.minum - dt * (7 + n.panas * .08), 0, 100);
      n.pipis += dt * 100 / b.hold(m) * (slp ? .5 : 1);
      n.energi = clamp(n.energi + dt * (slp ? Math.max(9, dr * (1 - f) / f) : -dr), 0, 100);
      n.gerak = clamp(n.gerak - dt * 100 / 26, 0, 100); n.pikiran = clamp(n.pikiran - dt * 100 / 22, 0, 100); n.sosial = clamp(n.sosial - dt * (away ? 6 : 2), 0, 100);
      n.bersih = clamp(n.bersih - dt * 100 / (24 * 40), 0, 100); n.bulu = clamp(n.bulu - dt * 100 / (24 * (blow(s) ? 1.6 : 5)), 0, 100);
      const T = temp(s, s.scene, t), tgt = clamp((T - 22) * 8.5, 0, 100); n.panas += (tgt - n.panas) * Math.min(1, dt * 1.6);
      if (!slp && (n.energi <= 8 || (nt && n.energi < 80))) s.tidur = true; else if (slp && !nt && n.energi >= 96) s.tidur = false;
      if (n.pipis >= 100) { const train = s.skill.toilet / 100;
        if (Math.random() < train * .9 && n.pipis < 118) { if (!s.done._door || t - s.done._door > H) { s.done._door = t; ev.push({ k: 'pintu' }); } }
        else { n.pipis = 0; if (away && total > 10 && helped) { } else if (s.scene !== 'halaman') { if (s.mess.filter(x => x.k === 'pipis').length < 4) s.mess.push({ k: 'pipis', x: rnd(-.9, .9), z: rnd(-.6, .6) }); s.skill.toilet = clamp(s.skill.toilet - .4, 0, 100); ev.push({ k: 'pipis', t }); log(s, t, slp || nt ? `${s.name} belum kuat menahan semalaman. Ada genangan di lantai.` : `${s.name} pipis di lantai.`, 'kacau'); } } }
      if (away) {
        if (!slp && chaosN < 3 && Math.random() < chaosRate(s) * dt * 3) { const pool = Object.keys(CHAOS).filter(k => !s.mess.some(x => x.k === CHAOS[k].mess)); const k = pool[Math.random() * pool.length | 0]; if (k) { chaosN++; n.pikiran = clamp(n.pikiran + 25, 0, 100); n.gerak = clamp(n.gerak + 8, 0, 100); if (CHAOS[k].mess) s.mess.push({ k: CHAOS[k].mess }); log(s, t, CHAOS[k].away(s.name), 'kacau'); ev.push({ k: 'kacau', c: k, t }); } }
        if ((n.makan < 12 || n.minum < 8) && (t - start) / H > 6) { if (!helped) { helped = true; ev.push({ k: 'tetangga', t }); log(s, t, `Kamu lama tidak datang. Tetangga memberi ${s.name} makan dan mengajaknya keluar.`); } n.makan = 70; n.minum = 80; n.pipis = 10; }
        if (helped) s.dekat = Math.max(5, s.dekat - dt * .05);
      }
      s.skill && Object.keys(s.skill).forEach(k => { s.skill[k] = Math.max(0, s.skill[k] - dt * .012); });
    }
    s.last = now; for (const m of miles(s)) ev.push(m); return ev;
  }
  const MILES = [
    [10, 'Mulai tahap peka rasa takut. Pengalaman buruk sekarang membekas lebih lama.'], [14, 'Jendela sosialisasi menutup.'], [17, 'Gigi susu mulai tanggal. Mungkin kamu menemukan satu di lantai.'],
    [26, 'Setengah tahun. Kakinya panjang, badannya belum mengejar.'], [35, 'Umur 8 bulan, puncak masa remaja. Sabar, ini lewat.'], [40, 'Rontok besar pertama. Bulu halus puppy berganti mantel ganda dewasa.'],
    [52, 'Ulang tahun pertama. Ia sudah boleh dilatih lari lebih jauh.'], [70, 'Pertumbuhannya selesai. Ia Husky dewasa sekarang.'], [104, 'Dua tahun bersama.'], [156, 'Tiga tahun bersama.'], [260, 'Lima tahun bersama.'], [416, 'Delapan tahun. Moncongnya mulai memutih.']
  ];
  function miles(s) {
    const w = weeks(s), out = []; for (const [k, x] of MILES) if (w >= k && !s.done['w' + k]) {
      s.done['w' + k] = 1; let y = x; if (k === 14) { const c = Object.keys(s.soc).length; s.tr.berani = clamp(s.tr.berani * (.55 + .06 * c), .05, 1); y += c >= 8 ? ` Ia sudah mengenal ${c} hal baru, bekal yang kuat.` : ` Ia baru mengenal ${c} dari ${EXPOSE.length} hal. Ia akan lebih mudah takut saat dewasa.`; }
      log(s, Date.now(), y, 'penting'); out.push({ k: 'tahap', x: y });
    } return out;
  }
  return { H, D, MONTH, create, log, ageDays, months, weeks, stage, setPace, weight, weightAt, height, night, outTemp, temp, teen, blow, portion, bond, learn, obey, focus, vaccDue, publicOK, CHAOS, chaosRate, tick, roll, breed, day, hour, MILES };
})();
