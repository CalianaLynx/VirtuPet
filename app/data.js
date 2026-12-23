/* Data ras. Tambah ras baru dengan menambah satu entri di BREEDS dengan bentuk yang sama. */
const lb = x => x * .4536;
const BREEDS = {
  husky: {
    name: 'Siberian Husky',
    // berat kg [bulan, kg]; tengah rentang tabel Pawlicy, bulan ke-3, 6, dan 12 disilang dengan Bel Patt
    weight: {
      jantan: [[2, lb(12.5)], [3, 9.2], [4, lb(29.5)], [5, 15.2], [6, 17], [7, lb(40)], [8, lb(45)], [10, lb(50)], [12, 23.5], [15, 24.5], [24, 24.8]],
      betina: [[2, lb(7.5)], [3, 7.6], [4, lb(22.5)], [5, 11.8], [6, 13.9], [7, 14.5], [8, 15.4], [10, 17], [12, 18.9], [15, 19.4], [24, 19.6]]
    },
    height: [[2, .235], [3, .315], [4, .385], [6, .475], [9, .545], [12, .57], [15, .58]], // meter, jantan; betina x .945
    adultMonths: 15, growthEnd: 16,
    traits: { vokal: .82, energi: .85, keras: .74, ramah: .78, berani: .6, buru: .8, kabur: .85 },
    stages: [
      { to: 3.2, id: 'puppy', name: 'Puppy, masa sosialisasi', note: 'Otaknya sedang menentukan apa yang aman di dunia. Jendela ini menutup sekitar umur 12 sampai 14 minggu dan tidak terbuka lagi.' },
      { to: 6, id: 'gigi', name: 'Puppy, masa tumbuh gigi', note: 'Gigi susu berganti. Semua yang bisa digigit akan digigit. Kaki dan telinganya tumbuh lebih cepat daripada badannya.' },
      { to: 12, id: 'remaja', name: 'Remaja', note: 'Perintah yang kemarin lancar mendadak diabaikan. Dalam studi, anjing 8 bulan lebih sering mengabaikan pemiliknya daripada saat berumur 5 bulan, lalu membaik lagi di umur 12 bulan.' },
      { to: 16, id: 'muda', name: 'Dewasa muda', note: 'Tinggi badan sudah penuh, dada masih mengisi. Mulai siap untuk lari lebih jauh.' },
      { to: 96, id: 'dewasa', name: 'Dewasa', note: 'Atlet yang utuh. Butuh sekitar dua jam gerak setiap hari, seumur hidupnya.' },
      { to: 999, id: 'senior', name: 'Senior', note: 'Lebih banyak tidur, lebih pelan, dan lebih lekat denganmu.' }
    ],
    walk: m => Math.round(HuskyDog.curve([[2, 10], [4, 20], [6, 30], [9, 55], [12, 85], [15, 120], [96, 120], [130, 60]], m)),
    meals: m => m < 6 ? 3 : 2,
    hold: m => Math.min(8, m + 1),         // jam menahan pipis
    sleep: m => HuskyDog.curve([[2, 19], [4, 17], [8, 14], [14, 12.5]], m),
    kcal: (kg, m) => 70 * Math.pow(kg, .75) * HuskyDog.curve([[2, 3], [4, 2.7], [6, 2.2], [10, 1.9], [15, 1.7]], m)
  }
};
const KCAL_PER_G = 3.8;

const SKILLS = [
  { id: 'nama', name: 'Kenal nama', week: 8, ease: 1.5, how: 'Sebut sekali. Begitu ia menoleh, langsung tandai.' },
  { id: 'duduk', name: 'Duduk', week: 8, ease: 1.25, how: 'Sebut sekali, tunggu pantatnya menyentuh lantai, lalu tandai.' },
  { id: 'lepas', name: 'Tinggalkan', week: 9, ease: .8, how: 'Ada sandal di depannya. Hadiahi saat ia berpaling.' },
  { id: 'tiarap', name: 'Tiarap', week: 10, ease: .9, how: 'Tunggu sikunya menyentuh lantai.' },
  { id: 'tunggu', name: 'Tunggu', week: 10, ease: .55, how: 'Tandai selagi ia masih diam. Terlambat berarti kamu menghadiahi saat ia bangun.' },
  { id: 'tos', name: 'Tos', week: 16, ease: 1.1, how: 'Tandai saat kakinya terangkat.' },
  { id: 'panggil', name: 'Datang saat dipanggil', week: 12, ease: .32, how: 'Perintah tersulit untuk Husky. Banyak pemilik tidak pernah melepas tali di tempat terbuka.' }
];
const PASSIVE = [
  { id: 'toilet', name: 'Pipis di luar', how: 'Naik setiap kali ia buang air di luar lalu dipuji saat itu juga.' },
  { id: 'gigit', name: 'Menahan gigitan', how: 'Naik setiap kali kamu berhenti bermain saat digigit.' },
  { id: 'tali', name: 'Tali kendur', how: 'Naik saat jalan, ketika kamu berhenti setiap ia menarik.' }
];

const EXPOSE = [
  ['hujan', 'Suara hujan deras'], ['motor', 'Motor lewat'], ['payung', 'Payung dibuka'], ['topi', 'Orang bertopi'],
  ['anak', 'Anak kecil'], ['vakum', 'Penyedot debu'], ['anjing', 'Anjing dewasa yang sudah divaksin'], ['kucing', 'Kucing, dari jauh'],
  ['dokter', 'Dipegang kaki dan telinganya'], ['sepeda', 'Sepeda'], ['azan', 'Pengeras suara'], ['kembang', 'Rekaman kembang api, pelan']
];

