# Veloxa Design System

Untuk Reels, keterangan gaya menjelaskan hasil yang dibuat langsung oleh Veloxa. Gerak kamera standar dan gerak objek melalui Motion AI dibedakan dalam keterangan. Detail visual konten mengikuti `CONTENT_DESIGN_SYSTEM.md`.

Status: acuan desain proyek, disepakati 11 November 2026 (Asia/Jakarta).

Panduan ini berlaku untuk antarmuka publik dan workspace Veloxa. Tujuannya membuat layar mudah dipahami, nyaman dibaca, konsisten, dan tetap menarik. Gunakan komponen bersama; jangan membuat variasi kontrol baru untuk kebutuhan yang sama. Perubahan arah desain mengikuti permintaan pengguna, lalu panduan ini diperbarui bersama implementasinya.

## Prinsip produk

- Tampilkan tindakan utama dan konteks bisnis aktif dengan jelas.
- Jelaskan manfaat dalam satu kalimat pendek. Hindari paragraf bantuan yang berulang dan label teknis yang tidak diperlukan pengguna.
- Ukuran teks harus nyaman dibaca. Prioritaskan ruang, hierarki, dan visual, bukan mengecilkan tulisan agar semua muat.
- Selalu bedakan usulan AI, perubahan formulir yang belum disimpan, data tersimpan, draf, dan publikasi yang sudah berhasil.
- Profil, aset, produk, DNA, akun tujuan, jadwal, dan iklan mengikuti bisnis aktif. Jangan mencampur identitas dua bisnis.
- Perubahan tampilan tidak boleh mengubah makna izin, tujuan publikasi, atau status tersimpan.

## Fondasi visual

| Elemen | Aturan |
| --- | --- |
| Latar aplikasi | `#F6F7F9`; panel putih |
| Teks utama | Neutral 900 / `#171717` |
| Teks pendamping | Neutral 500–600; tetap terbaca |
| Aksen Veloxa | `#A92E5D`; pilihan aktif `#BD416E` dengan latar lembut `#FAF2F5` |
| Tombol utama | Gelap/neutral 950 atau aksen sesuai komponen bersama; satu tindakan dominan per bagian |
| Border | Neutral 200 / `#E5E5E5`; tipis, bukan bayangan berat |
| Radius | Kontrol/tombol 8 px; panel/dialog 12 px; badge kecil 4–6 px |
| Spasi | Gunakan kelipatan 4/8 px; jarak antarkelompok 20–28 px |
| Teks isi/input | 16 px dengan jarak baris nyaman |
| Label/bantuan | 14 px; 12 px hanya untuk metadata/badge singkat |
| Judul halaman | 28–32 px; judul bagian 20–24 px |
| Tinggi kontrol | Minimal 44 px; area klik nyaman pada ponsel |

Jangan memakai radius pill pada seluruh input, tombol, atau kartu. Pill hanya untuk badge singkat bila berguna. Hindari bayangan gelap besar, dekorasi berlebihan, dan satu gaya abu-abu seragam tanpa hierarki.

Warna DNA bisnis merupakan arahan untuk **konten bisnis**. Warna logo Berez/Cendekia tidak otomatis mengganti tema aplikasi Veloxa.

## Landing page publik

- Gunakan plum gelap, krem hangat, dan aksen rose. Gunakan warna rose untuk tindakan utama di permukaan gelap.
- Pakai font sans-serif bawaan Veloxa untuk seluruh teks landing page. Bedakan judul utama, judul bagian, harga, dan teks isi lewat ukuran, bobot, dan jarak baris. Gunakan angka berlebar tetap pada harga dan hasil kalkulator.
- Buka dengan manfaat produk dan visual kampanye. Tampilkan demo Cara kerja di bagian tersendiri setelah daftar kanal. Tunjukkan pemberian izin akun, pembuatan gambar dan caption, pilihan cara menerbitkan, dan hasil di akun tujuan. Pengunjung bisa memilih langkah serta memutar atau menjeda demo.
- Bandingkan cara kerja yang konkret. Kalkulator biaya memakai angka ilustratif yang bisa diedit, harga paket resmi dari konfigurasi aplikasi, dan hasil yang berubah mengikuti masukan.
- Pada layar di bawah 768 px, tampilkan alur sambutan enam slide untuk pengunjung yang belum masuk. Gunakan satu tujuan dan satu ilustrasi per slide. Jelaskan manfaat Veloxa, koneksi akun, pembuatan draf AI, pilihan publikasi, dan hasil. Akhiri dengan tombol mulai uji coba.
- Tampilkan foto kampanye editorial selebar layar sambutan dan letakkan judul serta penjelasan pada bidang krem yang terpisah. Pakai palet plum, rose, dan tembaga untuk menyatukan keenam adegan. Beri label pada simulasi publikasi agar pengunjung mengenalinya sebagai contoh.
- Gunakan teks penjelasan 18–19 px pada sambutan. Pendekkan naskah supaya nyaman dibaca dan sisakan ruang untuk kontrol pada layar pendek.
- Alur sambutan bergerak otomatis setiap delapan detik dan berhenti di slide terakhir. Sediakan putar dan jeda, geser, tombol kembali dan lanjut, indikator yang bisa dipilih, serta tindakan Lewati. Hentikan putar otomatis saat pengunjung memakai kontrol navigasi, menggeser, atau masuk dengan keyboard. Mulai dalam keadaan dijeda ketika perangkat meminta pengurangan gerakan.
- Pertahankan Masuk dan pilihan bahasa di bagian atas. Gunakan target sentuh minimal 44 px, area aman perangkat, dan urutan kanan ke kiri untuk bahasa Arab.
- Gunakan naskah dan harga sesuai bahasa yang dipilih. Tata bahasa Arab dari kanan ke kiri, termasuk susunan navigasi dan perbandingan.
- Tampilkan status aktivasi paket dan kanal sesuai ketersediaan produk.

