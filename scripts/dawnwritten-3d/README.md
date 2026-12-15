# Paket animasi Dawnwritten

Storyboard ini khusus untuk satu versi naskah berdurasi 22 menit. Pengemudi, penumpang, pekerja kantor, guru, dan orang di ruang sidang merupakan karakter rekaan. Gambar tidak dimaksudkan sebagai rekaman peristiwa atau kemiripan tokoh asli.

## Menyiapkan klip

Gunakan Python 3 dengan dependensi di requirements.txt, konteks OpenGL 3.3, dan dependensi npm proyek. Jalankan dari direktori utama repositori. Simpan scenes.json secara privat sebagai array blok berurutan dengan properti chapter dan scenes. Isi scenes berupa daftar string narasi dari setiap blok. Jangan masukkan berkas naskah atau hasil video ke Git.

```sh
python3 scripts/dawnwritten-3d/film.py "$ROOT/pack" "$ROOT/scenes.json" street
python3 scripts/dawnwritten-3d/film.py "$ROOT/pack" "$ROOT/scenes.json" interior
node --import tsx scripts/dawnwritten-3d/attach.ts "$JOB_KEY" "$WORKSPACE" "$BUSINESS" "$ROOT"
```

Kedua proses Python dapat berjalan bersamaan. Gunakan direktori kosong untuk versi visual baru karena render melewati klip yang sudah ada. Setiap klip MP4 tanpa suara menggunakan H.264 1280 × 720 pada 15 fps.

## Memasang di Studio

Perintah terakhir memeriksa draf tanpa menulis. Tambahkan argumen terakhir `--attach` untuk menyimpan klip privat di bucket Firebase proyek dan memasang paket setelah seluruh klip lolos pemeriksaan. Proses menunggu klip yang belum selesai hingga satu jam. Jika draf berubah saat unggahan berjalan, transaksi pemasangan dibatalkan.

Studio menampilkan pilihan 3D setelah paket tersedia. Memasangnya tidak menyetujui produksi. Publikasikan kode aplikasi dan worker yang mendukung mode ini sebelum memilih Produksi animasi 3D. Proses ini tetap menggunakan kuota produksi dan layanan suara. Durasi akhir tiap klip mengikuti narasi pada 25 fps. Narasi, subtitle, pembuka, dan penutup mengikuti pengaturan produksi. Mengedit naskah menghapus keterkaitan paket tersebut dari draf.

## Film Dawnwritten berikutnya

Jangan pakai urutan adegan dalam film.py untuk naskah baru. Siapkan storyboard Python tepercaya per film di direktori privat. Gunakan example.py sebagai acuan struktur, dengan satu entri per narasi persis dalam scenes.json, nama aksi yang jelas, dan fungsi yang menyusun objek 3D sesuai perkembangan cerita. Fungsi menerima waktu ternormalisasi 0–1 dan mengembalikan posisi kamera, titik pandang, serta sudut pandang. Gunakan urutan objek stabil sepanjang adegan. Jangan menjalankan berkas Python dari unggahan pengguna.

Dari direktori utama proyek, dengan direktori keluaran baru:

```sh
python3 scripts/dawnwritten-3d/director.py "$ROOT" "$ROOT/storyboard.py"
node --import tsx scripts/dawnwritten-3d/attach.ts "$JOB_KEY" "$WORKSPACE" "$BUSINESS" "$ROOT"
```

Periksa visual-review.json serta kesesuaian adegan dengan naskah secara manual. Angka dalam similarScenes dimulai dari 1. Jika ada pasangan yang terlalu mirip, ubah aksinya dan buat paket baru. Setelah memeriksa hasil, gunakan perintah attach.ts yang sama dengan --attach. Paket baru diperiksa terhadap naskah, channel, hash setiap klip, dan kemiripan visual sebelum diunggah.

Pemeriksaan lokal membandingkan transformasi objek bergerak sebelum proyeksi kamera dan sebelas sampel visual tiap klip (termasuk urutan terbalik). Objek yang jumlahnya berubah di antara sampel tidak dipakai dalam perbandingan transformasi. Ini tidak dapat menilai arti cerita secara otomatis. Periksa juga kontinuitas karakter, hubungan visual dengan kalimat narator dan kemiripan aksi yang pementasannya berbeda. Pemeriksaan berlaku dalam satu film.

## Uji penyutradaraan lokal untuk film baru

