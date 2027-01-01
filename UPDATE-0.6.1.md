# Nusantara Forge 0.6.1 Alpha

## Perbaikan Android Desktop

- [x] Forge Display kini menyiapkan memori proses saat diperlukan di Android 17 sebelum membaca ikon dan membuka aplikasi.
- [x] Forge memakai adb push untuk mengirim komponen sementara. Forge memeriksa setiap byte sebelum menjalankannya dan membatalkan sesi jika salinan berbeda.
- [x] Pesan kegagalan menampilkan tahap terakhir, saran, dan Detail teknis saat tersedia. Tombol Coba lagi membuka sesi baru.
- [x] Desktop tetap memakai ADB. Forge tidak beralih otomatis ke Mirror saat sebuah aplikasi gagal.

## Cara mengecek

1. Tutup Forge 0.6.0 dan semua jendela sesi lama. Ekstrak ZIP portable ke folder baru. Jalankan Nusantara-Forge.exe atau gunakan installer. Pastikan versi yang terbuka 0.6.1.
2. Hubungkan HP yang telah mengizinkan ADB. Pilih Android Desktop → Buka desktop → Setelan. Coba geser halaman, lalu buka Jam sebagai jendela kedua.
3. Jika gagal, buka Detail teknis di jendela itu. Catat kode FD/… dan nama error pertama saja. Jangan bagikan nomor seri, isi log lengkap, atau informasi pribadi.

## Arti kode

- FD/transfer berarti file yang diterima HP berbeda. Periksa koneksi USB dan Platform Tools.
- FD/start, FD/boot atau FD/context berarti proses di HP belum siap. Jika Setelan juga gagal, sertakan versi Android dan ROM saat melapor.
- FD/launcher berkaitan dengan pencarian aplikasi. FD/display dan FD/launch berkaitan dengan pembuatan layar kedua dan pembukaan aplikasi.
- FD/stream berarti gangguan terjadi saat pengiriman gambar.

Ini versi uji. Dukungan layar kedua bisa berbeda antar-ROM dan aplikasi. Kode menunjukkan tahap terakhir yang sempat dilaporkan oleh komponen, bukan diagnosis pasti. Pengujian emulator tidak menjamin hasil di HP fisik. Tidak perlu memasang APK, melakukan root, atau menghapus data HP.