## Masuk, daftar, pemulihan akun, dan dokumen hukum

- Gunakan latar putih bersih, header publik versi terang, dan aksen plum dari alur sambutan. Tampilkan foto editorial hanya pada panel samping Masuk dan Daftar di desktop.
- Susun formulir satu kolom dengan label yang selalu terlihat, input 16 px atau lebih, dan tombol minimal 44 px. Sisakan ruang aman perangkat dan biarkan layar bergulir saat keyboard terbuka.
- Pada pendaftaran lewat email, minta konfirmasi kata sandi dan tampilkan pesan di dekat kolomnya jika berbeda. Aktifkan pendaftaran lewat email dan Google setelah Ketentuan dan Privasi dicentang. Bedakan status masuk, membuat akun, menunggu Google, dan mengirim tautan reset di tombol yang sedang dipakai.
- Tampilkan Ketentuan dan Privasi sebagai dokumen satu kolom dengan judul, tanggal, dan tautan antarhalaman. Gunakan pembatas tipis untuk memisahkan bagian.
- Pada onboarding, gunakan satu kolom dengan tiga langkah berurutan: Bisnis, Kanal, dan Paket. Tampilkan informasi wajib terlebih dahulu, lipat preferensi opsional, dan ringkas pilihan sebelum menyimpan. Gunakan tombol kembali dan lanjut yang mudah dijangkau di HP.
- Gunakan judul langkah onboarding 22 px pada HP dan 26 px pada desktop, dengan teks petunjuk 16 px.
- Terapkan bahasa pilihan pengguna ke seluruh onboarding, termasuk pilihan bidang bisnis, pesan validasi, dan status simpan. Ganti bahasa tanpa mengatur ulang isian atau langkah aktif. Tampilkan alur bahasa Arab dari kanan ke kiri.

## Pilihan, dropdown, dan input

- Untuk 2–4 pilihan yang perlu dipahami, gunakan kartu radio/segmented selector dengan judul dan satu keterangan singkat. Contoh: Tujuan konten, sumber ide, format, mode palet.
- Tujuan konten harus memakai komponen bersama di Studio dan Jadwal: AI pilihkan, Edukasi manfaat, Perkenalan produk, Promosi.
- Untuk daftar yang lebih panjang/ringkas, gunakan dropdown aplikasi bersama. Jangan menambahkan `<select>` native untuk pilihan workspace yang akan memunculkan popup bergaya sistem operasi.
- Popup dropdown berlatar putih, border tipis, radius 8 px, bayangan ringan, tanda pilihan yang jelas, dan tinggi daftar terbatas dengan scroll. Lebarnya mengikuti kontrol dan tidak melewati viewport.
- Dropdown harus mengelola fokus, label, status terpilih, klik luar, Escape, tombol panah, Enter/Space, serta Tab. Gunakan pencarian/typeahead bila daftar panjang.
- Kategori bisnis dapat memakai picker khusus yang sudah ada. Pilihan jenis aset juga dapat memakai kartu; nama foto dan kategori merupakan dua hal berbeda.
- File picker, date/time picker, dan color picker boleh memakai kontrol platform ketika itu membantu tugas pengguna. Kontrol tersebut tetap memiliki label dan bingkai yang konsisten.
- Jangan membuat pilihan palsu yang tampak tersedia ketika belum didukung. Tampilkan status dan penjelasan singkat.
- Gunakan label permanen; placeholder hanya contoh, bukan pengganti label. Tandai isian opsional dan batas yang benar-benar berlaku.
- Komponen lama diperbarui ke pola ini saat disentuh. Jangan menyatakan semua layar sudah konsisten sebelum inventaris serta pemeriksaan dilakukan.

## Formulir profil, aset, dan DNA

- Identitas bisnis, Panduan konten, DNA visual, serta Foto & referensi dipisahkan dengan tab yang jelas.
- Nama aset bebas; jenis aset memakai pilihan baku dan Lainnya dengan label khusus.
- Hasil pengenalan AI adalah **usulan**. Pengguna dapat mengonfirmasi atau mengoreksi; nama file bukan bukti jenis aset.
- Logo utama dan palet ditinjau pada DNA visual. Mode Ikuti warna logo dan Atur palet sendiri harus mudah dibedakan.
- Palet pertama dapat mengisi pratinjau formulir. Palet tersimpan atau edit manual tidak boleh ditimpa diam-diam oleh unggahan atau respons AI yang datang terlambat.
- Palet baru tersimpan melalui Simpan profil. Batal mempertahankan nilai sebelumnya.
- Tampilkan palet di awal tinjauan hasil analisis akun sosial, dengan contoh warna, kode HEX, dan sumber. Jika tidak ada usulan warna, tampilkan palet tersimpan atau petunjuk memilih logo pada DNA visual.
- Kategori aset menjelaskan isi. Peran referensi pada sebuah konten menjelaskan penggunaan; pengguna tetap dapat memeriksanya, terutama logo dan screenshot asli.
- Tampilkan swatch, kode warna, serta pratinjau yang membantu pengguna memahami hasil. Jangan hanya menampilkan kumpulan kode HEX.

