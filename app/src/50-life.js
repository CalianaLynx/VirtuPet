/* =====================================================================
   11. LIFE: needs, clock, growth, personality, save file. Pure data, no graphics
   ===================================================================== */
const SIM = { // <<< SIMULATION: tune pace here
  fast: 288,               // Fast-Life clock: 1 day = 5 minutes
  fastYearsPerDay: 1 / 6,  // Fast-Life growth: each 5-minute day ages the dog two months, so adulthood takes about an hour
  startAge: 0.1537,         // eight weeks, the usual age to come home
  save: 'koda-husky-v1', oldSave: 'husky-di-rumah-v1',
  greetAfter: 4 * 60e3,    // away longer than this earns a hello: calm under 30 minutes, warmer up to 2 hours, then the full reunion
};
const HOUR = 3600e3, DAY = 24 * HOUR, YEAR = 365.25 * DAY;
let S = null; const store = { get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } }, del(k) { try { localStorage.removeItem(k); } catch (e) { } } };
const rand = (a, b) => a + Math.random() * (b - a), pick = a => a[Math.random() * a.length | 0], chance = p => Math.random() < p, curveAt = (pts, x) => { if (x <= pts[0][0]) return pts[0][1]; for (let i = 1; i < pts.length; i++) if (x <= pts[i][0]) return lerp(pts[i - 1][1], pts[i][1], (x - pts[i - 1][0]) / (pts[i][0] - pts[i - 1][0])); return pts[pts.length - 1][1]; };
const TRAITS = { vocal: .82, energy: .85, stubborn: .74, friendly: .78, prey: .80 }; // breed averages. Breed explains only about 9% of behaviour (Morrill et al. 2022), so every pup varies widely
function newborn(o) {
  const now = Date.now(), bell = () => (Math.random() + Math.random() + Math.random()) / 3 - .5, tr = {}; for (const k in TRAITS) tr[k] = clamp(TRAITS[k] + bell() * .6, .1, 1);
  return { v: 1, name: 'Koda', sex: 'm', eyes: 'Ice blue', born: now - SIM.startAge * YEAR, age: SIM.startAge, bond: 8, traits: tr, scale: 'real', sandAge: 3, simT: now, last: now, seen: now, asleep: false, mute: false, lang: LANG, days: 1, seenDay: dayKey(now),
    needs: { food: 62, water: 74, energy: 86, social: 55, mind: 60, bladder: 70, coat: 85 }, heat: 10, skill: { come: 0, sit: 0, paw: 0, howl: 0 }, train: { day: '', n: {} }, log: [], ...o };
}
const dayKey = t => new Date(t).toDateString(), clockNow = () => S && S.scale === 'fast' ? S.simT : Date.now(), hourNow = () => { const d = new Date(clockNow()); return d.getHours() + d.getMinutes() / 60 + d.getSeconds() / 3600; }, isNight = (h = hourNow()) => h >= bedtime() || h < 5.8;
/* people here are mostly free between six and midnight, so the dog keeps its owner's hours: play after dark, then an hour and a half of calm, then real sleep */
const bedtime = () => S && shownAge() < .5 ? 22 : 23, windDown = (h = hourNow()) => h >= bedtime() - 1.5 && h < bedtime(), evening = (h = hourNow()) => smoothstep(h, 18.2, 19) * (1 - smoothstep(h, bedtime() - 1.8, bedtime() - 1.5));
const shownAge = () => S.scale === 'sandbox' ? S.sandAge : S.age, months = () => shownAge() * 12;
const teen = () => { const m = months(); return smoothstep(m, 5, 8) * (1 - smoothstep(m, 9, 13)); };       // adolescence: 8-month-olds ignore their owner more often (Asher et al. 2020)
const blowing = () => { const d = new Date(clockNow()), k = d.getMonth() * 30.4 + d.getDate(); return months() > 9 && ((k > 74 && k < 112) || (k > 258 && k < 296)); }; // the double coat "blows" in spring and autumn
/* one step of biology. h: simulated hours. Fast-Life halves the hunger clock, so a five-minute day is not all meals */
function live(h, away, hour = hourNow()) {
  const n = S.needs, m = months(), slp = S.asleep, fast = S.scale === 'fast', easy = fast && !away ? .5 : 1, dn = (k, v) => n[k] = clamp(n[k] - v * h * easy, 0, 100), meals = m < 6 ? 3 : 2, hold = Math.min(8, m + 1.5), awake = curveAt([[2, 1.6], [4, 3.5], [8, 4.5], [14, 7], [96, 7], [150, 4]], m), old = smoothstep(m, 100, 150);
  dn('food', 100 / (24 / meals * 1.45) * (slp ? .7 : 1)); dn('water', (6 + S.heat * .08) * (slp ? .6 : 1)); dn('bladder', 100 / hold / 1.6 * (slp ? .45 : 1));
  n.energy = clamp(n.energy + h * (slp ? (fast ? 12 : 30) : -100 / Math.max(fast ? 9 : 0, awake * 1.6) * (away ? 1 : 1 - .45 * evening(hour))), 0, 100); // a second wind after dark
  dn('mind', (slp ? .4 : 1) * lerp(5.2, 3, old) * (.6 + S.traits.energy * .5)); dn('social', (away ? 5 : 2.2) * (slp ? .4 : 1)); dn('coat', blowing() ? 2.2 : .8); if (away) S.heat = warmth(hour) * .8;
}
/* catch up on the hours the page was closed. Closed time always runs at real pace, and a neighbour never lets the dog starve */
function catchUp(ms) {
  let h = ms / HOUR; if (h <= 0) return; const notes = [], total = h; let t = Date.now() - ms, helped = false; const step = Math.max(.25, h / 600);
  if (S.scale !== 'sandbox') S.age = Math.min(15, S.age + ms / YEAR);
  while (h > 0) { const d = Math.min(step, h), hr = new Date(t).getHours(), night = hr >= 22 || hr < 6; S.asleep = night || (S.asleep ? S.needs.energy < 90 : S.needs.energy < 18); live(d, true, hr); const n = S.needs; if (n.bladder < 12) n.bladder = 96; if (n.food < 14 || n.water < 12) { if (total > 8) helped = true; n.food = Math.max(n.food, total > 8 ? 58 : 14); n.water = Math.max(n.water, total > 8 ? 64 : 12); } if (n.mind < 18) { n.mind = 34; if (notes.length < 3 && chance(.4)) notes.push([t, chance(.7) ? pick(['aNap', 'aNap2']) : pick(['aDig', 'aHowl', 'aStick', 'aHole'])]); } t += d * HOUR; h -= d; }
  if (helped) notes.push([t - total * .3 * HOUR, 'aNeighbour']); S.asleep = false; S.needs.energy = Math.max(S.needs.energy, 45); for (const [at, k] of notes.sort((a, b) => a[0] - b[0])) journal(k, {}, 'away', at);
}
/* learning a word: rewarded success builds it, and the first tries of a day count most (spaced training beats cramming). What is learned stays */
function learn(k, reward = 1) { const d = dayKey(clockNow()); if (S.train.day !== d) S.train = { day: d, n: {} }; const n = S.train.n[k] = (S.train.n[k] || 0) + 1; S.skill[k] = clamp((S.skill[k] || 0) + .14 * reward * (1 - (S.skill[k] || 0)) / (1 + (n - 1) * .55), 0, 1); }
function save() { if (!S) return; S.last = Date.now(); store.set(SIM.save, S); }
function gainBond(x) { S.bond = clamp(S.bond + x * (1 - S.bond / 125), 0, 100); }
const fill = (k, v) => { S.needs[k] = clamp(S.needs[k] + v, 0, 100); };
/* adopt the puppy from the first VirtuPet version, read-only: its own save is never touched */
function oldPuppy() { const o = store.get(SIM.oldSave); if (!o || !o.name || !o.ageBase) return null; const days = o.ageBase + (Date.now() - o.ageAt) / DAY * (o.pace || 1), t = o.tr || {}; return { name: String(o.name).slice(0, 14), sex: o.sex === 'betina' ? 'f' : 'm', age: clamp(days / 365.25, SIM.startAge, 15), bond: clamp(+o.dekat || 8, 0, 100), eyes: o.eyeR !== o.eyeL ? 'Blue and brown' : /cok|brown/i.test(String(o.eyeR)) ? 'Brown' : 'Ice blue', traits: { vocal: t.vokal ?? .8, energy: t.energi ?? .8, stubborn: t.keras ?? .7, friendly: t.ramah ?? .8, prey: t.buru ?? .8 } }; }

