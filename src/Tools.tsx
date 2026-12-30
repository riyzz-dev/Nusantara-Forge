import { Ask } from "./ForgeAI";
import { diagnose } from "./diagnosis";
import React, { useState, useEffect } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { confirm, open } from "@tauri-apps/plugin-dialog";
import {
  Copy,
  ArrowUpRight,
  ExternalLink,
  Download,
  RefreshCw,
  Monitor,
  Usb,
  ShieldCheck,
  FolderOpen,
} from "lucide-react";
export type T = (id: string, en: string) => string;
export function record(model: string, action: string, result: string) {
  try {
    if (localStorage.historyOff === "1") return;
    const data = JSON.parse(localStorage.forgeLog || "[]");
    const item = {
      model,
      action,
      result: result.slice(0, 180),
      time: new Date().toLocaleString(),
    };
    localStorage.forgeLog = JSON.stringify([item, ...data].slice(0, 100));
  } catch {}
}
export function History({ t }: { t: T }) {
  const [data, set] = useState<
    { model: string; action: string; result: string; time: string }[]
  >(() => {
    try {
      return JSON.parse(localStorage.forgeLog || "[]");
    } catch {
      return [];
    }
  });
  const [on, toggle] = useState(localStorage.historyOff !== "1");
  return (
    <>
      <div className="row wrap">
        <button
          onClick={() => {
            localStorage.historyOff = on ? "1" : "0";
            toggle(!on);
          }}
        >
          {t("Riwayat lokal", "Local history")} {on ? "ON" : "OFF"}
        </button>
        <button
          onClick={async () => {
            if (
              await confirm(
                t(
                  "Hapus semua riwayat di PC ini?",
                  "Clear all history on this PC?",
                ),
              )
            ) {
              localStorage.removeItem("forgeLog");
              set([]);
            }
          }}
        >
          {t("Hapus semua", "Clear all")}
        </button>
      </div>
      <p>
        {t(
          "Maksimal 100 aktivitas. Perintah terminal dan isi file tidak disimpan.",
          "Up to 100 events. Terminal commands and file contents are excluded.",
        )}
      </p>
      {data.map((e, i) => (
        <section key={i}>
          <small>
            {e.time} · {e.model}
          </small>
          <h3>{e.action}</h3>
          <p>{e.result}</p>
        </section>
      ))}
    </>
  );
}
export function explain(s: string, t: T) {
  const finding = diagnose(s, t);
  if (finding) return finding.advice;
  if (/unauthorized/i.test(s))
    return t(
      "Buka kunci HP dan izinkan debugging USB untuk PC ini.",
      "Unlock the phone and approve USB debugging.",
    );
  if (/offline|disconnected|device not found|no devices/i.test(s))
    return t(
      "Cek kabel data, mode USB dan driver. Pindai lagi setelah HP terhubung.",
      "Check USB mode, cable and drivers. Reconnect and rescan.",
    );
  if (/bootloader locked|unknown partition/i.test(s))
    return t(
      "Status bootloader atau slot tidak mendukung penulisan. Hentikan dan cek dokumentasi resmi model ini.",
      "The bootloader or slot cannot be confirmed. Stop and check device documentation.",
    );
  if (/mismatch|conflict|header|truncated|changed|size|does not match/i.test(s))
    return t(
      "Data tidak cocok. Periksa model, slot, versi ROM dan sumber file sebelum melanjutkan.",
      "Mismatch. Verify device, slot, ROM build and file source.",
    );
  if (/sideload|OTA/i.test(s))
    return t(
      "Pastikan recovery resmi berada di Apply update from ADB dan paket full OTA sesuai kode perangkat.",
      "Check stock recovery sideload mode and full OTA device code.",
    );
  if (/driver|access|administrator|elevation|cancel|denied|powershell/i.test(s))
    return t(
      "Cek izin administrator, layanan Windows Update dan kecocokan driver USB.",
      "Check administrator approval, Windows Update and USB compatibility.",
    );
  if (/display|scrcpy|encoder|codec/i.test(s))
    return t(
      "Coba Mirror 720p tanpa audio. Cek dukungan layar virtual ROM dan versi scrcpy.",
      "Try Mirror at 720p without audio. Check ROM support and scrcpy version.",
    );
  return t(
    "Periksa perangkat terpilih dan baca log sebelum mencoba lagi.",
    "Check the selected device and read the log before retrying.",
  );
}
export function CopyLog({ s, t }: { s: string; t: T }) {
  const [label, set] = useState("");
  return (
    <button
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(s);
          set("✓");
        } catch {
          set(t("Pilih teks manual", "Select text manually"));
        }
        setTimeout(() => set(""), 2200);
      }}
    >
      <Copy />
      {label || t("Salin log", "Copy log")}
    </button>
  );
}
export function AppsWindow({
  serial,
  t,
  launch,
}: {
  serial: string;
  t: T;
  launch: (p: string) => void;
}) {
  const [packages, set] = useState<string[]>([]),
    [q, search] = useState(""),
    [err, msg] = useState("");
  async function scan() {
    msg("…");
    try {
      const raw = await invoke<string>("execute", {
        name: "adb",
        serial,
        args: ["shell", "pm", "list", "packages"],
      });
      const rows = raw
        .split(/\r?\n/)
        .map((x) => x.trim().replace(/^package:/, ""))
        .filter((x) => /^[A-Za-z0-9_]+(\.[A-Za-z0-9_]+)+$/.test(x));
      set(rows.sort());
      msg(rows.length ? "" : t("Daftar kosong", "No packages"));
    } catch (e) {
      msg(String(e));
    }
  }
  const rows = packages.filter((p) =>
    p.toLowerCase().includes(q.toLowerCase()),
  );
  return (
    <section className="panel">
      <div className="row wrap">
        <Monitor />
        <strong>{t("Jendela aplikasi", "App windows")}</strong>
        <div className="fill" />
        <button disabled={!serial} onClick={scan}>
          <RefreshCw />
          {t("Muat aplikasi", "Load apps")}
        </button>
      </div>
      <p>
        {t(
          "Setiap paket dibuka di jendela Windows terpisah. Pilih aplikasi dengan ikon peluncur. ROM dan aplikasi tertentu membatasi layar kedua.",
          "Each package opens in a separate Windows window. Choose a launchable app. Some apps and ROMs restrict secondary displays.",
        )}
      </p>
      {err && <p>{err}</p>}
      {packages.length > 0 && (
        <>
          <input
            className="wide"
            placeholder="com.android.settings"
            value={q}
            onChange={(e) => search(e.target.value)}
          />
          <div className="entries">
            {rows.map((p) => (
              <button className="line" key={p} onClick={() => launch(p)}>
                {p}
                <ArrowUpRight />
              </button>
            ))}
          </div>
        </>
      )}
    </section>
  );
}
type UsbDevice = {
  name: string;
  id: string;
  code: number;
  signed: boolean;
  inf: string;
  version: string;
  date: string;
  vendor: string;
};
type Offer = {
  title: string;
  id: string;
  size: number;
  date: string;
  vendor: string;
  accepted: boolean;
};
const catalog = [
  ["google", "Google USB", "Pixel · ADB / Fastboot", "18d1|google|pixel"],
  ["samsung", "Samsung", "Galaxy · USB", "04e8|samsung|galaxy"],
  ["xiaomi", "Xiaomi", "Redmi · POCO", "2717|xiaomi|redmi|poco"],
  ["infinix", "Infinix", "HOT · NOTE · ZERO", "infinix|2a45"],
  [
    "windows",
    "Windows Update",
    "MediaTek · Unisoc · Qualcomm · MTP",
    "0e8d|05c6|1782|mediatek|mtk|unisoc|qualcomm|mtp|tecno|itel",
  ],
  ["oppo", "OPPO", "USB", "22d9|oppo"],
  ["realme", "realme", "USB", "realme"],
  ["vivo", "vivo", "USB", "vivo|2d95"],
  ["motorola", "Motorola", "USB", "motorola|22b8"],
  ["huawei", "Huawei", "USB", "12d1|huawei"],
  ["oem", "Android OEM", "Android Developers", "^$"],
];
export function BrandMark({ model }: { model: string }) {
  const k = catalog.find(
    (x) => x[0] !== "windows" && new RegExp(x[3], "i").test(model),
  );
  return k ? (
    <img className="phone-brand" src={"/brands/" + k[0] + ".svg"} alt={k[1]} />
  ) : (
    <strong>N</strong>
  );
}
export function Drivers({
  model,
  t,
  initialId = "",
}: {
  model: string;
  t: T;
  initialId?: string;
}) {
  const [usb, devices] = useState<UsbDevice[]>([]),
    [id, choose] = useState(initialId),
    [offers, setOffers] = useState<Offer[]>([]),
    [busy, work] = useState(""),
    [result, msg] = useState(""),
    [progress, bar] = useState(0),
    [error, fail] = useState(false);
  const current = usb.find((u) => u.id === id);
  const source = current ? current.name + " " + current.id : model;
  const match = (a: string[]) => !!source && new RegExp(a[3], "i").test(source);
  const act = <V,>(action: string, path = "") =>
    invoke<V>("driver_action", { action, path, device: id });
  async function scan() {
    const rows = await act<UsbDevice[]>("scan");
    devices(rows);
    setOffers([]);
    choose(
      (prev) =>
        rows.find((x) => x.id.toUpperCase() === prev.toUpperCase())?.id ||
        (!initialId && rows.length === 1 ? rows[0].id : ""),
    );
  }
  async function task(action: string, fn: () => Promise<string>) {
    if (busy) return;
    work(action);
    fail(false);
    msg("");
    bar(0);
    try {
      const text = await fn();
      msg(text);
      if (text)
        record(
          current?.name || model || "Windows",
          action,
          text.split("\n")[0],
        );
    } catch (e) {
      msg(String(e));
      fail(true);
      record(
        current?.name || model || "Windows",
        action,
        String(e).split("\n")[0],
      );
    } finally {
      work("");
    }
  }
  useEffect(() => {
    task("USB", async () => {
      await scan();
      return "";
    });
    const l = listen<number>("driver-progress", (e) => bar(e.payload));
    return () => {
      l.then((f) => f());
    };
  }, []);
  const link = (key: string) =>
    invoke<string>("vendor_link", { id: key }).catch((e) => {
      fail(true);
      msg(String(e));
    });
  async function install(path: string, action = "install") {
    if (!current) return path;
    if (
      !(await confirm(
        t(
          "Windows akan meminta izin administrator. Instal hanya paket tepercaya. Driver dapat diterapkan ke semua perangkat yang cocok. Lanjut?",
          "Approve administrator access in Windows only for trusted packages. All matching devices may be affected. Continue?",
        ) +
          "\n" +
          current.name +
          "\n" +
          path,
      ))
    )
      return "";
    const r = await act<{ state: string }>(action, path);
    await scan();
    if (r.state === "active")
      return t(
        "Driver berhasil terpasang dan aktif.",
        "Driver installed and active.",
      );
    if (r.state === "reboot")
      return t(
        "Windows meminta restart. Simpan pekerjaan dan mulai ulang PC.",
        "Windows needs a restart. Save work and restart the PC.",
      );
    return t(
      "Permintaan diproses. Driver aktif belum terverifikasi. Sambungkan ulang lalu pindai.",
      "Request processed. Active driver unverified. Reconnect and rescan.",
    );
  }
  return (
    <div className="drivers">
      <section className="panel">
        <div className="row wrap">
          <Usb />
          <strong>USB · Windows</strong>
          <div className="fill" />
          <button
            disabled={!!busy}
            onClick={() =>
              task("USB", async () => {
                await scan();
                return "";
              })
            }
          >
            <RefreshCw />
            {t("Pindai", "Scan")}
          </button>
        </div>
        <select
          className="wide"
          value={id}
          disabled={!!busy}
          onChange={(e) => {
            choose(e.target.value);
            msg("");
            setOffers([]);
          }}
        >
          <option value="">
            {t("Pilih perangkat USB", "Select USB device")} ({usb.length})
          </option>
          {usb.map((d) => (
            <option key={d.id} value={d.id}>
              {d.name || d.id} · {d.code ? "Code " + d.code : "OK"} · {d.id}
            </option>
          ))}
        </select>
        {current ? (
          <>
            <p>
              {current.vendor || "—"} · {current.inf || "—"} ·{" "}
              {current.version || "—"} · {current.date || "—"}
            </p>
            <p>
              {current.code === 0 && current.version
                ? t("Driver aktif", "Active driver")
                : current.code === 28
                  ? t("Driver belum tersedia", "Missing driver")
                  : t("Periksa driver", "Check driver") + " · " + current.code}
              {current.signed ? " · Signed" : ""}
            </p>
          </>
        ) : (
          <p>
            {t(
              "Pilih antarmuka USB sebelum memasang. Jika HP tidak muncul, coba kabel data dan cek Device Manager.",
              "Choose a USB interface before installing. If missing, check the data cable and Device Manager.",
            )}
          </p>
        )}
        <div className="row wrap">
          <button
            className="white"
            disabled={!!busy || !current}
            onClick={() =>
              task("Windows Update", async () => {
                const rows = await act<Offer[]>("updates");
                setOffers(rows);
                return rows.length
                  ? ""
                  : t(
                      "Tidak ada kandidat dengan ID hardware yang sama. Cek katalog vendor.",
                      "No exact hardware ID match. Check the vendor catalog.",
                    );
              })
            }
          >
            {t("Cari driver", "Find driver")}
          </button>
          <button
            disabled={!!busy || !current}
            onClick={() =>
              task("Backup", async () => {
                const path = await open({ directory: true });
                if (!path) return "";
                if (
                  !(await confirm(
                    "Export " + current?.inf + " → " + path + "?",
                  ))
                )
                  return "";
                await act("backup", path);
                return "Backup OK\n" + path;
              })
            }
          >
            <FolderOpen />
            Backup
          </button>
          <button
            disabled={!!busy || !current}
            onClick={() =>
              task("INF", async () => {
                const f = await open({
                  filters: [{ name: "Windows INF", extensions: ["inf"] }],
                });
                return f ? install(f) : "";
              })
            }
          >
            {t("Pasang / pulihkan INF", "Install / restore INF")}
          </button>
        </div>
        {current?.code !== 0 && current && (
          <Ask s={"USB · Code " + current.code} />
        )}
        {offers.map((u) => (
          <section key={u.id}>
            <strong>{u.title}</strong>
            <p>
              {u.vendor} · {u.date} · {(u.size / 1048576).toFixed(1)} MB
            </p>
            <button
              disabled={!!busy}
              onClick={() =>
                u.accepted
                  ? task(u.title, () => install(u.id, "windows"))
                  : link("windows")
              }
            >
              {u.accepted
                ? t("Unduh & pasang", "Download & install")
                : "Windows Update"}
            </button>
          </section>
        ))}
        {result && (
          <div className="output" role="status">
            <strong>{error ? explain(result, t) : ""}</strong>
            <p>{result}</p>
            <CopyLog s={result} t={t} />
            {error && <Ask s={result} />}
          </div>
        )}
      </section>
      <h3>{t("Katalog driver", "Driver catalog")}</h3>
      <p>
        {t(
          "Saran berdasarkan merek. Kecocokan instalasi mengikuti ID hardware. Untuk installer vendor, ikuti panduan di situs resminya.",
          "Suggestions use brand information. Installation checks hardware IDs. Follow vendor instructions for proprietary installers.",
        )}
      </p>
      <div className="catalog">
        {[...catalog]
          .sort((a, b) => Number(match(b)) - Number(match(a)))
          .map(([key, name, detail, re]) => (
            <section key={key}>
              <div className="row">
                <img
                  className="vendor-mark"
                  src={"/brands/" + key + ".svg"}
                  alt={name}
                />
                <div>
                  <strong>{name}</strong>
                  <small>{detail}</small>
                </div>
              </div>
              {match([key, name, detail, re]) && (
                <span className="tag">{t("Saran", "Suggested")}</span>
              )}
              {key === "google" && (
                <>
                  <p>r13 · 8.68 MB · ZIP</p>
                  <button
                    className="white"
                    disabled={!!busy}
                    onClick={() =>
                      task("Google USB", async () => {
                        if (
                          !(await confirm(
                            t(
                              "Sudah membaca dan menyetujui lisensi Google USB Driver pada halaman resmi?",
                              "Have you read and accepted the Google USB Driver license on the official site?",
                            ),
                          ))
                        )
                          return "";
                        const dest = await open({ directory: true });
                        if (!dest) return "";
                        const f = await act<string>("google", dest);
                        return (
                          t("Paket terverifikasi", "Package verified") +
                          "\n" +
                          f +
                          (current ? "\n" + (await install(f)) : "")
                        );
                      })
                    }
                  >
                    <Download />
                    {current
                      ? t("Unduh & pasang", "Download & install")
                      : t("Unduh", "Download")}
                  </button>
                </>
              )}
              <button onClick={() => link(key)}>
                <ExternalLink />
                {key === "windows"
                  ? t("Buka pengaturan", "Open settings")
                  : t("Situs resmi", "Official site")}
              </button>
            </section>
          ))}
      </div>
      {busy && (
        <div className="blocking">
          <section>
            <ShieldCheck />
            <h3>{busy}</h3>
            <progress
              max={8682039}
              value={progress && progress < 8682039 ? progress : undefined}
            />
            <p>
              {t(
                "Tunggu Windows. Periksa dialog administrator jika muncul.",
                "Waiting for Windows. Check for an administrator prompt.",
              )}
            </p>
          </section>
        </div>
      )}
    </div>
  );
}