## Navigasi dan konteks

Urutan workspace: **Beranda → Profil & aset → Content Studio → Jadwal konten → Meta Ads**. Akun sosial menjadi pengaturan koneksi terpisah. Navigasi ponsel mengikuti urutan makna yang sama; label boleh dipendekkan.

- Content Studio dapat memiliki submode kanal seperti Sosial dan YouTube di dalam tab yang sama; pertahankan urutan lima tab utama di atas.
- Di YouTube Studio, bedakan menyusun dari topik dan menempel naskah sendiri. Tampilkan durasi dari penanda menit, kesalahan urutan, serta status sebelum disimpan. Naskah tersimpan masuk ke tinjauan sebelum pengguna memulai produksi media.
- YouTube Studio berfokus pada produksi video AI. Mulai dari topik, format, durasi, pembawaan suara, dan pemeran; lanjutkan ke tinjauan naskah, tinjauan acuan karakter, produksi media, lalu pratinjau dan publikasi. Unggah file komputer bukan tindakan utama Studio ini.
- Saat membuka produksi tersimpan, sediakan **Buat video baru** di pengantar Studio serta di dekat pratinjau video akhir, termasuk setelah refresh. Tindakan ini membuka pilihan Shorts/video panjang dan memindahkan fokus ke formulir; produksi sebelumnya tetap tersedia di riwayat. Lindungi perubahan naskah, pemeran, dan publikasi yang belum disimpan.
- **Produksi tersimpan** di YouTube Studio mencakup riwayat pemilik untuk bisnis aktif. Urutkan dari yang terbaru, sediakan pencarian judul di seluruh riwayat dan tombol **Tampilkan lebih banyak**. Tampilkan status, durasi, tanggal dan pilihan aktif. Saat produksi dibuka, pindahkan fokus ke pratinjau akhir jika sudah tersedia.
- Durasi 15/30/60 menit atau khusus memengaruhi panjang naskah dan jumlah adegan. Tampilkan sumber daya produksi sebelum konfirmasi gambar dan suara. Naskah tersimpan dapat diedit per menit sebelum produksi; bedakan perubahan belum disimpan dari versi yang disetujui.
- Pemilih kategori cerita di formulir YouTube berlaku untuk Shorts dan video panjang. Pilihan otomatis mengikuti topik. Tampilkan kategori eksplisit di ringkasan produksi.
- Di editor naskah per menit, catatan revisi menghasilkan usulan AI yang bisa dibaca atau diabaikan. Gunakan usulan memasukkannya ke editor; Simpan naskah menyimpan perubahan. Produksi media tetap memerlukan persetujuan tersendiri.
- Jumlah gambar YouTube dan Shorts ditentukan oleh isi naskah, bukan jatah gambar per menit. Sebelum naskah selesai, jelaskan bahwa jumlah gambar mengikuti narasi. Setelahnya, tampilkan jumlah aktual dan rentang waktu tiap adegan dari audio yang benar-benar dibuat.
- Pemeran memiliki identitas tetap, gambar acuan yang ditinjau, suara, dan gaya bicara. Tampilkan siapa yang berbicara pada setiap dialog. Narator terpisah dari maksimal lima pemeran. Jelaskan kemampuan suara yang benar-benar tersedia; jangan menyebut pilihan preset sebagai peniruan rekaman suara pribadi.

Bisnis aktif ditampilkan dengan nama, identitas singkat, dan akun yang terkait. Pergantian bisnis tidak membuang perubahan yang belum disimpan atau menerapkan hasil AI ke bisnis lain.

## Workspace di ponsel dan desktop

