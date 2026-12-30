import { invoke } from "@tauri-apps/api/core";
import type { T } from "./Tools";

export type Device = { id: string; state: string; mode: string; name: string };
export type Usb = { id: string; mode: string | null; code: number | null };
export type Seen = Usb & { last: number; connected: boolean; count: number };
export type Fields = Record<string, string>;
export type Reading = {
  data: Fields;
  uptime?: number;
  restarts: number;
  samples: number;
  time: number;
};
export type Evidence = { name: string; action: string };

export function observe(old: Seen[], rows: Usb[], now: number): Seen[] {
  const seen = new Map(old.map((x) => [x.id, x]));
  const current = rows.map((row) => {
    const before = seen.get(row.id);
    seen.delete(row.id);
    return {
      ...row,
      last: now,
      connected: true,
      count: (before?.count ?? 0) + (before?.connected ? 0 : 1),
    };
  });
  return [
    ...current,
    ...Array.from(seen.values(), (x) => ({ ...x, connected: false })),
  ].slice(0, 80);
}

const fields = [
  "sys.boot_completed",
  "sys.boot.reason",
  "ro.boot.bootreason",
  "ro.boot.slot_suffix",
  "ro.board.platform",
  "ro.soc.model",
  "ro.soc.manufacturer",
  "ro.product.model",
  "ro.product.manufacturer",
  "ro.product.device",
  "ro.build.display.id",
  "ro.build.version.incremental",
  "ro.boot.verifiedbootstate",
];
export function properties(raw: string) {
  const data: Fields = {};
  for (const m of raw.matchAll(/^\[([^\]]+)\]: \[(.*)\]\r?$/gm)) {
    if (fields.includes(m[1])) data[m[1]] = m[2].slice(0, 120);
  }
  return data;
}
export async function probe(d: Device): Promise<Reading> {
  let data: Fields = {},
    uptime: number | undefined;
  if (d.state === "fastboot") {
    data = await invoke<Fields>("partitions", { serial: d.id });
    // Some bootloaders omit is-userspace from getvar all.
    if (!data["is-userspace"]) {
      const result = await invoke<string>("execute", {
        name: "fastboot",
        serial: d.id,
        args: ["getvar", "is-userspace"],
      }).catch(() => "");
      const match =
        /^(?:\(bootloader\)\s*)?is-userspace:\s*(yes|no)\s*$/im.exec(result);
      if (match) data["is-userspace"] = match[1].toLowerCase();
    }
  } else if (d.state === "device" || d.state === "recovery") {
    const shell = (args: string[]) =>
      invoke<string>("execute", {
        name: "adb",
        serial: d.id,
        args: ["shell", ...args],
      });
    const raw = await shell(["getprop"]);
    data = properties(raw);
    if (!Object.keys(data).length) throw Error("ADB · getprop");
    const text = await shell(["cat", "/proc/uptime"]).catch(() => "");
    const m = /^(\d+(?:\.\d+)?)\s/.exec(text);
    if (m) uptime = Number(m[1]);
  }
  return { data, uptime, restarts: 0, samples: 1, time: Date.now() };
}
export function bootStatus(
  d: Device | undefined,
  r: Reading | undefined,
  t: T,
): Evidence {
  const p = r?.data ?? {};
  const slot = p["current-slot"];
  const boot = p["sys.boot_completed"];
  if (!d)
    return {
      name: t("Belum ada target", "No target selected"),
      action: t(
        "Pilih HP di bagian atas. Kalau daftar kosong, cek tab Hardbrick untuk melihat USB Windows.",
        "Select the phone above. If the list is empty, check Windows USB under Hardbrick.",
      ),
    };
  switch (d.state) {
    case "offline":
      return {
        name: "ADB offline",
        action: t(
          "Sambungkan ulang memakai kabel data yang baik dan tunggu ADB siap.",
          "Reconnect using a known good data cable and wait for ADB.",
        ),
      };
    case "unauthorized":
      return {
        name: "ADB unauthorized",
        action: t(
          "Jika Android bisa dibuka, periksa identitas PC dan izinkan USB debugging pada HP. Forge tidak bisa membaca log tanpa izin.",
          "If Android opens, verify the PC and approve USB debugging on the phone. Logs need authorization.",
        ),
      };
    case "sideload":
      return {
        name: "Recovery · ADB sideload",
        action: t(
          "Recovery menunggu paket. Cek full OTA resmi, kode perangkat, build dan region terlebih dahulu.",
          "Recovery is waiting for a package. Verify the official full OTA, device code, build and region first.",
        ),
      };
    case "recovery":
      return {
        name: "Recovery",
        action: t(
          "Catat pesan di layar dan salin data yang masih dapat dibaca. Jangan pilih Wipe data. Sideload tersedia hanya jika recovery mendukungnya.",
          "Record the screen message and back up accessible data. Avoid Wipe data. Sideload requires recovery support.",
        ),
      };
    case "fastboot": {
      const name =
        p["is-userspace"] === "yes"
          ? "Fastbootd"
          : p["is-userspace"] === "no"
            ? "Fastboot"
            : "Fastboot · " + t("jenis belum diketahui", "type unknown");
      const bad =
        (slot === "a" || slot === "b") &&
        (p["slot-unbootable:" + slot] === "yes" ||
          (p["slot-successful:" + slot] === "no" &&
            p["slot-retry-count:" + slot] === "0"));
      return {
        name,
        action: bad
          ? t(
              "Slot aktif ditandai gagal atau kehabisan percobaan. Jangan ganti slot secara acak. Cocokkan riwayat OTA dan build dengan dukungan resmi.",
              "The active slot is unbootable or out of retries. Avoid guessing a slot. Check the OTA history and build with OEM support.",
            )
          : p.unlocked === "no"
            ? t(
                "Bootloader terkunci. Gunakan jalur pemulihan resmi sesuai model. Jangan membuka kunci hanya untuk diagnosis.",
                "Locked bootloader. Use the official recovery path for your model. Do not unlock for diagnosis.",
              )
            : t(
                "Baca status slot dan catat produk. Jangan simpulkan kerusakan hanya dari status successful=no.",
                "Read the slot information and record the product. A successful=no flag alone does not prove damage.",
              ),
      };
    }
    default:
      if ((r?.restarts ?? 0) >= 2)
        return {
          name: t("Kemungkinan bootloop", "Possible boot loop"),
          action: t(
            "Uptime turun berulang pada serial yang sama. Periksa riwayat restart manual, log, daya dan perubahan terakhir. Jangan format.",
            "Uptime dropped repeatedly on the same serial. Check manual restarts, logs, power and recent changes. Avoid formatting.",
          ),
        };
      if (boot === "1")
        return {
          name: t("Android selesai boot", "Android finished booting"),
          action: t(
            "Cadangkan data yang bisa diakses. Jika layar tetap hitam, periksa layar atau aplikasi yang bermasalah.",
            "Back up accessible data. For a black screen check display or app problems.",
          ),
        };
      return {
        name:
          boot === "0"
            ? t("Boot belum selesai", "Boot in progress")
            : t("ADB terhubung", "ADB connected"),
        action: t(
          "Pantau uptime dan status boot. Koneksi USB yang putus saja tidak membuktikan bootloop.",
          "Monitor uptime and boot state. A USB disconnect alone does not prove a boot loop.",
        ),
      };
  }
}
export function findings(text: string, t: T): Evidence[] {
  const tests: [RegExp, string, string][] = [
    [
      /dm-verity|avb.*(error|fail)|verification failed|device is corrupt/i,
      "Verifikasi boot gagal. Cocokkan build asli dan riwayat modifikasi. Jangan nonaktifkan verifikasi.",
      "Boot verification failed. Check the original build and modifications. Keep verification enabled.",
    ],
    [
      /unable to mount|failed to mount|mount.*failed|fs_mgr.*error/i,
      "Partisi gagal dimuat. Catat nama partisi dan build. Hindari format saat data masih dibutuhkan.",
      "Mount failed. Note the partition and build. Avoid formatting if data matters.",
    ],
    [
      /watchdog|kernel panic|ramoops/i,
      "Ada jejak kegagalan kernel atau watchdog. Catat build terakhir yang berfungsi dan cek dukungan vendor.",
      "Kernel or watchdog evidence. Identify the last working build and check vendor support.",
    ],
    [
      /no space left|ENOSPC|disk full|insufficient_storage/i,
      "Ruang mungkin habis. Jika Android dapat dibuka, cadangkan data dan periksa penyimpanan.",
      "Storage may be full. Back up and inspect storage if Android opens.",
    ],
    [
      /system_server.*(fatal|crash|died)|fatal exception in system process|zygote.*(crash|died)|rescueparty/i,
      "Layanan sistem bermasalah. Cek perubahan aplikasi, modul atau ROM terakhir.",
      "System service failure. Review recent app, module or ROM changes.",
    ],
    [
      /i\/o error|ufs.*(fatal|error)|mmc.*timeout/i,
      "Kemungkinan masalah baca atau tulis. Hentikan upaya penulisan berulang dan konsultasikan ke teknisi.",
      "Possible storage I/O failure. Stop repeated writes and consult a technician.",
    ],
  ];
  return tests.flatMap(([re, id, en]) =>
    re.test(text)
      ? [{ name: re.exec(text)![0].slice(0, 48), action: t(id, en) }]
      : [],
  );
}

export function usbAdvice(code: number | null, t: T) {
  if (code === 28)
    return t(
      "Driver belum tersedia. Cocokkan ID di Driver Manager.",
      "Missing driver. Match the ID in Driver Manager.",
    );
  if (code === 43 || code === 10)
    return t(
      "Windows gagal menjalankan perangkat. Coba kabel data dan port lain sebelum mengganti driver.",
      "Windows could not start the device. Check the cable and port before replacing drivers.",
    );
  if (code === null)
    return t("Status driver belum terbaca.", "Driver status unavailable.");
  return code
    ? t(
        "Periksa kode masalah di Device Manager.",
        "Check the error in Device Manager.",
      )
    : t(
        "Windows tidak melaporkan masalah driver.",
        "Windows reports no driver error.",
      );
}
