# Nusantara Forge 0.5.4 Alpha

Windows 10/11 x64 • Riyzz

## Perbaikan Android Desktop

- [x] Susun jendela mempertahankan Mini, Ringkas atau Besar. Skala berlaku pada lebar dan tinggi agar tampilan mendatar juga ikut mengecil.
- [x] Tata letak mengikuti bagian jendela Forge yang terlihat di area kerja monitor. Perhitungan menyisakan ruang untuk bilah atas dan taskbar.
- [x] Penataan tertunda dibatalkan ketika desktop ditutup atau sesi berubah. Penataan menunggu menu ditutup saat jendela sedang disembunyikan.
- [x] Ctrl+K bisa dipakai lagi setelah Esc. Pencarian baru dimulai dari kolom kosong dan hasil teratas. Enter membuka hasil tunggal atau satu kecocokan persis. Jika ada beberapa hasil yang mirip, pilih aplikasi dengan klik.
- [x] Saat HP terputus, desktop kembali ke Forge. Setelah memilih HP lain, buka desktop secara manual. Daftar sesi mengikuti HP yang sedang dipilih.
- [x] Jendela mengambang memfokuskan kolom pencarian sesudah daftar aplikasi dimuat.

## Perbaikan lain

- [x] Balasan ADB yang terlambat tidak lagi mengganti daftar Berkas atau Aplikasi untuk koneksi baru. Lokasi awal kembali ke /sdcard/Download saat perangkat berubah.
- [x] Pencarian paket di Aplikasi mengabaikan kapital dan spasi di kedua ujung kata.
- [x] Ringkasan dan Android Desktop memakai perhitungan persentase baterai yang sama. Data RAM yang tidak lengkap tidak digambar di grafik.
- [x] Jika pemeriksaan pembaruan gagal, informasi pemasangan lama dibersihkan. Periksa ulang setelah koneksi pulih.

## Pemasangan dan pemeriksaan

1. Tutup rekaman, jendela scrcpy dan Forge. Jalankan installer x64 atau ekstrak paket portable ke folder baru. Untuk portable, pertahankan portable.flag dan salin ForgeData lama bila diperlukan.
2. Pilih HP yang sudah diizinkan lewat ADB. Maksimalkan Forge dan pilih **Android Desktop → Buka desktop**.
3. Buka **Kontrol cepat** di kanan bawah. Untuk aplikasi vertikal, coba **Tegak**, **Ringkas** dan **200 DPI**. Buka ulang aplikasi untuk menerapkan DPI. Klik **Susun jendela** di kiri bawah untuk menerapkan ukuran bingkai.
4. Tekan Ctrl+K, ketik nama aplikasi, tekan Esc, lalu coba Ctrl+K lagi. Saat berganti HP, pastikan daftar perangkat dan berkas sesuai.

## Batas pengujian

Pengujian antarmuka menggunakan perangkat dan jawaban ADB simulasi. Pengujian Windows mencakup perhitungan ukuran dan posisi. Kinerja layar virtual, audio dan kompatibilitas aplikasi masih tergantung pada ROM, scrcpy dan perangkat pengguna. Paket Alpha dibagikan secara manual.