- Gunakan permukaan putih, bingkai tipis, dan latar netral hangat. Ambil plum `#682943`, rose `#F2AFC8`, dan krem `#FFF7EE` dari alur sambutan. Gunakan aksen lembut pada navigasi aktif, ikon, dan pengantar halaman. Simpan panel plum gelap untuk tindakan utama di Beranda.
- Di ponsel, gunakan judul halaman sekitar 21 px dan tampilkan pilihan bahasa di header serta navigasi utama di bawah dengan area aman perangkat. Di desktop, pertahankan sidebar dan judul sekitar 26 px. Beri fokus keyboard yang terlihat dan nama aksesibel pada tombol ikon.
- Di Beranda ponsel, pertahankan judul saat halaman digulir. Satukan tindakan membuat konten dan pintasan format dalam satu panel. Kelompokkan ringkasan dalam kisi dua kolom dengan pemisah tipis. Tampilkan status akun sosial dalam teks, dan gunakan penanda di belakang ikon tab yang aktif.
- Tempatkan pemilih bisnis di atas isi. Sebelum publikasi pertama, Beranda menampilkan panduan akun sosial, Profil & aset, draf di Studio, dan tinjauan publikasi. Tandai langkah aktif dari status bisnis yang tersimpan. Setelah satu kiriman berhasil, tampilkan tindakan membuat konten dan pintasan format seperti biasa.
- Saat pemeriksaan akun selesai dan bisnis aktif belum punya akun yang siap digunakan, tampilkan tindakan koneksi di bagian atas Beranda. Jika ada akun terhubung yang belum ditautkan, arahkan ke Kelola bisnis. Tandai publikasi selesai hanya setelah ada konfirmasi berhasil pada salah satu akun tujuan.
- Profil, Studio, Jadwal, dan Meta Ads memakai pengantar ringkas, dengan formulir satu kolom pada HP. Gunakan ruang dan pengelompokan untuk membedakan tahap, tanpa memperbesar judul.
- Di Meta Ads, tampilkan status koneksi dan akun iklan yang siap digunakan. Pasangkan status terhubung dengan **Putuskan koneksi**, dan gunakan **Hubungkan kembali** saat sesi atau izin perlu diperbarui. Konfirmasi pemutusan menjelaskan cakupan workspace dan dampaknya pada kampanye aktif. Kampanye tersedia di semua paket, termasuk Free Trial. Tampilkan bahwa biaya tayang dibebankan ke akun iklan yang dipilih dan minta pengguna meninjau anggaran sebelum aktivasi.
- Saat Meta belum membuat iklan karena metode pembayaran, tampilkan penyebab dan tautan pembayaran Meta pada kartu kampanye. **Lanjutkan pembuatan iklan** memakai kampanye yang sama dan tetap dijeda. Tampilkan tombol aktivasi hanya setelah iklannya terbentuk.
- Satu pilihan bahasa berlaku untuk navigasi dan teks antarmuka workspace tanpa mengulang formulir. Pertahankan nama bisnis, isi pengguna, dan hasil AI dalam bahasa asalnya. Letakkan navigasi Arab dari kanan ke kiri dan pertahankan format angka, waktu WIB, dan rasio agar jelas.
- Pesan pengguna menyebut hasil yang diketahui dan langkah berikutnya. Jangan tampilkan nama database, identitas proyek infrastruktur, atau penanda sinkronisasi internal.

## Arahan visual dengan bantuan AI

- AI membaca gambar aktual yang dipilih sesuai urutan Ref dan peran pengguna; nama foto bukan satu-satunya sumber.
- Usulan menampilkan pengamatan gambar, arahan, dan keterbatasan. Teks manual tidak ditimpa sebelum pengguna menekan Gunakan arahan ini. Batal mempertahankan teks.
- Perubahan bisnis, profil, urutan/aset/peran, format, topik, produk, tujuan, atau teks membatalkan usulan lama. Jangan menerapkan respons terlambat.
- Selama analisis, tampilkan tahap nyata dan cegah permintaan/generasi ganda. Bantuan arahan tidak membuat draf atau menerbitkan konten.
- Di Studio untuk carousel, tempatkan topik dan arahan visual opsional setelah referensi. Tawarkan satu usulan AI berisi topik, arahan bersama, dan lima slide berurutan. Pengguna menerapkan usulan sebelum mengedit judul, isi, adegan, dan acuan setiap slide. Aset asli bersama tetap terlihat terpisah dari acuan per slide.
- Tipografi hasil konten mengacu pada [CONTENT_DESIGN_SYSTEM.md](CONTENT_DESIGN_SYSTEM.md), terpisah dari ukuran UI aplikasi.

## Pratinjau dan status proses

