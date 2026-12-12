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
