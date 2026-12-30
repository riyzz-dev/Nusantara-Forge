# Nusantara Forge 0.5.1 Alpha

Windows 10/11 x64 • Riyzz

## Android Desktop

- [x] Pas layar menyerahkan ukuran awal ke scrcpy sesuai video dan area kerja monitor. Mirror tidak lagi memaksakan 9:16 atau mengalikan skala Windows secara manual.
- [x] Layar virtual dapat mengikuti perubahan ukuran jendela saat scrcpy mendukung --flex-display. Aplikasi tetap berjendela meskipun layar penuh dipilih untuk Mirror atau Desktop.
- [x] Atur resolusi, FPS, bitrate, rasio awal 16:9, 9:16 atau 4:3, serta DPI layar virtual. Pengaturan disimpan di PC dan berlaku pada sesi berikutnya.
- [x] Tombol Ringan memilih batas 1280 piksel, 30 FPS, 4 Mbps bila tersedia, tanpa audio dan tanpa ukuran fleksibel. Reset mengembalikan setelan bawaan.
- [x] Hanya lihat menonaktifkan kontrol. Selalu di atas, gamepad dan opsi tetap menyala selama pengisian tersedia sesuai kemampuan scrcpy.
- [x] Daftar aplikasi mengutamakan paket dengan aktivitas peluncur, menghapus duplikat dan mendukung pencarian serta favorit. Daftar semua paket dipakai bila daftar peluncur tidak terbaca.
- [x] Daftar sesi membantu mencegah jendela ganda untuk target yang sama. Sesi tambahan di HP yang sama memakai audio nonaktif bila sudah ada sesi dengan audio.
- [x] Nama rekaman MP4 otomatis menggunakan waktu. Jika ingin merekam suara, tutup sesi lain yang menggunakan audio sebelum memulai. PNG menangkap layar utama HP.

## Cara mencoba

1. Tutup scrcpy dan Forge lama. Pilih installer x64 atau ekstrak paket portable ke folder baru. Untuk portable, pertahankan portable.flag di sebelah aplikasi. Salin folder ForgeData lama jika diperlukan. Simpan salinan lama hingga versi baru sudah diuji.
2. Di Unduhan, periksa folder ADB dan scrcpy. Jika perlu, pilih folder scrcpy versi resmi yang lebih baru. Hubungkan HP dan setujui USB debugging hanya pada komputer yang dipercaya.
3. Buka Android Desktop, pilih Pas layar lalu Mirror. Untuk PC RAM 4 GB coba Ringan. Putar HP dan pastikan seluruh gambar terlihat.
4. Untuk jendela terpisah, buka Layar virtual, DPI & kontrol. Pilih bentuk dan DPI awal. Aktifkan Ikuti ukuran jendela jika tersedia. Pilih Muat aplikasi lalu klik paket. Tutup jendela scrcpy untuk menyelesaikan sesi atau rekaman.
5. Jika layar virtual kosong, coba langsung membuka paket atau kembali ke Mirror. Di jendela scrcpy, Alt kiri + W merapikan bingkai hitam. Alt kiri + F mengganti layar penuh.

## Batas pengujian

- Fitur ini menggunakan scrcpy. Dukungan layar virtual, suara, gamepad, multi-jendela dan perubahan ukuran bergantung pada versi scrcpy, HP, ROM dan aplikasi. Samsung DeX asli tidak disertakan.
- Nama paket favorit dan setelan disimpan lokal. Favorit yang tidak terpasang pada HP saat ini tidak ditampilkan.
- Pengujian otomatis memeriksa opsi, tata letak dan alur sesi dengan perangkat simulasi. Rotasi layar, kestabilan encoder, suara dan hasil rekaman tetap perlu diuji di HP fisik.
- Alpha dibagikan untuk pengujian manual. Rilis publik dan pembaruan otomatis bergantung pada publikasi pengelola.

## Referensi

- [Layar virtual scrcpy](https://github.com/Genymobile/scrcpy/blob/master/doc/virtual-display.md)
- [Pintasan scrcpy](https://github.com/Genymobile/scrcpy/blob/master/doc/shortcuts.md)
- [Rilis scrcpy](https://github.com/Genymobile/scrcpy/releases)
- [Nusantara Forge](https://github.com/riyzz-dev/Nusantara-Forge)