/* the tropical day, pure numbers. What it looks like is in 55-weather */
const RAINY = [.70, .68, .60, .48, .32, .22, .16, .14, .20, .38, .58, .68]; // <<< WEATHER: chance of rain on a day, January to December (wet season about November to March)
const seeded = (a, b) => { const x = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return x - Math.floor(x); };
/* at most one shower a day, mostly in the afternoon. The same day always gives the same weather, also after a reload */
function shower(day, month) { if (seeded(day, 1) > RAINY[month]) return null; const w = seeded(day, 2), x = seeded(day, 3); return { at: w < .72 ? 13 + 4 * x : w < .90 ? 18.2 + 2.6 * x : 4 + 3 * x, len: .7 + 1.7 * seeded(day, 4), storm: seeded(day, 5) < .45 }; }
function skyAt(t) {
  const d = new Date(t), h = d.getHours() + d.getMinutes() / 60 + d.getSeconds() / 3600, day = Math.floor((t - d.getTimezoneOffset() * 60e3) / DAY), out = { rain: 0, cloud: 0, storm: false };
  for (const back of [0, 1]) { const s = shower(day - back, d.getMonth()); if (!s) continue; const x = h + back * 24 - s.at; out.cloud = Math.max(out.cloud, smoothstep(x, -.8, 0) * (1 - smoothstep(x, s.len, s.len + .8))); const r = smoothstep(x, 0, .15) * (1 - smoothstep(x, s.len - .25, s.len)); if (r > out.rain) { out.rain = r; out.storm = s.storm; } } return out;
}
/* how hot the dog feels standing still, 8..50. Dawn is coolest, two in the afternoon hottest, rain brings relief */
const warmth = (h, cloud = 0) => Math.max(8, curveAt([[0, 13], [5.5, 9], [8, 20], [10.5, 38], [12.5, 48], [14.5, 50], [16.5, 36], [18.5, 24], [21, 17], [24, 13]], h) - 22 * cloud);
