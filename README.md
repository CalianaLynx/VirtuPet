# VirtuPet

Virtual pet yang realistis. Ras pertama: Siberian Husky, dari puppy 8 minggu sampai umur 15 tahun. Husky 3D bergaya anime ini hidup sendiri: punya kebutuhan, watak, rutinitas siang dan malam, serta kemauan sendiri.

Mainkan: https://calianalynx.github.io/VirtuPet/

- `app/page.html` halaman dan gaya tampilan; `app/src/` kode, digabung berurutan menurut nomor berkas:
  `10-model` bentuk dan warna Husky, `20-motion` pose dan langkah, `30-world` padang rumput dan benda, `40-sound` suara Web Audio, `41-clips` dan `42-voice` rekaman Husky (Pixabay Content License, hanya untuk app ini), `50-life` kebutuhan, umur, simpanan, `55-weather` cuaca, `60-brain` perilaku dan jurnal, `70-touch` elus dan sikat, `75-photos` foto jurnal, `76-card` kartu untuk dibagikan, `80-ui` tampilan, `90-main` kamera dan putaran utama.
- `docs/` hasil jadi yang ditayangkan GitHub Pages. Jangan diedit langsung.
- `dist/husky.html` satu file HTML mandiri (Three.js dari CDN).
- `classic/` versi pertama. Masih bisa dibuka di `/classic/`, dan datanya tidak disentuh.
- `pwa/` ikon dan penyusun paket.

Setelah mengubah kode: `npm install`, `npm run build`, `npm test`, lalu commit.

Hal yang sering diubah ditandai `<<<` di kode: `CONFIG` di `10-model.js`, `SIM` di `50-life.js` (kecepatan waktu dan tumbuh), dan bobot perilaku `weights_` di `60-brain.js`.

Data pemain tersimpan di perangkatnya sendiri. Kode cadangan ada di Pengaturan (foto jurnal tidak ikut).
