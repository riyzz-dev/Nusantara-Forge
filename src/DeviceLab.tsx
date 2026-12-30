import React, { useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { record, type T } from "./Tools";
import { Ask } from "./ForgeAI";
import { scrub } from "./diagnosis";
export type Context = {
  t: T;
  go: (id: number) => void;
  info: Record<string, string>;
  serial: string;
  state: string;
  adb: boolean;
  fb: boolean;
  model: string;
  run: (args: string[]) => Promise<string>;
  task: (f: () => Promise<string | void>) => Promise<void>;
};
const unit = (value?: string) => (value && value !== "NaN" ? value : "—");
export function vendor(id: string) {
  return invoke<string>("vendor_link", { id });
}
export function Facts({ data }: { data: Record<string, string> }) {
  return (
    <div className="facts">
      {Object.entries(data).map(([k, v]) => (
        <div key={k}>
          <small>{k}</small>
          <strong>{unit(v)}</strong>
        </div>
      ))}
    </div>
  );
}
export function profile(info: Context["info"]) {
  const p = (key: string) => info["ro." + key];
  return {
    Model: p("product.model"),
    Codename: p("product.device"),
    Android: p("build.version.release"),
    Build: p("build.display.id"),
    SoC: p("soc.model") || p("board.platform"),
    ABI: p("product.cpu.abi"),
    Kernel: info.kernel,
    Slot: p("boot.slot_suffix") || info.slot,
    Treble: p("treble.enabled"),
    "Dynamic partitions": p("boot.dynamic_partitions"),
    "Verified Boot": p("boot.verifiedbootstate"),
    Bootloader: p("boot.vbmeta.device_state"),
    "Security patch": p("build.version.security_patch"),
    GPU: info.gpu,
    "CPU cores": info.cores,
  };
}
export function Health({ t, info, run, task, adb, go }: Context) {
  const [details, set] = useState<Record<string, string>>({}),
    [log, show] = useState(""),
    [done, mark] = useState<Record<string, string>>({}),
    [busy, wait] = useState(false);
  const tests = [
    [
      "Touch",
      t(
        "Tarik ikon ke empat sudut layar.",
        "Drag an icon to all four corners.",
      ),
    ],
    [
      "Audio",
      t(
        "Putar rekaman dan cek kedua sisi.",
        "Play a recording and check both channels.",
      ),
    ],
    [
      "Wi-Fi",
      t(
        "Periksa koneksi dan buka situs tepercaya.",
        "Check connectivity to a trusted site.",
      ),
    ],
    [
      "USB",
      t(
        "Amati apakah status perangkat stabil.",
        "Watch whether the connection stays stable.",
      ),
    ],
    [
      "Camera",
      t("Coba kamera depan dan belakang.", "Try front and rear cameras."),
    ],
    [
      "Sensors",
      t(
        "Aktifkan rotasi otomatis dan putar HP.",
        "Enable auto-rotate and turn the phone.",
      ),
    ],
  ];
  async function scan() {
    wait(true);
    try {
      const raw = await run([
        "shell",
        [
          "dumpsys battery | grep -iE 'health:|cycle count:|voltage:|technology:'",
          "cat /sys/class/power_supply/battery/cycle_count 2>/dev/null",
          "getenforce",
          "wm size",
          "wm density",
          "dumpsys display | grep -im1 'mActiveRenderFrameRate\\|mRefreshRate\\|refreshRate=' | cut -c1-320",
          "getprop sys.usb.state",
          "cmd wifi status | head -n 1",
          "command -v su",
          "pm list packages | grep -E '^package:(com.topjohnwu.magisk|me.weishu.kernelsu|me.bmax.apatch)$'",
          "du -sk /sdcard/DCIM /sdcard/Download /sdcard/Documents /sdcard/Movies /sdcard/Pictures 2>/dev/null",
        ].join("; echo __NF__; ") + "; echo __NF__",
      ]);
      const a = raw.split("__NF__").map((x) => x.trim());
      const get = (i: number) =>
        /denied|not found|exception|unknown command/i.test(a[i])
          ? ""
          : a[i] || "";
      const health = get(0).match(/health:\s*(\d+)/i)?.[1];
      const data: Record<string, string> = {
        "Battery · health":
          health === "2"
            ? t("Baik menurut Android", "Good per Android")
            : health
              ? "Android #" + health
              : "",
        mV: get(0).match(/voltage:\s*(\d+)/i)?.[1] || "",
        Cycles: get(1) || get(0).match(/cycle count:\s*(\d+)/i)?.[1] || "",
        SELinux: get(2),
        Display: get(3),
        DPI: get(4),
        Hz: get(5).match(/(?:Rate|fps)\s*[=: ]+\s*([\d.]+)/i)?.[1] || "",
        USB: get(6),
        "Wi-Fi": get(7).match(/^Wi-?Fi is (enabled|disabled)/i)?.[0] || "",
        "su · path": get(8),
        "Magisk / KernelSU / APatch": get(9).replaceAll("package:", ""),
      };
      for (const line of get(10).split("\n")) {
        const m = line.match(/^(\d+)\s+\/sdcard\/(\w+)/);
        if (m) data[m[2]] = (Number(m[1]) / 1024).toFixed(1) + " MiB";
      }
      set(data);
    } finally {
      wait(false);
    }
  }
  return (
    <>
      <section>
        <div className="row wrap">
          <h3 className="fill">{t("Profil perangkat", "Device profile")}</h3>
          <button
            className="white"
            disabled={!adb || busy}
            onClick={() => task(scan)}
          >
            {busy ? "…" : t("Pindai kesehatan", "Scan health")}
          </button>
        </div>
        <Facts
          data={{
            ...profile(info),
            "Battery %": info.battery,
            "°C": info.temperature,
            "RAM %": info.ram,
            "Storage %": info.storage,
            ...details,
          }}
        />
        <p>
          {t(
            "— berarti belum terbaca. Aplikasi pengelola atau berkas su tidak membuktikan bahwa akses root aktif. Siklus dan sensor bergantung pada izin ROM.",
            "— means unavailable. Manager apps or su alone cannot confirm root access. Cycle count and sensor data depend on ROM permissions.",
          )}
        </p>
        <div className="row wrap">
          <button onClick={() => go(16)}>
            {t("Lihat partisi", "View partitions")}
          </button>
          <button onClick={() => go(17)}>
            {t("Simpan kondisi HP", "Save snapshot")}
          </button>
          <button
            disabled={!adb}
            onClick={() =>
              task(async () =>
                show(
                  scrub(
                    (await run(["shell", "logcat -b crash -d -t 60"])).slice(
                      -6000,
                    ),
                  ),
                ),
              )
            }
          >
            {t("Baca log crash", "Read crash log")}
          </button>
        </div>
        {log && (
          <>
            <pre>{log}</pre>
            <Ask s={log} />
          </>
        )}
      </section>
      <section>
        <h3>{t("Uji langsung di HP", "Manual device tests")}</h3>
        {tests.map(([name, how]) => (
          <div className="manual row" key={name}>
            <strong>{name}</strong>
            <span className="fill">{how}</span>
            <select
              value={done[name] || ""}
              onChange={(e) => mark({ ...done, [name]: e.target.value })}
            >
              <option value="">{t("Belum diuji", "Untested")}</option>
              <option>OK</option>
              <option>{t("Bermasalah", "Problem")}</option>
            </select>
          </div>
        ))}
      </section>
    </>
  );
}
export function Recovery({
  t,
  go,
  adb,
  run,
  state,
  task,
  model,
  info,
}: Context) {
  const [result, set] = useState(""),
    [source, choose] = useState("orangefox");
  const choices: Record<string, string> = {
    orangefox: "OrangeFox",
    twrp: "TWRP",
    lineage: "Lineage Recovery",
    oem: "Stock · OEM",
  };
  const canRead = state === "recovery" || adb;
  return (
    <>
      <section>
        <div className="row wrap">
          <h3 className="fill">
            {model || "Android"} · {info["ro.product.device"] || "—"}
          </h3>
          <button
            disabled={!canRead}
            onClick={() =>
              task(async () => {
                const raw = await run([
                  "shell",
                  "getprop | grep -iE '^\\[(ro\\.(orangefox|fox|twrp|recovery)|tw_version|ro\\.bootmode)' ; echo",
                ]);
                const matches = raw
                  .split(/\r?\n/)
                  .filter((l) => /fox|twrp|lineage/i.test(l))
                  .map((x) => x.slice(0, 120))
                  .slice(0, 6);
                const label = matches.length
                  ? matches.join("\n")
                  : t(
                      "Versi recovery tidak dilaporkan.",
                      "No recovery version reported.",
                    );
                set(label);
                record(model || "Android", "Recovery", label);
              })
            }
          >
            {t("Baca properti recovery", "Read recovery properties")}
          </button>
        </div>
        <p>
          {state === "sideload" ? "ADB sideload" : state || "—"} ·{" "}
          {t(
            "Recovery sering hanya melaporkan versi saat aktif. Nama ROM saja tidak menentukan recovery.",
            "Versions are often only visible while recovery is active. The ROM name alone does not identify it.",
          )}
        </p>
        {result && <pre>{result}</pre>}
      </section>
      <section>
        <div className="row wrap">
          {Object.entries(choices).map(([id, label]) => (
            <button
              key={id}
              className={source === id ? "active" : ""}
              onClick={() => choose(id)}
            >
              {label}
            </button>
          ))}
        </div>
        <h2 className="nfTitle">{choices[source]}</h2>
        <ol>
          <li>
            {t(
              "Catat model, varian wilayah dan codename dari profil HP. Cadangkan data.",
              "Note the exact model, region and codename. Back up your data.",
            )}
          </li>
          <li>
            {source === "oem"
              ? t(
                  "Cari dukungan pabrikan untuk firmware stok dan petunjuk pemulihan.",
                  "Find manufacturer stock firmware and recovery instructions.",
                )
              : t(
                  "Buka daftar perangkat proyek. Jika model atau codename tidak ada, berhenti.",
                  "Open the project device list. Stop if your model or codename is missing.",
                )}
          </li>
          <li>
            {t(
              "Cocokkan versi Android dan petunjuk partisi dari pengelola. Jangan menganggap selalu ada partisi recovery. Periksa hash jika tersedia.",
              "Match the Android version and maintainer's partition guide. Do not assume a recovery partition. Verify the published hash when available.",
            )}
          </li>
        </ol>
        <div className="row wrap">
          <button
            className="white"
            onClick={() =>
              task(() =>
                vendor(
                  source === "oem"
                    ? /infinix/i.test(model)
                      ? "infinix"
                      : /xiaomi|redmi/i.test(model)
                        ? "mi-support"
                        : /samsung/i.test(model)
                          ? "samsung-support"
                          : "oem"
                    : source,
                ),
              )
            }
          >
            {t("Sumber resmi", "Official source")} ↗
          </button>
          <button onClick={() => go(16)}>
            {t("Peta partisi", "Partition map")}
          </button>
          <button onClick={() => go(18)}>SHA-256</button>
          <button onClick={() => go(13)}>Rescue Center</button>
        </div>
      </section>
    </>
  );
}
export function MapView({ t, go, fb, serial, task, info }: Context) {
  const [values, set] = useState<Record<string, string>>({}),
    [part, pick] = useState("boot");
  const names: Record<string, string> = {
    boot: t(
      "Kernel saat mulai. Image yang salah bisa menyebabkan bootloop.",
      "Startup kernel. A mismatched image can cause a boot loop.",
    ),
    init_boot: t(
      "Ramdisk awal pada sebagian perangkat baru.",
      "Initial ramdisk on some newer devices.",
    ),
    vendor_boot: t(
      "Komponen boot khusus perangkat.",
      "Device-specific boot components.",
    ),
    recovery: t(
      "Lingkungan perbaikan jika partisi ini terpisah.",
      "Repair environment if stored separately.",
    ),
    vbmeta: t(
      "Metadata verifikasi Android. Perubahan dapat mencegah boot.",
      "Android verification metadata. Changes can prevent booting.",
    ),
    super: t(
      "Wadah partisi dinamis. Kesalahan bisa merusak beberapa partisi sekaligus.",
      "Holds dynamic partitions. Damage may affect several partitions.",
    ),
    system: t(
      "Kerangka kerja Android dan aplikasi sistem.",
      "Android framework and system applications.",
    ),
    vendor: t(
      "Komponen perangkat keras dari produsen.",
      "Manufacturer hardware components.",
    ),
    product: t(
      "Konfigurasi dan aplikasi produk.",
      "Product configuration and apps.",
    ),
    userdata: t(
      "Aplikasi dan data pribadi. Penghapusan menghilangkan data.",
      "Apps and personal data. Erasing loses data.",
    ),
  };
  const list = Object.entries(values).filter(
    ([k]) =>
      k.startsWith("partition-size:") &&
      [part, part + "_a", part + "_b"].includes(k.split(":")[1]),
  );
  const p = profile(info);
  return (
    <>
      <section>
        <div className="row wrap">
          <h3 className="fill">
            {values.product || p.Codename || "Android"} · Slot{" "}
            {values["current-slot"] || p.Slot || "—"}
          </h3>
          <button
            disabled={!fb}
            onClick={() =>
              task(async () => set(await invoke("partitions", { serial })))
            }
          >
            {t("Baca ukuran di Fastboot", "Read Fastboot sizes")}
          </button>
        </div>
        <p>
          {t(
            "Pilih nama untuk melihat fungsinya. Daftar contoh ini tidak memastikan partisi ada di HP.",
            "Select a name to see its purpose. This reference does not imply the partition exists.",
          )}
        </p>
        <div className="partGrid">
          {Object.keys(names).map((k) => (
            <button
              className={k === part ? "active" : ""}
              key={k}
              onClick={() => pick(k)}
            >
              {k}
            </button>
          ))}
        </div>
        <h2 className="nfTitle">{part}</h2>
        <p>{names[part]}</p>
        {list.length ? (
          list.map(([k, v]) => (
            <p key={k}>
              {k.split(":")[1]} · {(Number(v) / 1048576).toFixed(2)} MiB
            </p>
          ))
        ) : (
          <small>{t("Ukuran belum dilaporkan.", "Size not reported.")}</small>
        )}
      </section>
      <section>
        <h3>GSI · Treble</h3>
        <Facts
          data={{
            Treble: p.Treble,
            ABI: p.ABI,
            Kernel: p.Kernel,
            "Dynamic partitions": p["Dynamic partitions"],
            "Verified Boot": p["Verified Boot"],
          }}
        />
        <p>
          {t(
            "Treble dan ABI saja belum menjamin GSI cocok. Cek persyaratan vendor untuk varian ini.",
            "Treble and ABI alone do not guarantee compatibility. Check vendor requirements for this exact variant.",
          )}
        </p>
        <div className="row">
          <button onClick={() => task(() => vendor("gsi"))}>
            Android GSI ↗
          </button>
          <button onClick={() => go(18)}>
            {t("Periksa image", "Inspect image")}
          </button>
        </div>
      </section>
    </>
  );
}