Alur ini opsional dan berjalan terpisah dari worker. Tidak ada unggahan, penggantian film atau panggilan TTS. Siapkan folder privat berisi scenes.json, storyboard.py, direction.json dan voice/0.pcm, voice/1.pcm dan seterusnya. Gunakan rekaman narator yang sudah ditata volumenya, mono PCM16 little endian 24 kHz tanpa musik, satu per adegan. Setiap berkas harus diperiksa terhadap naskah sebelum mencatat SHA-256 dengan `shasum -a 256`.

direction.json berisi satu objek per narasi dalam urutan yang sama. Contoh satu entri:

```json
[
  {
    "action": "receive first order",
    "beat": "Can a shop reach a customer across town?",
    "delivery": "Let the two questions breathe",
    "mood": "uncertain",
    "rain": true,
    "effects": [{"type": "bell", "at": 0.31}],
    "pause": 0.95,
    "voiceHash": "ganti dengan SHA-256 rekaman yang disetujui"
  }
]
```

1. Sebelum merekam, jalankan `python3 scripts/dawnwritten-3d/readthrough.py "$ROOT"`. Tinjau readthrough.md, terutama pertanyaan pembuka, keputusan tokoh, akibat dan jawaban di akhir. Tinjau kalimat berulang dan kalimat panjang. Catatan delivery dipakai saat mendengarkan dan memilih rekaman. Jika intonasi keliru, ganti rekaman adegan itu dan perbarui hash. Sistem tidak mengubah karakter suara atau memaksa panjang ucapan.
2. Buat storyboard sendiri sesuai naskah dan jalankan director.py seperti di atas. Gunakan cinema.py untuk kontrol wajah, posisi tangan dan pencahayaan senja. Contoh fungsi adegan ada di market.py. Untuk menguji tiga adegannya, gunakan `from market import cook, order, delivery` pada storyboard lalu pasangkan ketiganya dengan teks masing-masing dan aksi `prepare martabak`, `receive first order`, `deliver in rain`. Nilai action harus sesuai review.json.
3. Jalankan `node --import tsx scripts/dawnwritten-3d/cut.ts "$ROOT" "$ROOT/cut-01"` dengan tujuan baru. Periksa review-cut.json dan Dawnwritten.mp4. Ulangi dengan nama tujuan lain untuk membandingkan arahan tanpa merender ulang geometri.

Musik yang disintesis lokal mengikuti mood warm, uncertain, hopeful atau quiet. Untuk hening, gunakan quiet tanpa rain dan effects. Efek bell, sizzle dan engine mengikuti posisi relatif at mulai 0 hingga kurang dari 1. Nilai pause adalah jeda minimum di akhir dalam detik (0–3). Waktu rekaman termasuk jeda menentukan panjang adegan. Musik mereda saat narasi masuk.

Render menolak rekaman hening, perubahan hash, pengulangan narasi utuh dan waktu audio atau video yang meleset 80 ms atau lebih. Hasil harus dapat didekode sampai akhir dengan loudness antara -20 dan -12 LUFS serta puncak maksimal -0,5 dBTP. Cek manual tanda reviewPace, sinkronisasi kata, karakter dan makna visual. Cuplikan lokal memakai subtitle bakar tanpa pembuka atau penutup produksi. Jika hanya klip 3D yang dipasang melalui attach.ts, musik dan efek lokal tidak ikut terpasang.

Untuk membandingkan musik dengan rekaman yang sama, tambahkan `"expressive": true` pada entri direction.json yang diinginkan dan gunakan direktori cut baru. Mode ini menguatkan efek, menambahkan harmoni dan menyisakan ruang di sekitar bel pesanan. Tanpa opsi tersebut, campuran lama tetap digunakan.

Untuk karakter fiktif berulang, buat satu Cast per storyboard dan daftarkan desain seperti seller di market.py. Gunakan objek yang sama pada semua adegan. Pendaftaran ulang dengan nama yang sama dan desain berbeda akan gagal. Ganti ekspresi, arah pandang dan gerakan di fungsi adegan. Pemeriksaan ini tidak mendeteksi perubahan yang digambar di luar desain terdaftar.

## Film pendek vertikal tanpa narator

### Produksi otomatis dengan profil Kopi Sore

Di YouTube Studio untuk channel Dawnwritten, pilih **Film pendek 3D**, buat cerita dan tinjau storyboard. Persetujuan produksi menyimpan profil `kopiSore` untuk seluruh film. Setiap adegan enam detik memakai 360 frame pada 1080 × 1920. Alur ini memakai teks, musik dan efek suara. Lokasi, pemeran, properti dan suasana mengikuti storyboard.

