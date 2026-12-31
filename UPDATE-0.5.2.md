# Nusantara Forge 0.5.2 Alpha

Windows 10/11 x64 • Riyzz

## Pembaruan Android Desktop

- [x] Jendela mengambang membuka daftar aplikasi HP dan menyiapkan jendela Windows terpisah untuk tiap paket yang dipilih.
- [x] Untuk aplikasi vertikal, setelan awal memakai layar Android virtual 720 × 1280 dengan 240 DPI dan jendela Ringkas yang disematkan di atas. Bingkai Windows dapat digeser dan diubah ukurannya.
- [x] Ukuran jendela Windows dan ukuran isi Android diatur terpisah. Mini, Ringkas dan Besar menyesuaikan ruang tersedia. Teks & ikon mengatur DPI layar virtual aplikasi tanpa mengubah DPI utama HP.
- [x] Sesi scrcpy memiliki tombol Mini, Kiri, Tengah, Kanan, Sematkan / lepas, Minimalkan dan Pulihkan. Posisi memperhitungkan area kerja monitor dan bingkai. Hanya jendela scrcpy yang dijalankan Forge pada sesi ini yang dikelola.
- [x] Pencarian paket mengenali nama TikTok dan TikTok Lite untuk beberapa ID paket yang dikenal.
- [x] Opsi Jendela di desktop Android tersedia jika scrcpy melaporkan dukungan --vd-desktop-mode. Fitur ini bergantung pada ROM. Jendela Windows terpisah tidak memerlukan opsi tersebut.
- [x] Ikuti Desktop mempertahankan pilihan ukuran fleksibel dari 0.5.1. Layar virtual menggunakan nilai DPI otomatis yang lebih kecil untuk tampilan mendatar.

## Cara mencoba

1. Selesaikan rekaman, tutup scrcpy dan Forge lama. Jalankan installer x64 atau ekstrak ZIP portable ke folder baru. Untuk flashdisk, biarkan portable.flag di samping Nusantara-Forge.exe dan salin ForgeData lama bila diperlukan.
2. Sambungkan HP, setujui USB debugging untuk PC yang dipercaya dan pilih perangkat. Periksa lokasi ADB dan scrcpy di Unduhan.
3. Buka Android Desktop lalu klik Jendela mengambang. Pilih Tegak, Ringkas dan Kecil (200) bila ikon masih terlalu besar. Ketik nama paket atau TikTok, lalu pilih aplikasi terpasang dari hasilnya.
4. Tarik bilah judul untuk memindahkan jendela. Bila masih terlalu besar, klik Mini di Sesi scrcpy. Gunakan Kiri dan Kanan untuk menata dua aplikasi. Keluar dari layar penuh dan pulihkan jendela yang diminimalkan sebelum mengatur posisinya.
5. Untuk mengganti ukuran teks, tutup jendela aplikasi, ubah Teks & ikon lalu buka lagi. Bila ingin memakai setelan virtual lama, pilih Ikuti Desktop.

## Batas Alpha

- Mirror mengikuti layar utama HP. Kontrol teks dan ikon berlaku untuk aplikasi di layar virtual terpisah.
- Sebagian aplikasi atau ROM membatasi layar kedua. Jika layar kosong, coba Ikuti Desktop atau Mirror. Beberapa paket tidak memiliki nama singkat. Gunakan ID paket jika perlu.
- Pengujian otomatis mencakup perhitungan ukuran, pemilihan opsi scrcpy, sesi dan antarmuka simulasi. Perilaku jendela, skala Windows dan aplikasi pada HP fisik perlu diuji langsung.
- Paket ini untuk pemasangan manual. Simpan salinan versi lama hingga selesai menguji.

[Dokumentasi layar virtual](https://github.com/Genymobile/scrcpy/blob/master/doc/virtual-display.md) · [Pengaturan jendela scrcpy](https://github.com/Genymobile/scrcpy/blob/master/doc/window.md)
