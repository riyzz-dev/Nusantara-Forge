# Update 0.3.1

## Pembaruan

- [x] Forge AI baru di halaman khusus, panel kanan dan jendela mengambang di dalam aplikasi.
- [x] Diagnosis offline untuk koneksi ADB, Fastboot, USB, bootloop, kernel, APK dan Android Desktop.
- [x] Model Qwen lokal opsional, dengan pilihan folder, impor GGUF, jeda, lanjut dan hapus unduhan.
- [x] Pengaturan CPU, batas memori proses, panjang jawaban dan bahasa Indonesia atau Inggris.
- [x] Pratinjau log dan gambar sebelum mengirim ke server AI pilihan pengguna. Tanpa riwayat chat permanen.
- [x] Panduan interaktif dan saran pemeriksaan yang bisa dimasukkan ke terminal tanpa dijalankan.
- [x] Logo Infinix, vivo, Xiaomi, OPPO, Samsung dan merek lainnya di Ringkasan dan Driver Manager.
- [x] Perbaikan ukuran Mirror untuk layar HP vertikal dan opsi Selalu di atas.
- [x] Flash Center menampilkan perbandingan kode HP dengan metadata OTA jika keduanya tersedia.
- [x] Menu Pembaruan bisa memeriksa dan memasang rilis Stable resmi yang dikunci di GitHub setelah konfirmasi.

## Pengujian Alpha

- [x] Uji antarmuka dengan perangkat simulasi pada 800×540 dan 1080×680.
- [x] Uji penyamaran data contoh, pembatalan pengiriman dan persiapan perintah tanpa eksekusi.
- [x] Uji respons Qwen 0.5B melalui llama.cpp di Linux.
- [ ] Uji model lokal di laptop Windows 4 GB dan unduhan terputus di flashdisk.
- [ ] Uji pemasangan driver, layar virtual dan pemulihan OS di perangkat fisik.
- [ ] Uji server AI online milik pengguna dan pemasangan dari rilis Stable berikutnya.

## Cara mencoba

Pilih Setup Windows x64 atau ekstrak Portable ke folder baru. Untuk pindah dari versi portable sebelumnya, tutup Forge dan scrcpy lalu **salin** ForgeData ke sebelah EXE baru. Simpan folder lama untuk cadangan. Lihat nomor versi di menu Pembaruan.

Buka **Forge AI → Diagnosis** dan coba `ADB unauthorized`. Fitur dasar langsung bekerja tanpa akun. Model lokal opsional ada di **Unduhan → Unduh AI**. Installer tidak menyertakan model. Jika memakai layanan online, periksa kuota, ketentuan dan privasinya dahulu. Hasil diagnosis merupakan saran. Jangan flash berdasarkan jawaban AI saja.
