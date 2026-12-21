# Studio produksi video YouTube

Studio utama membuat video dari topik, profil bisnis tersimpan, dan DNA Visual. Unggah video komputer merupakan fondasi terpisah; bukan alur utama produksi.

## Alur

1. Pilih Shorts bercerita (9:16, 75–90 detik per Part bila paket mendukung) atau video panjang (16:9), durasi 15/30/60 atau khusus 1–120 menit. Pilih suara narator dan hingga lima pemeran fiksi dengan nama, ciri tetap, suara, serta gaya bicara.
2. Simpan satu operasi produksi. AI menyusun alur, kemudian menulis setiap blok. Untuk video panjang satu blok mewakili satu menit dengan 105–125 kata. Untuk Shorts cerita satu blok mewakili satu Part.
3. Tinjau dan edit naskah tersimpan. Persetujuan naskah mengizinkan produksi media. Bila ada pemeran, buat satu portrait kanonis per pemeran, lalu minta tinjauan sebelum seluruh gambar adegan dibuat.
4. Foto tiap adegan menerima portrait pemeran yang tampak di adegan itu; dialog memakai ID pemeran dan suara yang sama. Narator dipisahkan. Saat ini suara menggunakan preset Realtime dan arahan pembawaan, belum cloning rekaman pribadi. Konsistensi wajah tetap memerlukan pemeriksaan hasil akhir.
5. Ukur teks dengan Inter bundel, periksa kontras pada ruang alami, lalu simpan foto dan overlay tetap. Buat dialog, ukur durasi per adegan, dan render zoom/pan serta crossfade 0,32 detik. Adegan gagal memakai pemulihan dengan jeda, tanpa menggandakan operasi atau mengulang seluruh produksi.
6. Encode per adegan ke MPEG-TS dengan timestamp berkelanjutan, lalu stream/remux seluruh segmen menjadi MP4 privat. Browser memutar via range request memakai cookie HttpOnly berumur 30 menit, yang hanya dapat dibuat melalui sesi Firebase pemilik. Tidak ada token akses Google di URL video.
7. Setelah video ditinjau, konfirmasi metadata, channel, deklarasi anak/media sintetis dan privasi. Server menautkan sumber MP4 produksi yang sudah selesai ke antrean resumable upload; browser tidak perlu mengunduh dan mengunggah ulang video. Satu produksi memakai satu ID pengiriman untuk mencegah publikasi ganda pada respons yang hilang.

## Operasi dan batas

- Koleksi `private_youtube_productions` memuat metadata kecil dan lease; naskah dan timing berada pada subkoleksi. Media privat memakai prefix `private-youtube-productions/`. Acuan pemeran dan frame yang sudah tersimpan dipakai kembali sesudah lease terputus.
- Persetujuan berhenti pada `script_review` dan `character_review`. Worker tidak membuat gambar/suara sebelum persetujuan terkait. `attention` mempertahankan hasil dan menyediakan lanjutkan operasi yang sama; kegagalan layanan tidak dijanjikan mustahil terjadi.
- Proses memakai satu lease per langkah dan memeriksa pemilik serta bisnis saat melanjutkan. Reservasi kuota draf dilakukan sekali melalui `youtube_production_quotas`, termasuk ketika melanjutkan pada hari berbeda.
- Scheduler per menit menjalankan satu langkah produksi, terisolasi dari lajur Otonom sosial dan unggah YouTube. Studio mempercepat langkah operasi yang sama saat terbuka.
- Model naskah, gambar dan suara mengikuti pengaturan server dan dibekukan pada operasi. Tidak menggunakan skill tim software engineering atau panggilan review tim untuk memproduksi video.
- Publish masih bergantung pada persetujuan izin unggah Google dan aktivasi retensi staging sebagaimana `youtube-connection.md`. File produksi privat dipertahankan untuk tinjauan; aturan lifecycle prefix staging unggah tidak menghapusnya.
- Uji lokal mencakup mesin status, idempotensi, isolasi bisnis/pemilik, persetujuan pemeran, preset suara per dialog, pengukuran teks, seek range, serta render H264/AAC nyata. Uji penyedia AI berbayar dan hasil multi-karakter live tetap harus dicatat terpisah; unit test bukan bukti kualitas wajah atau video 60 menit live.

