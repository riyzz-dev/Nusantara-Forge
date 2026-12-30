## Update 0.4.0 Alpha

### Pembaruan

- [x] Rescue Center dengan lima tab untuk bootloop, hardbrick, firmware, driver dan Forge AI.
- [x] Kenali ADB, recovery, sideload, Fastboot dan Fastbootd saat perangkat melaporkan modenya.
- [x] Pantau waktu nyala, alasan boot, platform dan status slot A/B sesuai informasi yang tersedia.
- [x] Deteksi USB MediaTek BROM, Preloader dan Qualcomm EDL 9008 beserta masalah driver Windows. Riwayat singkat tetap terlihat bila port terputus selama pemantauan.
- [x] Periksa SHA-256, struktur header boot, metadata Full OTA dan kode perangkat. Teruskan draf OTA yang lolos pemeriksaan awal ke Flash Center.
- [x] Akses dukungan produsen dan pencarian driver berdasarkan antarmuka USB.
- [x] Analisis lokal untuk pesan verifikasi boot, partisi, kernel, kapasitas, layanan sistem dan kegagalan penyimpanan. Tinjau ringkasan sebelum meminta bantuan Forge AI.

### Cara mulai

1. Tutup aplikasi lama. Pilih installer untuk Windows x64 atau ekstrak ZIP portable ke folder baru. Untuk portable, salin ForgeData lama ke sebelah EXE baru dan simpan cadangan.
2. Buka **Rescue Center**. Pilih HP di bagian atas jika tersedia. Gunakan **Pantau 30 dtk** sambil menyambungkan HP melalui kabel data. Hentikan bila perangkat panas berlebihan, basah atau baterai menggembung.
3. **Bootloop** menampilkan petunjuk sesuai perubahan terakhir. Uptime yang turun berulang bisa menandakan restart. Putus USB saja tidak cukup untuk mendiagnosis bootloop.
4. **Hardbrick** menunjukkan antarmuka khusus dan masalah USB di seluruh PC. Periksa mana yang muncul saat HP disambungkan. Satu ID USB tidak membuktikan model, kerusakan atau kecocokan ROM.
5. **Driver** membantu memeriksa driver. Pemasangan membutuhkan konfirmasi tersendiri. **Firmware** menampilkan sumber resmi menurut merek. Cocokkan sendiri varian, region dan build.
6. **Forge AI** bisa meninjau cuplikan error. Log hanya dibaca saat diminta. Periksa data pribadi dalam ringkasan sebelum memakai AI online.

### Batas pemulihan

Pemeriksaan tidak menulis partisi. Pemulihan boot asli melalui Fastboot yang didukung atau pemasangan full OTA melalui recovery tetap memakai pemeriksaan terpisah dan persetujuan di Flash Center. Cadangkan data yang dapat diakses. Jika data penting belum dicadangkan, hindari format, reset, perubahan slot dan penulisan firmware coba-coba.

Tidak ada penulisan lewat BROM, Preloader atau EDL. Koneksi singkat dapat terlewat. Jika HP tidak merespons setelah pemeriksaan daya dan kabel, atau produsen memerlukan alat servis khusus, hubungi pusat servis resmi. Hasil simulasi tidak menjamin pemulihan perangkat nyata.