const VACC = [
  { id: 'v1', name: 'Vaksin inti dosis 1', week: 8, pre: true },
  { id: 'v2', name: 'Vaksin inti dosis 2', week: 11 },
  { id: 'v3', name: 'Vaksin inti dosis akhir', week: 16, note: 'Dosis akhir harus di umur 16 minggu atau lebih.' },
  { id: 'rab', name: 'Rabies', week: 16, note: 'Waktu persisnya mengikuti aturan daerah.' },
  { id: 'v4', name: 'Vaksin ulang', week: 26, note: 'WSAVA menyarankan di umur 26 minggu, tanpa menunggu setahun.' }
];

const SCIENCE = [
  ['Remaja yang mendadak tuli', 'Di umur 8 bulan, peluang mengabaikan "duduk" dari pemiliknya sekitar dua kali lipat dibanding umur 5 bulan, sedangkan kepada orang asing justru membaik. Fase ini lewat. Studinya memakai retriever dan persilangannya, jadi untuk Husky ini perkiraan.', 'Asher dkk., Biology Letters 2020', 'https://pmc.ncbi.nlm.nih.gov/articles/PMC7280042'],
  ['Setiap anjing adalah individu', 'Ras hanya menjelaskan sekitar 9% variasi perilaku. Karena itu setiap Husky di sini lahir dengan watak yang sedikit berbeda. Garis keturunan Husky memang terkait dengan kecenderungan melolong.', 'Morrill dkk., Science 2022', 'https://pmc.ncbi.nlm.nih.gov/articles/PMC9675396'],
  ['Mata biru dan mata belang', 'Duplikasi 98,6 kb di dekat gen ALX4 terkait kuat dengan mata biru dan mata beda warna, terutama pada Husky.', 'Deane-Coe dkk., PLOS Genetics 2018', 'https://pmc.ncbi.nlm.nih.gov/articles/PMC6171790'],
  ['Jendela sosialisasi', 'Masa peka berlangsung kira-kira dari umur 3 sampai 12 minggu, paling lambat 14 minggu. Pengenalan harus pelan dan menyenangkan.', 'Tinjauan sosialisasi puppy, 2018', 'https://pmc.ncbi.nlm.nih.gov/articles/PMC6067676'],
  ['Hadiah, bukan hukuman', 'Anjing di sekolah berbasis hukuman lebih sering tegang dan kortisolnya naik lebih tinggi. Memarahi di app ini menurunkan kepercayaan dan tidak mengajarkan apa pun.', 'Vieira de Castro dkk., PLOS ONE 2020', 'https://pmc.ncbi.nlm.nih.gov/articles/PMC7743949'],
  ['Latihan perlu jeda', 'Beagle yang dilatih seminggu sekali butuh lebih sedikit sesi daripada yang dilatih lima kali seminggu. Di sini, sesi yang berdempetan memberi hasil makin kecil.', 'Meyer dan Ladewig, dirangkum AKC', 'https://www.akc.org/akc-detection-dog-task-force/akc-pilot-detection-puppy-rearing-program/blogs/training-science/training-frequency-impacts-learning/'],
  ['Husky di negara panas', 'Survei 624 pemilik Husky di Brasil: kebanyakan menganggap Husky kurang cocok dengan panas dan memilih jalan pagi, sore, atau malam.', 'Studi toleransi panas Husky, Animals 2023', 'https://doaj.org/article/46336552bf60491e8c0e3de9b7b2fa8e'],
  ['Jadwal vaksin', 'Dosis inti diberikan tiap 2 sampai 4 minggu hingga umur 16 minggu atau lebih, lalu diulang di umur 26 minggu.', 'Pedoman WSAVA 2024', 'https://wsava.org/wp-content/uploads/2024/05/2024-Guidelines-for-the-Vaccination-of-Dogs-and-Cats.pdf'],
  ['Kapan steril', 'Untuk Husky, jantan tidak sebelum 6 bulan dan betina tidak sebelum 12 bulan. Alasannya risiko cedera lutut.', 'Hart dkk., 2024', 'https://pmc.ncbi.nlm.nih.gov/articles/PMC11046931/'],
  ['Gerak, gali, kabur', 'Husky dewasa butuh minimal 2 jam gerak per hari, menggali di bawah pagar, tidak tahan sendirian, dan rontok berat dua kali setahun.', 'PDSA', 'https://www.pdsa.org.uk/pet-help-and-advice/looking-after-your-pet/puppies-dogs/large-dogs/siberian-husky'],
  ['Bosan main lempar bola', 'Husky tidak betah lama dengan permainan ambil bola. Kejar-kejaran lebih cocok. Lari jauh menunggu umur sekitar setahun.', 'American Kennel Club', 'https://www.akc.org/expert-advice/training/how-to-train-a-siberian-husky/'],
  ['Puppy tidur 18 sampai 20 jam', 'Tidur menopang pertumbuhan, otak, dan kekebalan. Puppy yang kurang tidur jadi lebih liar, bukan lebih lelah.', 'American Kennel Club', 'https://www.akc.org/expert-advice/health/puppy-health/how-much-do-puppies-sleep/'],
  ['Berat badan', 'Kurva memakai nilai tengah tabel jantan dan betina. Pertumbuhan umumnya selesai di sekitar umur 16 bulan.', 'Pawlicy dan Bel Patt', 'https://www.pawlicy.com/blog/siberian-husky-growth-and-weight-chart/']
];