- Carousel Studio memakai lima komposisi editorial sesuai peran slide. Sampul menggunakan hook yang konkret, judul memakai bobot lebih tebal dari keterangan, dan garis aksen menyatukan tata letaknya. Angka rupiah pada awal judul slide bukti bisa menjadi fokus utama. Penutup menunjukkan tindakan yang berbeda dari slide sebelumnya. Veloxa mengukur ruang teks pada foto, memeriksa kontras dan objek setelah perakitan, lalu memperbaiki foto slide yang gagal. Foto tetap memenuhi tiap slide.
- Post tunggal menggunakan pratinjau besar dengan rasio utuh. Carousel dapat digeser dan memiliki panah, nomor slide, serta thumbnail. Reels memiliki video/audio controls.
- Pratinjau Reels memutar MP4 akhir agar pengguna dapat menilai judul, kesesuaian teks pendukung dengan narasi, foto, gerak, dan penerapan palet DNA Visual. Gunakan [panduan desain konten](CONTENT_DESIGN_SYSTEM.md) untuk komposisi serta narasi. Di dialog **Tinjau sebelum terbit**, pengguna dapat menambah atau menyesuaikan centang akun sosial terhubung milik bisnis yang sama sebelum menerbitkan, sementara akun yang sudah terbit tetap terkunci.
- Sediakan tindakan buka/unduh; jangan menampilkan thumbnail kecil sebagai satu-satunya cara meninjau hasil.
- Operasi jaringan memiliki indikator tahap dan tombol sibuk/disabled. Kegagalan menyebut tahap, status hasil yang diketahui, dan langkah berikutnya.
- Pratinjau unggah YouTube merangkum channel, file, metadata, deklarasi, dan pilihan privasi sebelum konfirmasi. Tampilkan progres byte aktual dan status operasi tersimpan; jangan menyamakan izin upload dengan video yang sudah terbit.
- Perubahan unggah yang belum dikonfirmasi memiliki penjaga navigasi yang menjelaskan perubahan tertunda. Operasi unggah yang sudah tersimpan dapat dilanjutkan melalui navigasi durable tanpa menghilangkan statusnya.
- Jangan menampilkan persen atau waktu selesai palsu. Jangan mengklaim berhasil ketika hanya permintaan yang terkirim.
- Tampilkan galeri gambar YouTube/Shorts secara bertahap segera setelah tiap gambar tersimpan, dengan nomor adegan, narasi terkait, dan akses ukuran penuh. Paginasikan galeri panjang tanpa membatasi jumlah gambar yang dapat dibuat. Pratinjau tetap tersedia saat proses tertahan; kegagalan memuat pratinjau tidak berarti gambarnya hilang. Gangguan sementara pada pemuatan gambar dicoba ulang otomatis dengan jeda bertahap sebelum menampilkan tindakan pemulihan manual.
- Di tahap tinjauan video panjang Dawnwritten berbahasa Inggris dengan narator saja, utamakan klip animasi 3D. Tampilkan perkiraan jumlah bidikan dengan pemeran pendukung fiktif, lokasi, aktivitas, sudut kamera dan teks per bagian sebelum persetujuan. Targetkan sekitar delapan detik per bidikan berdasarkan waktu narasi, terpisah dari jumlah paragraf. Bedakan estimasi, bidikan selesai dan paket klip khusus yang sudah terpasang. Pisahkan persetujuan produksi gambar AI sebagai alternatif. Setelah produksi dimulai, ikuti media yang dipakai.
- Progres video menampilkan tahap naskah, karakter bila ada, gambar, suara, dan video akhir. Bar menunjukkan jumlah bagian yang benar-benar tersimpan, terpisah dari perkiraan waktu. Tiap tahap menyebut jumlah selesai dan status menunggu/dikerjakan/selesai. Saat pemulihan, sebutkan tahap yang tersendat, jumlah percobaan sebelumnya, waktu percobaan ulang dalam WIB, dan waktu status terakhir diperiksa. Pembaruan status tetap berjalan ketika permintaan produksi sedang berlangsung.
- Hasil jaringan yang belum pasti tidak boleh memicu generasi atau kiriman ganda. Tawarkan pemeriksaan hasil proses yang sama.
- Di Studio, pemulihan otomatis melanjutkan sesi naskah dan memakai kembali gambar yang berhasil pada operasi yang sama. Kuota draf dihitung sekali untuk operasi tersebut. Bila pemulihan masih berjalan, pertahankan status proses dan tombol sibuk; tampilkan draf selesai setelah seluruh media tersimpan.
- Untuk publikasi otomatis, tampilkan akun, bahan, format, hari/jam WIB, dan ringkasan sebelum aktivasi. Simpan aturan tidak mengaktifkannya. Status Sedang menjeda berbeda dari sudah dijeda.
- Untuk koneksi YouTube, bedakan izin yang baru diberikan Google dari channel yang sudah tersimpan. Pengguna meninjau channel dan menyimpannya ke bisnis yang sama secara eksplisit. Status koneksi tidak menyatakan bahwa unggah atau publikasi sudah tersedia. Konfirmasi putus koneksi terikat pada channel dan revisi yang sedang ditampilkan.
- Jadwal otomatis mendukung hingga lima slot per hari dalam WIB, berjarak minimal 15 menit. Format berputar sesuai urutan pilihan dan berlanjut ke hari berikutnya.
- Pengguna dapat memilih agar aturan mengikuti pembaruan profil untuk slot berikutnya. Konten yang masih memakai profil lama tidak dikirim; perubahan akun, pemilik, dan aset tetap diperiksa.
- Aktivitas otomatis membedakan konten yang akan diperbaiki, pengiriman yang akan dicoba lagi, dan hasil yang perlu diperiksa. Tampilkan waktu percobaan berikutnya dalam WIB saat sudah dijadwalkan. Tandai terbit hanya setelah kanal mengonfirmasi.
- Pemulihan Otonom melanjutkan proses yang sama dan menyimpan bagian yang sudah berhasil. Gangguan sementara tetap berstatus pemulihan dengan jeda percobaan hingga 15 menit, tanpa meminta pengguna membuat ulang. Slot berikutnya yang tertahan oleh pemulihan dilanjutkan berurutan. Izin berubah dan hasil pengiriman yang belum pasti tetap memiliki penanganan terpisah; jangan menyamarkannya sebagai publikasi berhasil.

## Aksesibilitas dan responsivitas

Gunakan elemen semantik, label yang jelas, focus ring terlihat, dan navigasi keyboard. Warna bukan satu-satunya penanda status. Tombol ikon memiliki nama aksesibel. Status loading/error/sukses diumumkan seperlunya; jangan membuat penghitung waktu terus mengganggu pembaca layar.

