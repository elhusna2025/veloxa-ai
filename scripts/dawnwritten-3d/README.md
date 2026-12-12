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
