/* Uji simulasi baru tanpa grafis: kebutuhan tetap 0..100, umur jalan, ditinggal lama tidak kelaparan. */
const fs = require('fs'), vm = require('vm'), assert = require('assert'); const mem = {};
const box = { Date, Math, JSON, isFinite, localStorage: { getItem: k => mem[k] ?? null, setItem: (k, v) => mem[k] = v, removeItem: k => delete mem[k] }, console, LANG: 'id', notes: [], lerp: (a, b, t) => a + (b - a) * t, clamp: (x, a, b) => Math.min(b, Math.max(a, x)), smoothstep: (x, a, b) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); } };
box.journal = k => box.notes.push(k); vm.createContext(box); vm.runInContext(fs.readFileSync(__dirname + '/../app/src/50-life.js', 'utf8') + `
;globalThis.t = { set: s => S = s, get: () => S, newborn, catchUp, live, save, oldPuppy, SIM };`, box); const t = box.t, ok = s => Object.values(s.needs).every(v => v >= 0 && v <= 100);
for (const h of [1, 9, 72, 24 * 400]) { const s = t.newborn({}); t.set(s); const a = s.age; t.catchUp(h * 36e5); assert(ok(s), h + ' jam'); assert(Math.abs(s.age - a - h / 24 / 365.25) < 1e-6); if (h > 8) assert(s.needs.food >= 14 && s.needs.water >= 12); console.log(h + ' jam pergi:', Object.entries(s.needs).map(([k, v]) => k + ' ' + Math.round(v)).join(', ')); }
{ const s = t.newborn({ age: 14.9 }); t.set(s); t.catchUp(400 * 24 * 36e5); assert.equal(s.age, 15); }
{ const s = t.newborn({ name: 'Uji' }); t.set(s); t.save(); assert.equal(JSON.parse(mem['koda-husky-v1']).name, 'Uji'); }
{ const old = JSON.stringify({ name: 'Luna', sex: 'betina', ageBase: 200, ageAt: Date.now(), pace: 1, dekat: 40, eyeR: 'biru', eyeL: 'cokelat', tr: { vokal: .9 } }); mem['husky-di-rumah-v1'] = old; const o = t.oldPuppy(); assert.equal(o.sex, 'f'); assert.equal(o.eyes, 'Blue and brown'); assert.equal(mem['husky-di-rumah-v1'], old); }
console.log('semua lolos');