Layar harus berfungsi pada lebar 390 px dan desktop tanpa overflow halaman. Kartu menyusun ulang, teks membungkus, dialog dapat discroll, dan menu tidak keluar layar. Jangan menyembunyikan informasi penting semata-mata untuk membuat layar muat.

## Verifikasi perubahan UI

1. Gunakan kembali komponen yang ada dan cek kesesuaiannya dengan panduan ini.
2. Periksa kondisi kosong, loading, berhasil, gagal, disabled, pilihan aktif, dan perubahan belum disimpan yang relevan.
3. Uji keyboard serta tampilan desktop dan 390 px melalui browser nyata.
4. Simpan screenshot bukti dan laporkan batas verifikasi secara jujur.
5. Saat pola baru disetujui, perbarui panduan dan komponen bersama agar layar berikutnya mengikuti pola yang sama.

## Super Admin

- Pisahkan navigasi Super Admin dari workspace pengguna. Tautan Workspace saya hanya membuka workspace milik admin. Detail pelanggan bersifat baca saja, kecuali tindakan operasional yang menyebut bisnis dan dampaknya secara eksplisit.
- Gunakan sidebar kiri bersama untuk Super Admin dan workspace pengguna. Urutan Super Admin adalah Beranda, Workspace, Operasi Otonom, Pengaturan AI & kuota, Langganan & biaya, dan Integrasi. Letakkan Workspace saya dan Keluar di bagian bawah. Di bawah 1024 px, tombol pada header membuka sidebar dari kiri. Saat ditutup, fokus kembali ke tombol menu.
- Mulai dari kesehatan layanan, jumlah terkonfirmasi, antrean yang perlu perhatian, dan slot terdekat. Bedakan slot yang belum pasti, antrean pemulihan, dan hasil yang sudah dikonfirmasi. Tampilkan periode pengukuran dan WIB.
- Gunakan kartu ringkas dan daftar yang dapat dibuka untuk hasil per akun; susun satu kolom di ponsel. Status selalu memiliki label teks. Kuota publikasi bulanan dipisahkan dari percobaan pembuatan draf harian.
- Menjeda satu aturan meminta alasan, membedakan proses yang masih berjalan, dan tidak menjadi tindakan untuk mengirim ulang konten. Simpan jejak tindakan di server.
- Pengaturan model dan kuota selalu menampilkan cakupannya, seluruh platform atau workspace tertentu. Tampilkan nilai yang diwariskan, kuota efektif, serta perubahan yang belum disimpan.
- Pengaturan global paket di **Pengaturan AI & kuota** (panel *Harga dan kuota per paket*) mencakup harga langganan 30 hari per paket berbayar (`Rp 10.000 – Rp 100.000.000`, sementara Free Trial tetap `Gratis`), kuota draf/publikasi/Hero Motion AI, serta **Durasi maks. video YouTube (menit)** (`1–120` menit per paket, bawaan `1 / 15 / 30 / 60` menit) dengan petunjuk format di atas input, validasi sebelum konfirmasi, alasan perubahan wajib, log audit, dan pemulihan revisi 1-klik. Perubahan harga aktif langsung tersinkronisasi ke pembuatan tagihan Duitku baru (tanpa mengubah nominal invoice tertunda yang sudah terbit), dialog langganan workspace, serta kartu & kalkulator halaman publik.
- Pada **Langganan & biaya**, tampilkan ringkasan **Harga paket aktif** (termasuk batas publikasi dan durasi maks. YouTube aktif) beserta tombol pintas **Ubah harga & kuota paket** yang langsung membuka **Pengaturan AI & kuota** di sidebar Super Admin.
- Pada **Kuota khusus workspace** di Super Admin, operator dapat menentukan override **Durasi maks. video YouTube (menit)** (`1–120` menit) atau mengaktifkan **Tanpa batas paket (maks. 120 menit)** secara terpisah dari batas draf harian. Di **Studio video AI**, tampilkan keterangan batas durasi aktif di bawah **Target durasi** sehingga pemilik workspace mengetahui kapasitas paket sebelum menyimpan.
- Di Content Studio untuk format **Reels**, sediakan pilihan **Gerak visual Reels** (**Standar Sinematik** · 0 kredit, **Hero Motion AI · 1 adegan** · 1 kredit, dan **Full Motion AI · Semua 4 adegan** · 4 kredit) beserta sisa kuota kredit klip bulanan dari pengaturan paket/workspace dan pemilih **Suara narator Reels** (`<VeloxaSelect>`) yang memakai mesin narasi halus YouTube Studio (default mengikuti pilihan YouTube Studio / **Achird · Bahasa Indonesia HD**). Jika kuota kredit motion tidak mencukupi atau layanan Vertex AI Veo belum tersedia, pengguna tetap dapat membuat draf dengan mode yang terjangkau kuota atau **Standar Sinematik**, dan kuota motion tidak berkurang bila proses gagal. Tampilkan estimasi biaya produksi AI secara transparan di atas tombol **Buat draf** serta perinciannya di panel `<details>` pada setiap kartu draf. Identitas nama brand di Studio menyesuaikan akun Instagram/Facebook tujuan yang dicentang bila nama bisnis tersimpan berupa nama pemilik pribadi. Pada Super Admin **Pengaturan AI & kuota** serta **Pengaturan workspace**, operator dapat memilih **Model gerak video AI** dan batas **Hero Motion AI per bulan** (termasuk `Tanpa batas` pada cakupan workspace).
- Kuota khusus workspace dapat memakai Tanpa batas untuk publikasi harian dan bulanan. Tampilkan status tersebut di workspace tanpa angka sisa atau progress bar kuota; riwayat pemakaian tetap tercatat.
- Tinjau perubahan beserta cakupan dan alasan sebelum menyimpan. Pemulihan memakai revisi baru dan dicatat bersama waktu, pelaku, dan revisi sumber.

