// Keep the search index local and limited to tools. Do not index device history or chat.
const phrases: Record<number, string[]> = {
  0: ["beranda", "home", "dashboard", "ringkasan", "overview", "mulai"],
  1: [
    "android desktop",
    "buka desktop",
    "taskbar",
    "dock",
    "launcher",
    "android dex",
    "wallpaper",
    "jendela mini",
    "aplikasi mengambang",
    "jendela windows",
    "floating windows",
    "tiktok",
    "layar kebesaran",
    "ikon terlalu besar",
    "huruf besar",
    "layar terlalu besar",
    "layar kecil",
    "samsung dex",
    "scrcpy",
    "mirror",
    "tampilkan layar HP",
    "layar kepotong",
    "jendela fleksibel",
    "layar virtual",
    "virtual display",
    "dpi",
    "bitrate",
    "mirroring",
    "jendela aplikasi",
    "layar terbalik",
    "salah ukuran",
    "layar hp ke laptop",
    "rekam mp4",
    "hanya lihat",
    "layar terpotong",
    "jendela mengambang",
    "rekam layar",
    "screen record",
    "screenshot",
    "screen cropped",
    "resolusi",
    "fullscreen",
    "fps",
  ],
  2: [
    "berkas",
    "files",
    "kirim file",
    "transfer foto",
    "push pull",
    "upload download file",
    "salin file ke laptop",
  ],
  3: [
    "apps",
    "aplikasi",
    "install apk",
    "pasang apk",
    "hapus aplikasi",
    "uninstall",
    "paket",
  ],
  4: ["terminal", "cmd", "shell", "perintah adb", "command line", "getprop"],
  5: [
    "adb",
    "fastboot",
    "koneksi",
    "pair wireless",
    "usb debugging",
    "wifi",
    "reboot",
    "unauthorized",
    "belum diizinkan",
    "adb offline",
    "izin debugging",
  ],
  6: [
    "unduhan",
    "downloads",
    "download tools",
    "magisk",
    "kernel su",
    "platform tools",
    "download adb",
    "download scrcpy",
    "unduh adb",
  ],
  7: ["bantuan", "help", "cara pakai", "getting started", "panduan awal"],
  8: [
    "flash",
    "flash boot",
    "flash os",
    "firmware",
    "full ota",
    "sideload",
    "pasang rom",
    "instal ulang os",
    "flash image",
  ],
  9: ["pembaruan", "update", "versi baru", "upgrade forge"],
  10: [
    "driver",
    "usb driver",
    "driver windows",
    "hp tidak terdeteksi",
    "hp tidak terbaca",
    "device not found",
    "kode 28",
    "code 43",
    "usb tidak dikenali",
    "hp tidak konek",
    "adb tidak terbaca",
  ],
  11: ["riwayat", "history", "activity log", "aktivitas"],
  12: ["ai", "chat", "tanya ai", "analisis error", "ask online", "asisten"],
  13: [
    "rescue",
    "bootloop",
    "boot loop",
    "mentok logo",
    "stuck di logo",
    "stuck on logo",
    "boot gagal",
    "hp mati",
    "mati total",
    "hardbrick",
    "brom",
    "edl",
    "layar hitam",
    "restart terus",
    "brick",
    "boot failure",
    "dm verity",
  ],
  14: [
    "kesehatan hp",
    "device health",
    "info hp",
    "suhu",
    "temperature",
    "baterai",
    "battery",
    "root",
    "ram",
    "sensor",
    "kamera",
    "camera",
    "cpu",
    "gpu",
    "log crash",
    "penyimpanan",
    "storage",
    "layar sentuh",
    "audio",
    "spek hp",
  ],
  15: [
    "recovery",
    "orange fox",
    "twrp",
    "lineage os",
    "stock recovery",
    "recovery bawaan",
    "download orangefox",
  ],
  16: [
    "peta partisi",
    "partitions",
    "vbmeta",
    "super",
    "boot",
    "kernel",
    "slot a b",
    "treble",
    "gsi",
    "vendor boot",
    "init boot",
  ],
  17: [
    "backup",
    "cadangkan",
    "cadangan",
    "backup apk",
    "proyek",
    "project",
    "rom",
    "foto video",
    "snapshot",
    "catatan",
  ],
  18: [
    "file lab",
    "sha256",
    "checksum",
    "hash",
    "xml",
    "hex",
    "payload",
    "img",
    "apk signature",
    "tanda tangan apk",
    "zip",
    "duplikat",
    "compare",
    "ekstrak",
  ],
  19: [
    "belajar",
    "simulasi",
    "tutorial",
    "latihan",
    "kamus",
    "pemula",
    "academy",
    "glossary",
  ],
  20: [
    "preferensi",
    "pengaturan",
    "plugin",
    "settings",
    "ukuran teks",
    "notifikasi",
    "font",
  ],
};
function normalize(input: string) {
  return input
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .replace(/\b(gak|nggak|ngga|ga|gk|tak)\b/g, "tidak")
    .replace(/\b(kebaca|terbaca|kedetect|kedetek|kedeteksi)\b/g, "terdeteksi")
    .replace(/\b(hape|handphone|ponsel)\b/g, "hp")
    .replace(
      /\b(di|saat|yang|saya|gua|gue|mau|cara|biar|kenapa|kok|bisa|tolong)\b/g,
      " ",
    )
    .replace(/\s+/g, " ")
    .trim();
}
export function findTools(
  query: string,
  titles: string[],
  descriptions: string[],
) {
  const key = normalize(query),
    compact = key.replaceAll(" ", "");
  const words = key.split(" ");
  return titles
    .flatMap((title, id) => {
      if (!phrases[id]) return [];
      if (!key) return [{ id, score: 1 }];
      const label = normalize(title),
        aliases = phrases[id].map(normalize);
      const haystack = [label, ...aliases, normalize(descriptions[id])].join(
        " ",
      );
      const exact = aliases.some((a) => a.replaceAll(" ", "") === compact);
      const score =
        label === key
          ? 100
          : exact
            ? 90
            : label.startsWith(key)
              ? 80
              : aliases.some((a) => a.startsWith(key))
                ? 70
                : haystack.includes(key)
                  ? 60
                  : words.every((w) => haystack.includes(w))
                    ? 50
                    : aliases.some((a) =>
                          a.replaceAll(" ", "").includes(compact),
                        )
                      ? 40
                      : 0;
      return score ? [{ id, score }] : [];
    })
    .sort((a, b) => b.score - a.score || a.id - b.id)
    .map((r) => r.id);
}