## Dokumenter 3D otomatis Dawnwritten

Untuk video panjang Dawnwritten dengan bahasa Inggris dan narator tunggal, buka bagian naskah untuk meninjau rencana visual. Versi 2 memilih lokasi, aktivitas, pemeran pendukung fiktif, detail objek dan kamera berdasarkan narasi dan konteks di sekitarnya. Pemilihan mempertimbangkan seluruh riwayat film, termasuk batas bagian. Kombinasi lokasi dan aktivitas yang sama harus diselingi setidaknya tujuh bidikan lain. Lokasi dan pemeran merupakan ilustrasi. Nama tokoh tidak menentukan model wajah. Jumlah bidikan dengan pemeran di tahap tinjauan masih berupa perkiraan. Arahan foto hanya berlaku untuk alternatif gambar AI. Paket animasi khusus yang sudah terpasang tetap diutamakan.

Tindakan `approve_documentary` memeriksa revisi, channel aktif, status, dan kelengkapan naskah. Proses produksi mengikuti kuota yang berlaku. Setelah narasi siap, sistem menghitung ulang bidikan dari durasi suara per paragraf dan memperkirakan waktu kata dari posisinya dalam paragraf. Satu bagian 60 detik menghasilkan delapan bidikan dengan jarak sekitar 7,5 detik. Kamera dapat melintasi batas paragraf tanpa memecah rekaman suara.

Pekerja merender objek 3D di CPU pada 1280 × 720 dan 25 fps. Setiap klip tanpa suara di galeri mengikuti satu paragraf. Untuk persetujuan dokumenter baru, pekerja menyimpan rencana dari waktu rekaman di `documentary-v2/direction.json` dalam folder privat produksi. Setiap proses membaca rencana tersebut dan merender hingga 175 frame per langkah, lalu menyambung potongan tanpa pengodean ulang. Pekerjaan versi pertama tetap memakai penyimpanan asli dan ukuran 500 frame. Progres bidikan dihitung dari klip lengkap yang tersimpan. Pengulangan proses tetap memakai jalur 3D. Suara AI, komputasi dan penyimpanan tetap memakai sumber daya.


### Sisipan cerita dan efek suara

Persetujuan dokumenter 3D baru mengaktifkan `cinematicDetails`. Studio dan pekerja menggunakan aturan yang sama untuk memilih potret dekat dan menyisipkan objek berdasarkan frasa bahasa Inggris dalam tiap bidikan. Contohnya meliputi denah tanah, maket, waktu, penawaran dan perbandingan harga. Penekanan angka memakai satuan dan keterangan dari naskah. Jika aturan tidak cocok, adegan tetap mengikuti arahan semula. Pemilihan ini tidak memverifikasi fakta atau mengubah narasi.

Pemeriksaan kemiripan mengabaikan tulisan pada sisipan. Saat penggabungan, pekerja memakai kembali rencana tersimpan untuk menempatkan efek pendek seperti ketukan palu dan tuangan pada posisi sampel audio yang sesuai. Efek dihasilkan secara lokal dan tidak mengubah durasi. Pratinjau klip tetap tanpa suara. Produksi lama tanpa penanda ini tetap memakai komposisi dan audio semula.

### Pemeriksaan visual otomatis

Persetujuan dokumenter baru mengaktifkan `shotReview`. Setelah audio siap, pekerja mengambil satu contoh tampilan dari tengah setiap bidikan tanpa teks dan membandingkan kecerahan 24 × 14 area dengan hingga 48 bidikan sebelumnya. Pemeriksaan lebih ketat untuk bidikan berdekatan. Satu langkah memeriksa paling banyak 16 bidikan. Jika gambar terlalu mirip, pekerja mencoba hingga dua variasi dan memilih komposisi yang paling berbeda sambil mempertahankan aktivitas, pemeran dan waktu. Perubahan kamera dan progres disimpan bersama agar bisa dilanjutkan setelah gangguan. Ringkasan kecerahan sementara dibuang setelah pemeriksaan selesai. Produksi yang sudah berjalan tanpa `shotReview` tetap memakai rencananya.

