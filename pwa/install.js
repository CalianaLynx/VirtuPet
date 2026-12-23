/* Petunjuk memasang di layar utama dan pendaftaran mode tanpa internet. */
(() => {
  const installed = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  if ('serviceWorker' in navigator) addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
  if (installed && navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
  let prompt = null; addEventListener('beforeinstallprompt', e => { e.preventDefault(); prompt = e; const b = document.getElementById('inst'); if (b) b.hidden = false; });
  window.installHint = el => {
    if (installed) return; const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1), d = document.createElement('div'); d.className = 'hint';
    d.innerHTML = `<b>Pasang dulu di layar utama</b><p>${ios ? 'Ketuk tombol Bagikan di Safari, lalu pilih Tambah ke Layar Utama. Buka dari ikonnya, baru bawa pulang puppy-mu, karena data di Safari tidak ikut pindah.' : 'Buka menu browser, lalu pilih Instal aplikasi atau Tambahkan ke layar utama.'}</p><button id="inst" ${prompt ? '' : 'hidden'}>Pasang sekarang</button>`;
    el.insertBefore(d, el.querySelector('label')); d.querySelector('#inst').onclick = () => { if (prompt) { prompt.prompt(); prompt = null; } };
  };
})();
