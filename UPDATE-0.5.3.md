# Nusantara Forge 0.5.3 Alpha

Windows 10/11 x64 • Riyzz

## Pembaruan Android Desktop

- [x] Buka desktop menampilkan meja kerja dengan wallpaper Telaga, Senja atau Malam, jam, tanggal, nama perangkat dan indikator baterai HP bila tersedia.
- [x] Semua aplikasi memuat launcher dari HP lewat ADB. Forge mengambil nama aplikasi lewat scrcpy bila tersedia dan menyediakan pencarian lokal dengan Ctrl+K. Gunakan tombol bintang untuk mengutamakan pintasan favorit.
- [x] Taskbar menampilkan sesi scrcpy milik HP yang dipilih. Klik ikon sesi untuk memanggil kembali jendelanya, pilih Tampilkan desktop untuk meminimalkan sesi atau buka Jendela terbuka untuk mengelolanya.
- [x] Jendela aplikasi baru disusun dalam area Forge dengan ruang untuk taskbar. Tombol Susun jendela merapikan ulang setelah ukuran jendela Forge berubah. Mirror dan rekaman tetap terpisah dari susunan aplikasi.
- [x] Kontrol cepat menyediakan pilihan bentuk, ukuran jendela, DPI, wallpaper, volume dan tombol media HP. Perintah media dinonaktifkan saat Hanya lihat aktif.
- [x] Fitur lama termasuk Mirror, virtual display, rekaman, FPS, audio dan pengaturan lanjutan tetap tersedia melalui tombol kembali ke Forge.

## Cara mencoba

1. Tutup sesi lama dan Forge. Gunakan installer Windows atau ekstrak paket portable ke folder baru. Untuk portable, simpan portable.flag dan salin folder ForgeData lama jika diperlukan.
2. Hubungkan HP melalui ADB, pilih HP yang sudah diizinkan dan pastikan ADB serta scrcpy terbaca di Unduhan.
3. Maksimalkan jendela Forge. Pilih **Android Desktop → Buka desktop**. Klik ikon kisi di tengah bawah atau tekan **Ctrl+K**, ketik TikTok dan klik aplikasinya. Tekan Esc untuk menutup panel atau kembali ke Forge.
4. Ikon atau teks terlalu besar? Klik **Kontrol cepat** di kanan bawah. Pilih **Tegak**, **Ringkas**, **200 DPI**. Tutup jendela Android tersebut dengan tombol × lalu buka lagi. Pengaturan ini tidak mengubah layar utama HP.
5. Buka aplikasi kedua lalu coba **Susun jendela** di kiri bawah. Kalau laptop terasa berat, pakai satu aplikasi dulu dan pilih 30 FPS dari pengaturan lanjutan Forge.

## Batas Alpha

- Desktop ini dibuat untuk Forge. Jendela aplikasi dijalankan oleh scrcpy sebagai jendela Windows terpisah. Tutup masing-masing jendela jika sudah selesai. Kembali ke Forge tidak menghentikan aplikasi.
- Ambil nama aplikasi membutuhkan scrcpy dengan dukungan --list-apps. Ikon menggunakan simbol dan inisial lokal. Jika daftar peluncur kosong, beberapa paket cadangan mungkin tidak dapat dibuka.
- Layar virtual, jumlah aplikasi bersamaan, suara dan tombol media mengikuti dukungan ROM dan aplikasi. Hanya sesi pertama yang meminta audio pada satu HP akan memakai audio. Coba Mirror jika layar virtual kosong.
- Pengujian UI menggunakan perangkat simulasi. Perilaku aktual perlu diuji di HP dan laptop pengguna. Belum mencakup sinkronisasi notifikasi atau pengaturan volume masing-masing aplikasi.
- Distribusi Alpha menggunakan paket manual. Simpan salinan versi lama sebelum pindah versi.
