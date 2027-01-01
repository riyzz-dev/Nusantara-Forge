# Nusantara Forge 0.6.0 Alpha

## Pembaruan

- [x] Forge Display membuka aplikasi Android lewat ADB tanpa scrcpy. Mirror dan rekaman MP4 dari layar HP tetap menggunakan scrcpy.
- [x] Jendela aplikasi di dalam desktop Forge bisa dipindahkan, diubah ukurannya, diminimalkan, disematkan, dimaksimalkan, dan disusun berdampingan.
- [x] Pencarian Ctrl+K, ikon dan nama aplikasi dari HP, pintasan favorit, bilah aplikasi aktif, dan latar Arus.
- [x] Klik, geser, roda mouse, klik kanan untuk Kembali, serta input dasar huruf dan angka. Klik tampilan aplikasi sebelum mengetik.
- [x] Proporsi gambar dipertahankan saat jendela berubah ukuran. Klik pada tepi hitam diabaikan.
- [x] Uji komponen Android di emulator Android 15 dengan aplikasi Setelan, ikon, gambar, gestur, dan penutupan sesi.

## Mulai

1. Tutup Forge lama dan simpan pekerjaan di HP. Hubungkan HP milikmu dengan Android 11 ke atas. Siapkan Platform Tools dan izinkan USB debugging hanya di PC tepercaya.
2. Pilih HP yang berstatus device. Buka **Android Desktop → Buka desktop**. Coba Setelan dulu. Jika Hanya lihat aktif, nonaktifkan untuk membuka aplikasi.
3. Seret bilah judul untuk memindahkan jendela. Tarik sudut kanan bawah untuk mengubah ukuran atau klik dua kali judul untuk memaksimalkan. Gunakan **Kontrol cepat → Mini** lalu **Susun jendela** jika terlalu besar. Untuk mengubah DPI, tutup dan buka kembali jendela.
4. Simpan pekerjaan sebelum kembali ke Forge karena semua layar virtual akan ditutup. Matikan USB debugging jika sudah selesai.

## Batas Alpha

Aplikasi berjalan di HP. Forge menyalin komponen sementara ke /data/local/tmp melalui ADB tanpa instalasi APK atau root. Komponen membaca daftar aplikasi dan menjalankan layar kedua. Forge mencoba membersihkannya saat sesi berakhir. Jika kabel tercabut, berkas sementara dapat tertinggal.

Jendela berada di dalam Forge. Audio aplikasi tetap di HP saat menggunakan Forge Display saja. Gambar JPEG ditargetkan sekitar 15 FPS, bergantung pada HP, beban PC, dan sambungan. Mulai dari satu aplikasi di laptop RAM 4 GB. Maksimal enam sesi. Masukan keyboard terbatas dan belum mendukung semua karakter.

Sebagian ROM, aplikasi satu jendela, dan konten yang dilindungi bisa menolak layar kedua atau menampilkan layar kosong. Pilih Mirror secara manual jika diperlukan. Forge tidak beralih otomatis ke layar utama HP. Paket ini belum diuji langsung di HP fisik atau dengan pemasangan interaktif di Windows.
