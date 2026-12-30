import type { T } from "./Tools";
export function scrub(s: string) {
  return s
    .replace(
      /(authorization\s*[:=]\s*|bearer\s+|(?:api[_-]?key|password|secret|token|imei\d?|android_id|(?:ro\.)?(?:boot\.)?serial(?:no|number)?)\b[\]"'\s:=\[]+)[^\r\n,;]+/gi,
      "$1[hidden]",
    )
    .replace(/\b(?:kn-|sk-|ghp_|github_pat_|hf_)[a-z0-9_-]{8,}/gi, "[key]")
    .replace(/[\w.+%-]+@[\w.-]+\.[a-z]{2,}/gi, "[email]")
    .replace(/\b(?:\d{1,3}\.){3}\d{1,3}(?::\d+)?\b/g, "[IP]")
    .replace(/\b(?:[a-f0-9]{2}:){5}[a-f0-9]{2}\b/gi, "[MAC]")
    .replace(/(\b[A-Z]:[\\/]Users[\\/])[^/\\\r\n]+/gi, "$1[user]")
    .replace(
      /\b[\w.-]+(?=\s+(?:device|unauthorized|offline|sideload|fastboot)\b)/g,
      (w) => (w.length > 5 && /\d/.test(w) ? "[device]" : w),
    )
    .replace(/\b\d{14,17}\b/g, "[id]");
}
export type Finding = {
  title: string;
  advice: string;
  page: number;
  cmd?: string;
  meaning?: string;
};
export function diagnose(s: string, t: T): Finding | null {
  const entries: [
    RegExp,
    string,
    string,
    string,
    number,
    string?,
    string?,
    string?,
  ][] = [
    [
      /unauthorized|belum diizinkan/i,
      "ADB · Unauthorized",
      "PC belum mendapat izin. Buka kunci HP, cek sidik jari komputer, lalu izinkan USB debugging jika ini PC milikmu. Pindai lagi.",
      "Unlock the phone, verify the computer fingerprint and approve USB debugging only on your own PC. Rescan.",
      5,
    ],
    [
      /offline|disconnected|no devices|not found.*device|device not found|tidak terdeteksi|nggak kedeteksi/i,
      "USB · Offline",
      "Gunakan kabel data langsung ke PC. Cek pilihan USB, lalu pindai antarmuka yang sesuai di Driver Manager. ADB dan Fastboot bisa memakai driver berbeda.",
      "Try a direct data cable, check USB mode and scan Driver Manager. Fastboot and ADB can use different drivers.",
      10,
    ],
    [
      /code\s*28|missing driver|driver belum|driver unavailable/i,
      "Windows · Code 28",
      "Driver hilang atau belum dikenali. Pilih antarmuka HP di Driver Manager lalu Cari driver. Cocokkan ID hardware dan penerbit.",
      "Select the phone interface in Driver Manager and find drivers. Check the hardware ID and publisher.",
      10,
    ],
    [
      /code\s*(10|43)|usb descriptor/i,
      "USB · Windows",
      "Windows gagal memulai perangkat. Coba port dan kabel lain. Catat kode di Device Manager sebelum mengganti driver.",
      "Windows could not start the device. Try a different port and cable. Record the device error before changing drivers.",
      10,
    ],
    [
      /hard\s?brick|brom\b|mediatek preloader|edl\s*9008|qdloader|mati total/i,
      "Rescue Center · USB",
      "Pantau USB di tab Hardbrick. Port khusus hanya membantu identifikasi. Jangan tulis firmware berdasarkan ID USB. Gunakan dukungan resmi sesuai model.",
      "Monitor USB in Hardbrick. A special port only helps identification. Never pick firmware by USB ID. Contact official support for the exact model.",
      13,
    ],
    [
      /bootloop|stuck (at )?logo|gagal boot|dm-verity|device is corrupt|no bootable/i,
      "Boot · Verifikasi",
      "Gejala ini belum membuktikan penyebabnya. Jangan format atau ganti slot. Catat perubahan terakhir, model dan build. Jika Fastboot sudah terhubung, baca slot aktif lalu cocokkan dengan cadangan.",
      "Do not format or switch slots. Record the last change, model and build. In Fastboot, check the active slot against your backup. The cause is unconfirmed.",
      13,
      "getvar current-slot",
      "Membaca slot aktif di Fastboot tanpa mengubahnya.",
      "Reads the active Fastboot slot without changing it.",
    ],
    [
      /bootloader locked|flashing is not allowed|locked or unknown|unknown partition|partition.*does not exist/i,
      "Fastboot · Target",
      "Hentikan penulisan. Periksa status bootloader, nama partisi, dukungan A/B dan model melalui Baca partisi. Jangan menebak target.",
      "Stop writes. Read partitions to check the lock state, partition, A/B layout and model. Never guess the target.",
      8,
      "getvar product",
      "Membaca kode produk dari bootloader.",
      "Reads the bootloader product code.",
    ],
    [
      /mismatch|hash.*fail|sha-?256.*(beda|gagal)|invalid image|header|truncated|conflicts with|downgrade|incremental/i,
      "Firmware · Validasi",
      "Jangan flash. Periksa ukuran, header, slot, kode perangkat, region dan build. Bandingkan SHA-256 dengan hash resmi vendor. Jika ragu hentikan.",
      "Stop. Verify file size, header, slot, codename, region and build. Compare SHA-256 with the OEM digest.",
      8,
    ],
    [
      /sideload|full ota|apply update/i,
      "Recovery · OTA",
      "Pakai full OTA resmi yang cocok. Di recovery bawaan pilih Apply update from ADB jika tersedia. Keberhasilan instalasi ditentukan di layar HP.",
      "Use a matching full OTA and stock recovery’s Apply update from ADB when available. Verify installation on the phone.",
      8,
    ],
    [
      /insufficient_storage|no space left|storage full|memori penuh/i,
      "Storage",
      "Ruang mungkin habis. Cek kapasitas /data dan ruang kosong Windows. Cadangkan sebelum menghapus file sendiri.",
      "Check free space on /data and Windows. Back up before removing files.",
      2,
      "shell df -h /data",
      "Melihat kapasitas data Android.",
      "Checks Android data capacity.",
    ],
    [
      /install_failed|signature.*incompatible|parse_failed/i,
      "Android · APK",
      "Periksa kode INSTALL_FAILED, versi Android, ABI, tanda tangan dan kelengkapan split APK. Jangan langsung hapus aplikasi lama.",
      "Check the INSTALL_FAILED code, Android version, ABI, signature and split APKs. Keep existing data.",
      3,
      "shell getprop ro.product.cpu.abi",
      "Membaca arsitektur CPU Android.",
      "Reads Android CPU ABI.",
    ],
    [
      /scrcpy|encoder|codec|virtual display|layar.*(hitam|kepotong)|black screen/i,
      "Android Desktop",
      "Pilih Pas layar, 720p dan 30 FPS. Coba Mirror tanpa audio. Jika Mirror bekerja, cek dukungan ROM untuk layar virtual dan versi scrcpy.",
      "Try Fit to screen, 720p and 30 FPS. Mirror with audio off. If only virtual display fails, verify ROM and scrcpy support.",
      1,
    ],
    [
      /kernel panic|watchdog|ramoops|kernel.*(crash|error)/i,
      "Kernel",
      "Simpan log kegagalan dan catat build sebelum perubahan terakhir. Versi kernel saja tidak memastikan kecocokan image.",
      "Save the failure log and last known good build. A kernel version alone cannot prove image compatibility.",
      0,
      "shell uname -r",
      "Membaca versi kernel yang aktif.",
      "Reads the running kernel version.",
    ],
    [
      /fatal exception|force close|anr in |androidruntime|crash/i,
      "Android · Crash",
      "Cari baris Caused by dan nama paket. Periksa izin dan versi aplikasi. Simpan potongan log sebelum mengubah data.",
      "Find the Caused by line and package. Check app permissions and version. Keep the log before changing data.",
      3,
      "shell logcat -d -b crash -t 40",
      "Membaca maksimal 40 baris log crash. Log bisa berisi data pribadi.",
      "Reads up to 40 crash lines. They may contain private data.",
    ],
    [
      /permission denied|access denied|operation not permitted/i,
      "Android · Izin",
      "Akses ditolak. Periksa izin dan lokasi tujuan. Gunakan folder Download pengguna. Beberapa data sistem dibatasi oleh Android.",
      "Check permissions and destination. Try the user Download folder. Android restricts system data.",
      2,
    ],
    [
      /kode perangkat|codename|ro.product.device|info hp/i,
      "Android · Model",
      "Catat kode dari Ringkasan dan cocokkan dengan informasi produsen sebelum memilih firmware.",
      "Compare the Overview device code with the manufacturer information before selecting firmware.",
      0,
      "shell getprop ro.product.device",
      "Membaca kode perangkat yang dilaporkan ROM.",
      "Reads the ROM device code.",
    ],
    [
      /current-slot|slot aktif/i,
      "Fastboot · A/B",
      "Pemeriksaan ini hanya membaca slot aktif saat HP berada di Fastboot.",
      "Read the active slot while connected to Fastboot.",
      8,
      "getvar current-slot",
      "Membaca slot, tanpa menulis partisi.",
      "Reads the slot without writing.",
    ],
    [
      /adb devices|^devices$/i,
      "ADB · devices",
      "Menampilkan daftar perangkat beserta serial dan status koneksi. Status device berarti ADB siap. Unauthorized berarti izin belum diberikan.",
      "Lists device serials and states. Device means ready. Unauthorized means approval is needed.",
      5,
    ],
    [
      /firmware|android boot|vendor boot|ota payload/i,
      "Firmware · Pemeriksaan",
      "Bandingkan kode perangkat dan build dengan sumber vendor. Ukuran dan header saja tidak membuktikan kompatibilitas. Periksa hash dan slot sebelum melanjutkan.",
      "Compare device and build with the OEM source. Size and header alone cannot establish compatibility. Check digest and slot.",
      8,
    ],
    [
      /getprop|shell uname|df -h|logcat/i,
      "ADB · Shell",
      "getprop membaca properti Android, uname membaca versi kernel, df melihat ruang penyimpanan dan logcat membaca log. Periksa argumen lengkap sebelum menjalankan.",
      "getprop reads properties, uname shows kernel details, df checks storage and logcat reads logs. Review all arguments before running.",
      4,
    ],
    [
      /\b(flash|erase|format|wipe|set_active|unlock|fastboot -w)\b/i,
      "Fastboot · Risiko",
      "Perintah ini dapat mengubah konfigurasi boot atau menghapus data. Jangan tempel perintah dari AI untuk dijalankan. Periksa cadangan dan panduan vendor.",
      "This can change boot configuration or erase data. Never execute model-generated writes. Check backups and vendor instructions.",
      8,
    ],
  ];
  const e = entries.find((x) => x[0].test(s));
  return e
    ? {
        title: e[1],
        advice: t(e[2], e[3]),
        page: e[4],
        cmd: e[5],
        meaning: e[6] && t(e[6], e[7]!),
      }
    : null;
}
