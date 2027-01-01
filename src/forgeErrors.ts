type Translate = (id: string, en: string) => string;

export function displayFailure(raw: string, t: Translate) {
  const phases = Array.from(raw.matchAll(/^FD\/([a-z]+) API (\d+)\s*$/gm));
  const last = phases.at(-1);
  const phase = last?.[1] || "start";
  if (raw === "FD/transfer")
    return {
      message: t(
        "Salinan Forge Display di HP tidak lengkap. Cek kabel dan Platform Tools.",
        "Incomplete helper transfer. Check USB and Platform Tools.",
      ),
      code: "FD/transfer",
      detail: "",
    };
  const code = "FD/" + phase + (last ? " · API " + last[2] : "");
  const detail = (
    raw.match(/^FD\/error (.+)$/m)?.[1] ||
    raw.replace(/^FD\/[a-z]+ API \d+\s*$/gm, "").trim()
  ).slice(0, 270);
  const cause = (message: string) => ({ message, code, detail });
  if (
    /device offline|unauthorized|no devices|device .* not found|ADB timeout/i.test(
      raw,
    )
  )
    return cause(
      t(
        "Koneksi ADB terputus. Sambungkan ulang HP dan cek izin USB debugging.",
        "Reconnect the phone and check USB debugging authorization.",
      ),
    );
  if (
    /ApplicationSharedMemory/.test(raw) ||
    phase === "context" ||
    phase === "boot"
  )
    return cause(
      t(
        "Forge Display gagal dimulai di Android. Coba lagi dengan Setelan. Jika tetap gagal, catat kode ini.",
        "Forge Display could not start on Android. Try Settings and note this code if it fails again.",
      ),
    );
  if (/Launcher unavailable|Activity class .*does not exist/.test(raw))
    return cause(
      t(
        "Aplikasi ini tidak punya pintasan yang bisa dibuka. Coba Setelan.",
        "This app has no available launcher. Try Settings.",
      ),
    );
  if (/SecurityException|Permission Denial|not allowed to launch/i.test(raw))
    return cause(
      t(
        "Android menolak akses. Coba Setelan untuk memeriksa apakah hanya aplikasi ini yang dibatasi.",
        "Android denied access. Try Settings to check if only this app is restricted.",
      ),
    );
  if (
    phase === "display" ||
    phase === "launch" ||
    /Virtual display unavailable/.test(raw)
  )
    return cause(
      t(
        "Gagal membuka layar kedua. Tutup jendela lain, lalu coba Setelan.",
        "Could not open a secondary screen. Close other windows and try Settings.",
      ),
    );
  if (phase === "stream")
    return cause(
      t(
        "Kiriman gambar terhenti. Periksa koneksi HP, lalu coba lagi.",
        "The image stream stopped. Check the phone connection and retry.",
      ),
    );
  if (/aborted|invalid display|failed to fill whole buffer/i.test(raw))
    return cause(
      t(
        "Proses Forge Display di HP berhenti sebelum mengirim gambar. Coba sambungkan ulang ADB.",
        "The phone stopped Forge Display before sending frames. Reconnect ADB and retry.",
      ),
    );
  return {
    message: detail || t("Sesi berakhir.", "Session ended."),
    code,
    detail: "",
  };
}
