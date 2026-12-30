import { Rescue } from "./Rescue";
import { Ask, useAI } from "./ForgeAI";
import { BrainCircuit } from "lucide-react";
import { BrandMark } from "./Tools";
import {
  record,
  History,
  explain,
  CopyLog,
  AppsWindow,
  Drivers,
} from "./Tools";
import { History as HistoryIcon } from "lucide-react";
import { version } from "../package.json";
import { useUpdates } from "./Updates";
import { CloudDownload } from "lucide-react";
import { Flash, type OtaDraft } from "./Flash";
import { HardDrive } from "lucide-react";
import React, { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { invoke, isTauri } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { open, save, confirm } from "@tauri-apps/plugin-dialog";
import {
  LifeBuoy,
  LayoutDashboard,
  Monitor,
  Folder,
  Blocks,
  SquareTerminal,
  Download,
  Settings2,
  RefreshCw,
  Wifi,
  Camera,
  Video,
  ChevronRight,
  Activity,
  Usb,
  ArrowUpRight,
  Power,
  Languages,
  PanelLeft,
  Smartphone,
  HelpCircle,
  Copy,
} from "lucide-react";
import "./style.css";
import {
  HeartPulse,
  Layers,
  Map,
  Notebook,
  FileSearch,
  GraduationCap,
  SlidersHorizontal,
  LayoutGrid,
  Minimize2,
  Pin,
} from "lucide-react";
import { useNavigation } from "./Navigator";
import { Health, Recovery, MapView } from "./DeviceLab";
import { Workspace, Lab, Transfer } from "./Workspace";
import { Academy, Plugins, Suggestions } from "./Academy";
import "./refresh.css";
type Device = { id: string; name: string; mode: string; state: string };
const icons = [
  LayoutDashboard,
  Monitor,
  Folder,
  Blocks,
  SquareTerminal,
  Settings2,
  Download,
  HelpCircle,
  HardDrive,
  CloudDownload,
  Usb,
  HistoryIcon,
  BrainCircuit,
  LifeBuoy,
  HeartPulse,
  Layers,
  Map,
  Notebook,
  FileSearch,
  GraduationCap,
  SlidersHorizontal,
  LayoutGrid,
];
const native = isTauri();
const query = (name: string, serial: string, args: string[], output?: string) =>
  invoke<string>("execute", { name, serial, args, output });
function parse(raw: string, mode: string): Device[] {
  return raw.split(/\r?\n/).flatMap((line) => {
    const [id, state] = line.trim().split(/\s+/);
    return [
      "device",
      "recovery",
      "offline",
      "unauthorized",
      "fastboot",
      "sideload",
    ].includes(state)
      ? [
          {
            id,
            state,
            mode,
            name: line.match(/model:(\S+)/)?.[1].replaceAll("_", " ") || id,
          },
        ]
      : [];
  });
}
const resources = ["platform-tools", "scrcpy", "Magisk", "KernelSU"];
function App() {
  const [en, language] = useState(localStorage.lang === "en"),
    t = (id: string, english: string) => (en ? english : id);
  const titles = [
    t("Ringkasan", "Overview"),
    "Android Desktop",
    t("Berkas", "Files"),
    t("Aplikasi", "Apps"),
    "Terminal",
    "ADB & Fastboot",
    t("Unduhan", "Downloads"),
    t("Bantuan", "Help"),
    "Flash Center",
    t("Pembaruan", "Updates"),
    "Driver Manager",
    t("Riwayat", "History"),
    "Forge AI",
    "Rescue Center",
    t("Kesehatan HP", "Device health"),
    "Recovery Center",
    t("Peta partisi", "Partition map"),
    t("Proyek & backup", "Projects & backup"),
    "File Lab",
    "Forge Academy",
    t("Preferensi", "Preferences"),
    t("Semua alat", "All tools"),
  ];
  const [flashTarget, startFlash] = useState<{
    tab: number;
    serial: string;
    draft?: OtaDraft;
  }>();
  const [page, go] = useState(0),
    [small, collapse] = useState(false),
    [intro, show] = useState(!localStorage.seen),
    [motion, animate] = useState(localStorage.motion !== "off");
  const nav = useNavigation(t, page, go, titles, icons, intro);
  const [pinned, dock] = useState(false),
    [paused, pause] = useState(false);
  const [all, list] = useState<Device[]>([]),
    [selected, select] = useState(""),
    [info, setInfo] = useState<Record<string, string>>({}),
    [status, msg] = useState(""),
    [paths, installed] = useState<Record<string, string>>({}),
    [busy, loading] = useState(""),
    [progress, setProgress] = useState([0, 0]);
  const [ip, address] = useState(""),
    [pin, code] = useState(""),
    [res, resolution] = useState(""),
    [fps, rate] = useState("30"),
    [pad, game] = useState(false),
    [sound, audio] = useState(true);
  const [dir, path] = useState("/sdcard/Download"),
    [files, setFiles] = useState<string[]>([]),
    [apps, setApps] = useState<string[]>([]),
    [filter, search] = useState("");
  const [cmd, input] = useState(""),
    [logs, log] = useState<Record<string, string[]>>({}),
    [hist, history] = useState<string[]>([]),
    [index, cursor] = useState(0),
    [sample, samples] = useState<number[]>([]);
  const device = all.find((d) => d.mode + d.id === selected),
    sn = device?.id || "",
    adb = device?.state === "device",
    fb = device?.mode === "fastboot",
    mode = device?.mode || "adb";
  const run = (args: string[], out?: string) => query(mode, sn, args, out);
  async function task(fn: () => Promise<string | void>) {
    msg("…");
    try {
      const out = await fn();
      msg(out || "✓");
      if (out) nav.note(titles[page] + " · ✓");
      if ((page === 6 || page === 17) && out && localStorage.notify === "1")
        void invoke("notify_done", { ok: true, english: en }).catch(() => {});
    } catch (e) {
      nav.note(titles[page] + " · " + t("Periksa hasil", "Check result"));
      record(
        device?.name || "Forge",
        titles[page],
        page === 4 ? "Terminal error" : String(e).split("\n")[0],
      );
      msg(String(e));
    }
  }
  const [scanError, warning] = useState(""),
    [scanning, scanningNow] = useState(false);
  const scanJob = React.useRef<Promise<void> | null>(null);
  function scan() {
    if (!scanJob.current) {
      scanningNow(true);
      scanJob.current = discover().finally(() => {
        scanJob.current = null;
        scanningNow(false);
      });
    }
    return scanJob.current;
  }
  async function discover() {
    if (!native) return;
    const found: Record<string, string> = {};
    await Promise.all(
      ["adb", "fastboot", "scrcpy"].map(async (name) => {
        try {
          found[name] = await invoke("locate", { name });
        } catch {}
      }),
    );
    installed(found);
    const failures: string[] = [];
    const rows = (
      await Promise.all(
        ["adb", "fastboot"].map(async (name) => {
          if (!found[name]) return [];
          try {
            return parse(
              await query(
                name,
                "",
                name === "adb" ? ["devices", "-l"] : ["devices"],
              ),
              name,
            );
          } catch (e) {
            failures.push(name + ": " + String(e).slice(0, 300));
            return [];
          }
        }),
      )
    ).flat();
    if (
      document.querySelector(".blocking") ||
      failures.some((s) => s.includes("Fastboot busy"))
    )
      return;
    warning(failures.join(" · "));
    list(rows);
    select((prev) =>
      rows.some((x) => x.mode + x.id === prev)
        ? prev
        : !prev && rows.length === 1
          ? rows[0].mode + rows[0].id
          : "",
    );
  }
  useEffect(() => {
    if (!native) return;
    task(scan);
    let listener = listen<number[]>("progress", (e) => setProgress(e.payload));
    return () => {
      listener.then((off) => off());
    };
  }, []);
  useEffect(() => {
    const refresh = () => {
      if (!document.hidden && !document.querySelector(".blocking"))
        void scan().catch((e) => warning(String(e)));
    };
    window.addEventListener("focus", refresh);
    const id = window.setInterval(refresh, 5000);
    return () => {
      window.clearInterval(id);
      window.removeEventListener("focus", refresh);
    };
  }, []);
  useEffect(() => {
    let live = true;
    setInfo({});
    setFiles([]);
    setApps([]);
    samples([]);
    search("");
    if (device)
      record(device.name === sn ? "Android" : device.name, mode, device.state);
    if (fb)
      run(["getvar", "current-slot"])
        .then((slot) => live && setInfo({ slot }))
        .catch((e) => msg(String(e)));
    if (!adb)
      return () => {
        live = false;
      };
    run([
      "shell",
      "uname -r; getconf _NPROCESSORS_ONLN; dumpsys SurfaceFlinger | grep -m 1 GLES",
    ])
      .then((raw) => {
        if (!live) return;
        const [kernel, cores, ...gpu] = raw.trim().split(/\r?\n/);
        setInfo((old) => ({
          ...old,
          kernel,
          cores: /^\d+$/.test(cores) ? cores : "",
          gpu: gpu.join(" ").replace(/^GLES:\s*/, ""),
        }));
      })
      .catch(() => {});
    run(["shell", "getprop"])
      .then((s) => {
        if (live)
          setInfo((old) => ({
            ...old,
            ...Object.fromEntries(
              [...s.matchAll(/^\[([^\]]+)\]: \[(.*)\]/gm)].map((m) => [
                m[1],
                m[2],
              ]),
            ),
          }));
      })
      .catch((e) => msg(String(e)));
    return () => {
      live = false;
    };
  }, [selected, device?.state]);
  useEffect(() => {
    input("");
    history([]);
    cursor(0);
    dock(false);
  }, [selected]);
  useEffect(() => {
    if (!adb || page !== 0) return;
    let live = true,
      running = false;
    async function poll() {
      if (!live || running || document.hidden) return;
      running = true;
      try {
        const r = await run([
          "shell",
          "dumpsys battery; cat /proc/meminfo; df -h /data",
        ]);
        if (!live) return;
        const num = (key: string) =>
          Number(r.match(new RegExp(key + ":\\s*(\\d+)"))?.[1]);
        const ram = Math.round(
          100 * (1 - num("MemAvailable") / num("MemTotal")),
        );
        setInfo((i) => ({
          ...i,
          battery: String(num("level")),
          temperature: String(num("temperature") / 10),
          ram: String(ram),
          storage: r.match(/(\d+)%\s+\/data/)?.[1] || "",
        }));
        if (isFinite(ram)) samples((a) => [...a.slice(-39), ram]);
      } catch (e) {
        if (live) {
          setInfo((i) => ({
            ...i,
            battery: "",
            temperature: "",
            ram: "",
            storage: "",
          }));
          msg(String(e));
          void scan().catch((err) => warning(String(err)));
        }
      } finally {
        running = false;
      }
    }
    poll();
    const timer = setInterval(poll, 6000);
    document.addEventListener("visibilitychange", poll);
    return () => {
      live = false;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", poll);
    };
  }, [selected, device?.state, page]);
  const model = info["ro.product.model"] || device?.name;
  const p = (key: string) => info[key] || "—";
  const [fit, resize] = useState(localStorage.fit || "fit");
  const ready = (i: number) =>
    !!(i === 0 ? paths.adb && paths.fastboot : i === 1 ? paths.scrcpy : false);
  const chip =
    info["ro.soc.model"] ||
    info["ro.board.platform"] ||
    info["ro.hardware"] ||
    "";
  const vendor =
    info["ro.soc.manufacturer"] ||
    (/^mt[0-9]/i.test(chip)
      ? "MediaTek"
      : /^(qcom|msm|sdm|sm[0-9])/i.test(chip)
        ? "Qualcomm"
        : /^(ums|sc[0-9])/i.test(chip)
          ? "Unisoc"
          : "");
  function screen(virtual: boolean, record = false, pkg = "") {
    task(async () => {
      if (!paths.scrcpy) {
        go(6);
        throw t("Siapkan scrcpy dahulu.", "Set up scrcpy first.");
      }
      const { availWidth: w, availHeight: h } = window.screen;
      const scale = window.devicePixelRatio || 1;
      const width = Math.floor(Math.min(w * 0.89, ((h - 98) * 16) / 9) * scale);
      const height = Math.floor(Math.min(h - 98, (w * 0.89 * 9) / 16) * scale);
      const args = [
        ...(pkg
          ? [
              "--start-app=" + pkg,
              "--window-title=Forge · " + pkg,
              "--window-width=" + Math.round(width * 0.76),
              "--window-height=" + Math.round(height * 0.76),
            ]
          : fit === "full"
            ? ["--fullscreen"]
            : fit === "fit"
              ? [
                  "--window-width=" +
                    Math.max(
                      240,
                      virtual
                        ? width
                        : Math.min(
                            width,
                            Math.floor(((h - 98) * scale * 9) / 16),
                          ),
                    ),
                  "--window-height=" +
                    Math.max(
                      180,
                      virtual ? height : Math.floor((h - 98) * scale),
                    ),
                ]
              : []),
        virtual
          ? "--new-display=" + (res || "1280x720")
          : "--window-title=Nusantara Forge",
        ...(res && !virtual ? ["--max-size=" + res.split("x")[0]] : []),
        ...(fps ? ["--max-fps=" + fps] : []),
        ...(sound ? [] : ["--no-audio"]),
        ...(pad ? ["--gamepad=uhid"] : []),
        ...(onTop && (pkg || fit !== "full") ? ["--always-on-top"] : []),
      ];
      if (record) {
        const target = await save({ defaultPath: "Forge.mp4" });
        if (!target) return;
        args.push("--record=" + target);
      }
      msg(
        t(
          "Tutup jendela scrcpy untuk mengakhiri sesi.",
          "Close scrcpy to end the session.",
        ),
      );
      await query("scrcpy", sn, args);
    });
  }
  function shot() {
    task(async () => {
      const f = await save({ defaultPath: "Forge.png" });
      if (f) return run(["exec-out", "screencap", "-p"], f);
    });
  }
  async function download(id: string) {
    if (
      id === resources[0] &&
      !(await confirm(
        t(
          "Baca dan setujui ketentuan Android SDK di tautan di bawah sebelum mengunduh. Sudah setuju?",
          "Review the Android SDK terms linked below before downloading. Do you agree?",
        ),
      ))
    )
      return;
    loading(id);
    setProgress([0, 0]);
    try {
      const result = await invoke<string>("fetch_tool", { id });
      await scan();
      return result;
    } finally {
      loading("");
      pause(false);
    }
  }
  const key = mode + sn;
  function terminal() {
    const line = cmd.trim();
    if (!line || !sn) return;
    input("");
    history((h) => [line.slice(0, 4096), ...h].slice(0, 60));
    cursor(0);
    const args =
      line.match(/(?:[^\s"]+|"[^"]*")+/g)?.map((v) => v.replaceAll('"', "")) ||
      [];
    if (args[0] === mode) args.shift();
    if (args[0] === "shell")
      args.splice(1, args.length, line.replace(/^(adb\s+)?shell\s*/, ""));
    if (
      !args.length ||
      args[0].startsWith("-") ||
      (mode === "fastboot" &&
        !["getvar", "devices", "reboot", "reboot-bootloader"].includes(args[0]))
    ) {
      msg(
        t("Perintah tidak didukung di Alpha.", "Unsupported command in Alpha."),
      );
      return;
    }
    task(async () => {
      if (!(await confirm(mode + "  •  " + sn + "\n" + line))) return;
      const append = (s: string) =>
        log((prev) => {
          const chunk = s.length > 65536 ? s.slice(0, 65536) + "\n…" : s;
          const lines = [...(prev[key] || []).slice(-59), chunk];
          let size = lines.reduce((n, v) => n + v.length, 0);
          while (size > 262144) size -= lines.shift()!.length;
          const other = Object.entries(prev)
            .filter(([k]) => k !== key)
            .slice(-3);
          return { ...Object.fromEntries(other), [key]: lines };
        });
      append("❯ " + line);
      try {
        append((await run(args)) || "✓");
      } catch (e) {
        append(String(e));
        msg(String(e));
      }
    });
  }
  const safe = (s: string) =>
    /^\/sdcard(?:\/[\w .-]+)*\/?$/.test(s) && !s.includes("..");
  async function browse(d = dir) {
    if (!safe(d)) throw "/sdcard/…";
    const out = await run(["shell", 'ls -1p "' + d + '"']);
    path(d);
    setFiles(out.split(/\r?\n/).filter(Boolean));
  }
  async function packages() {
    setApps(
      (await run(["shell", "pm", "list", "packages", "-3"]))
        .split(/\r?\n/)
        .map((s) => s.replace("package:", ""))
        .filter((s) => /^[\w.]+$/.test(s))
        .sort(),
    );
  }
  useEffect(() => {
    if (page !== 8 || flashTarget?.serial !== selected) startFlash(undefined);
  }, [page, selected, flashTarget]);
  const updates = useUpdates(t, () => go(9));
  const ai = useAI({
    t,
    page,
    go,
    titles,
    serial: sn,
    state: device?.state || "",
    mode,
    info,
  });
  const [onTop, pinWindow] = useState(false);
  const metrics = [
    [t("Baterai", "Battery"), info.battery, "%"],
    [t("Suhu baterai", "Battery temp"), info.temperature, "°C"],
    ["RAM", info.ram, "%"],
    ["Storage", info.storage, "%"],
  ];
  const connect = (
    <button className="white" onClick={() => go(paths.adb ? 5 : 6)}>
      {paths.adb
        ? t("Hubungkan HP", "Connect phone")
        : t("Siapkan tools", "Set up tools")}
      <ArrowUpRight />
    </button>
  );
  const context = {
    t,
    go,
    info,
    serial: sn,
    state: device?.state || "",
    adb,
    fb,
    model: model === sn ? "" : model || "",
    run,
    task,
  };
  return (
    <div className={"app " + (small ? "mini " : "") + (motion ? "" : "still")}>
      {!intro && updates.overlay}
      {page !== 12 && ai.ui}
      {nav.modal}
      <aside>
        <div className="brand">
          <b>N</b>
          <strong>Nusantara Forge</strong>
        </div>
        {[0, 21, 12, 1, 13, 15, 17, 4, 6, 9, 20].map((i) => {
          const v = titles[i];
          const Icon = icons[i];
          return (
            <React.Fragment key={i}>
              {[0, 1, 6].includes(i) && (
                <label>
                  {i === 0
                    ? t("UTAMA", "MAIN")
                    : i === 1
                      ? "TOOLKIT"
                      : t("SISTEM", "SYSTEM")}
                </label>
              )}
              <button
                title={v}
                className={page === i ? "active" : ""}
                onClick={() => go(i)}
              >
                <Icon />
                <span>{v}</span>
                {i === 9 && updates.badge && <small>{updates.badge}</small>}
              </button>
            </React.Fragment>
          );
        })}
        <footer>
          <b>R</b>
          <span>
            Riyzz<small>v{version} Alpha</small>
          </span>
        </footer>
      </aside>
      <main>
        <header>
          <button onClick={() => collapse(!small)}>
            <PanelLeft />
          </button>
          <span className="crumb">{titles[page]}</span>
          {updates.badge && page !== 9 && (
            <button
              className="newRelease"
              title={titles[9]}
              onClick={() => go(9)}
            >
              <CloudDownload />
              {updates.badge}
            </button>
          )}
          <div className="fill" />
          {nav.header}
          <button title="Forge AI" onClick={ai.open}>
            <BrainCircuit />
          </button>
          <select value={selected} onChange={(e) => select(e.target.value)}>
            <option value="">
              {t("Pilih perangkat", "Select device")} ({all.length})
            </option>
            {all.map((d) => (
              <option key={d.mode + d.id} value={d.mode + d.id}>
                {d.name !== d.id ? d.name + " · " : ""}
                {d.id} · {d.state}
              </option>
            ))}
          </select>
          <button
            disabled={scanning}
            className={scanning ? "scanning" : ""}
            title="Scan"
            onClick={() => task(scan)}
          >
            <RefreshCw />
          </button>
          <button
            onClick={() => {
              language(!en);
              localStorage.lang = en ? "id" : "en";
            }}
          >
            <Languages />
            {en ? "EN" : "ID"}
          </button>
        </header>
        <article key={page}>
          {scanError && (
            <section role="alert" className="scanError">
              <strong>
                {t("Pindai sebagian gagal", "Partial scan failure")}
              </strong>
              <p>{scanError}</p>
              <Ask s={scanError} />
              <button onClick={() => task(scan)}>
                {t("Coba lagi", "Retry")}
              </button>
            </section>
          )}
          {page === 12 && ai.ui}
          {page !== 12 && page !== 0 && nav.bar}
          <div key={selected + ":" + device?.state} className="nfLab">
            {page === 14 && <Health {...context} />}
            {page === 15 && <Recovery {...context} />}
            {page === 16 && <MapView {...context} />}
            {page === 17 && <Workspace {...context} />}
          </div>
          {page === 18 && <Lab {...context} />}
          {page === 19 && <Academy {...context} />}
          {page === 20 && (
            <>
              {nav.prefs}
              <Plugins {...context} titles={titles} />
            </>
          )}
          {page === 21 && nav.directory}
          {page > 0 && page < 6 && !adb && (
            <section className="row">
              <Usb />
              {device?.state ||
                t("Belum ada perangkat aktif", "No active device")}
              <div className="fill" />
              <button onClick={() => task(scan)}>Scan</button>
            </section>
          )}
          {page === 0 && (
            <>
              <div className="hero">
                <div className="rings">
                  <div className="phone">
                    <i />
                    <BrandMark
                      model={[
                        info["ro.product.manufacturer"],
                        info["ro.product.brand"],
                        model,
                      ].join(" ")}
                    />
                  </div>
                </div>
                <small>
                  ●　
                  {device
                    ? mode.toUpperCase() + "  /  " + device.state.toUpperCase()
                    : t("MENUNGGU KONEKSI", "WAITING FOR DEVICE")}
                </small>
                <h1>{model || t("Hubungkan Android", "Connect Android")}</h1>
                <p>
                  {adb
                    ? "Android " +
                      p("ro.build.version.release") +
                      "　/　" +
                      p("ro.product.cpu.abi") +
                      "　/　" +
                      (info["ro.product.device"] || "—")
                    : fb
                      ? t(
                          "Fastboot terhubung · periksa partisi sebelum menulis.",
                          "Fastboot connected · review partitions before writing.",
                        )
                      : device?.state === "unauthorized"
                        ? t(
                            "Buka kunci HP dan setujui USB debugging, lalu pindai ulang.",
                            "Unlock the phone and allow USB debugging, then rescan.",
                          )
                        : device?.state === "offline"
                          ? t(
                              "Periksa kabel atau Wi-Fi lalu pindai ulang.",
                              "Check USB or Wi-Fi and rescan.",
                            )
                          : all.length > 1 && !device
                            ? t(
                                "Pilih serial perangkat di bagian atas.",
                                "Select a device serial above.",
                              )
                            : t(
                                "Gunakan kabel USB atau debugging nirkabel.",
                                "Use a USB cable or wireless debugging.",
                              )}
                </p>
                <div className="row wrap">
                  {adb ? (
                    <button className="white" onClick={() => screen(false)}>
                      <Monitor />
                      Mirror
                    </button>
                  ) : fb ? (
                    <button className="white" onClick={() => go(8)}>
                      Flash Center <ArrowUpRight />
                    </button>
                  ) : (
                    connect
                  )}
                  {device &&
                    ["offline", "unauthorized"].includes(device.state) && (
                      <Ask s={device.state} />
                    )}
                  <button onClick={() => task(scan)}>
                    <RefreshCw />
                    {t("Pindai ulang", "Rescan")}
                  </button>
                </div>
              </div>
              {nav.home}
              {adb && (
                <div className="deviceLine">
                  <span>
                    {sn.includes(":") ? "Wi-Fi" : "ADB"} · {sn}
                  </span>
                  <span>
                    {info["ro.soc.model"] || info["ro.board.platform"] || "—"}
                  </span>
                  <span>
                    Slot{" "}
                    {info["ro.boot.slot_suffix"]
                      ?.replace("_", "")
                      .toUpperCase() || "—"}
                  </span>
                </div>
              )}
              <div className="metrics">
                {metrics.map(([k, v, u]) => (
                  <section key={k}>
                    <small>{k}</small>
                    <h2>{v && v !== "NaN" ? v + String(u) : "—"}</h2>
                    <div className="track">
                      <div style={{ width: (Number(v) || 0) + "%" }} />
                    </div>
                  </section>
                ))}
              </div>
              {adb && (
                <section className="specs">
                  {[
                    ["SoC", [vendor, chip].filter(Boolean).join(" ")],
                    [
                      "CPU",
                      [
                        info["ro.product.cpu.abi"],
                        info.cores ? info.cores + " cores" : "",
                      ]
                        .filter(Boolean)
                        .join(" · "),
                    ],
                    ["GPU", info.gpu],
                    ["Kernel", info.kernel],
                    ["ro.product.device", info["ro.product.device"]],
                    ["Build", info["ro.build.display.id"]],
                  ].map(([key, v]) => (
                    <div key={key}>
                      <small>{key}</small>
                      {v || "—"}
                    </div>
                  ))}
                </section>
              )}
              <h3>{t("Akses cepat", "Quick actions")}</h3>
              <div className="row wrap">
                <button disabled={!adb} onClick={shot}>
                  <Camera />
                  Screenshot
                </button>
                <button disabled={!adb} onClick={() => screen(false, true)}>
                  <Video />
                  {t("Rekam", "Record")}
                </button>
                <button onClick={() => go(4)}>
                  <SquareTerminal />
                  Terminal
                </button>
                <button onClick={() => go(5)}>
                  <Wifi />
                  Wi-Fi
                </button>
              </div>
              <section>
                <div className="row">
                  <Activity />
                  RAM · 6s
                </div>
                <svg
                  className="chart"
                  viewBox="0 0 400 105"
                  preserveAspectRatio="none"
                >
                  <polyline
                    fill="none"
                    stroke="white"
                    points={sample
                      .map((n, i) => [i * 10, 102 - n].join(","))
                      .join(" ")}
                  />
                </svg>
              </section>
            </>
          )}
          {page === 1 && (
            <>
              <section>
                <div className="row wrap">
                  <strong>scrcpy</strong>
                  <div className="fill" />
                  <select
                    aria-label="Window"
                    value={fit}
                    onChange={(e) => {
                      resize(e.target.value);
                      localStorage.fit = e.target.value;
                    }}
                  >
                    <option value="fit">
                      {t("Pas layar", "Fit to screen")}
                    </option>
                    <option value="full">
                      {t("Layar penuh", "Fullscreen")}
                    </option>
                    <option value="auto">
                      {t("Ukuran bawaan", "Default window")}
                    </option>
                  </select>
                </div>
                <p>
                  {t(
                    "Layar virtual memerlukan dukungan ROM dan launcher. Jika kosong, gunakan Mirror.",
                    "Virtual display requires ROM and launcher support. If blank, use Mirror.",
                  )}
                </p>
                <div className="row wrap">
                  <select
                    value={res}
                    onChange={(e) => resolution(e.target.value)}
                  >
                    {[
                      "",
                      "1280x720",
                      "1920x1080",
                      "2560x1440",
                      "3840x2160",
                    ].map((x) => (
                      <option key={x} value={x}>
                        {x || "Auto · Desktop 720p"}
                      </option>
                    ))}
                  </select>
                  <select value={fps} onChange={(e) => rate(e.target.value)}>
                    {["", "30", "60", "90", "120"].map((x) => (
                      <option key={x} value={x}>
                        {x ? x + " FPS" : "Auto FPS"}
                      </option>
                    ))}
                  </select>
                  <button
                    aria-pressed={onTop}
                    onClick={() => pinWindow(!onTop)}
                  >
                    {t("Selalu di atas", "Always on top")} {onTop ? "✓" : "–"}
                  </button>
                  <button onClick={() => audio(!sound)}>
                    Audio {sound ? "✓" : "–"}
                  </button>
                  <button onClick={() => game(!pad)}>
                    Gamepad {pad ? "✓" : "–"}
                  </button>
                </div>
              </section>
              <div className="row wrap">
                <button
                  disabled={!adb}
                  className="white"
                  onClick={() => screen(false)}
                >
                  Mirror
                </button>
                <button disabled={!adb} onClick={() => screen(true)}>
                  Virtual display
                </button>
                <button disabled={!adb} onClick={() => screen(false, true)}>
                  <Video />
                  MP4
                </button>
                <button disabled={!adb} onClick={shot}>
                  <Camera />
                  PNG
                </button>
              </div>
              <AppsWindow
                key={sn}
                serial={adb ? sn : ""}
                t={t}
                launch={(pkg) => screen(true, false, pkg)}
              />
            </>
          )}
          {page === 2 && (
            <>
              <div className="row">
                <input
                  className="fill"
                  value={dir}
                  onChange={(e) => {
                    path(e.target.value);
                    setFiles([]);
                  }}
                />
                <button disabled={!adb} onClick={() => task(() => browse())}>
                  Open
                </button>
                <button
                  disabled={!adb}
                  onClick={() =>
                    task(() =>
                      browse(dir.replace(/\/[^/]+\/?$/, "") || "/sdcard"),
                    )
                  }
                >
                  ↑
                </button>
              </div>
              <Transfer
                key={selected}
                dir={dir}
                valid={safe(dir)}
                ctx={context}
                refresh={() => browse()}
              >
                <button disabled={!adb} onClick={() => task(() => browse())}>
                  {t("Muat folder", "Load folder")}
                </button>
                {files.map((f) => (
                  <button
                    className="line"
                    key={f}
                    onClick={() =>
                      task(async () => {
                        const full = dir.replace(/\/$/, "") + "/" + f;
                        if (f.endsWith("/")) return browse(full.slice(0, -1));
                        const dst = await save({ defaultPath: f });
                        if (dst) return run(["pull", full, dst]);
                      })
                    }
                  >
                    {f}
                    {f.endsWith("/") ? <ChevronRight /> : <Download />}
                  </button>
                ))}
              </Transfer>
            </>
          )}
          {page === 3 && (
            <>
              <div className="row">
                <input
                  placeholder="Package…"
                  value={filter}
                  onChange={(e) => search(e.target.value)}
                />
                <button disabled={!adb} onClick={() => task(packages)}>
                  Scan
                </button>
                <button
                  disabled={!adb}
                  onClick={() =>
                    task(async () => {
                      const f = await open({
                        filters: [{ name: "APK", extensions: ["apk"] }],
                      });
                      if (
                        f &&
                        (await confirm("Install " + f + " → " + sn + "?"))
                      ) {
                        await run(["install", f]);
                        await packages();
                      }
                    })
                  }
                >
                  Install APK
                </button>
              </div>
              {apps
                .filter((a) => a.includes(filter))
                .map((a) => (
                  <section key={a}>
                    <p>{a}</p>
                    <div className="row">
                      <button
                        onClick={() =>
                          task(() => run(["shell", "dumpsys", "package", a]))
                        }
                      >
                        Info
                      </button>
                      <button
                        onClick={() =>
                          task(async () => {
                            const dst = await open({ directory: true });
                            if (!dst) return;
                            const paths = (
                              await run(["shell", "pm", "path", a])
                            )
                              .split(/\r?\n/)
                              .filter((x) => x.startsWith("package:"));
                            if (!paths.length) throw "APK ?";
                            for (const s of paths)
                              await run([
                                "pull",
                                s.slice(8),
                                dst + "/" + a + "-" + s.split("/").pop(),
                              ]);
                            return dst;
                          })
                        }
                      >
                        Backup APK
                      </button>
                      <button
                        onClick={() =>
                          task(async () => {
                            if (
                              await confirm(
                                "Uninstall " +
                                  a +
                                  " (" +
                                  sn +
                                  ")? " +
                                  t(
                                    "Data aplikasi akan dihapus.",
                                    "App data will be deleted.",
                                  ),
                              )
                            ) {
                              await run(["uninstall", a]);
                              await packages();
                            }
                          })
                        }
                      >
                        Uninstall
                      </button>
                    </div>
                  </section>
                ))}
            </>
          )}
          {page === 5 && (
            <>
              <section>
                <h3>Wireless debugging</h3>
                <p>
                  {t(
                    "Pakai port pairing untuk Pair, lalu ganti ke port koneksi untuk Connect.",
                    "Use the pairing port for Pair, then switch to the connection port for Connect.",
                  )}
                </p>
                <div className="row wrap">
                  <input
                    value={ip}
                    onChange={(e) => address(e.target.value)}
                    placeholder="IP:port"
                  />
                  <input
                    style={{ width: 104 }}
                    value={pin}
                    type="password"
                    onChange={(e) => code(e.target.value)}
                    placeholder="PIN"
                  />
                  {["pair", "connect", "disconnect"].map((x) => (
                    <button
                      key={x}
                      disabled={
                        !/^[\d.]+:\d+$/.test(ip) ||
                        (x === "pair" && !/^\d{6}$/.test(pin))
                      }
                      onClick={() =>
                        task(async () => {
                          code("");
                          const r = await query(
                            "adb",
                            "",
                            x === "pair" ? [x, ip, pin] : [x, ip],
                          );
                          await scan();
                          return r;
                        })
                      }
                    >
                      {x}
                    </button>
                  ))}
                </div>
              </section>
              <div className="row wrap">
                <button onClick={() => task(() => query("drivers", "", []))}>
                  <Usb />
                  USB · Windows
                </button>
                {["", "recovery", "bootloader"].map((x) => (
                  <button
                    key={x}
                    disabled={!adb && (!fb || !!x)}
                    onClick={() =>
                      task(async () => {
                        if (await confirm("Reboot " + sn + " " + x + "?"))
                          return run(x ? ["reboot", x] : ["reboot"]);
                      })
                    }
                  >
                    <Power />
                    {x || "Reboot"}
                  </button>
                ))}
              </div>
              <section>
                <h3>ROM & Boot</h3>
                {[
                  "ro.build.display.id",
                  "ro.build.fingerprint",
                  "ro.treble.enabled",
                  "ro.product.cpu.abilist",
                  "ro.vndk.version",
                  "ro.boot.slot_suffix",
                  "ro.boot.verifiedbootstate",
                  "ro.boot.flash.locked",
                ].map((k) => (
                  <p key={k}>
                    {k}　<strong>{p(k)}</strong>
                  </p>
                ))}
                {fb && <p>{p("slot")}</p>}
                <div className="row wrap">
                  <button
                    disabled={!adb}
                    onClick={() =>
                      task(() =>
                        run([
                          "shell",
                          'command -v su; pm list packages | grep -Ei "magisk|kernelsu|apatch" || echo —',
                        ]),
                      )
                    }
                  >
                    su / Manager
                  </button>
                  <button
                    disabled={!adb}
                    onClick={() =>
                      task(() => run(["shell", "dumpsys", "cpuinfo"]))
                    }
                  >
                    CPU
                  </button>
                  <button
                    disabled={!adb}
                    onClick={() =>
                      task(() => run(["logcat", "-d", "-t", "150"]))
                    }
                  >
                    Logcat
                  </button>
                  {["product", "current-slot", "slot-count", "unlocked"].map(
                    (x) => (
                      <button
                        key={x}
                        disabled={!fb}
                        onClick={() => task(() => run(["getvar", x]))}
                      >
                        {x}
                      </button>
                    ),
                  )}
                </div>
              </section>
            </>
          )}
          {page === 6 && (
            <>
              <div className="row wrap">
                <small>
                  {t(
                    "Tools lokal dipakai otomatis. Pilih folder untuk mengganti lokasi.",
                    "Existing tools are used automatically. Select a folder to switch paths.",
                  )}
                </small>
                <button disabled={!!busy} onClick={() => task(scan)}>
                  <RefreshCw />
                  {t("Cek ulang", "Rescan")}
                </button>
              </div>

              {resources.map((id, i) => (
                <section key={id}>
                  <div className="row">
                    <h3>{id}</h3>
                    <div className="fill" />
                    {i < 2 && (
                      <button
                        disabled={!!busy}
                        onClick={() =>
                          task(async () => {
                            const path = await open({ directory: true });
                            if (path) {
                              for (const name of i
                                ? ["scrcpy"]
                                : ["adb", "fastboot"])
                                await invoke("locate", { name, path });
                              await scan();
                            }
                          })
                        }
                      >
                        <Folder />
                        {t("Pilih folder", "Choose folder")}
                      </button>
                    )}
                    <button
                      disabled={!!busy || ready(i)}
                      onClick={() => task(() => download(id))}
                    >
                      {ready(i) ? (
                        t("✓ Dipakai", "✓ In use")
                      ) : (
                        <>
                          <Download />
                          {busy === id ? "…" : t("Unduh", "Download")}
                        </>
                      )}
                    </button>
                  </div>
                  <small>
                    {
                      [
                        "Google · ADB + Fastboot",
                        "Genymobile · Windows x64",
                        "topjohnwu · APK",
                        "tiann · APK",
                      ][i]
                    }
                  </small>
                  {i < 2 && (
                    <p>
                      {paths[i ? "scrcpy" : "adb"] || "—"}
                      {!i && (
                        <>
                          <br />
                          {paths.fastboot || "—"}
                        </>
                      )}
                    </p>
                  )}
                  {busy === id && (
                    <>
                      <progress
                        max={progress[1] || 1}
                        value={progress[1] ? progress[0] : undefined}
                      />{" "}
                      {(progress[0] / 1048576).toFixed(1)} MB
                      <div className="row">
                        <button
                          onClick={() =>
                            task(async () => {
                              await invoke("transfer_control", {
                                state: paused ? 0 : 1,
                              });
                              pause(!paused);
                            })
                          }
                        >
                          {paused ? t("Lanjut", "Resume") : t("Jeda", "Pause")}
                        </button>
                        <button
                          onClick={() =>
                            task(async () => {
                              await invoke("transfer_control", { state: 2 });
                            })
                          }
                        >
                          {t("Batalkan", "Cancel")}
                        </button>
                      </div>
                    </>
                  )}
                </section>
              ))}
              <button
                onClick={() =>
                  navigator.clipboard.writeText(
                    "https://developer.android.com/studio/terms",
                  )
                }
              >
                <Copy />
                Android SDK · {t("Salin URL ketentuan", "Copy terms URL")}
              </button>
            </>
          )}
          {page === 13 && (
            <Rescue
              t={t}
              device={device}
              count={all.length}
              paths={paths}
              scan={scan}
              go={go}
              flash={(i, draft) => {
                startFlash({ tab: i, serial: selected, draft });
                go(8);
              }}
              ai={ai.rescue}
              aiBusy={ai.occupied}
            />
          )}
          {page === 9 && updates.content}
          {page === 10 && (
            <Drivers
              model={[info["ro.product.manufacturer"], model].join(" ")}
              t={t}
            />
          )}
          {page === 11 && <History t={t} />}
          {page === 8 && (
            <Flash
              initialTab={
                flashTarget?.serial === selected ? flashTarget.tab : 0
              }
              draft={
                flashTarget?.serial === selected ? flashTarget.draft : undefined
              }
              codename={info["ro.product.device"] || ""}
              key={selected + device?.state}
              serial={fb ? sn : ""}
              sideload={device?.state === "sideload" ? sn : ""}
              t={t}
            />
          )}
          {page === 7 && (
            <section>
              <h3>Rescue Center</h3>
              <p>
                {t(
                  "Untuk bootloop atau HP mati, buka Rescue Center. Pantau 30 detik saat menyambungkan kabel data, cek tab Hardbrick dan catat hasilnya. Periksa firmware resmi sebelum membuka Flash Center.",
                  "For boot loops or an unresponsive phone, open Rescue Center. Monitor for 30 seconds while connecting a data cable. Review Hardbrick and check official firmware before opening Flash Center.",
                )}
              </p>
              <h3>Forge AI</h3>
              <p>
                {t(
                  "Pilih Forge AI di sebelah error. Tinjau teks sebelum mengirim ke APIAIFree atau gambar ke BlockRun. Jangan kirim data rahasia. Untuk latihan buka Forge Academy.",
                  "Select Forge AI next to an error. Review before sending text to APIAIFree or images to BlockRun. Keep secrets out. Find practice in Forge Academy.",
                )}
              </p>
              <h3>{t("Mulai dari sini", "Getting started")}</h3>
              <p>
                {t(
                  "1. Buka Unduhan. Cek lokasi Platform Tools dan scrcpy. Pilih folder jika sudah punya. Unduh hanya yang belum tersedia.",
                  "1. In Downloads, check Platform Tools and scrcpy paths. Select existing folders or download missing tools.",
                )}
              </p>
              <p>
                {t(
                  "2. Hubungkan HP dengan kabel data dan pilih serial di atas. Forge memindai tiap 5 detik. Jika HP tidak muncul, buka Driver Manager, pilih perangkat USB lalu Cari driver. Periksa nama penerbit sebelum menyetujui izin Windows.",
                  "2. Connect a data cable and select the serial above. Forge scans every 5 seconds. If missing, open Driver Manager, select your USB device and Find driver. Check the publisher before approving installation.",
                )}
              </p>
              <h3>USB / Unauthorized</h3>
              <p>
                {t(
                  "Aktifkan USB debugging, buka kunci HP, lalu izinkan hanya komputer milikmu. Coba kabel data lain dan cek driver OEM di Device Manager. Klik Pindai ulang.",
                  "Enable USB debugging, unlock the phone and approve only your computer. Try a data cable and check the OEM driver in Device Manager. Rescan.",
                )}
              </p>
              <h3>Fastboot</h3>
              <p>
                {t(
                  "Setelah reboot, pindai ulang. Driver bootloader bisa berbeda. Gunakan Flash Center untuk memeriksa satu file .img.",
                  "Rescan after reboot. The bootloader may need a different driver. Use Flash Center to review a single .img.",
                )}
              </p>
              <h3>Full OTA</h3>
              <p>
                {t(
                  "Catat ro.product.device di Ringkasan. Cadangkan data. Siapkan full OTA ZIP dan SHA-256 dari vendor sesuai model dan region. Di recovery bawaan pilih Apply update from ADB, lalu Flash Center → Full OTA → Periksa. Jika menu tidak tersedia atau hash tidak cocok, hentikan. Cek hasil akhir di layar HP.",
                  "Note ro.product.device in Overview. Back up first. Obtain a matching full OTA ZIP and SHA-256 from the vendor. In stock recovery choose Apply update from ADB, then Flash Center → Full OTA → Check. Stop for missing options or mismatches. Verify success on the phone.",
                )}
              </p>
              <h3>Desktop</h3>
              <p>
                {t(
                  "Pilih Pas layar lalu Mirror. Untuk jendela terpisah pilih Muat aplikasi, cari nama paket, lalu klik. Geser atau ubah ukuran lewat bingkai jendela Windows. Jika kosong, kembali ke Mirror.",
                  "Choose Fit to screen and Mirror. For separate windows click Load apps, find a package and click it. Move and resize via Windows borders. If blank, use Mirror.",
                )}
              </p>
              <p>
                {t(
                  "Unduh scrcpy dan Platform Tools. Untuk laptop RAM 4 GB mulai dari 720p dan 30 FPS.",
                  "Download scrcpy and Platform Tools. Start at 720p and 30 FPS for 4 GB laptops.",
                )}
              </p>
              <button
                onClick={() => {
                  localStorage.motion = motion ? "off" : "on";
                  animate(!motion);
                }}
              >
                {t("Animasi", "Animation")} {motion ? "✓" : "–"}
              </button>
            </section>
          )}
          {(page === 4 || pinned) && (
            <section className={page === 4 ? "nfTerm" : "nfTerm nfFloat"}>
              <div className="row">
                <SquareTerminal />
                <button
                  title="Pin terminal"
                  className={pinned ? "active" : ""}
                  onClick={() => dock(!pinned)}
                >
                  {pinned ? <Minimize2 /> : <Pin />}
                </button>
                {mode} / {sn || "—"}
                <div className="fill" />
                <Ask s={cmd || logs[key]?.at(-1) || ""} />
                <button onClick={() => log({ ...logs, [key]: [] })}>
                  Clear
                </button>
              </div>
              <pre>
                {logs[key]?.join("\n") ||
                  t(
                    "Riwayat sesi • ↑ ↓ memilih perintah",
                    "Session history • ↑ ↓ select commands",
                  )}
              </pre>
              <Suggestions
                t={t}
                cmd={cmd}
                fb={fb}
                input={input}
                last={logs[key]?.at(-1) || ""}
              />
              <form
                className="row"
                onSubmit={(e) => {
                  e.preventDefault();
                  terminal();
                }}
              >
                <code>{mode} ❯</code>
                <input
                  className="fill"
                  placeholder={
                    fb ? "getvar product" : "shell getprop ro.product.model"
                  }
                  list="completions"
                  value={cmd}
                  onChange={(e) => input(e.target.value)}
                  onKeyDown={(e) => {
                    if (["ArrowUp", "ArrowDown"].includes(e.key)) {
                      e.preventDefault();
                      const n = Math.max(
                        0,
                        Math.min(
                          hist.length,
                          index + (e.key === "ArrowUp" ? 1 : -1),
                        ),
                      );
                      cursor(n);
                      input(hist[n - 1] || "");
                    }
                  }}
                />
                <datalist id="completions">
                  {(fb
                    ? [
                        "getvar product",
                        "getvar current-slot",
                        "getvar is-userspace",
                      ]
                    : [
                        "shell getprop ro.product.model",
                        "shell df -h /data",
                        "shell dumpsys battery",
                        "shell uname -r",
                      ]
                  ).map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </datalist>
                <button disabled={!adb && !fb}>Run</button>
              </form>
            </section>
          )}
        </article>
        {status && status !== "✓" && (
          <div className="notice">
            <button onClick={() => msg("")}>×</button>
            {status}
            {status !== "…" && (
              <>
                <CopyLog s={status} t={t} />
                <Ask s={status} />
                {/error|fail|denied|offline|unauthorized|not found|locked|mismatch|disconnected|gagal/i.test(
                  status,
                ) && <p>{explain(status, t)}</p>}
              </>
            )}
          </div>
        )}
      </main>
      {intro && (
        <div className="splash">
          <section>
            <b>N</b>
            <h1>Nusantara Forge</h1>
            <p>
              01　
              {t(
                "Pilih folder ADB atau unduh Platform Tools.",
                "Choose an ADB folder or download Platform Tools.",
              )}
            </p>
            <p>
              02　
              {t(
                "Aktifkan USB debugging dan izinkan PC ini di HP.",
                "Enable USB debugging and approve this PC on the phone.",
              )}
            </p>
            <p>
              03　
              {t(
                "Pindai ulang dan pilih perangkat.",
                "Rescan and select your device.",
              )}
            </p>
            <div className="row">
              <button
                className="white"
                onClick={() => {
                  localStorage.seen = "1";
                  show(false);
                  go(paths.adb ? 0 : 6);
                }}
              >
                {t("Mulai", "Get started")}
                <ChevronRight />
              </button>
              <button
                onClick={() => {
                  language(!en);
                  localStorage.lang = en ? "id" : "en";
                }}
              >
                {en ? "Indonesia" : "English"}
              </button>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