Arahan pengambilan gambar ada di `src/lib/server/dawnwritten-profile.ts`. Periksa tatapan sebelum gerakan tangan, kedipan, ekspresi saat bereaksi dan ruang untuk teks. Saat kedua tokoh muncul, pastikan arah pandang sesuai dengan letak lawan main. Untuk adegan menawarkan benda, tokoh utama tetap memegang benda itu.

Rilis worker yang mendukung kedua profil sebelum mengaktifkan persetujuan baru di aplikasi web. Pantau waktu render dan memori worker, terutama saat merakit film. Pekerjaan yang sudah berjalan tanpa profil tetap memakai 24 fps saat dilanjutkan. Pertahankan dukungan kedua profil selama antrean belum selesai.

### Worker Blender untuk Kopi Sore

Mode ini bersifat opsional. Instal Blender dengan Cycles, NumPy dan SciPy di lingkungan Python milik Blender pada setiap worker yang memproses produksi. Uji dengan `blender -b --factory-startup --python-exit-code 1 --python-expr "import bpy, numpy, scipy"`. Versi yang diuji adalah Blender 4.3.2 di Linux tanpa GPU. Pastikan direktori `scripts/dawnwritten-3d/blender` ikut dalam paket server. Siapkan ruang sementara untuk 30 PNG transparan dan satu potongan H.264 per proses.

Setelah worker siap, atur `VELOXA_BLENDER_PATH` ke jalur absolut executable di layanan web dan seluruh worker, misalnya `/usr/bin/blender`. Pengaturan ini hanya berlaku ketika menyetujui storyboard baru. Kosongkan variabel untuk kembali memakai renderer TypeScript pada persetujuan berikutnya. Selesaikan antrean Blender sebelum mencopot executable atau konfigurasi worker.

- Satu adegan enam detik terdiri dari 12 potongan yang masing-masing berisi 30 frame. Setiap potongan menyimpan posisi terakhir di `blenderPart`. Setelah seluruh potongan digabungkan, progres adegan maju satu langkah. Jika render berhenti, periksa waktu per potongan dan kapasitas memori sebelum melanjutkan. Batas proses Blender per potongan adalah 145 detik.
- Worker hanya memuat skrip yang dikemas di server. Input Blender berasal dari pose, pilihan kamera, tempat, benda, suasana dan atribut pemeran. Teks dan latar digabungkan setelah render. Setiap potongan menggunakan waktu absolut dalam adegan supaya pose tetap konsisten saat dilanjutkan.
- Alur otomatis tetap menggunakan musik stereo, efek dan teks. Pada render dialog lokal, `coffee_cycles.py` juga dapat menerima data latihan percakapan enam detik menggunakan `width`, `samples`, `frames` dan `mouth`. Data `mouth` terdiri dari dua larik berisi tiga nilai per frame untuk bukaan mulut, pembulatan dan pelebaran bibir. Gunakan 360 frame per tokoh pada 60 fps dan nilai 0–1. Mode latihan ini memiliki karakter, properti dan urutan kamera tersendiri. Masukkan suara dan latar saat perakitan lokal. Hasil Blender mentah berupa PNG transparan.
- Jalankan `node --import tsx --test src/lib/server/dawnwritten-blender.test.ts` untuk memeriksa pembagian frame dan kontak tangan. Sebelum rilis, lakukan uji render nyata dan tinjau hasil di worker tujuan. Durasi render bergantung pada kapasitas CPU.

### Impor paket dari berkas lokal

Contoh fiksi *The First Order* memakai sepuluh pengambilan gambar, dua karakter tetap, kilas balik, air mata, hujan dan musik stereo. Geometri, pencahayaan, teks akhir dan suara dibuat oleh kode lokal. Studio menggabungkan kedua trek yang telah ditinjau, tanpa mengubah panjang film atau memanggil layanan gambar dan narasi. Jalur ini terpisah dari paket dokumenter horizontal.

Siapkan dependensi Python di requirements.txt, OpenGL 3.3, dependensi npm dan pemeriksa video YouTube milik proyek. Font Georgia Italic.ttf dan Arial Bold.ttf dicari di /System/Library/Fonts/Supplemental atau direktori DW_FONT_DIR. Dari root repositori, gunakan direktori keluaran privat baru di luar Git.

```sh
S=scripts/dawnwritten-3d/shorts
bash "$S/render.sh" "$ROOT"
node --import tsx "$S/prepare.ts" "$ROOT" "$S/first-order.json"
```

Tambahkan --preview pada perintah render untuk membuat review.jpg saja. Untuk produksi, tonton review.mp4 sampai selesai, periksa kecocokan shot dengan waktu di JSON dan dengarkan campurannya. Setelah versi aplikasi dan worker yang mendukung film pendek aktif, admin dapat menambahkan draf privat ke bisnis Dawnwritten yang sudah terhubung.

