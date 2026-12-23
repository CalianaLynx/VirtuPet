/* Menyusun paket siap unggah: node pwa/build.js
   docs/            app sekarang (Husky anime, simulasi kehidupan)
   docs/classic/    versi pertama, tetap bisa dibuka
   dist/husky.html  satu file HTML mandiri, Three.js dari CDN */
const fs = require('fs'), path = require('path'), crypto = require('crypto'), R = path.join(__dirname, '..'), D = path.join(R, 'docs'), K = path.join(D, 'classic');
fs.rmSync(D, { recursive: true, force: true }); fs.mkdirSync(K, { recursive: true }); fs.mkdirSync(path.join(R, 'dist'), { recursive: true });
const rd = f => fs.readFileSync(path.join(R, f), 'utf8'), cp = (a, b) => fs.copyFileSync(path.join(R, a), path.join(D, b)), swap = (h, a, b) => { if (!h.includes(a)) throw Error('tidak ada: ' + a); return h.replace(a, () => b); };

/* ---- app sekarang ---- */
const js = fs.readdirSync(path.join(R, 'app/src')).sort().map(f => rd('app/src/' + f)).join('\n'), single = swap(rd('app/page.html'), '/*JS*/', js); fs.writeFileSync(path.join(R, 'dist/husky.html'), single);
let h = swap(single, 'https://cdn.jsdelivr.net/npm/three@0.159.0/build/three.module.js', './three.module.min.js'); h = swap(h, '"three/addons/":"https://cdn.jsdelivr.net/npm/three@0.159.0/examples/jsm/"', '"three/addons/controls/OrbitControls.js":"./OrbitControls.js"'); h = swap(h, 'Three.js as ES modules from a CDN', 'Three.js as ES modules, served from this folder so the app also works offline');
h = swap(h, '<!-- HEAD -->', `<meta name="description" content="Raise a Siberian Husky from eight weeks to old age.">
<link rel="manifest" href="manifest.webmanifest"><link rel="apple-touch-icon" href="apple-touch-icon.png"><link rel="icon" href="icon-192.png">
<meta name="theme-color" content="#a9dcf5"><meta name="mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-title" content="Husky"><meta name="apple-mobile-web-app-status-bar-style" content="default">
<script>window.CLASSIC='classic/index.html';if('serviceWorker' in navigator)addEventListener('load',()=>navigator.serviceWorker.register('sw.js').catch(()=>{}));if(matchMedia('(display-mode: standalone)').matches&&navigator.storage&&navigator.storage.persist)navigator.storage.persist().catch(()=>{});</script>`);
fs.writeFileSync(path.join(D, 'index.html'), h); cp('node_modules/three/build/three.module.min.js', 'three.module.min.js'); cp('node_modules/three/examples/jsm/controls/OrbitControls.js', 'OrbitControls.js'); ['icon-192.png', 'icon-512.png', 'apple-touch-icon.png'].forEach(f => cp('pwa/' + f, f));

/* ---- versi pertama ---- */
['dog', 'data', 'life', 'sound', 'world', 'actor', 'game'].forEach(f => cp(`classic/${f}.js`, `classic/${f}.js`)); cp('node_modules/three/build/three.min.js', 'classic/three.min.js'); cp('node_modules/@fontsource-variable/familjen-grotesk/files/familjen-grotesk-latin-wght-normal.woff2', 'classic/font.woff2');
let c = rd('classic/index.html').replace(/<link href="https:\/\/fonts[^>]+>/, '<link rel="icon" href="../icon-192.png">').replace(/<meta name="claude:search"[^>]+>\n/, ''); c = swap(c, 'https://cdn.jsdelivr.net/npm/three@0.159.0/build/three.min.js', 'three.min.js'); c = swap(c, 'maximum-scale=1"', 'maximum-scale=1,viewport-fit=cover"'); c = swap(c, '<script src="dog.js">', '<script>window.installHint=()=>{}</script><script src="dog.js">');
c = swap(c, '<style>', '<style>\n@font-face{font-family:"Familjen Grotesk";src:url(font.woff2) format("woff2");font-weight:400 700;font-display:swap}'); c = swap(c, '</style>', `html,body{overscroll-behavior:none;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none}input,textarea{user-select:text;-webkit-user-select:text}
#top{padding-top:calc(14px + env(safe-area-inset-top,0px))}#sheet>div{padding-top:calc(18px + env(safe-area-inset-top,0px))}.sheet>div,#peek{padding-bottom:calc(20px + env(safe-area-inset-bottom,0px))}
</style>`); fs.writeFileSync(path.join(K, 'index.html'), c);

fs.writeFileSync(path.join(D, 'manifest.webmanifest'), JSON.stringify({ name: 'VirtuPet: Husky', short_name: 'Husky', description: 'Membesarkan Siberian Husky dari puppy sampai tua.', lang: 'id', id: './', start_url: './', scope: './', display: 'standalone', orientation: 'portrait', background_color: '#a9dcf5', theme_color: '#a9dcf5', icons: [{ src: 'icon-192.png', sizes: '192x192', type: 'image/png' }, { src: 'icon-512.png', sizes: '512x512', type: 'image/png' }, { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }] }, null, 1)); fs.writeFileSync(path.join(D, '.nojekyll'), '');
const files = fs.readdirSync(D, { recursive: true }).filter(f => fs.statSync(path.join(D, f)).isFile() && path.basename(f)[0] !== '.').sort(), hash = crypto.createHash('sha1'); files.forEach(f => hash.update(fs.readFileSync(path.join(D, f))));
fs.writeFileSync(path.join(D, 'sw.js'), `/* Menyimpan app supaya bisa dimainkan tanpa internet. Nama versi berubah setiap kali isi berubah. */
const V = 'husky-${hash.digest('hex').slice(0, 10)}', F = ${JSON.stringify(['./', ...files.filter(f => f !== 'index.html' && !f.startsWith('classic'))])};
self.addEventListener('install', e => e.waitUntil(caches.open(V).then(c => c.addAll(F.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith('husky-') && x !== V).map(x => caches.delete(x))).then(() => self.clients.claim()).then(async () => { if (k.includes('husky-e962f3dd63')) for (const c of await self.clients.matchAll({ type: 'window' })) if (!c.url.includes('/classic/')) c.navigate(c.url).catch(() => {}); })))); // halaman versi pertama yang sedang terbuka dimuat ulang sekali
self.addEventListener('fetch', e => { const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin) return; const home = e.request.mode === 'navigate' && !u.pathname.includes('/classic/'); // versi pertama disimpan saat dibuka
  e.respondWith(caches.open(V).then(async c => { const hit = await c.match(home ? './' : e.request, { ignoreSearch: true }); if (hit) return hit; const r = await fetch(e.request); if (r.ok && u.pathname.includes('/classic/')) c.put(e.request, r.clone()); return r; })); });
`);
