/* =====================================================================
   15. HUD: icons, meters, action bar, journal, settings drawer
   ===================================================================== */
const $ = i => document.getElementById(i), el = (t, a = {}, ...kids) => { const e = document.createElement(t); for (const k in a) k === 'on' ? e.addEventListener('click', a[k]) : k === 'html' ? e.innerHTML = a[k] : k in e && typeof a[k] !== 'string' ? e[k] = a[k] : e.setAttribute(k, a[k]); e.append(...kids.filter(k => k != null)); return e; };
const ICON = {
  food: '<path fill="#f4a2b8" d="M3 12h18l-2 7H5z"/><path fill="#c98d55" d="M6 12c0-3 2-4 3-3 1-3 5-3 6 0 1-1 3 0 3 3z"/>', water: '<path fill="#7dd3fc" d="M12 3c4 5 6 7.500 6 11a6 6 0 0 1-12 0c0-3.500 2-6 6-11z"/><path d="M9.500 14.500a2.500 2.500 0 0 0 2 2.500"/>',
  play: '<circle cx="12" cy="12" r="8.500" fill="#fb7185"/><path fill="#fff" d="M4 9.500c5 2 11 2 16 0v4c-5 2-11 2-16 0z"/>', rope: '<path d="M7 17 17 7" stroke-width="5"/><path d="M7 17 17 7" stroke="#fde68a" stroke-width="2"/><circle cx="6.500" cy="17.500" r="3" fill="#f4a2b8"/><circle cx="17.500" cy="6.500" r="3" fill="#f4a2b8"/>',
  brush: '<rect x="3" y="8" width="12" height="6" rx="2.500" fill="#f4a2b8"/><path d="M15 11h6M5 14v4M8 14v4M11 14v4M13.500 14v4"/>', call: '<path fill="#fde68a" d="M4 10v4h3l6 4V6L7 10z"/><path d="M16.500 9.500a4 4 0 0 1 0 5M19 7a7.500 7.500 0 0 1 0 10"/>',
  come: '<path d="M12 4v13M6.500 12 12 17.500 17.500 12"/><path d="M5 21h14"/>', sit: '<path fill="#f1efea" d="M7 20c-1-5 0-9 4-11l1-4 2 2 3 1-1 3c1 4 2 6 1 9z"/>', paw: '<ellipse cx="12" cy="16" rx="4.500" ry="3.800" fill="#f4a2b8"/><circle cx="5.500" cy="11.500" r="1.900"/><circle cx="9.500" cy="7.500" r="1.900"/><circle cx="14.500" cy="7.500" r="1.900"/><circle cx="18.500" cy="11.500" r="1.900"/>',
  howl: '<path fill="#c7dcff" d="M5 20c0-6 2-9 6-11l5-6 1 5 3 1-5 3c1 3 1 5 0 8z"/>', sound: '<path fill="#7dd3fc" d="M4 9.500v5h3.500L13 19V5L7.500 9.500z"/><path d="M16.500 9a4.500 4.500 0 0 1 0 6M19 6.500a8 8 0 0 1 0 11"/>', mute: '<path fill="#e2e8f0" d="M4 9.500v5h3.500L13 19V5L7.500 9.500z"/><path d="m16.500 9.500 5 5M21.500 9.500l-5 5"/>',
  book: '<path fill="#f4a2b8" d="M5 4h12a2 2 0 0 1 2 2v14H7a2 2 0 0 1-2-2z"/><path fill="#fff" d="M5 18a2 2 0 0 1 2-2h12v4H7a2 2 0 0 1-2-2z"/><path d="M9 8.500h6"/>', gear: '<path d="M4 7h7M17 7h3M4 17h3M13 17h7"/><circle cx="14" cy="7" r="2.800" fill="#fde68a"/><circle cx="10" cy="17" r="2.800" fill="#7dd3fc"/>',
  energy: '<path fill="#fde68a" d="M13 3 5 13.500h6L10 21l8-10.500h-6z"/>', social: '<path fill="#f472b6" d="M12 20C5 15 3 11 4.500 7.500 6 4.500 10.500 4.500 12 8c1.500-3.500 6-3.500 7.500-.5C21 11 19 15 12 20z"/>', bladder: '<path fill="#6cbb88" d="M12 3 5.500 12H9l-4 5.500h14L15 12h3.500z"/><path d="M12 17.500V21"/>', coat: '<rect x="3" y="8" width="12" height="6" rx="2.500" fill="#f4a2b8"/><path d="M15 11h6M5 14v4M8 14v4M11 14v4"/>',
  chev: '<path d="m9 6 6 6-6 6"/>', back: '<path d="m15 6-6 6 6 6"/>', moon: '<path fill="#c7dcff" d="M19 14.500A8 8 0 0 1 9.500 5a7.500 7.500 0 1 0 9.500 9.500z"/>', stick: '<path d="M5 19 19 5M11 13l-1-5M14 10l4 2" stroke-width="2.600"/>', home: '<path fill="#fde68a" d="M4 11 12 4l8 7v9H4z"/><path d="M10 20v-5h4v5"/>', spin: '<path d="M18 8a7 7 0 1 0 1.500 6"/><path d="M18.500 3.500V8.500H13.500"/>', star: '<path fill="#fde68a" d="m12 3.500 2.600 5.400 5.900.8-4.300 4.100 1 5.900-5.200-2.800-5.200 2.800 1-5.900L3.500 9.700l5.900-.8z"/>',
  clock: '<circle cx="12" cy="12" r="8.500" fill="#fff"/><path d="M12 7.500V12l3 2"/>', x: '<path d="M6 6l12 12M18 6 6 18"/>',
}; ICON.mind = ICON.play;
const icon = k => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${ICON[k]}</svg>`;
const NEEDS = { food: ['Hunger', 'Kenyang'], water: ['Hydration', 'Minum'], energy: ['Energy', 'Tenaga'], social: ['Social bond', 'Kedekatan'], mind: ['Stimulation', 'Hiburan'], bladder: ['Toilet', 'Buang air'] };
const STAGES = [[.5, 'Puppy', 'Puppy', '#fde68a'], [2, 'Adolescent', 'Remaja', '#86efac'], [8.5, 'Adult', 'Dewasa', '#7dd3fc'], [99, 'Senior', 'Senior', '#cbd5e1']], stageAt = a => STAGES.findIndex(s => a < s[0]);
function ageText(a) { const w = a * 365.25 / 7; if (w < 16) return Math.floor(w + .01) + L(' wks', ' mgg'); const m = Math.floor(a * 12 + .001), y = m / 12 | 0, r = m % 12; return y < 1 ? m + L(' mo', ' bln') : y + L(y === 1 ? ' yr' : ' yrs', ' thn') + (r ? ' ' + r + L(' mo', ' bln') : ''); }
function ageLong(a) { const w = a * 365.25 / 7, one = (n, en, ens, id) => n + ' ' + L(n === 1 ? en : ens, id); if (w < 16) return one(Math.floor(w + .01), 'week', 'weeks', 'minggu'); const m = Math.floor(a * 12 + .001), y = m / 12 | 0, r = m % 12; return y < 1 ? one(m, 'month', 'months', 'bulan') : one(y, 'year', 'years', 'tahun') + (r ? L(', ' + r + ' mo', ' ' + r + ' bln') : ''); }
const COATNAME = ['Coat', 'Bulu'];
const SCALES = { real: ['1x Real time', '1x Waktu nyata', 'True day and night. Grows at the pace of a real dog.', 'Siang dan malam sungguhan. Tumbuh secepat anjing asli.'], fast: ['Fast life', 'Hidup cepat', 'One day lasts 5 minutes. Fully grown in about an hour.', 'Satu hari 5 menit. Dewasa dalam sekitar satu jam.'], sandbox: ['Sandbox', 'Coba umur', 'Preview any age from 0 to 15. The real age is kept.', 'Lihat umur berapa pun, 0 sampai 15. Umur aslinya tetap aman.'] };

/* ---- the thought line: the newest journal line. A hint may borrow the place for a few seconds ---- */
let bubbleT = 0; function say_(t) { $('btext').textContent = t; $('bubble').classList.toggle('off', !t); const n = $('note'); if (n && t) n.textContent = t; }
function hint(t) { say_(t); bubbleT = 6; } function bubble(e) { say_(phrase(e)); bubbleT = 0; } function lastLine() { say_(S.log[0] ? phrase(S.log[0]) : ''); }

/* ---- action bar ---- */
let subOpen = null; const SUB = { play: [['ball', 'play', 'Ball', 'Bola'], ['rope', 'rope', 'Tug rope', 'Tali tarik']], call: [['come', 'come', 'Come', 'Sini'], ['sit', 'sit', 'Sit', 'Duduk'], ['paw', 'paw', 'Paw', 'Salam'], ['howl', 'howl', 'Howl', 'Lolong']] };
const BAR = [['food', 'food', 'Feed', 'Makan'], ['water', 'water', 'Water', 'Minum'], ['play', 'play', 'Play', 'Main'], ['brush', 'brush', 'Brush', 'Sikat'], ['call', 'call', 'Call', 'Panggil']];
function setTool(t) { if (tool === t) return; const old = tool; tool = t; if (old === 'brush') prop.brush.visible = false; if (old === 'ball' && !HOLD.ball && brain.id !== 'fetch') prop.ball.visible = false; paintBar(); }
function openSub(k) {
  subOpen = k; const s = $('sub'); s.hidden = !k; $('bubble').hidden = !!k; paintBar(); if (!k) { s.replaceChildren(); return; }
  const bored = k === 'call' && S.needs.mind < 40, note = bored ? L(`${S.name} is bored and may pretend not to hear. Play first, then call.`, `${S.name} sedang bosan dan bisa pura-pura tidak dengar. Main dulu, baru panggil.`) : '';
  s.replaceChildren(el('header', {}, el('h2', {}, k === 'call' ? L('Call ' + S.name, 'Panggil ' + S.name) : L('Play with ' + S.name, 'Main dengan ' + S.name)), el('button', { class: 'x', html: icon('x'), 'aria-label': L('Close', 'Tutup'), on: () => openSub(null) })),
    el('div', { class: 'grid' }, ...SUB[k].map(([id, ic, en, ind]) => el('button', { html: icon(ic) + `<span>${L(en, ind)}</span>`, 'data-k': id, on: () => doAct(id) }))), el('p', { id: 'note', role: 'status' }, note));
}
function paintBar() { for (const b of $('bar').children) { const k = b.dataset.k; if (k === 'play' || k === 'call') { b.setAttribute('aria-expanded', subOpen === k); b.setAttribute('aria-pressed', k === 'play' && tool === 'ball'); } else if (k === 'brush') b.setAttribute('aria-pressed', tool === 'brush'); } }
const BARNEED = { food: 'food', water: 'water', play: 'mind', brush: 'coat' }; // the need each button fills
function doAct(k) {
  Sound.boot(); pinned = false; pet.last = -99; if (k === 'play' || k === 'call') { if (k === 'play' && tool === 'ball') { setTool(null); openSub(null); return; } return openSub(subOpen === k ? null : k); }
  if (k === 'brush') { openSub(null); if (tool === 'brush') { setTool(null); return; } setTool('brush'); act('brushed', brushed, 4); hint(L(`Stroke ${S.name} with your finger to brush`, `Usap ${S.name} dengan jari untuk menyikat`)); return; }
  if (k === 'food' || k === 'water') { openSub(null); setTool(null); act('serve', serve, 4, k); }
  else if (k === 'ball') { openSub(null); setTool('ball'); throwBall(); hint(L('Tap the grass to throw the ball there', 'Ketuk rumput untuk melempar bola ke sana')); }
  else if (k === 'rope') { openSub(null); setTool(null); act('tug', tug_, 4); } else { setTool(null); act('command', command, 4, k); }
}

/* ---- meters, once or twice a second ---- */
const rings = {}; let hudT = 0;
function buildHud() {
  $('bar').replaceChildren(...BAR.map(([k, ic, en, ind]) => { const n = BARNEED[k], b = el('button', { 'data-k': k, html: `<span class="pic">${n ? '<svg class="ring" viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="15.915"/><circle cx="20" cy="20" r="15.915"/></svg>' : ''}${icon(ic)}</span><span>${L(en, ind)}</span>`, on: () => doAct(k) }); if (n) rings[n] = [b.querySelectorAll('circle')[1], b, L(en, ind)]; return b; }));
  $('bubble').innerHTML = icon('book') + '<span id="btext"></span>' + icon('chev'); $('gear').innerHTML = icon('gear'); $('bar').setAttribute('aria-label', L('Care', 'Perawatan')); lastLine(); $('gear').setAttribute('aria-label', L('Settings', 'Pengaturan')); Sound.on = !S.mute; openSub(null); document.documentElement.lang = LANG;
  $('scalepop').replaceChildren(...Object.keys(SCALES).map(k => el('button', { class: 'opt', 'data-k': k, on: () => { scalePop(false); setScale(k); }, html: `${L(SCALES[k][0], SCALES[k][1])}<small>${L(SCALES[k][2], SCALES[k][3])}</small>` }))); paintHud();
}
const hhmm = t => new Date(t).toLocaleTimeString(LANG === 'id' ? 'id-ID' : 'en-GB', { hour: '2-digit', minute: '2-digit' });
function paintHud() {
  const a = shownAge(), s = STAGES[stageAt(a)], n = S.needs, full = L(s[1], s[2]) + ', ' + ageLong(a); $('nm').textContent = S.name; $('age').textContent = full;
  for (const k in rings) { const [c, b, t] = rings[k], v = Math.round(n[k]); c.style.strokeDashoffset = 100 - n[k]; c.style.stroke = v < 20 ? '#e11d48' : v < 40 ? '#f59e0b' : '#0ea5e9'; b.classList.toggle('low', v < 40); b.setAttribute('aria-label', `${t}, ${L(...(NEEDS[k] || COATNAME))} ${v}%`); }
  $('who').setAttribute('aria-label', `${S.name}, ${full}. ` + L('Open condition', 'Buka kondisi'));
  $('clock').innerHTML = icon('clock') + `<span>${hhmm(clockNow())}${S.scale === 'real' ? ' · 1x' : '<br>' + L(SCALES[S.scale][0], SCALES[S.scale][1])}</span>`; for (const b of $('scalepop').children) b.setAttribute('aria-pressed', b.dataset.k === S.scale);
}
function scalePop(v) { $('scalepop').hidden = !v; $('clock').setAttribute('aria-expanded', v); }
function setScale(k) { if (k === S.scale) { if (k === 'sandbox') openSheet('settings'); return; } sim = false; if (k === 'sandbox') S.sandAge = S.age; if (k === 'fast') S.simT = Date.now(); S.scale = k; stageWas = stageAt(shownAge()); save(); paintHud(); if (k === 'sandbox') openSheet('settings'); else if (sheet === 'settings') openSheet('settings'); }

/* ---- sheets ---- */
let sheet = null, sim = false;
function openSheet(k) { const s = $('sheet'), same = sheet === k && !s.hidden, y = s.scrollTop; sheet = k; s.hidden = !k; s.className = 'sheet card ' + (k || ''); $('steps').hidden = k !== 'adopt'; document.body.classList.toggle('open', !!k); if (!k) { s.replaceChildren(); return; } openSub(null); scalePop(false); s.replaceChildren(...SHEETS[k]()); s.scrollTop = same ? y : 0; s.style.animation = same ? 'none' : ''; }
const head = t => el('header', {}, el('h2', {}, t), el('button', { class: 'x', html: icon('x'), 'aria-label': L('Close', 'Tutup'), on: () => openSheet(null) }));
const seg = (opts, cur, f) => el('div', { class: 'seg' }, ...opts.map(([k, t]) => el('button', { 'aria-pressed': String(k === cur), 'data-k': k, on: () => f(k) }, t)));
const EYE_ID = { 'Ice blue': 'Biru es', 'Brown': 'Cokelat', 'Blue and brown': 'Biru dan cokelat', 'Amber': 'Kuning madu', 'Green': 'Hijau' };
const eyesRow = (cur, f) => el('div', { class: 'eyes' }, ...Object.keys(EYES).map(n => { const [r, l] = EYES[n]; return el('button', { 'aria-label': L(n, EYE_ID[n]), 'aria-pressed': String(n === cur), on: () => f(n) }, el('i', { style: `background:linear-gradient(90deg,${IRIS[r][1]} 50%,${IRIS[l][1]} 50%)` })); }));
const setEyes = n => { S.eyes = n; eyeSet = n; paintEyes(); save(); };
const SCI = [
  ['8-month-old dogs ignore their owner more often than at 5 months, then it passes', 'Anjing umur 8 bulan lebih sering mengabaikan pemiliknya dibanding umur 5 bulan, lalu fase itu lewat', 'Asher et al., Biology Letters 2020', 'https://pmc.ncbi.nlm.nih.gov/articles/PMC7280042'],
  ['Breed explains only about 9% of behaviour, so every pup gets its own mix of traits. Husky lines do howl more', 'Ras hanya menjelaskan sekitar 9% perilaku, jadi tiap puppy punya watak sendiri. Garis keturunan Husky memang lebih sering melolong', 'Morrill et al., Science 2022', 'https://pmc.ncbi.nlm.nih.gov/articles/PMC9675396'],
  ['Huskies lose interest in fetch fast and prefer to chase', 'Husky cepat bosan main ambil bola dan lebih suka kejar-kejaran', 'American Kennel Club', 'https://www.akc.org/expert-advice/training/how-to-train-a-siberian-husky/'],
  ['They need a lot of exercise, dig, dislike being alone, and blow their coat twice a year', 'Butuh banyak gerak, suka menggali, tidak suka sendirian, dan rontok besar dua kali setahun', 'PDSA', 'https://www.pdsa.org.uk/pet-help-and-advice/looking-after-your-pet/puppies-dogs/large-dogs/siberian-husky'],
];
/* the journal's three pages */
let tab = 'story'; const openJournal = t => { tab = t; openSheet('journal'); };
const PIC = { home: ['home', 'moved'], howl: ['woo', 'talk', 'howl', 'aHowl', 'come', 'ignore', 'sass'], food: ['ate', 'full', 'hungry'], water: ['drank', 'nodrink', 'thirsty'], spin: ['tail', 'zoom', 'shake'], stick: ['stick', 'leaf', 'aStick'], moon: ['sleep', 'curl', 'dream', 'wake', 'aNap', 'aNap2'], play: ['fetch', 'bored', 'keep', 'bow'], rope: ['tug', 'tugwin', 'tuglose'], brush: ['brush', 'blow'], social: ['chin', 'ears', 'belly', 'chest', 'hello', 'hellolong', 'hellosoft'], bladder: ['pee', 'accident'], star: ['learned', 'stage1', 'stage2', 'stage3', 'bday'] }, picOf = {}; for (const i in PIC) for (const k of PIC[i]) picOf[k] = i;
const WORD = { // one short word for how a need feels, from low to high
  food: ['Very hungry', 'Hungry', 'Fine', 'Full', 'Sangat lapar', 'Lapar', 'Cukup', 'Kenyang'], water: ['Very thirsty', 'Thirsty', 'Fine', 'Fresh', 'Sangat haus', 'Haus', 'Cukup', 'Segar'], energy: ['Worn out', 'Sleepy', 'Fine', 'Lively', 'Kelelahan', 'Mengantuk', 'Cukup', 'Segar'], social: ['Lonely', 'Misses you', 'Feels close', 'Very close', 'Kesepian', 'Rindu', 'Senang ditemani', 'Sangat dekat'],
  mind: ['Very bored', 'Getting bored', 'Content', 'Delighted', 'Sangat bosan', 'Mulai bosan', 'Cukup', 'Senang'], bladder: ['Cannot wait', 'Soon', 'Not yet', 'No need', 'Tidak tahan', 'Sebentar lagi', 'Belum perlu', 'Tidak perlu'], coat: ['Shedding a lot', 'Tangled', 'Tidy', 'Shiny', 'Rontok banyak', 'Kusut', 'Rapi', 'Berkilau'] };
const LOW = { // the headline when a need is low, and what the player can do about it
  food: ['needs food', 'butuh makan', 'Feed', 'Beri makan', 'food'], water: ['needs water', 'butuh minum', 'Give water', 'Beri minum', 'water'], mind: ['needs some fun', 'butuh hiburan', 'Play', 'Ajak main', 'play'], coat: ['needs a brush', 'perlu disikat', 'Brush', 'Sikat', 'brush'],
  social: ['needs you near', 'butuh ditemani', 'Pet', 'Elus', 'pet'], energy: ['needs a nap', 'butuh tidur', 'It will lie down when it is ready.', 'Ia akan merebah sendiri saat siap.'], bladder: ['needs the toilet', 'perlu buang air', 'It will find a spot at the edge.', 'Ia akan mencari tempat di pinggir.'] };
const needRow = k => { const v = Math.round(S.needs[k]), w = WORD[k], i = v < 20 ? 0 : v < 40 ? 1 : v < 80 ? 2 : 3; return el('li', { class: 'need', html: `${icon(k)}<span>${L(...(NEEDS[k] || COATNAME))}</span><small>${L(w[i], w[i + 4])}</small><i role="img" aria-label="${v}%"><b style="width:${v}%;background:${v < 20 ? '#e11d48' : v < 40 ? '#f59e0b' : ''}"></b></i>` }); };
const traitRow = (label, v, text) => el('li', { class: 'tr', html: `<span>${label}</span><i role="img" aria-label="${Math.round(v)}%"><b style="width:${v}%"></b></i>${text ? `<small>${text}</small>` : ''}` });
const three = (v, a, b, c) => v < 45 ? a : v < 72 ? b : c;
const TABS = {
  story() {
    const out = [], today = clockNow(); let day = '', ul; for (const e of S.log) {
      const d = dayKey(e.t); if (d !== day) { day = d; ul = el('ul', { class: 'log' }); out.push(el('h3', {}, d === dayKey(today) ? L('Today', 'Hari ini') : d === dayKey(today - DAY) ? L('Yesterday', 'Kemarin') : new Date(e.t).toLocaleDateString(LANG === 'id' ? 'id-ID' : 'en-GB', { weekday: 'long', day: 'numeric', month: 'long' })), ul); }
      const text = phrase(e), box = el('div', {}, el('time', {}, hhmm(e.t)), el('span', {}, text)); if (e.p && album[e.p]) box.append(el('img', { src: album[e.p], alt: L('Photo of ' + S.name, 'Foto ' + S.name), loading: 'lazy' })); ul.append(el('li', {}, el('span', { class: 'dot', html: icon(picOf[e.k] || 'paw') }), box));
    } return out;
  },
  state() {
    const all = [...Object.keys(NEEDS), 'coat'].sort((a, b) => S.needs[a] - S.needs[b]), low = all.filter(k => Math.round(S.needs[k]) < 40), ok = all.filter(k => !low.includes(k)), out = [];
    for (const k of low) { const [en, id, a, b, go] = LOW[k]; out.push(el('section', { class: 'want' }, el('h3', {}, S.name + ' ' + L(en, id)), el('ul', {}, needRow(k)), go ? el('button', { class: 'go', 'data-go': go, on: () => { openSheet(null); if (go === 'pet') { setTool(null); hint(L(`Stroke ${S.name} with your finger`, `Usap ${S.name} dengan jari`)); } else if (go !== 'brush' || tool !== 'brush') doAct(go); } }, L(a, b)) : el('p', {}, L(a, b)))); }
    if (ok.length) out.push(el('h3', {}, low.length ? L('Everything else is fine', 'Yang lain baik-baik saja') : L('All is well', 'Semua baik-baik saja')), el('ul', {}, ...ok.map(needRow))); return out;
  },
  self() {
    const t = S.traits, now = stageAt(shownAge()), from = ['', L('6 months', '6 bulan'), L('2 years', '2 tahun'), L('8.5 years', '8,5 tahun')], n = S.name, b = S.bond;
    return [el('h3', {}, L('A whole life', 'Perjalanan hidupnya')), el('ol', { class: 'life' }, ...STAGES.map((s, i) => el('li', i === now ? { 'aria-current': 'step', style: 'background:' + s[3] } : {}, el('b', {}, L(s[1] === 'Adolescent' ? 'Teen' : s[1], s[2])), el('span', {}, i === now ? L('now', 'sekarang') : i < now ? L('done', 'lewat') : from[i])))),
      el('h3', {}, L('What ' + n + ' is like', 'Seperti apa ' + n)), el('ul', {},
        traitRow(L('Trust in you', 'Percaya padamu'), b, b < 25 ? L('You have only just met. It grows each time you care.', 'Baru kenal. Tumbuh setiap kali kamu merawatnya.') : b < 60 ? L('Getting used to you, and looks for you more often.', 'Mulai terbiasa, dan makin sering mencarimu.') : L('You are family now.', 'Kamu sudah jadi keluarganya.')),
        traitRow(L('Talkative', 'Cerewet'), t.vocal * 100, three(t.vocal * 100, L('Quiet for a Husky.', 'Tergolong pendiam untuk Husky.'), L('Comments on things now and then.', 'Sesekali ikut berkomentar.'), L('Prefers a long “woo” to a bark.', 'Lebih sering mengobrol “woo” daripada menggonggong.'))),
        traitRow(L('Energetic', 'Enerjik'), t.energy * 100, three(t.energy * 100, L('Happy to take it slow.', 'Senang bergerak santai.'), L('Plays hard, then rests.', 'Main sungguhan, lalu istirahat.'), L('Needs a lot of movement and bursts into runs.', 'Butuh banyak gerak dan suka mendadak lari.'))),
        traitRow(L('Stubborn', 'Keras kepala'), t.stubborn * 100, three(t.stubborn * 100, L('Listens rather easily.', 'Cukup mudah menurut.'), L('Asks why first, sometimes.', 'Kadang bertanya dulu untuk apa.'), L('Bargains before doing as asked.', 'Sering menawar dulu sebelum menurut.'))),
        traitRow(L('Prey drive', 'Naluri memburu'), t.prey * 100, three(t.prey * 100, L('Lets most butterflies pass.', 'Kebanyakan kupu-kupu dibiarkan lewat.'), L('Turns at every rustle.', 'Menoleh setiap ada yang berdesir.'), L('Butterflies and moving grass are hard to ignore.', 'Kupu-kupu dan rumput bergerak sulit diabaikan.')))),
      el('h3', {}, L('Words ' + n + ' knows', 'Kata yang dipahami ' + n)), el('ul', {}, ...SUB.call.map(([k, , en, id]) => traitRow(L(en, id), (S.skill[k] || 0) * 100)))];
  },
};
const fresh = { step: 1, sex: 'm', eyes: 'Ice blue', name: 'Koda' }; // the puppy being chosen
const SHEETS = {
  journal() {
    const tabs = [['story', 'Story', 'Cerita'], ['state', 'Condition', 'Kondisi'], ['self', 'Character', 'Watak']];
    return [head(L(S.name + '’s journal', 'Jurnal ' + S.name)), el('nav', { class: 'tabs', 'aria-label': L('Journal sections', 'Bagian jurnal') }, ...tabs.map(([k, a, b]) => el('button', { 'aria-pressed': String(k === tab), 'data-k': k, on: () => { tab = k; openSheet('journal'); $('sheet').scrollTop = 0; } }, L(a, b)))), ...TABS[tab]()];
  },
  settings() {
    const box = S.scale === 'sandbox', faces = [['neutral', 'Neutral', 'Biasa'], ['happy', 'Happy', 'Senang'], ['curious', 'Curious', 'Penasaran'], ['sleepy', 'Sleepy', 'Mengantuk']], out = [head(L('Settings', 'Pengaturan'))]; out.push(el('h3', {}, L('Sound', 'Suara')), seg([['on', L('On', 'Nyala')], ['off', L('Off', 'Mati')]], S.mute ? 'off' : 'on', k => { S.mute = k === 'off'; Sound.on = !S.mute; Sound.boot(); save(); openSheet('settings'); }));
    out.push(el('h3', {}, L('Time', 'Waktu')), seg(Object.keys(SCALES).map(k => [k, L(SCALES[k][0], SCALES[k][1])]), S.scale, setScale), el('p', {}, L(SCALES[S.scale][2], SCALES[S.scale][3])));
    if (box) { const lab = el('b', { id: 'sandl' }, ageText(S.sandAge)), r = el('input', { type: 'range', id: 'slider', min: '0', max: '15', step: '0.05', 'aria-label': L('Age in years', 'Umur dalam tahun') }); r.value = S.sandAge; r.addEventListener('input', () => { sim = false; S.sandAge = +r.value; lab.textContent = ageText(S.sandAge); $('sim').setAttribute('aria-pressed', 'false'); paintHud(); }); out.push(lab, r, el('button', { id: 'sim', class: 'wide', 'aria-pressed': String(sim), on: e => { if (!sim && S.sandAge >= 15) S.sandAge = 0; sim = !sim; e.currentTarget.setAttribute('aria-pressed', sim); } }, L('Simulate time', 'Jalankan waktu'))); }
    out.push(el('h3', {}, L('Try an expression', 'Coba ekspresi')), seg(faces.map(([k, a, b]) => [k, L(a, b)]), pinned ? expression : '', k => { pinned = k !== 'neutral'; pet.last = -99; setExpression(k); openSheet('settings'); }));
    out.push(el('h3', {}, L('Eye colour', 'Warna mata')), eyesRow(S.eyes, n => { setEyes(n); openSheet('settings'); }));
    const nm = el('input', { type: 'text', id: 'setname', maxlength: '14', autocomplete: 'off' }); nm.value = S.name; nm.addEventListener('change', () => { S.name = nm.value.trim() || S.name; nm.value = S.name; save(); paintHud(); }); out.push(el('label', { for: 'setname' }, L('Name', 'Nama')), nm);
    out.push(el('h3', {}, L('Language', 'Bahasa')), seg([['en', 'English'], ['id', 'Indonesia']], LANG, k => { LANG = S.lang = k; save(); buildHud(); openSheet('settings'); }));
    const msg = el('p', { role: 'status' }), inp = el('input', { type: 'text', autocomplete: 'off', 'aria-label': L('Backup code', 'Kode cadangan'), placeholder: L('Paste a backup code', 'Tempel kode cadangan') });
    out.push(el('h3', {}, L('Backup', 'Cadangan')), el('p', {}, L(S.name + ' lives in this browser only. Keep a code somewhere safe to move or restore. Journal photos are not part of the code.', S.name + ' hanya tersimpan di browser ini. Simpan kodenya di tempat aman untuk memindahkan atau memulihkan. Foto jurnal tidak ikut di dalam kode.')), el('button', { class: 'wide', on: async () => { save(); const c = btoa(unescape(encodeURIComponent(JSON.stringify(S)))); try { await navigator.clipboard.writeText(c); msg.textContent = L('Code copied.', 'Kode tersalin.'); } catch (e) { inp.value = c; inp.select(); msg.textContent = L('Copy the code from the box.', 'Salin kode dari kotak.'); } } }, L('Copy backup code', 'Salin kode cadangan')), el('div', { style: 'height:8px' }), inp, el('div', { style: 'height:8px' }), el('button', { class: 'wide', id: 'restore', on: () => { try { const o = JSON.parse(decodeURIComponent(escape(atob(inp.value.trim())))); if (o.v !== 1 || !o.needs || !o.traits || !o.name) throw 0; S = tidy(o); store.set(SIM.save, S); location.reload(); } catch (e) { msg.textContent = L('That code does not work. Check that all of it was copied.', 'Kode itu tidak cocok. Pastikan semuanya tersalin.'); } } }, L('Restore from code', 'Pulihkan dari kode')), msg);
    out.push(el('h3', {}, L('What the behaviour is based on', 'Dasar ilmiah perilakunya')), el('ul', { id: 'sci' }, ...SCI.map(s => el('li', {}, L(s[0], s[1]) + '. ', el('a', { href: s[3], target: '_blank', rel: 'noopener' }, s[2])))));
    if (window.CLASSIC) out.push(el('p', {}, el('a', { href: window.CLASSIC }, L('Open the first VirtuPet version', 'Buka VirtuPet versi pertama'))));
    let armed = false; out.push(el('h3', {}, L('Start over', 'Mulai dari awal')), el('button', { class: 'wide', id: 'reset', on: e => { if (!armed) { armed = true; e.currentTarget.textContent = L(`Really say goodbye to ${S.name}? Tap again`, `Yakin berpisah dengan ${S.name}? Ketuk sekali lagi`); e.currentTarget.style.background = '#fda4af'; return; } homed = false; clearAlbum(); store.del(SIM.save); location.reload(); } }, L('New puppy', 'Puppy baru'))); return out;
  },
  adopt() {
    const old = oldPuppy(), o = fresh, to = n => () => { o.step = n; openSheet('adopt'); $('sheet').scrollTop = 0; }, next = n => el('button', { class: 'go', id: 'next', on: to(n) }, L('Next', 'Lanjut'));
    $('steps').replaceChildren(...(o.step > 1 ? [el('button', { class: 'card', id: 'back', html: icon('back'), 'aria-label': L('Back', 'Kembali'), on: to(o.step - 1) })] : []), el('div', { role: 'img', 'aria-label': L(`Step ${o.step} of 3`, `Langkah ${o.step} dari 3`) }, ...[1, 2, 3].map(i => el('i', { class: i <= o.step ? 'on' : '' }))));
    Object.assign(view, o.step === 2 ? { head: .8, dolly: innerHeight < 720 ? .74 : .50 } : { head: 0, dolly: innerHeight < 720 ? .96 : .76 });
    if (o.step === 2) return [el('h2', {}, L('What colour are the eyes?', 'Apa warna matanya?')), el('p', { role: 'status' }, el('b', {}, L(o.eyes, EYE_ID[o.eyes]))), eyesRow(o.eyes, n => { o.eyes = n; eyeSet = n; paintEyes(); openSheet('adopt'); }), next(3)];
    if (o.step === 3) {
      const nm = el('input', { type: 'text', id: 'newname', maxlength: '14', autocomplete: 'off', enterkeyhint: 'done' }), ideas = el('div', { class: 'seg ideas', role: 'group', 'aria-label': L('Name ideas', 'Saran nama') }), go = el('button', { class: 'go', id: 'bring', on: () => done() }); nm.value = o.name;
      // with the keyboard open, a tap closes it and the button slides away before the click lands. The finger's own release still belongs to the button, so that counts too
      let gone = false, held = false; const done = () => { if (gone) return; gone = true; settle({ name: nm.value.trim() || 'Koda', sex: o.sex, eyes: o.eyes }); }; go.addEventListener('pointerdown', () => { held = document.activeElement === nm; }); go.addEventListener('pointercancel', () => { held = false; }); go.addEventListener('pointerup', () => { if (held) setTimeout(done, 350); held = false; });
      const draw = () => { ideas.replaceChildren(...['Koda', 'Yuki', 'Nanuk', L('Snow', 'Salju')].map(n => el('button', { 'aria-pressed': String(n === nm.value.trim()), on: () => { o.name = nm.value = n; draw(); } }, n))); go.textContent = L(`Bring ${nm.value.trim() || 'your puppy'} home`, `Bawa ${nm.value.trim() || 'puppy'} pulang`); }; nm.addEventListener('input', () => { o.name = nm.value; draw(); }); nm.addEventListener('keydown', e => { if (e.key === 'Enter') nm.blur(); }); draw();
      return [el('h2', {}, el('label', { for: 'newname' }, L('What is the name?', 'Siapa namanya?'))), nm, ideas, go];
    }
    const out = []; if (old) out.push(el('section', { class: 'want' }, el('h3', {}, L(`${old.name} can move here`, `${old.name} bisa pindah ke sini`)), el('p', {}, L(`${ageLong(old.age)} old, with the same bond and personality. The old home on this device stays as it is.`, `Umur ${ageLong(old.age)}, dengan kedekatan dan watak yang sama. Rumah lamanya di perangkat ini tetap ada.`)), el('button', { class: 'go', id: 'moveold', on: () => settle({ ...old }, true) }, L(`Bring ${old.name} here`, `Ajak ${old.name} ke sini`))), el('h2', {}, L('Or raise a new puppy', 'Atau besarkan puppy baru')));
    else out.push(el('h2', {}, L('Meet your Husky puppy', 'Ini puppy Husky-mu')));
    out.push(el('p', {}, L('Eight weeks old, with a mind of its own. It grows as fast as a real dog, from puppy to old age.', 'Umurnya delapan minggu dan sudah punya kemauan sendiri. Ia tumbuh secepat anjing asli, dari puppy sampai tua.')), seg([['m', L('Boy', 'Jantan')], ['f', L('Girl', 'Betina')]], o.sex, k => { o.sex = k; openSheet('adopt'); }), next(2));
    const ios = /iPhone|iPad|iPod/.test(navigator.userAgent), app = navigator.standalone === true || matchMedia('(display-mode: standalone)').matches; if (window.CLASSIC && ios && !app) out.push(el('p', { class: 'tip' }, L('Tip: tap Share, then Add to Home Screen, and open it from there first. Safari keeps the two apart.', 'Saran: ketuk Bagikan, lalu Tambah ke Layar Utama, dan buka dari sana dulu. Safari menyimpan data keduanya terpisah.'))); return out;
  },
};
function settle(o, moved) { Sound.boot(); clearAlbum(); reset(); S = tidy(newborn({ ...o, ...(moved ? { skill: undefined } : {}) })); homed = true; eyeSet = S.eyes; paintEyes(); openSheet(null); $('hud').hidden = false; buildHud(); stageWas = stageAt(S.age); wantAge(S.age); if (moved) journal('moved', {}, 'good'); act('first', firstMeet, 4); save(); }
const tidy = o => { const n = newborn({}); return { ...n, ...o, needs: { ...n.needs, ...o.needs }, traits: { ...n.traits, ...o.traits }, skill: { ...n.skill, ...(o.skill || (o.age > .5 ? { come: .6, sit: .7, paw: .5, howl: .5 } : {})) }, train: o.train && o.train.n ? o.train : n.train, name: String(o.name).slice(0, 14), age: clamp(+o.age || SIM.startAge, 0, 15), eyes: EYES[o.eyes] ? o.eyes : 'Ice blue', scale: SCALES[o.scale] ? o.scale : 'real', log: Array.isArray(o.log) ? o.log.slice(0, 90) : [] }; };
$('who').onclick = () => openJournal('state'); $('bubble').onclick = () => openJournal('story'); $('gear').onclick = () => openSheet(sheet === 'settings' ? null : 'settings'); $('clock').onclick = () => scalePop($('scalepop').hidden);
renderer.domElement.addEventListener('pointerdown', () => { if (homed) { if (sheet) openSheet(null); scalePop(false); if (subOpen) openSub(null); } });