Setelah naskah video YouTube panjang disetujui, Studio menampilkan dua usulan thumbnail berdampingan pada desktop dan bertumpuk pada ponsel. Pemilik dapat membandingkan thumbnail bersama judul pada ukuran kecil, meminta revisi lewat catatan, dan memilih gambar untuk publikasi. Revisi AI mempertahankan pilihan tersimpan sampai pemilik memilih kembali.

Di Studio YouTube, pemilik memilih bahasa naskah dan audio dengan dropdown bersama. Pilihan mengikuti channel dan bisnis saat produksi disimpan. Saat meninjau naskah, pemilik dapat mendengarkan cuplikan pembuka dan membaca terjemahan Indonesia per menit. Terjemahan ditandai sebagai bahan tinjauan. Produksi berbahasa Inggris menyediakan subtitle terpisah di pratinjau akhir dan unduhan VTT.

Pada tinjauan video YouTube panjang, tampilkan daftar bab siap salin dengan judul dari naskah dan waktu dari adegan yang telah dirender.

## Pemeliharaan terjadwal dan gangguan layanan

- Gunakan komponen bersama ([VeloxaServiceStatusScreen](src/components/VeloxaServiceStatusScreen.tsx)) untuk halaman `/maintenance/`, halaman tidak ditemukan (`404`), dan batas error rute/aplikasi agar pengguna tidak melihat halaman error polos saat pemeliharaan aktif atau terjadi kendala sementara.
- Pertahankan fondasi visual `#F6F7F9`, kartu `#FFFFFF`, badge rose lembut (`#FAF2F5` / `#A92E5D`), tombol minimal 44 px, pemilih bahasa (termasuk tata letak RTL Arab), dan larangan menampilkan persentase progres palsu, hitung mundur palsu, maupun ID proyek/infrastruktur internal.
- Selama mode pemeliharaan aktif (`VELOXA_MAINTENANCE_MODE=true`), halaman `/terms/`, `/privacy/`, `/api/veloxa/health/`, dan webhook pembayaran tetap terbuka agar hak informasi pengguna, pemeriksaan crawler kepatuhan, dan rekonsiliasi transaksi tidak terhenti.

### Animasi 3D Dawnwritten

Animasi 3D merupakan gaya visual utama Dawnwritten. Saat paket privat lengkap tersedia untuk naskah yang ditinjau, tampilkan galeri klip per adegan dan tombol utama **Produksi animasi 3D**. Tampilkan **Produksi standar dengan gambar** sebagai pilihan terpisah. Jelaskan bahwa klip pratinjau belum memiliki narasi dan menyimpan perubahan naskah melepaskan paket. Jangan mengganti media secara otomatis jika klip tidak tersedia. Untuk dokumenter panjang yang memenuhi syarat tanpa paket, tampilkan **Produksi dokumenter 3D**. Pertahankan rencana miniatur untuk produksi versi pertama. Untuk dokumenter dengan pemeriksaan kemiripan, beri nomor bidikan secara berurutan di seluruh naskah. Setelah narasi selesai, bedakan progres pemeriksaan komposisi dari progres render. Tampilkan jumlah penyesuaian otomatis dan nomor bidikan yang masih mirip sebagai petunjuk tinjauan.

Di **Naskah & urutan adegan**, tampilkan judul bab satu kali untuk rangkaian bagian berurutan yang sama. Setiap bagian menampilkan cuplikan narasi dan bisa dibuka dengan keyboard. Nomor bagian mengikuti urutan naskah. Rentang waktu narasi hanya muncul setelah video selesai dan waktu seluruh adegan tersedia.

Untuk paket privat film pendek 3D Dawnwritten, tampilkan durasi aktual dalam detik, format vertikal, urutan adegan bertanda waktu dan tombol **Produksi film pendek 3D**. Gunakan pratinjau serta konfirmasi publikasi standar. Film yang hanya memakai musik dan efek suara tidak menampilkan pengaturan narator, gambar AI atau subtitle ucapan.

Untuk film pendek Dawnwritten, sandingkan pemutar privat dengan daftar adegan bertanda waktu. Pada ponsel, susun pemutar di atas daftar. Pilihan adegan menghentikan pemutar di awal adegan. **Ulang adegan** memutar potongan terpilih. Saat menulis catatan, hentikan pemutaran dan bedakan status perubahan lokal dari catatan tersimpan. Tanda kemiripan dan gerak minim adalah petunjuk untuk ditinjau. Pertahankan kendali editor atas keputusan revisi dan publikasi.

