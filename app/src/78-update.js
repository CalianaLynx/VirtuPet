/* =====================================================================
   15b. NEW VERSIONS: the installed app fetches them by itself
   A page from the Home Screen can stay open for days, so it asks for a new version on opening, on every return and once an hour.
   The service worker stores the new files in full first. Then a small notice offers the switch, or it happens on returning
   from a longer break. The dog is saved before every switch, and a save is never touched by an update.
   ===================================================================== */
const VERSION = '__VERSION__', upd = { ready: false, asked: 0, away: 0, going: false };
const swReady = () => window.SWREG ? window.SWREG : Promise.resolve(null);
function switchNow() { if (upd.going) return; upd.going = true; if (homed) save(); location.reload(); }
function paintUpdate() { const n = $('newver'); if (n) n.remove(); if (!upd.ready || !homed) return; document.body.append(el('button', { id: 'newver', role: 'status', on: switchNow }, L('New version ready. ', 'Versi baru siap. '), el('b', {}, L('Tap to update', 'Ketuk untuk memperbarui')))); }
/* 'new', 'same' or 'offline' */
async function askUpdate(force) {
  if (upd.ready) return 'new'; if (!force && Date.now() - upd.asked < 6e4) return 'same'; const reg = await swReady(); if (!reg) return 'offline'; upd.asked = Date.now();
  try { await reg.update(); } catch (e) { upd.asked = 0; return 'offline'; }
  for (let i = 0; i < 60 && !upd.ready && (reg.installing || reg.waiting); i++) await new Promise(r => setTimeout(r, 500)); await new Promise(r => setTimeout(r, 300)); return upd.ready ? 'new' : 'same';
}
if ('serviceWorker' in navigator && window.SWREG) {
  let had = !!navigator.serviceWorker.controller; navigator.serviceWorker.addEventListener('controllerchange', () => { if (!had) { had = true; return; } upd.ready = true; paintUpdate(); }); // the very first install is not an update
  document.addEventListener('visibilitychange', () => { if (document.hidden) { upd.away = Date.now(); return; } if (upd.ready && homed && !sheet && Date.now() - upd.away > 6e4) switchNow(); else askUpdate(); }); // an open sheet may hold a pasted backup code, so leave it alone
  addEventListener('online', () => askUpdate()); setInterval(() => { if (!document.hidden) askUpdate(); }, 36e5); swReady().then(r => { if (r) askUpdate(); });
}
