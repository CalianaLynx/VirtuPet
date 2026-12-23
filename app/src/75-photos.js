/* =====================================================================
   14b. PHOTOS: small snapshots for the journal. They live beside the save
        file under their own key, so the save written every few seconds stays small
   ===================================================================== */
const PHOTO = { // <<< PHOTOS: which moments are worth a picture, and seconds to wait after the line is written
  key: 'koda-husky-photos', max: 24, w: 720, h: 390, rest: 60, // rest: seconds between two ordinary photos
  delay: { home: .3, moved: .8, hello: 1.2, hellolong: 1.2, ate: 0, fetch: .6, stick: .7, leaf: .7, snow: 2.5, curl: 2, sleep: 3, howl: .6, tail: .8, zoom: 1.2, bow: .4, dig: .6, lens: 1.4, tugwin: .4, rainplay: .1, shelter: 2, calm: 2, evening: .3, stage1: 1, stage2: 1, stage3: 1, bday: 1 },
};
const KEEP = /^(home|moved|stage\d|bday|learned)$/; // milestones: never pushed out by everyday lines
let album = store.get(PHOTO.key) || {}, shot = null, held = null, lastShot = -999; const shotC = document.createElement('canvas');
/* called for every journal line. One photo per kind of moment a day, never of a previewed age */
function askPhoto(e) {
  if (held && held.k === e.k) { keepPhoto(e, held.data); held = null; return; } const t = PHOTO.delay[e.k]; if (!t || !roomFor(e.k, e)) return; shot = { e, k: e.k, t };
}
const roomFor = (k, e) => S.scale !== 'sandbox' && (KEEP.test(k) || (T0 - lastShot > PHOTO.rest && !(shot && KEEP.test(shot.k)) && !S.log.some(x => x !== e && x.p && x.k === k && dayKey(x.t) === dayKey(clockNow()))));
/* for moments that are over by the time the line is written, such as a meal */
function photoSoon(k, t) { if (roomFor(k)) { held = null; shot = { k, t }; } }
function photoTick(dt) { if (!shot || (shot.t -= dt) > 0) return; if (sheet || document.hidden) { if (KEEP.test(shot.k)) shot.t = 1; else shot = null; return; } const s = shot; shot = null; lastShot = T0; const data = takePhoto(s.k); if (!data) return; if (s.e) keepPhoto(s.e, data); else held = { k: s.k, data }; }
/* the whole dog in a wide frame, seen from where the player is standing */
function takePhoto(k) {
  try {
    const cv = renderer.domElement, ratio = PHOTO.w / PHOTO.h, c = cam.clone(), near = k === 'lens'; c.clearViewOffset(); const at = near ? joint.head.getWorldPosition(V()) : V(body.x + view.ox, P.size * .60, body.z + view.oz), dir = V().copy(cam.position).sub(at).normalize(); dir.y = clamp(dir.y, .12, .45);
    const need = near ? .95 * P.size : 2.95 * P.size + .15, wide = Math.min(cam.aspect, ratio); const far = need / (2 * Math.tan(cam.fov * Math.PI / 360) * wide); c.position.copy(at).addScaledVector(dir.normalize(), far); c.near = nearFor(far); c.updateProjectionMatrix(); c.position.y = Math.max(.12, c.position.y); c.lookAt(at); c.updateMatrixWorld(true); renderer.render(scene, c);
    const W = cv.width, H = cv.height, w = Math.min(W, H * ratio), h = w / ratio; shotC.width = PHOTO.w; shotC.height = PHOTO.h; const g = shotC.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(cv, (W - w) / 2, (H - h) / 2, w, h, 0, 0, PHOTO.w, PHOTO.h); return shotC.toDataURL('image/jpeg', .74);
  } catch (e) { return null; }
}
function keepPhoto(e, data) { const id = 'p' + Date.now().toString(36) + (Math.random() * 1296 | 0).toString(36); e.p = id; album[id] = data; tidyAlbum(PHOTO.max); let n = PHOTO.max; while (!store.set(PHOTO.key, album) && n > 0) tidyAlbum(n = Object.keys(album).length - 1); save(); }
/* milestones first, starting with the day the dog came home, then the newest everyday photos */
function tidyAlbum(max) { const all = S.log.filter(e => e.p && album[e.p]), best = [...all.filter(e => KEEP.test(e.k)).reverse(), ...all.filter(e => !KEEP.test(e.k))].slice(0, Math.max(0, max)), next = {}; for (const e of best) next[e.p] = album[e.p]; album = next; }
function clearAlbum() { album = {}; shot = held = null; store.del(PHOTO.key); }