### Film pendek 3D dari ide di Dawnwritten
Untuk channel Dawnwritten, tampilkan **Film pendek 3D · 9:16** bersama dua format biasa. Formulir memakai ide cerita, suasana visual dan bahasa teks. Jelaskan batas latar dan format fiksi 60 detik tanpa narator. **Susun adegan dengan AI** menyimpan draf. Pada tinjauan, tampilkan sepuluh adegan yang dapat dibuka dengan waktu mulai, teks dan pilihan arahan memakai VeloxaSelect. Pisahkan perubahan lokal dari draf tersimpan. Tahan produksi dan navigasi selama perubahan belum disimpan atau dibatalkan. **Tunda draf** mempertahankan isi. Setelah disetujui, tampilkan nomor adegan aktif, tahap penggabungan, lalu pemutar privat dan tinjauan yang sama dengan film dari paket privat. Penerbitan tetap terpisah.

Selama produksi film dari ide, tampilkan urutan Naskah → Animasi 3D → Musik & MP4 → Tinjau. Bedakan nomor dan arahan adegan aktif dari cuplikan privat terakhir yang tersimpan. Hitung persentase animasi hanya dari adegan tersimpan. Saat mencapai 100%, tampilkan penggabungan sampai MP4 siap. Sertakan waktu pemeriksaan dalam WIB serta status jeda dan percobaan ulang. Cuplikan tanpa suara dapat dijeda dengan papan ketik. Hindari putar otomatis saat pengguna mengurangi gerakan atau menghemat data.

### Studio Sinematik

Di Content Studio, tampilkan Studio Sinematik sesudah Facebook & Instagram dan YouTube Studio. Mode ini berdiri sendiri. Pisahkan pilihan tujuan dan ukuran, kategori, gaya otomatis, serta penggantian visual per adegan. Sediakan pratinjau dengan kontrol suara dan urutan adegan bertanda waktu. Tampilkan penyunting di samping pratinjau pada desktop lebar dan di bawahnya pada ponsel. Tunjukkan ketidaksesuaian gerakan dan data yang belum diisi sebelum ekspor.

Bedakan contoh, usulan AI, perubahan editor dan satu draf lokal per pengguna, workspace dan bisnis. Menyalin teks produksi tidak mengubah sumbernya. Beri tahu bahwa ekspor MP4 berlangsung di perangkat, memerlukan tab terbuka, dan penerbitan terpisah. Hitung kemajuan dari frame yang diteruskan ke encoder. Nyatakan berkas siap hanya setelah penggabungan selesai.

### Studio Iklan Sinematik

Tampilkan sebagai pilihan keempat di Content Studio. Semua pilihan memakai VeloxaSelect. Konsep dimulai dari profil bisnis aktif. Bedakan usulan AI yang belum diterapkan, perubahan pengguna, draf lokal per pengguna/workspace/bisnis, dan MP4 sementara. Tampilkan penanda area aman sebelum layar ditambahkan. Sediakan penggeser untuk alternatif keyboard saat memilih titik fokus. Perlihatkan adegan, tujuan, progres dan tombol berhenti selama ekspor. Hasil harus dapat diputar dan diunduh per tujuan. Tidak ada publikasi otomatis.

Di Studio Iklan Sinematik, sediakan pilihan musik latar dan tombol untuk mendengarkan atau menghentikan contoh sebelum menulis naskah. Hentikan contoh saat pilihan berganti, video diputar, produksi dimulai, atau pengguna keluar dari studio. Simpan pilihan musik bersama draf bisnis aktif.

### Gaya visual Reels

Di Facebook & Instagram, pisahkan pemilihan gaya dari jumlah klip Motion AI. Letakkan kartu bergambar di antara gerak visual dan narator. Gunakan dua kolom pada ponsel dan empat kolom pada desktop, tanda centang dan status terpilih. Tampilkan penjelasan gaya aktif dan tombol Lihat animasi untuk memutar contoh vertikal empat adegan tanpa suara. Pratinjau tidak memulai produksi.

Gunakan VeloxaSelect untuk musik latar. Sediakan Ikuti gaya, Tanpa musik, dan empat pilihan lagu. Putar cuplikan hanya atas permintaan. Hentikan audio saat pengguna mengganti gaya atau lagu, membuka pratinjau, memulai produksi, atau keluar dari Reels. Kembalikan gaya ke Langsung dan musik ke Ikuti gaya saat bisnis berganti.

### Seri Shorts YouTube

- Untuk Shorts dari topik, tampilkan jumlah Part, rentang 75–90 detik dan batas paket. Tampilkan pasangan penutup dan pembuka berurutan dalam tinjauan naskah.
- Pada film selesai, utamakan penyusunan seri dengan AI di Shorts per bab. Jelaskan penggunaan kuota dan tinjauan sebelum media. Pisahkan potongan lokal yang memakai suara asli.
- Gunakan satu pemutar privat untuk seri dengan tombol pemilihan Part, durasi dan tautan unduh per Part. Bedakan produksi tersimpan dari publikasi ke YouTube.
