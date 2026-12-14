# Studi potret 3D Dawnwritten

Contoh pemeran fiktif untuk menguji desain wajah. Semua keluaran berupa gambar diam atau geometri statis. Skrip ini berjalan secara lokal dan terpisah dari produksi otomatis Veloxa.

Dari akar repositori, gunakan lingkungan Python dengan dependensi di `scripts/dawnwritten-3d/requirements.txt` dan OpenGL 3.3.

```sh
export PYTHONPATH=scripts/dawnwritten-3d:scripts/dawnwritten-3d/shorts
python3 scripts/dawnwritten-3d/portraits/studio.py
python3 scripts/dawnwritten-3d/portraits/export_model.py
```

Hasil berada di `output/dawnwritten/portraits/`. Kedua foto studio memakai geometri yang sama. File GLB menyimpan geometri dan warna vertex. Pencahayaan bergantung pada aplikasi penampil GLB.

Untuk membandingkan dengan desain awal, jalankan `portrait.py` dan `cellar.py` dari folder skrip yang sama.