```sh
node --import tsx "$S/prepare.ts" "$ROOT" "$S/first-order.json" "$WORKSPACE" "$BUSINESS" --attach
```

Buka **YouTube Studio → Produksi tersimpan**, pilih film dan tekan **Produksi film pendek 3D** untuk merakit MP4. Pengiriman ke YouTube memerlukan langkah terpisah. Mengimpor paket identik lagi tidak membuat salinan produksi.

Untuk cerita baru, siapkan adegan 3D, gerakan, musik, teks dan manifest tersendiri. Mengubah JSON saja tidak membuat animasi. Gunakan picture.mp4 tanpa audio (H.264, maksimal 96 MiB) dan rain.wav berisi seluruh musik dan efek stereo (WAV PCM16 standar tanpa metadata, 44,1 atau 48 kHz, maksimal 20 MiB). Keduanya harus berdurasi sama, 1–60 detik bulat. Tanpa profil, gunakan video 720 × 1280 pada 24 fps. Untuk video 1080 × 1920 pada 60 fps, tambahkan `"profile": "kopiSore"` di tingkat teratas manifest. Importir memeriksa ukuran dan laju frame video yang sudah dirender. Manifest berisi judul dan deskripsi Inggris, durasi dalam detik, gainDb dari -12 hingga 0 dan daftar adegan berurutan mulai detik nol. Jangan mengunggah kode Python ataupun menjalankan kode pengguna di server.

### Tinjauan film pendek

Perintah prepare.ts tanpa flag juga membuat review-small.mp4 (360 × 640, audio dari hasil tinjauan), shots.jpg, dan shot-review.json. Simpan bersama sumber privat. Periksa semua potongan sebelum --attach. Studio menyajikan pratinjau ringan saat draf dan master asli setelah produksi. Catatan tiap adegan disimpan tersendiri dan dapat disalin beserta waktu untuk revisi manual. Mengubah catatan tidak merender ulang video.

Pemeriksaan lokal membandingkan lima sampel tiap potongan pada resolusi 72 × 128, termasuk urutan terbalik. Indikasi pengulangan atau minim gerak perlu ditinjau, terutama pada kilas balik. Periksa wajah, makna adegan, serta kesinambungan emosi secara manual. Studio menandai volume di luar -20 hingga -12 LUFS atau puncak di atas -0,5 dBTP.

Untuk melengkapi tinjauan film yang sudah selesai, gunakan --add-review sebagai pengganti --attach dengan paket asli dan laporan hasil pemeriksaan. Hanya gambar kecil dan laporan yang ditambahkan ke film dengan sidik berkas, channel dan pemilik yang cocok. Master, catatan dan status publikasi tetap tersimpan.

### Akting dan musik untuk The First Order

Mode ini hanya berlaku untuk paket film pendek. Gunakan folder baru agar versi lama tetap tersedia. Tanpa `--performance`, perintah render tetap menggunakan akting dan musik lama.

```sh
S=scripts/dawnwritten-3d/shorts
bash "$S/render.sh" "$ROOT" --performance
node --import tsx "$S/prepare.ts" "$ROOT" "$S/first-order.json"
PYTHONPATH="$S/.." python3 -B -m unittest discover -s "$S"
```

Untuk mengecek gambar saja tambahkan `--preview` saat render. Gunakan direktori lain untuk proses penuh. Siapkan judul khusus tinjauan di salinan manifest sebelum menjalankan prepare.ts bila beberapa versi perlu dibedakan di Studio. Gunakan manifest yang sama untuk pemeriksaan dan pemasangan privat.

- `performance.py` mendefinisikan identitas tokoh serta waktu tatapan, kedipan, postur dan emosi. Gunakan satu desain per peran untuk semua kamera, foto, dan kilas balik. `eyes.glsl` membatasi iris sesuai bukaan kelopak.
- `acting.py` menghitung siku dari bahu dan pergelangan. Saat bungkusan bergeser, kedua tangan dan kotak mengikuti kurva waktu yang sama.
- `underscore.py` memakai waktu emosi yang sama untuk mengatur dinamika, melodi cello sintetis, napas, dan denyut. Dengarkan transisi dari kursi kosong ke foto serta saat kenangan berakhir.
- Untuk film baru, buat pemeran, gerakan dan komposisi musik sesuai alur cerita baru. Waktu akting dan nada di contoh ini khusus untuk cerita 59 detik tersebut. Pemeriksaan otomatis belum menilai kewajaran ekspresi atau kontak tangan dengan benda.
