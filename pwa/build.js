/* Menyusun paket siap unggah: node pwa/build.js -> docs/ */
const fs = require('fs'), path = require('path'), crypto = require('crypto'), R = path.join(__dirname, '..'), D = path.join(R, 'docs'); fs.rmSync(D, { recursive: true, force: true }); fs.mkdirSync(D);
const cp = (a, b) => fs.copyFileSync(path.join(R, a), path.join(D, b)), js = ['dog', 'data', 'life', 'sound', 'world', 'actor', 'game'];
js.forEach(f => cp(`app/${f}.js`, f + '.js')); cp('node_modules/three/build/three.min.js', 'three.min.js'); cp('node_modules/@fontsource-variable/familjen-grotesk/files/familjen-grotesk-latin-wght-normal.woff2', 'font.woff2'); cp('pwa/install.js', 'install.js'); ['icon-192.png', 'icon-512.png', 'apple-touch-icon.png'].forEach(f => cp('pwa/' + f, f));
let h = fs.readFileSync(path.join(R, 'app/index.html'), 'utf8'); const r = (a, b) => { if (!h.includes(a)) throw Error('tidak ada: ' + a); h = h.replace(a, b); };
h = h.replace(/<link href="https:\/\/fonts[^>]+>/, `<link rel="manifest" href="manifest.webmanifest"><link rel="apple-touch-icon" href="apple-touch-icon.png"><link rel="icon" href="icon-192.png">
<meta name="theme-color" content="#1c1c21"><meta name="mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-title" content="Husky"><meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">`).replace(/<meta name="claude:search"[^>]+>\n/, '');
r('maximum-scale=1"', 'maximum-scale=1,viewport-fit=cover"'); r('https://cdn.jsdelivr.net/npm/three@0.159.0/build/three.min.js', 'three.min.js'); r('<script src="dog.js">', '<script src="install.js"></script><script src="dog.js">');
r('<style>', '<style>\n@font-face{font-family:"Familjen Grotesk";src:url(font.woff2) format("woff2");font-weight:400 700;font-display:swap}'); r('</style>', `/* poni layar dan garis bawah iPhone */
html,body{overscroll-behavior:none;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none}input,textarea{user-select:text;-webkit-user-select:text}
#top{padding-top:calc(14px + env(safe-area-inset-top,0px))}#sheet>div{padding-top:calc(18px + env(safe-area-inset-top,0px))}.sheet>div,#peek{padding-bottom:calc(20px + env(safe-area-inset-bottom,0px))}
.hint{background:var(--coal2);border-radius:14px;padding:12px 14px;margin-top:14px}.hint p{font-size:15px;margin-top:3px}.hint button{background:var(--ice);color:#10212b;border-radius:11px;padding:0 16px;font-weight:600;margin-top:10px}
</style>`); fs.writeFileSync(path.join(D, 'index.html'), h);
fs.writeFileSync(path.join(D, 'manifest.webmanifest'), JSON.stringify({ name: 'Husky di rumah', short_name: 'Husky', description: 'Membesarkan Siberian Husky dari puppy sampai dewasa.', lang: 'id', id: './', start_url: './', scope: './', display: 'standalone', orientation: 'portrait', background_color: '#1c1c21', theme_color: '#1c1c21', icons: [{ src: 'icon-192.png', sizes: '192x192', type: 'image/png' }, { src: 'icon-512.png', sizes: '512x512', type: 'image/png' }, { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }] }, null, 1));
fs.writeFileSync(path.join(D, '.nojekyll'), '');
const files = fs.readdirSync(D).filter(f => f[0] !== '.').sort(), hash = crypto.createHash('sha1'); files.forEach(f => hash.update(fs.readFileSync(path.join(D, f))));
fs.writeFileSync(path.join(D, 'sw.js'), `/* Menyimpan semua berkas supaya bisa dimainkan tanpa internet. Nama versi berubah setiap kali isi berubah. */
const V = 'husky-${hash.digest('hex').slice(0, 10)}', F = ${JSON.stringify(['./', ...files.filter(f => f !== 'index.html')])};
self.addEventListener('install', e => e.waitUntil(caches.open(V).then(c => c.addAll(F.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith('husky-') && x !== V).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => { if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return; e.respondWith(caches.open(V).then(async c => (await c.match(e.request.mode === 'navigate' ? './' : e.request, { ignoreSearch: true })) || fetch(e.request))); });
`);
