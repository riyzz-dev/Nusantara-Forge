import { fitBox, virtualScreen } from "./forgeLayout";
import React, { useEffect, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { save } from "@tauri-apps/plugin-dialog";
import {
  ArrowUpRight,
  Camera,
  Monitor,
  PanelsTopLeft,
  AppWindow,
  RefreshCw,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Smartphone,
  Star,
  Video,
  X,
} from "lucide-react";
import { Ask } from "./ForgeAI";
import { type T } from "./Tools";
import {
  defaults,
  appName,
  capabilities,
  command,
  readSettings,
  virtualSize,
  packages,
  packageId,
  rates,
  sizes,
  bitrates,
  densities,
  type Options,
  type Target,
} from "./desktopOptions";
import "./desktop.css";
import { DesktopHome } from "./DesktopHome";

type Props = {
  t: T;
  serial: string;
  tool?: string;
  model: string;
  go: (i: number) => void;
  active: boolean;
  shot: () => void;
  msg: (s: string) => void;
};
export type Session = {
  id: string;
  serial: string;
  label: string;
  sound: boolean;
  model: string;
};
const exec = (name: string, serial: string, args: string[]) =>
  invoke<string>("execute", { name, serial, args });
export function getPins(): string[] {
  try {
    const data = JSON.parse(localStorage.getItem("deskPins") || "[]");
    return Array.isArray(data)
      ? data
          .filter((x) => typeof x === "string" && packageId.test(x))
          .slice(0, 24)
      : [];
  } catch {
    return [];
  }
}
async function loadLaunchers(serial: string) {
  const raw = await exec("adb", serial, [
    "shell",
    "cmd",
    "package",
    "query-activities",
    "--brief",
    "--components",
    "-a",
    "android.intent.action.MAIN",
    "-c",
    "android.intent.category.LAUNCHER",
  ]).catch(() => "");
  let list = packages(raw, true);
  const fallback = !list.length;
  if (!list.length)
    list = packages(
      await exec("adb", serial, ["shell", "pm", "list", "packages"]),
      false,
    );
  return { list, fallback };
}
function AppWindows({
  serial,
  t,
  disabled,
  busy,
  launch,
  controls,
}: {
  serial: string;
  t: T;
  disabled: boolean;
  busy: (name: string) => boolean;
  launch: (p: string) => void;
  controls: React.ReactNode;
}) {
  const input = useRef<HTMLInputElement>(null);
  const focusAfterScan = useRef(false);
  useEffect(() => {
    if (!loading && focusAfterScan.current) {
      input.current?.focus({ preventScroll: true });
      focusAfterScan.current = false;
    }
  });
  const [items, set] = useState<string[]>([]),
    [q, type] = useState(""),
    [loading, wait] = useState(false),
    [fallback, all] = useState(false),
    [error, fail] = useState(""),
    [pins, mark] = useState(getPins),
    [only, filter] = useState(false);
  async function scan() {
    if (!serial || loading) return;
    focusAfterScan.current = true;
    wait(true);
    fail("");
    type("");
    filter(false);
    set([]);
    try {
      const { list, fallback } = await loadLaunchers(serial);
      all(fallback);
      if (!list.length)
        fail(t("Tidak ada paket yang terbaca.", "No packages reported."));
      set(list);
    } catch (e) {
      fail(String(e));
    } finally {
      wait(false);
    }
  }
  function favorite(pkg: string) {
    const next = pins.includes(pkg)
      ? pins.filter((p) => p !== pkg)
      : [pkg, ...pins].slice(0, 24);
    mark(next);
    try {
      localStorage.deskPins = JSON.stringify(next);
    } catch {
      fail(
        t(
          "Favorit hanya tersimpan selama sesi ini.",
          "Favorites are available for this session only.",
        ),
      );
    }
  }
  const rows = items
    .filter(
      (x) =>
        (!only || pins.includes(x)) &&
        (appName(x) + " " + x).toLowerCase().includes(q.trim().toLowerCase()),
    )
    .sort((a, b) => Number(pins.includes(b)) - Number(pins.includes(a)));
  return (
    <section className="deskApps" id="floating-apps">
      <div className="row wrap">
        <PanelsTopLeft />
        <h3 className="fill">{t("Jendela aplikasi", "App windows")}</h3>
        <button disabled={!serial || loading} onClick={scan}>
          <RefreshCw />
          {loading ? "…" : t("Muat aplikasi", "Load apps")}
        </button>
      </div>
      {controls}
      <p>
        {t(
          "Pilih aplikasi untuk membukanya di desktop Forge. Seret judul jendela untuk memindahkan, atau sudut kanan bawah untuk mengubah ukuran.",
          "Choose an app to open it in Forge. Drag its title to move the window or its lower right corner to resize.",
        )}
      </p>
      {error && (
        <p role="alert">
          {error} <Ask s={error} />
        </p>
      )}
      {items.length > 0 && (
        <>
          {fallback && (
            <p>
              {t(
                "Daftar peluncur tidak tersedia. Beberapa paket berikut mungkin tidak bisa dibuka.",
                "Launcher data unavailable. Some packages may not open.",
              )}
            </p>
          )}
          <div className="row wrap">
            <label className="appFind">
              <Search />
              <input
                ref={input}
                aria-label="Filter apps"
                placeholder={t(
                  "Cari TikTok atau nama paket…",
                  "Find TikTok or a package…",
                )}
                value={q}
                onChange={(e) => type(e.target.value)}
              />
            </label>
            <button aria-pressed={only} onClick={() => filter(!only)}>
              <Star />
              {t("Favorit", "Favorites")}
            </button>
            <small>
              {rows.length} / {items.length}
            </small>
          </div>
          <div className="entries">
            {!rows.length && <p>{t("Tidak ada hasil.", "No matches.")}</p>}
            {rows.map((pkg) => (
              <div key={pkg} className="appEntry">
                <button
                  title={
                    (pins.includes(pkg)
                      ? t("Lepas", "Unpin")
                      : t("Favorit", "Pin")) +
                    " " +
                    pkg
                  }
                  aria-pressed={pins.includes(pkg)}
                  onClick={() => favorite(pkg)}
                >
                  <Star fill={pins.includes(pkg) ? "currentColor" : "none"} />
                </button>
                <button
                  className="line"
                  disabled={disabled || busy(pkg)}
                  onClick={() => launch(pkg)}
                >
                  {appName(pkg) ? (
                    <span>
                      <strong>{appName(pkg)}</strong>
                      <small>{pkg}</small>
                    </span>
                  ) : (
                    pkg
                  )}
                  <ArrowUpRight />
                </button>
              </div>
            ))}
          </div>
        </>
      )}
    </section>
  );
}

function SessionTools({ s, t }: { s: Session; t: T }) {
  const [err, error] = useState("");
  const [waiting, set] = useState(false);
  async function send(action: string) {
    set(true);
    error("");
    try {
      await invoke("desktop_window", {
        serial: s.serial,
        label: s.label === "MP4" ? "Record" : s.label,
        action,
      });
    } catch (e) {
      error(
        String(e).includes("Restore")
          ? t(
              "Pilih Pulihkan, lalu atur posisi lagi.",
              "Restore the window before arranging it.",
            )
          : t(
              "Tunggu sampai jendela scrcpy muncul. Keluar dari layar penuh jika perlu.",
              "Wait for the scrcpy window and leave fullscreen if needed.",
            ),
      );
    } finally {
      set(false);
    }
  }
  return (
    <div className="deskActions">
      {[
        ["mini", "Mini"],
        ["left", t("Kiri", "Left")],
        ["center", t("Tengah", "Center")],
        ["right", t("Kanan", "Right")],
        ["pin", t("Sematkan / lepas", "Pin / unpin")],
        ["minimize", t("Minimalkan", "Minimize")],
        ["restore", t("Pulihkan", "Restore")],
      ].map(([key, text]) => (
        <button key={key} disabled={waiting} onClick={() => send(key)}>
          {text}
        </button>
      ))}
      {err && <small role="status">{err}</small>}
    </div>
  );
}
function area() {
  return {
    width: window.innerWidth,
    height: window.innerHeight,
  };
}
export function useDesktop({
  t,
  serial,
  model,
  go,
  msg,
  active,
  shot,
  tool,
}: Props) {
  const [initial, begin] = useState("");
  const [homeSerial, showHome] = useState("");
  const home = !!serial && serial === homeSerial;
  useEffect(() => {
    if (!active || !home) showHome("");
  }, [active, home]);
  const [o, set] = useState(readSettings),
    [caps, detect] = useState(() => capabilities("")),
    [probed, cache] = useState(""),
    [running, sessions] = useState<Session[]>([]),
    [failure, fail] = useState<{ serial: string; error: string }>(),
    [notice, say] = useState<{ serial: string; text: string }>();
  const open = useRef(new Map<string, Session>());
  const current = useRef({ serial, active });
  current.current = { serial, active };
  useEffect(() => {
    // Probe scrcpy only on a mirror request.
    if (!tool || probed !== tool) {
      detect(capabilities(""));
      cache("");
    }
  }, [tool]);
  function change(patch: Partial<Options>) {
    const next = { ...o, ...patch };
    set(next);
    try {
      localStorage.setItem("desktop.v1", JSON.stringify(next));
    } catch {
      msg(
        t(
          "Preferensi hanya berlaku di sesi ini.",
          "Preferences apply to this session only.",
        ),
      );
    }
  }
  const key = (name: string) => JSON.stringify([serial, name]);
  const busy = (name: string) => running.some((s) => s.id === key(name));
  const displayName = model && model !== serial ? model : "Android";
  const unavailable = !serial || !tool;
  const permitted = !o.viewOnly;
  function report(text: string, error = false) {
    if (error) fail({ serial, error: text });
    else say({ serial, text });
    if (current.current.serial === serial && !current.current.active) msg(text);
  }
  async function launch(target: Target) {
    if (target.virtual) {
      if (serial && permitted) {
        begin(target.pkg || "drawer");
        fail(undefined);
        showHome(serial);
      }
      return;
    }
    if (!tool) {
      go(6);
      msg(
        t(
          "Pilih folder scrcpy atau unduh dari Genymobile.",
          "Choose the scrcpy folder or download it from Genymobile.",
        ),
      );
      return;
    }
    if (!serial) {
      msg(
        t(
          "Pilih HP yang sudah mengizinkan ADB.",
          "Select an ADB-authorized device.",
        ),
      );
      return;
    }
    const { record } = target;
    const label = record ? "MP4" : "Mirror",
      id = key(label);
    if (open.current.has(id)) {
      report(t("Sesi ini masih berjalan.", "This session is already running."));
      return;
    }
    fail(undefined);
    say(undefined);
    const entry: Session = {
      id,
      serial,
      label,
      model: displayName,
      sound: false,
    };
    open.current.set(id, entry);
    sessions([...open.current.values()]);
    try {
      let dest = "";
      if (record) {
        const chosen = await save({
          defaultPath:
            "Forge-" +
            new Date().toISOString().slice(0, 19).replaceAll(":", "-") +
            ".mp4",
          filters: [{ name: "MP4", extensions: ["mp4"] }],
        });
        if (!chosen) return;
        if (serial !== current.current.serial)
          throw Error(
            t(
              "HP berubah. Pilih ulang tujuan rekaman.",
              "Device changed. Select recording destination again.",
            ),
          );
        if (!/\.mp4$/i.test(chosen))
          throw Error(t("Gunakan ekstensi .mp4.", "Choose an .mp4 filename."));
        dest = chosen;
      }
      const mute = [...open.current.values()].some(
        (s) => s.serial === serial && s.sound,
      );
      entry.sound = o.sound && !mute;
      sessions([...open.current.values()]);
      let features = caps;
      if (probed !== tool) {
        const help = await exec("scrcpy", "", ["--help"]).catch(() => "");
        features = capabilities(help);
        detect(features);
        cache(tool);
      }
      if (serial !== current.current.serial) return;
      const args = command(o, features, target, mute);
      if (dest) args.push("--record=" + dest);
      if (!current.current.active)
        msg(
          t(
            "Tutup jendela scrcpy untuk mengakhiri sesi.",
            "Close the scrcpy window to end the session.",
          ),
        );
      await exec("scrcpy", serial, args);
      report(
        dest
          ? t("Rekaman selesai · ", "Recording complete · ") + dest
          : label + " · " + t("Sesi selesai", "Session ended"),
      );
    } catch (e) {
      report(String(e).slice(-1400), true);
    } finally {
      open.current.delete(id);
      sessions([...open.current.values()]);
    }
  }
  const visibleSessions = running.filter((s) => s.serial === serial);
  const activeAudio = visibleSessions.some((s) => s.sound);
  const labels = {
    top: t("Selalu di atas", "Always on top"),
    sound: "Audio",
    pad: "Gamepad",
    viewOnly: t("Hanya lihat", "View only"),
    awake: t("Tetap menyala saat dicas", "Stay awake while charging"),
  };
  const toggle = (k: keyof typeof labels, disabled = false) => (
    <button
      disabled={disabled}
      aria-pressed={o[k] && !disabled}
      onClick={() => change({ [k]: !o[k] })}
    >
      <span className="deskSwitch" />
      {labels[k]}
    </button>
  );
  const choose = (
    name: keyof Options,
    label: string,
    items: string[],
    show: (s: string) => string,
    disabled = false,
  ) => (
    <label>
      {label}
      <select
        disabled={disabled}
        aria-label={label}
        value={String(o[name])}
        onChange={(e) => change({ [name]: e.target.value })}
      >
        {items.map((x) => (
          <option key={x} value={x}>
            {show(x)}
          </option>
        ))}
      </select>
    </label>
  );
  const preview = virtualSize(o);
  const [work, measure] = useState(area);
  useEffect(() => {
    if (!active) return;
    const sync = () => measure(area());
    sync();
    window.addEventListener("resize", sync);
    window.addEventListener("focus", sync);
    return () => {
      window.removeEventListener("resize", sync);
      window.removeEventListener("focus", sync);
    };
  }, [active]);
  const b = fitBox(
    virtualScreen(o).screen,
    { w: work.width - 20, h: work.height - 127 },
    0,
    1,
    Number(o.appSize),
  );
  const float = { width: b.w, height: b.h };
  const inherit = o.appLayout === "inherit";
  const floatPanel = (
    <div className="floatOptions">
      <div className="floatDiagram" aria-hidden="true">
        <div
          className="floatSample"
          style={{
            width: inherit
              ? "70%"
              : o.appLayout === "portrait"
                ? Number(o.appSize) * 0.55 + "%"
                : o.appSize + "%",
            aspectRatio: inherit
              ? "16/9"
              : o.appLayout === "portrait"
                ? "9/16"
                : "16/9",
          }}
        >
          <div />
          <span
            style={{
              fontSize: inherit
                ? "13px"
                : Math.round(Number(o.appDpi) / 16) + "px",
            }}
          >
            Aa
          </span>
        </div>
      </div>
      <div className="floatForm">
        {choose(
          "appLayout",
          t("Bentuk aplikasi", "App layout"),
          ["portrait", "landscape", "inherit"],
          (x) =>
            x === "portrait"
              ? t("Tegak · 9:16", "Portrait · 9:16")
              : x === "landscape"
                ? t("Mendatar · 16:9", "Landscape · 16:9")
                : t("Ikuti Desktop", "Use Desktop"),
        )}
        {choose(
          "appSize",
          t("Jendela Forge", "Window size"),
          ["55", "70", "85"],
          (x) =>
            x === "55"
              ? "Mini"
              : x === "70"
                ? t("Ringkas", "Compact")
                : t("Besar", "Large"),
          inherit,
        )}
        {choose(
          "appDpi",
          t("Teks & ikon", "Text & icons"),
          ["200", "240", "280", "320"],
          (x) =>
            (({
              "200": t("Kecil", "Small"),
              "240": t("Sedang", "Medium"),
              "280": t("Besar", "Large"),
              "320": t("Ekstra", "Extra"),
            })[x] || "") +
            " · " +
            x,
          inherit,
        )}
        <div className="floatMeta">
          <small>
            {inherit
              ? t(
                  "Mengikuti setelan layar virtual di bawah.",
                  "Uses the virtual display settings below.",
                )
              : t("Perkiraan awal ", "Initial estimate ") +
                float.width +
                " × " +
                float.height +
                " px"}
          </small>
        </div>
      </div>
    </div>
  );
  const [w, h] = preview.split("x").map(Number);
  const ui = (
    <div className="desk">
      <button
        className="deskOpen"
        aria-label={t("Buka desktop", "Open desktop")}
        disabled={!serial}
        onClick={() => {
          begin("");
          fail(undefined);
          showHome(serial);
        }}
      >
        <PanelsTopLeft />
        <span>
          <strong>{t("Buka desktop", "Open desktop")}</strong>
          <small>
            {!serial
              ? t(
                  "Hubungkan HP melalui ADB dulu.",
                  "Connect a phone via ADB first.",
                )
              : t(
                  "Forge Display · ADB · Android 11+",
                  "Forge Display · ADB · Android 11+",
                )}
          </small>
        </span>
        <ArrowUpRight />
      </button>
      <p className="forgeHelp">
        {t(
          "Desktop menjalankan komponen sementara lewat ADB untuk membaca ikon dan membuka aplikasi. Tidak memasang APK. Audio tetap di HP. Kembali ke Forge menutup layar virtual.",
          "Desktop runs a temporary ADB helper for icons and app windows. No APK installation. Audio stays on your phone. Returning to Forge closes virtual displays.",
        )}
      </p>
      {active && home && (
        <DesktopHome
          key={serial}
          t={t}
          serial={serial}
          model={displayName}
          initial={initial}
          mirror={!!tool}
          options={o}
          change={change}
          load={loadLaunchers}
          readPins={getPins}
          launch={launch}
          error={failure?.serial === serial ? failure.error : ""}
          dismiss={() => fail(undefined)}
          exit={() => showHome("")}
        />
      )}
      <section className="deskLaunch">
        <div className="deskDevice">
          <span className={"deskDot " + (!unavailable ? "ok" : "")} />
          <strong>
            {serial ? displayName : t("Belum terhubung", "Disconnected")}
          </strong>
          <small>
            {!tool
              ? t("Mirror perlu scrcpy", "Mirror needs scrcpy")
              : "Mirror · scrcpy " + caps.version}
          </small>
        </div>
        {!tool && (
          <button onClick={() => go(6)}>
            {t("Siapkan scrcpy untuk Mirror", "Set up scrcpy for Mirror")} ↗
          </button>
        )}
        <div className="deskGrid">
          <button
            className="deskMain"
            aria-label="Mirror"
            disabled={unavailable || busy("Mirror")}
            onClick={() => launch({ virtual: false })}
          >
            <Smartphone />
            <span>
              <strong>Mirror</strong>
              <small>
                {t("Ikuti layar asli HP", "Match the phone display")}
              </small>
            </span>
            <ArrowUpRight />
          </button>
          <button
            className="deskMain"
            aria-label={t("Semua aplikasi", "All apps")}
            disabled={!serial}
            onClick={() => {
              begin("drawer");
              showHome(serial);
            }}
          >
            <Monitor />
            <span>
              <strong>{t("Semua aplikasi", "All apps")}</strong>
              <small>Forge Display</small>
            </span>
            <ArrowUpRight />
          </button>
        </div>
        <button
          className="openFloat"
          disabled={!serial}
          aria-label={t("Jendela mengambang", "Floating windows")}
          onClick={() => {
            const panel = document.getElementById("floating-apps");
            panel?.scrollIntoView({ block: "start" });
            if (serial && !panel?.querySelector(".appFind"))
              panel?.querySelector<HTMLButtonElement>(".row button")?.click();
            panel
              ?.querySelector<HTMLInputElement>(".appFind input")
              ?.focus({ preventScroll: true });
          }}
        >
          <AppWindow />
          <span>{t("Jendela mengambang", "Floating windows")}</span>
          <small>
            {inherit
              ? t("Ikuti Desktop", "Use Desktop")
              : float.width + " × " + float.height + " px"}
          </small>
          <ArrowUpRight />
        </button>
        <div className="row wrap deskCapture">
          <button
            disabled={unavailable || busy("MP4")}
            onClick={() => launch({ virtual: false, record: true })}
          >
            <Video />
            MP4
          </button>
          <button disabled={!serial} onClick={shot}>
            <Camera />
            PNG
          </button>
          <small>
            {t(
              "Rekam atau ambil gambar layar utama HP.",
              "Record or capture the phone’s primary screen.",
            )}
          </small>
        </div>
      </section>
      {visibleSessions.length > 0 && (
        <section className="deskLive">
          <h3>
            {t("Sesi scrcpy", "scrcpy sessions")} · {visibleSessions.length}
          </h3>
          {visibleSessions.map((s) => (
            <div className="row wrap" key={s.id}>
              <span className="deskDot ok" />
              <strong className="fill">{appName(s.label) || s.label}</strong>
              <small>
                {s.model} · {s.sound ? "Audio" : t("Senyap", "Muted")}
              </small>
              <SessionTools s={s} t={t} />
            </div>
          ))}
          <p>
            {t(
              "Tutup jendela scrcpy untuk mengakhiri sesi. Pengaturan baru berlaku saat dibuka lagi.",
              "Close the scrcpy window to end a session. Settings apply to new windows.",
            )}
          </p>
          {activeAudio && o.sound && (
            <small>
              {t(
                "Sesi baru di HP ini akan tanpa audio, termasuk rekaman. Tutup sesi audio dahulu untuk merekam suara.",
                "New sessions on this phone, including recordings, will be silent. Close the audio session first to record sound.",
              )}
            </small>
          )}
        </section>
      )}
      {failure?.serial === serial && (
        <section role="alert">
          <strong>
            {t(
              "Sesi gagal. Coba Mirror dengan 30 FPS tanpa audio.",
              "Session failed. Try Mirror at 30 FPS with audio off.",
            )}
          </strong>
          <details>
            <summary>Log</summary>
            <pre>{failure.error}</pre>
            <Ask s={failure.error} />
          </details>
          <button onClick={() => fail(undefined)}>
            <X />
            {t("Tutup", "Close")}
          </button>
        </section>
      )}
      {notice?.serial === serial && (
        <div className="row wrap deskNote">
          <span className="fill">{notice.text}</span>
          <button onClick={() => say(undefined)}>
            <X />
          </button>
        </div>
      )}
      {o.viewOnly && (
        <p>
          {t(
            "Hanya lihat aktif. Nonaktifkan untuk kontrol dan jendela aplikasi.",
            "View only is enabled. Turn it off for control and app windows.",
          )}
        </p>
      )}
      <AppWindows
        key={serial + String(home)}
        controls={floatPanel}
        serial={serial}
        t={t}
        disabled={!serial || !permitted}
        busy={busy}
        launch={(pkg) => launch({ virtual: true, pkg })}
      />
      <section className="deskControls">
        <div className="row wrap">
          <SlidersHorizontal />
          <h3 className="fill">
            {t("Mirror · Tampilan & kualitas", "Mirror · Display & quality")}
          </h3>
          <button
            onClick={() =>
              change({
                ...defaults,
                resolution: "1280x720",
                fps: "30",
                bitrate: caps.bitrate ? "4" : "",
                sound: false,
              })
            }
          >
            {t("Ringan · 30 FPS", "Light · 30 FPS")}
          </button>
          <button title="Reset desktop" onClick={() => change(defaults)}>
            <RotateCcw />
            Reset
          </button>
        </div>
        <div className="deskChoices">
          {choose("fit", t("Jendela", "Window"), ["fit", "full"], (v) =>
            v === "fit"
              ? t("Pas layar", "Fit to screen")
              : t("Layar penuh", "Fullscreen"),
          )}
          {choose(
            "resolution",
            t("Resolusi", "Resolution"),
            sizes,
            (v) => v || "Auto",
          )}
          {choose("fps", "FPS", rates, (v) => v || "Auto")}
          {choose(
            "bitrate",
            "Bitrate",
            bitrates,
            (v) => (v ? v + " Mbps" : "Auto"),
            !caps.bitrate,
          )}
        </div>
        <div className="row wrap">
          {toggle("top")}
          {toggle("sound")}
          {toggle("viewOnly")}
        </div>
        <small>
          {t(
            "Mirror mempertahankan rasio HP. Resolusi membatasi sisi terpanjang. Auto mengikuti HP, atau 1280×720 untuk Desktop.",
            "Mirror preserves the phone aspect ratio. Resolution caps the longer edge. Auto uses native size or 1280×720 for Desktop.",
          )}
        </small>
        <details>
          <summary>
            {t(
              "Layar virtual, DPI & kontrol",
              "Virtual display, DPI & controls",
            )}
          </summary>
          <div className="deskVirtual">
            <div className="deskShape">
              <span
                style={{
                  aspectRatio: w + "/" + h,
                  width: w >= h ? "85%" : "auto",
                  height: w < h ? "88%" : "auto",
                }}
              >
                {preview}
              </span>
            </div>
            {choose(
              "ratio",
              t("Bentuk", "Shape"),
              ["wide", "portrait", "classic"],
              (x) =>
                x === "classic" ? "4:3" : x === "portrait" ? "9:16" : "16:9",
            )}
            {choose("density", "DPI", densities, (x) => x || "Auto")}
          </div>
          <div className="row wrap">
            {toggle("pad", !caps.pad || o.viewOnly)}
            {toggle("awake", !caps.awake || o.viewOnly)}
          </div>
          <small>
            {t(
              "Bentuk dan DPI berlaku untuk aplikasi dengan pilihan Ikuti Desktop. Gamepad dan Tetap menyala hanya untuk Mirror.",
              "Shape and DPI apply to apps set to Use Desktop. Gamepad and Stay awake only affect Mirror.",
            )}
          </small>
        </details>
      </section>
      <details className="deskHelp">
        <summary>
          {t("Layar kosong atau terpotong?", "Blank or cropped screen?")}
        </summary>
        <p>
          {t(
            "Di jendela scrcpy, Alt kiri + W merapikan bingkai hitam. Alt kiri + F mengganti layar penuh. Alt kiri + ← atau → memutar tampilan.",
            "In scrcpy, Left Alt + W removes black borders. Left Alt + F toggles fullscreen. Left Alt + ← or → rotates the display.",
          )}
        </p>
        <p>
          {t(
            "Jika layar virtual kosong, buka aplikasi langsung dari daftar atau coba Mirror. Dukungan bergantung pada ROM dan aplikasinya. Periksa izin debugging pada HP untuk PC ini.",
            "If the virtual display is blank, launch an app from the list or try Mirror. Support depends on the ROM and app. Check debugging authorization on the phone.",
          )}
        </p>
      </details>
    </div>
  );
  return { ui, launch };
}
