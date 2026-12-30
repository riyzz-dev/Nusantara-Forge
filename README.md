# Nusantara Forge · 0.4.0 Alpha
Riyzz · Windows 10/11 x64 · Rust, Tauri 2, React dan TypeScript

Toolkit Windows untuk ADB, Fastboot, pengelolaan perangkat dan Android Desktop berbasis scrcpy. Flash Center masih eksperimental.

[Build Windows](https://github.com/riyzz-dev/Nusantara-Forge/actions) · [Rilis](https://github.com/riyzz-dev/Nusantara-Forge/releases)

## Update 0.4.0 Alpha

Buka **Rescue Center** untuk diagnosis tanpa menulis partisi. Gunakan tombol **Pantau 30 dtk** untuk mengamati USB Windows dan waktu nyala Android yang mengizinkan ADB. Baca [checklist dan petunjuk pemulihan](UPDATE-0.4.0.md).

- **Bootloop** menampilkan mode, data boot, platform dan slot yang dilaporkan. Dua penurunan uptime lebih dari satu detik pada serial yang sama menghasilkan peringatan dugaan bootloop. Restart manual juga bisa memicunya.
- **Hardbrick** memeriksa daftar perangkat USB aktif lewat Windows Configuration Manager kira-kira setiap 500 ms saat pemantauan aktif. Mode yang dikenali adalah MediaTek BROM (0E8D:0003), Preloader (0E8D:2000) dan Qualcomm EDL (05C6:9008). Tanda ini berlaku pada tingkat antarmuka. Daftar masalah driver dapat mencakup perangkat lain. Tidak ada penulisan pada port ini.
- **Firmware** membaca file lokal, membandingkan SHA-256 yang diberikan, mengecek struktur IMG dan menyaring metadata OTA. Hanya draf OTA yang sesuai yang dapat diteruskan ke pemeriksaan Flash Center. Pastikan sendiri asal hash, varian perangkat, region, build dan cadangan data sebelum melanjutkan.
- **Driver** memakai Driver Manager. Pilih antarmuka yang tepat dan tinjau penerbit sebelum menyetujui pemasangan.
- **Forge AI** menganalisis pola error di PC, dengan opsi membaca maksimum 120 baris log sistem dan crash. Draf ringkasan tidak menyertakan log mentah. Kiriman online memerlukan pratinjau dan konfirmasi.

Sumber teknis untuk pemelihara meliputi [Windows Configuration Manager](https://learn.microsoft.com/en-us/windows/win32/api/cfgmgr32/nf-cfgmgr32-cm_get_device_id_listw), [MediaTek](https://mediatek.gitlab.io/aiot/rity/meta-rity/getting-started/flashing.html), [Preloader USB](https://rxtx.org/device/0e8d-2000-mt65xx-preloader), [referensi USB EDL](https://docs.radxa.com/en/dragon/q6a/getting-started/install-system/usb-system/set-edl-variable) dan [Android Fastbootd](https://source.android.com/docs/core/architecture/bootloader/fastbootd).

## Update 0.3.2

- [x] Kenari siap dipilih di **Forge AI → Pengaturan**. Simpan API key milikmu satu kali dengan **Simpan key**. Pilih **Online** di Diagnosis untuk memakai Kenari.
- [x] Wizard pemasangan baru dengan bahasa Indonesia dan Inggris.
- [x] Pilih **Update sekarang** atau **Nanti** saat rilis yang lebih baru tersedia.

[Catatan update dan petunjuk pemasangan](UPDATE-0.3.2.md)

## Update 0.3.1

### Pembaruan

- [x] **Forge AI baru** dengan diagnosis offline dan panduan interaktif.
- [x] Panel kanan, halaman AI dan jendela mengambang.
- [x] Model lokal Qwen opsional dan koneksi server online pilihan pengguna.
- [x] Penyaringan log, pratinjau kiriman dan chat tanpa riwayat permanen.
- [x] Logo perangkat asli di Ringkasan dan Driver Manager.
- [x] Perbaikan Android Desktop, Flash Center dan Pembaruan.

[Lihat checklist lengkap dan status pengujian](UPDATE-0.3.1.md) · [Sumber logo](BRANDS.md)

## Mulai menggunakan Forge AI

1. Pilih **Forge AI → Diagnosis**. Coba `ADB unauthorized` atau buka tombol Forge AI di samping error. Diagnosis mengenali pola umum secara lokal. Gunakan tab Panduan untuk berpindah ke menu terkait. Tombol ikon USB meminta izin sebelum membaca info HP. Perintah pemeriksaan bawaan dapat disiapkan di Terminal, lalu perlu ditinjau dan dikonfirmasi sendiri.
2. Untuk percakapan offline, buka **Unduhan → Unduh AI**. [Qwen 2.5 0.5B Instruct Q4_K_M](https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct-GGUF) berukuran 491 MB dan [llama.cpp b13801 CPU x64](https://github.com/ggml-org/llama.cpp/releases/tag/b13801) sekitar 28 MB. Sisakan ruang tambahan di folder sementara Windows. Forge mencocokkan ukuran dan SHA-256 unduhan bawaan. File parsial bisa dilanjutkan bila server mendukungnya. Lokasi bawaan portable mengikuti ForgeData. Pilih ulang folder khusus jika huruf drive berubah. Untuk model lain, pilih GGUF tepercaya yang cocok untuk percakapan. File impor tidak diverifikasi terhadap katalog.
3. Pada laptop RAM 4 GB, coba CPU Auto, satu pertanyaan singkat dan batas 128 token. Mesin dimuat per pertanyaan dan dihentikan sesudah menjawab. Proses dibatasi lewat Windows Job Object, pemetaan file dan cache sistem dapat memakai memori tambahan. Model kecil bisa salah atau lambat. Masukan lokal dibatasi 1.450 karakter termasuk instruksi. Istilah teknis bisa tetap berbahasa Inggris.
4. Auto mendahulukan diagnosis bawaan lalu model lokal. Layanan online bersifat opsional. Jika tidak ada model lokal, Forge bisa menawarkan pratinjau untuk server yang sudah diatur. Kenari memakai rute gratis otomatis. Untuk server lain, isi alamat lengkap HTTPS berakhiran /chat/completions, nama model dan kunci bila diperlukan. Pakai server kompatibel OpenAI yang diizinkan untukmu. Tidak ada akun atau kredit bersama. Forge tidak membeli kredit dan tidak bisa memastikan batas biaya server eksternal. Untuk menjamin tanpa biaya API, gunakan diagnosis atau GGUF lokal.
5. Lampiran teks TXT, LOG, XML dan JSON dibatasi 5 MiB dan diringkas menjadi cuplikan. Gambar PNG, JPEG dan WebP memerlukan server dengan model visual. Periksa pratinjau teks dan sensor gambar sendiri. Penyaringan identitas bisa terlewat. Online mengirim satu pertanyaan dan lampiran saat dikonfirmasi. Server tujuan bisa mencatat data. Jawaban AI tidak memiliki akses eksekusi. Forge tidak menyimpan chat ke disk. Kunci Kenari tersimpan di Windows Credential Manager pada akun dan PC ini. Key tetap ada setelah aplikasi dihapus. Gunakan **Hapus dari Windows** sebelum menghapus aplikasi jika perlu. Untuk mencabut akses, hapus juga key di dasbor Kenari. Kunci server lain hanya ada selama sesi berjalan.
6. **Pembaruan → Periksa & pasang** tersedia saat ada Stable lebih baru di repositori resmi. Jalur ini memerlukan rilis GitHub immutable dan SHA-256 aset portable di API GitHub, dengan persetujuan terpisah sebelum mengganti EXE. Jika syarat tidak terpenuhi, unduh paket dari halaman rilis. Sumber khusus tetap memerlukan manifest dan tanda tangan Ed25519. Pilih **Nanti** untuk menunda sampai Forge dibuka kembali. Draf tidak memicu dialog. Alpha dan Beta publik dibuka lewat GitHub Releases.

Sumber pembaruan GitHub yang dituju adalah `riyzz-dev/Nusantara-Forge`. Forge memeriksa nomor versi rilis publik saat dibuka. Pilih **Pembaruan → GitHub Releases** untuk membuka unduhan resmi. Pengaturan lama yang tersimpan tetap dipakai. Untuk kembali ke sumber bawaan, gunakan Reset. Untuk berhenti memeriksa saat startup, hapus centang cek otomatis lalu klik Simpan & cek.

## Panduan 0.3.2 Alpha

Kode Forge gratis dengan lisensi MIT. Versi ini untuk pengujian. Mulai dari Ringkasan dan Mirror. Uji koneksi sebelum mencoba operasi yang mengubah HP.

- **Ringkasan** memindai perangkat setiap 5 detik saat terlihat dan jeda selama operasi tertentu. Pilih serial tujuan. Catat model, kode ro.product.device, build dan slot. Data CPU, GPU dan kernel bergantung pada izin ROM. Riwayat menyimpan hingga 100 aktivitas lokal, bisa dinonaktifkan dan dihapus. Periksa log sebelum membagikannya.
- **Driver Manager** memindai USB Windows saat dibuka. Pilih antarmuka HP lalu Cari driver untuk mencocokkan ID hardware di Windows Update. Code 28 berarti driver belum tersedia. Jika ada pembaruan dengan lisensi yang telah diterima, gunakan Unduh & pasang lalu setujui UAC hanya setelah memeriksa sumber. Windows mengatur lokasi unduhan pembaruan. Jika tidak tersedia, buka situs resmi merek lewat katalog. Windows yang layanan Update atau PowerShell-nya dihapus mungkin tidak mendukung fungsi ini.
- **Google USB** menyediakan paket r13 untuk perangkat yang cocok. Baca lisensi di halaman resmi, pilih folder, lalu tunggu pemeriksaan SHA-256 dan ekstraksi. Pilih INF dari paket lengkap untuk instalasi lokal. Backup mengekspor driver OEM ke folder yang dipilih. Untuk memulihkannya pilih INF dari hasil ekspor. Driver terpasang pada Windows di PC itu. Jika verifikasi belum pasti atau perlu restart, ikuti petunjuk lalu pindai ulang.
- **Android Desktop → Muat aplikasi** menampilkan nama paket. Klik aplikasi yang memiliki launcher untuk membuka jendela Windows terpisah lewat scrcpy dengan dukungan new-display dan start-app. Pindah dan ubah ukuran dari bingkai Windows. Coba 720p dan 30 FPS, satu jendela dulu. Fitur ini bergantung pada layar virtual ROM dan izin aplikasi. Samsung DeX asli tidak disertakan.
- **Flash Center → Periksa berkas** membaca IMG, ZIP, TGZ, GZ berisi tar, BIN, XML dan TXT termasuk scatter. Pratinjau terbatas. Folder atau seret file di tab Fastboot untuk mencocokkan nama IMG. Pilih manual bila ada beberapa kandidat. Penulisan tetap satu target per konfirmasi.
- **Flash Center → Full OTA** mengirim paket lewat ADB sideload untuk perangkat dengan recovery bawaan yang mendukungnya. Cadangkan data, cocokkan region dan build perangkat, ambil full OTA ZIP serta SHA-256 dari vendor. Di recovery pilih Apply update from ADB, lalu pilih serial sideload di Forge. Masukkan kode perangkat yang dicatat dan hash vendor. Klik Periksa. Metadata ZIP harus mencantumkan kode dan build. Paket dengan tanda incremental, wipe atau downgrade ditolak. Periksa identitas HP sendiri, karena kode yang dimasukkan tidak dibaca dari recovery. Periksa ulang sebelum menyetujui. Jangan cabut kabel. Pastikan recovery menyatakan instalasi berhasil sebelum reboot. Transfer selesai saja belum menjamin OS terpasang. Jika syarat tidak terpenuhi, hentikan dan gunakan panduan resmi produsen.
- Tidak mendukung flash via Odin, EDL, BROM, scatter atau perangkat mati total. Dukungan khusus vendor memerlukan validasi per model.

## Perubahan 0.2.2

- Pemindaian ADB dan Fastboot ditangani terpisah. Jika salah satu gagal, perangkat dari alat lain tetap terlihat. Buka kembali jendela Ringkasan atau ADB & Fastboot untuk memindai ulang.
- Ringkasan menampilkan chipset dan slot jika tersedia, serta petunjuk untuk status offline dan unauthorized.
- Pemantauan berjalan hanya di Ringkasan yang terlihat, dengan satu permintaan aktif per sesi. Pemeriksaan dilanjutkan setelah error sementara. Log terminal dibatasi hingga 60 entri dan 262.144 karakter per perangkat untuk empat perangkat terakhir.
- Unduhan biasa tersedia melalui GitHub Releases. Instalasi dari sumber khusus hanya untuk rilis dengan manifest bertanda tangan yang lolos pemeriksaan kunci tepercaya. Jangan menggunakan installer sebagai forge-update.exe.

## Pindah dari 0.1.0, 0.2.0 atau 0.2.1
Tutup Forge dan scrcpy. Untuk portable, ekstrak ZIP baru ke folder baru dan salin folder ForgeData lama ke sebelah EXE baru. Simpan salinan versi lama sampai versi baru berhasil diuji. Untuk installer, gunakan lokasi instalasi sebelumnya. Installer dan portable punya lokasi data berbeda.

Forge mencari executable di folder pilihan tersimpan, direktori data, folder EXE, subfolder platform-tools dan scrcpy, tools, lokasi data lokal, Android SDK, WinGet dan PATH. Deteksi berdasarkan keberadaan file, tidak membuktikan keaslian atau kesehatan binary. Periksa lokasi yang ditampilkan. Untuk instalasi khusus, pilih folder secara manual. Forge tidak memindai seluruh disk. Jika dua executable Platform Tools sudah ada, atau scrcpy tersedia, unduhan terkait dinonaktifkan. Magisk dan KernelSU tetap unduhan APK manual.

Di Android Desktop, pilih Pas layar (default), Layar penuh, atau Ukuran bawaan, lalu buka sesi baru. Pas layar memberi ruang untuk bingkai dan taskbar. Bilah hitam mungkin muncul untuk menjaga proporsi gambar. Resolusi virtual otomatis menjadi 1280×720. Resolusi dan ukuran jendela bisa diatur terpisah.

## Pembaruan mulai 0.2.1
Versi 0.1.0 dan 0.2.0 perlu diperbarui manual satu kali. Untuk portable, setelah membuat cadangan kamu juga bisa mengekstrak paket portable ke dalam folder lama dan mengganti file aplikasi. Biarkan ForgeData tetap ada. Tidak perlu mengunduh ulang Platform Tools atau scrcpy yang masih tersedia.

Pada versi 0.2.1 belum ada server rilis bawaan. Untuk sumber bertanda tangan, gunakan langkah berikut. Tanpa sumber, aplikasi tetap berfungsi. Forge tidak membaca percakapan atau file baru dari ChatGPT.

1. Buka Pembaruan. Pilih folder lokal yang berisi forge.json dan forge-update.exe dari penerbit tepercaya, atau masukkan pemilik/repo GitHub publik dengan kedua aset tersebut di rilis Latest.
2. Tempel kunci publik Ed25519 penerbit (64 karakter heksadesimal). Verifikasi kunci lewat saluran tepercaya terpisah. Jangan memasukkan private key atau mengganti kunci atas permintaan file unduhan. Pengaturan ini tersimpan di profil WebView2 per PC. Pilih ulang folder jika huruf drive berubah.
3. Klik Simpan & cek. Jika diaktifkan, Forge memeriksa saat aplikasi dibuka. Pemberitahuan muncul di dalam aplikasi. Versi baru hanya dipasang dengan persetujuanmu. Tutup scrcpy, hentikan pekerjaan, pastikan tersedia ruang kosong sedikitnya 200 MB dan jangan cabut drive.
4. Forge memeriksa versi, tanda tangan, ukuran dan SHA-256. Helper mengganti EXE di folder yang sama, mempertahankan pengaturan dan tools lalu membuka aplikasi. Jika aplikasi gagal dimulai atau tidak mengirim tanda siap dalam 45 detik, helper mencoba mengembalikan EXE sebelumnya. Pemulihan tidak mencakup kegagalan setelah tanda siap, mati listrik, kerusakan drive atau perubahan data pengguna.
5. Jika terjadi kegagalan dan Forge tidak bisa dibuka, tutup semua proses Forge lalu gunakan paket lama yang disimpan atau salin file berakhiran .exe.previous ke nama EXE semula setelah menyimpan salinan file yang bermasalah. Simpan WebView2Loader.dll bersama EXE. Untuk perubahan DLL atau runtime, gunakan paket lengkap yang sesuai.

## Menyiapkan rilis sendiri (pengembang)
Jalankan dari root source dengan Node.js 22. Gunakan direktori pribadi di luar repo untuk kunci. Buat sekali dan cadangkan secara aman. Jangan unggah file PEM atau menyimpannya di flashdisk publik.

    node scripts/release.mjs init "$HOME/forge-private.pem"

Untuk setiap rilis baru, naikkan versi di konfigurasi Tauri, Cargo, package.json dan UI, lalu build Windows x64. Tanda tangani hanya EXE aplikasi hasil build yang sudah diperiksa. Contoh PowerShell setelah build lokal dari source:

    node scripts/release.mjs sign "$HOME/forge-private.pem" "src-tauri/target/release/nusantara-forge.exe" release

Gunakan folder release sebagai sumber lokal. Untuk rilis online, unggah forge.json dan forge-update.exe sebagai aset GitHub Releases. Distribusikan isi public.txt lewat saluran tepercaya. Jangan menandatangani installer, ZIP, atau versi lama yang diberi nomor baru. Versi aplikasi harus sama dengan versi manifest dan menyertakan sinyal forge_ready. Script memakai versi src-tauri/tauri.conf.json. Push biasa ke main hanya membuat build. Commit persiapan v0.3.2 Alpha membuat draf. Pilih Alpha, Beta atau Stable saat membuat draf manual. Publikasi memerlukan tinjauan manual. Jika ingin membuat draf lewat GitHub Actions, pemilik repo bisa menyimpan isi PEM di Actions secret FORGE_SIGNING_KEY. Jangan masukkan ke source atau chat. Jalankan Windows x64 dari main secara manual dengan opsi draf. Tinjau hasil sebelum publikasi. Alternatifnya, simpan kunci offline dan tanda tangani secara lokal.

## Flash Center · eksperimental
Fitur ini menulis langsung ke partisi perangkat. Belum ada uji penulisan fisik. Gunakan Periksa saja bila tidak yakin. Simpan cadangan data dan image pemulihan dari build persis yang terpasang. Salah image dapat menyebabkan HP tidak bisa boot. Jangan lepas kabel atau matikan PC saat menulis.

- Untuk IMG diperlukan Fastboot dengan bootloader yang melaporkan unlocked=yes. Tidak ada pembukaan kunci, penulisan scatter, penulisan BROM, SP Flash Tool, format, penghapusan data, perubahan slot, atau reboot otomatis.
- Target tunggal boot, init_boot, vendor_boot atau recovery bila tersedia. Forge meminta has-slot, current-slot bila perlu dan partition-size dalam hex. Jika info tidak lengkap, operasi berhenti. Partisi A/B memakai slot aktif saja.
- Pilih .img lokal mentah hingga 512 MiB. Periksa hanya membaca. Cocokkan serial, produk, partisi, sumber firmware dan SHA-256 secara mandiri. Header dan ukuran hanya menyaring kesalahan dasar. Recovery dan boot bisa berbagi header. Hash bukan bukti kompatibilitas.
- Penulisan memerlukan centang, frasa yang sama dengan tampilan dan persetujuan dialog akhir. Aplikasi memeriksa ulang rencana serta hash sebelum menulis. Jika hasil tidak jelas, simpan log dan periksa kondisi perangkat sebelum tindakan lain.
- Tidak ada batas waktu paksa selama penulisan. Gunakan Fastboot dari Google yang tepercaya dan jangan jalankan alat lain pada HP yang sama.

## Mulai
1. Pasang Microsoft Edge WebView2 Runtime jika Windows belum memilikinya. https://developer.microsoft.com/microsoft-edge/webview2/
2. Portable — ekstrak seluruh ZIP ke folder baru di PC atau flashdisk. Jalankan Nusantara-Forge.exe bersama portable.flag dan WebView2Loader.dll jika ada. Jangan buka langsung di ZIP. Folder ForgeData berisi unduhan dan pilihan jalur tools. Profil WebView2 serta otorisasi ADB tetap berada di PC. Tutup sesi sebelum mencabut flashdisk.
3. Installer — jalankan Setup dan pilih folder kosong tersendiri. Buka Nusantara Forge dari Start. Versi installer menyimpan tools di %LOCALAPPDATA%\id.riyzz.nusantaraforge dan membiarkannya saat uninstall. Gunakan paket portable untuk berpindah PC.
4. Di Unduhan, klik Cek ulang. Jika muncul Dipakai, Forge menggunakan file yang terdeteksi. Jika tidak, pilih folder platform-tools yang berisi adb.exe dan fastboot.exe atau baca ketentuan Google lalu unduh. Lakukan hal serupa untuk scrcpy. Koneksi internet diperlukan untuk unduhan. Gunakan hanya folder tepercaya.
5. Di HP milikmu, aktifkan USB debugging dan setujui sidik jari PC pribadi. Pindai ulang setelah memasang kabel atau berpindah mode. Jika ada beberapa perangkat, pilih serial tujuan sebelum bekerja. Tunggu operasi selesai sebelum pindah perangkat. Matikan debugging setelah selesai.
6. Wi-Fi — gunakan jaringan pribadi. Masukkan IP dan port pairing beserta kode dari Wireless debugging di HP, klik pair. Ganti alamat dengan IP dan port koneksi utama, klik connect. Jangan membagikan kode.
7. Coba Terminal dengan shell getprop ro.product.model atau getvar product di fastboot. Perintah langsung berjalan pada perangkat terpilih setelah konfirmasi. Hindari perintah yang belum dipahami. Terminal mendukung satu perintah per eksekusi, riwayat sesi dan tombol panah. Tidak ada shell interaktif. Batas 45 detik untuk perintah umum, 30 menit untuk transfer dan instalasi.
8. Android Desktop membuka jendela scrcpy terpisah. Coba 1280x720, 30 FPS dan Mirror dahulu. Angka resolusi Mirror membatasi sisi terpanjang. Virtual display memakai ukuran yang dipilih. Audio, gamepad, clipboard, launcher dan multitasking mengikuti kemampuan HP dan scrcpy. Tutup jendela untuk menyelesaikan rekaman MP4.

## Batas Alpha
- Build lokal Windows x64 lintas platform, profil dev dengan aset produksi. Belum ditandatangani dan belum diuji langsung di Windows atau dengan HP fisik. Windows modifikasi mungkin kehilangan WebView2 atau driver. Tidak ada jaminan semua model berfungsi.
- Berkas mendukung daftar, masuk folder, unggah dan unduh di /sdcard dengan jalur folder sederhana. Belum dua panel atau drag and drop. Backup APK termasuk split APK yang dapat dibaca, tanpa data pribadi aplikasi. Install untuk satu APK biasa.
- Info su dan nama paket hanya indikator. Manager dapat disembunyikan. Treble, ABI dan slot adalah informasi mentah, tidak memastikan kecocokan GSI atau image. Magisk dan KernelSU hanya diunduh. Tidak ada pemasangan root otomatis.
- RAM dipantau per 6 detik, suhu berasal dari baterai. CPU, perangkat USB dan logcat diperiksa manual. Driver dipasang di Driver Manager setelah persetujuan. Pemindaian USB memerlukan pnputil yang mendukung /enum-devices.
- Terminal Fastboot terbatas pada informasi dan reboot. Penulisan hanya melalui Flash Center. Belum ada ganti slot, verifikasi kecocokan firmware, pemantauan GPU/FPS, desktop dengan taskbar sendiri, APK pendamping, preview layar terintegrasi, model 3D perangkat, atau tab terminal paralel. Teks teknis dan sebagian tombol tetap berbahasa Inggris.
- Gratis dengan lisensi MIT untuk kode Forge. Tidak ada premium di Alpha. Lisensi komponen pihak ketiga berlaku terpisah.

## Build
Windows x64 dengan Rust stable MSVC, Visual Studio Build Tools C++, Windows SDK, WebView2 dan Node.js 22. Dari root repo jalankan npm ci --legacy-peer-deps lalu npm run tauri dev atau npm run tauri build. File di src-tauri/target/release. Untuk GitHub Actions, taruh isi ZIP sumber termasuk .github di root repo. Push menjalankan workflow Windows x64. Artifacts berisi installer NSIS dan ZIP portable. Folder node_modules dan target tidak disertakan. setup.nsi untuk paket lokal MinGW saja, build GitHub menggunakan konfigurasi Tauri.

## Sumber unduhan
- https://developer.android.com/studio/terms
- https://developer.android.com/tools/releases/platform-tools
- https://github.com/Genymobile/scrcpy/releases
- https://github.com/topjohnwu/Magisk/releases
- https://github.com/tiann/KernelSU/releases

Forge menampilkan SHA-256 hasil unduhan dan membandingkan dengan digest GitHub jika tersedia. Platform Tools tidak memakai hash referensi terpisah. Paket Google USB Driver memakai hash SHA-256 yang ditetapkan di source. Periksa sumber sebelum memasang. Jangan kirim log yang berisi serial, alamat IP atau data pribadi.


## Tes dari root source
- rustc --edition 2021 --test src-tauri/src/checks.rs -o checks-test (jalankan hasil kompilasi).
- Setelah npm run build, jalankan python tests/ui.py dengan Playwright Python dan Chromium terpasang. Variabel CHROME opsional untuk lokasi Chromium. Tes memakai IPC simulasi dan membatalkan konfirmasi akhir. Tidak menghubungi HP.

Uji alur Rescue Center dengan Playwright Python dan Chromium lewat `python tests/rescue_ui.py` setelah `npm run build`. Pengujian memakai data simulasi dan tidak menghubungi HP. Pada Windows, `cargo test --locked --manifest-path src-tauri/Cargo.toml` juga menguji pembacaan inventaris USB.