Studio menandai nomor bidikan yang masih mirip. Metode ini menguji komposisi di tengah bidikan dan dapat melewatkan gerak berulang, kekeliruan konteks atau kemiripan yang baru terlihat saat pemutaran. Tinjau video sebelum menerbitkan.

### Aset pemeran dan kamera dokumenter

Untuk memperbarui geometri wajah, ikuti `scripts/dawnwritten-3d/portraits/README.md`. Untuk membangun ulang modul raster CPU, jalankan `sh scripts/dawnwritten-3d/raster/build.sh` dari akar proyek. Simpan kedua aset bersama kode sumber di Git supaya pekerja tidak perlu mengunduh model atau memasang kompiler saat produksi. Uji pemilihan bidikan dan hasil video H.264 dengan `node --import tsx --test src/lib/server/documentary-direction.test.ts`.

### Shorts bercerita

Pada **YouTube Shorts**, pilih jumlah Part. Satu Part menghasilkan cerita mandiri. Untuk film tersimpan, buka **Tinjau video akhir → Shorts per bab → Susun seri Shorts dengan AI**. Server membaca bab milik pengguna dan bisnis aktif, lalu menyimpan produksi baru. Jika perlu, bab yang berdekatan digabung sesuai batas paket. Penghitungan batas durasi menggunakan 90 detik per Part, dibulatkan ke atas untuk keseluruhan seri. Naskah impor, film pendek tanpa dialog, produksi yang sudah tersimpan dan paket satu menit mempertahankan aturan sebelumnya.

Setiap Part memakai 170–195 kata dengan sedikitnya 80% kata narator. Pertanyaan penutup dan jawabannya dirancang bersamaan dengan konteks bab berikutnya. Jawaban disimpan untuk membuka Part berikutnya. Part terakhir menutup konflik. Bandingkan pasangan penutup dan pembuka di tinjauan naskah, terutama setelah menyunting sendiri. Periksa fakta dan hubungan sebab akibat sebelum menyetujui media.

Klip 3D dari film yang memiliki paket animasi lengkap dipilih berurutan dan dipasang pada latar buram vertikal. Produksi dari topik atau film biasa membuat visual AI dengan gerak kamera. Server mengukur durasi ucapan, meminta rekaman ulang bila perlu penyesuaian tempo lebih dari 8%, dan merender teks serta penanda Part pada video. Setiap MP4 seri memakai waktu mulai nol. Tahap penggabungan dapat dilanjutkan per file. Tinjau dan unduh hasil seri secara terpisah di Studio. Persetujuan produksi tidak mengirim seri ke YouTube.

### Potongan asli per bab

Buka produksi video panjang yang selesai di YouTube Studio. Di **Tinjau video akhir**, buka **Shorts per bab**, lalu pilih satu klip atau **Potong semua bab**. Jika proses dihentikan, **Lanjutkan sisa klip** melewati hasil yang sudah siap selama tab dan produksi yang sama tetap terbuka. Tinjau dan unduh setiap MP4 sebelum berpindah. Klip tetap lokal dan tidak masuk antrean publikasi.

Ekspor menggunakan MP4 privat dari bisnis aktif. Batas klip mengikuti rekaman 25 fps, melewati kartu pembuka dan penutup. Judul bab yang berurutan dan sama digabung. Bab lebih dari 179 detik dibagi di batas adegan. Fitur memerlukan durasi lengkap tiap adegan dan peramban dengan dukungan enkode H.264 dan AAC. Gunakan Chrome desktop untuk pemrosesan banyak klip.

Gambar asli dipertahankan utuh dalam bingkai vertikal 720 × 1280 dengan judul dan teks narasi. Waktu teks diperkirakan dari panjang frasa di setiap adegan. Tinjau bila gambar sumber sudah berisi teks. Ekspor mempertahankan suara asli. Untuk cuplikan yang perlu pengantar sendiri, naskah, rekaman, dan kamera perlu disiapkan terpisah.
