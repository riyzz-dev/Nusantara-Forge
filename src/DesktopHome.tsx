import React, { useState, useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { invoke } from "@tauri-apps/api/core";
import {
  ArrowLeft,
  AppWindow,
  Smartphone,
  BatteryMedium,
  LayoutGrid,
  Search,
  RefreshCw,
  X,
  Settings2,
  Star,
  PanelBottom,
  Columns3,
  Layers,
  Volume1,
  Volume2,
  Pause,
  SkipBack,
  SkipForward,
  Minus,
  Pin,
  Maximize2,
  Camera,
  Phone,
  Clock,
  Globe,
  MessageCircle,
  Music2,
  Mail,
  MapPin,
  Play,
  Image,
  Calendar,
  Settings,
  Folder,
  Video,
  ShoppingBag,
  Calculator,
  Triangle,
  Send,
  Aperture,
  Compass,
  NotebookPen,
  type LucideIcon,
} from "lucide-react";
import { Island } from "./Island";
import { ForgeWindow } from "./ForgeWindow";
import {
  arrange,
  bound,
  catalog,
  virtualScreen,
  type DeskApp,
} from "./forgeLayout";
import { type T } from "./Tools";
import {
  type Target,
  type Options,
  appName,
  batteryPercent,
  packageId,
} from "./desktopOptions";
import "./home.css";

type Props = {
  t: T;
  serial: string;
  model: string;
  initial: string;
  mirror: boolean;
  options: Options;
  change: (v: Partial<Options>) => void;
  load: (serial: string) => Promise<{ list: string[]; fallback: boolean }>;
  readPins: () => string[];

  launch: (target: Target) => Promise<void>;
  error: string;
  dismiss: () => void;
  exit: () => void;
};
const known: [RegExp, string, LucideIcon, string][] = [
  [/musically|ugc\.trill/, "TikTok", Music2, "#141625"],
  [/whatsapp/, "WhatsApp", MessageCircle, "#10bb68"],
  [/youtube\.music/, "YouTube Music", Music2, "#ee2038"],
  [/youtube/, "YouTube", Play, "#fa2d38"],
  [/chrome/, "Chrome", Globe, "#3a83eb"],
  [/telegram/, "Telegram", Send, "#21a1ec"],
  [/instagram/, "Instagram", Camera, "#ce4287"],
  [/spotify/, "Spotify", Music2, "#169d54"],
  [/com\.google\.android\.gm$/, "Gmail", Mail, "#d44038"],
  [/android\.settings$/, "Settings", Settings, "#657890"],
  [/calculator/, "Calculator", Calculator, "#297eca"],
  [/messaging|messages/, "Messages", MessageCircle, "#2473de"],
  [/filemanager|documentsui|\.files/, "Files", Folder, "#ee9223"],
  [/gallery|\.photos/, "Gallery", Image, "#b85cbb"],
  [/camera/, "Camera", Aperture, "#566681"],
  [/\.dialer/, "Phone", Phone, "#17ac80"],
  [/\.maps/, "Maps", MapPin, "#00a7a5"],
  [/\.calendar/, "Calendar", Calendar, "#3372ef"],
  [/\.deskclock/, "Clock", Clock, "#394766"],
  [/\.vending$/, "Play Store", Triangle, "#19ad94"],
  [/\.music/, "Music", Music2, "#ed5668"],
  [/\.browser/, "Browser", Compass, "#6551cf"],
  [/\.notes/, "Notes", NotebookPen, "#e7a123"],
  [/\.video/, "Video", Video, "#625de8"],
  [/shopee/, "Shopee", ShoppingBag, "#e45324"],
];
function icon(pkg: string) {
  return known.find(([re]) => re.test(pkg));
}
const PhoneIcons = React.createContext(new Map<string, string>());
function Glyph({ pkg, name }: { pkg: string; name: string }) {
  const image = React.useContext(PhoneIcons).get(pkg);
  if (image)
    return (
      <span aria-hidden="true" className="fhIcon fhReal">
        <img draggable={false} src={image} alt="" />
      </span>
    );
  const [, , Icon, bg] = icon(pkg) || [];
  const fallback = [
    "#347aba",
    "#9956de",
    "#007e84",
    "#b04564",
    "#447657",
    "#bd6d28",
  ][Array.from(pkg).reduce((a, c) => a + c.charCodeAt(0), 0) % 6];
  return (
    <span
      className={
        "fhIcon" +
        (pkg.includes("musically") || pkg.endsWith("ugc.trill") ? " fhTik" : "")
      }
      aria-hidden="true"
      style={{ backgroundColor: bg || fallback }}
    >
      {Icon ? (
        <Icon />
      ) : pkg === "Mirror" ? (
        <Smartphone />
      ) : pkg === "Virtual display" ? (
        <AppWindow />
      ) : pkg === "MP4" ? (
        <Video />
      ) : (
        Array.from(name)[0]?.toUpperCase()
      )}
    </span>
  );
}
const device = (serial: string, name: string, args: string[]) =>
  invoke<string>("execute", { serial, name, args });
type Panel = "apps" | "settings" | "tasks" | "";
function time(d: Date) {
  return d.toTimeString().slice(0, 5);
}
function readTheme() {
  try {
    return localStorage.getItem("forgeSky") || "current";
  } catch {
    return "current";
  }
}
export function DesktopHome({
  t,
  serial,
  model,
  options: o,
  initial,
  mirror,
  change,
  load,
  readPins,
  launch,
  error,
  dismiss,
  exit,
}: Props) {
  const ref = useRef<HTMLDialogElement>(null),
    search = useRef<HTMLInputElement>(null);
  const [panel, show] = useState<Panel>(initial === "drawer" ? "apps" : ""),
    [apps, setApps] = useState<string[]>([]),
    [names, setNames] = useState(new Map<string, string>()),
    [query, type] = useState(""),
    [loading, wait] = useState(true),
    [rev, reload] = useState(0),
    [fallback, all] = useState(false),
    [pins, mark] = useState(readPins),
    [battery, power] = useState(""),
    [now, tick] = useState(() => new Date()),
    [warning, warn] = useState(""),
    [theme, paint] = useState(readTheme);
  const [running, update] = useState<DeskApp[]>([]);
  const [front, focus] = useState("");
  const [icons, setIcons] = useState(new Map<string, string>());
  const stage = useRef<HTMLDivElement>(null);
  const boot = useRef(initial);
  const area = () => ({
    w: stage.current?.clientWidth || innerWidth - 20,
    h: stage.current?.clientHeight || innerHeight - 144,
  });
  const percent = Number(o.appSize);
  const available = running;
  useEffect(() => {
    function resized() {
      update((old) => old.map((a) => ({ ...a, box: bound(a.box, area()) })));
    }
    window.addEventListener("resize", resized);
    return () => window.removeEventListener("resize", resized);
  }, []);
  const searchButton = useRef<HTMLButtonElement>(null);
  const grid = useRef<HTMLDivElement>(null);
  const blocked = o.viewOnly;
  function title(p: string) {
    return (
      names.get(p) || appName(p) || icon(p)?.[1] || p.split(".").at(-1) || p
    );
  }
  const list = React.useMemo(
    () =>
      apps.slice().sort(
        (a, b) =>
          title(a).localeCompare(title(b), undefined, {
            numeric: true,
            sensitivity: "base",
          }) || a.localeCompare(b),
      ),
    [apps, names],
  );
  const shortlist = [
    ...pins.filter((p) => apps.includes(p)),
    ...list
      .filter((p) => !pins.includes(p))
      .sort((a, b) => Number(!!icon(b)) - Number(!!icon(a))),
  ].slice(0, 8);
  const rows = list.filter((p) =>
    (title(p) + " " + p + " " + appName(p))
      .toLowerCase()
      .includes(query.trim().toLowerCase()),
  );
  function action(s: DeskApp, a: string) {
    if (a === "focus" || a === "restore" || a === "maximize") focus(s.id);
    update((old) =>
      a === "close"
        ? old.filter((w) => w.id !== s.id)
        : old.map((w) =>
            w.id !== s.id
              ? w
              : a === "minimize"
                ? { ...w, min: true }
                : a === "maximize"
                  ? { ...w, max: !w.max, min: false }
                  : a === "pin"
                    ? { ...w, pin: !w.pin }
                    : { ...w, min: false },
          ),
    );
  }
  function toggle(p: Panel) {
    type("");
    show(panel === p ? "" : p);
  }
  function pin(p: string) {
    const a = pins.includes(p)
      ? pins.filter((x) => x !== p)
      : [p, ...pins].slice(0, 24);
    mark(a);
    try {
      localStorage.deskPins = JSON.stringify(a);
    } catch {
      warn(
        t(
          "Pintasan hanya tersimpan untuk sesi ini.",
          "Shortcuts saved for this session only.",
        ),
      );
    }
  }
  function open(p: string) {
    show("");
    type("");
    warn("");
    dismiss();
    const active = running.find((s) => s.label === p);
    if (active) {
      action(active, "focus");
      return;
    }
    if (p === "Mirror") {
      void launch({ virtual: false });
      return;
    }
    if (blocked || !apps.includes(p)) return;
    if (running.length >= 6) {
      warn(t("Tutup satu jendela dulu.", "Close a window first."));
      return;
    }
    const app: DeskApp = {
      id: crypto.randomUUID(),
      serial,
      label: p,
      box: { x: 0, y: 0, w: 0, h: 0 },
      min: false,
      max: false,
      pin: false,
      ...virtualScreen(o),
    };
    focus(app.id);
    update((old) =>
      old.some((s) => s.label === p)
        ? old
        : arrange([...old, app], area(), percent),
    );
  }
  useEffect(() => {
    if (
      boot.current &&
      packageId.test(boot.current) &&
      apps.includes(boot.current)
    ) {
      const pkg = boot.current;
      boot.current = "";
      open(pkg);
    }
  }, [apps]);
  useEffect(() => {
    const node = ref.current!;
    node.showModal();
    return () => {
      node.close();
    };
  }, []);
  useEffect(() => {
    let live = true;
    wait(true);
    setApps([]);
    setNames(new Map());
    all(false);
    warn("");
    load(serial)
      .then(({ list, fallback }) => {
        if (!live) return;
        setApps(list);
        all(fallback);
        wait(false);
        if (list.length)
          invoke<string>("forge_catalog", { serial })
            .then((raw) => {
              if (!live) return;
              const data = catalog(raw, list);
              setNames(data.names);
              setIcons(data.icons);
            })
            .catch(() => {
              if (live)
                warn(
                  t(
                    "Ikon HP belum terbaca. Forge memakai ikon lokal.",
                    "Phone icons unavailable. Using local icons.",
                  ),
                );
            });
      })
      .catch(() => {
        if (live) {
          wait(false);
          warn(
            t(
              "Gagal membaca aplikasi dari HP.",
              "Cannot read the phone app list.",
            ),
          );
        }
      });
    return () => {
      live = false;
    };
  }, [serial, rev]);
  useEffect(() => {
    let live = true,
      pending = false;
    async function poll() {
      if (pending || document.hidden) return;
      pending = true;
      try {
        const s = await device(serial, "adb", ["shell", "dumpsys", "battery"]);
        const value = batteryPercent(s);
        if (live) power(value ? value + "%" : "");
      } catch {
        if (live) power("");
      } finally {
        pending = false;
      }
    }
    void poll();
    const id = setInterval(poll, 30000);
    const clock = setInterval(() => tick(new Date()), 5000);
    return () => {
      live = false;
      clearInterval(id);
      clearInterval(clock);
    };
  }, [serial]);
  useEffect(() => {
    if (!warning) return;
    const id = setTimeout(() => warn(""), 5000);
    return () => clearTimeout(id);
  }, [warning]);
  React.useLayoutEffect(() => {
    if (panel === "apps") search.current?.focus();
    else if (!panel) {
      type("");
      // Removing the focused field can leave focus on document.body, outside
      // the dialog. Keep the next Ctrl+K and Escape inside Android Desktop.
      searchButton.current?.focus({ preventScroll: true });
    }
  }, [panel]);
  React.useLayoutEffect(() => {
    if (grid.current) grid.current.scrollTop = 0;
  }, [query]);
  function media(key: string) {
    device(serial, "adb", [
      "shell",
      "input",
      "keyevent",
      "KEYCODE_MEDIA_" + key,
    ]).catch(() => warn(t("Kontrol media gagal.", "Media control failed.")));
  }
  function volume(key: string) {
    device(serial, "adb", [
      "shell",
      "input",
      "keyevent",
      "KEYCODE_VOLUME_" + key,
    ]).catch(() => warn(t("Volume tidak bisa diubah.", "Volume unavailable.")));
  }
  const allApps = t("Semua aplikasi", "All apps"),
    layout = t("Susun jendela", "Tile windows"),
    settings = t("Kontrol cepat", "Quick controls");
  const back = t("Kembali ke Forge", "Back to Forge");
  const close = () => {
    if (panel) show("");
    else exit();
  };
  return createPortal(
    <PhoneIcons.Provider value={icons}>
      <dialog
        className="fh"
        data-sky={theme}
        ref={ref}
        aria-label="Android Desktop"
        onClose={exit}
        onCancel={(e) => {
          e.preventDefault();
          close();
        }}
        onKeyDown={(e) => {
          // Close only the front panel even when WebView2 sends a non-cancelable
          // dialog cancel event after several consecutive Escape presses.
          if (e.key === "Escape" && !e.nativeEvent.isComposing) {
            e.preventDefault();
            e.stopPropagation();
            if (!e.repeat) close();
            return;
          }
          if (
            (e.ctrlKey && e.key.toLowerCase() === "k") ||
            (!panel && e.key === "/")
          ) {
            e.preventDefault();
            e.stopPropagation();
            show("apps");
            search.current?.focus();
          }
        }}
      >
        {theme === "current" ? (
          <div className="fhCurrent" aria-hidden="true" />
        ) : (
          <Island />
        )}
        <div className="fwStage" ref={stage} inert={!!panel}>
          {running.map((s, i) => (
            <ForgeWindow
              key={s.id}
              app={s}
              title={title(s.label)}
              icon={<Glyph pkg={s.label} name={title(s.label)} />}
              t={t}
              level={(s.pin ? 20 : 0) + (front === s.id ? 10 : i)}
              act={(a) => action(s, a)}
              move={(box) =>
                update((prev) =>
                  prev.map((w) =>
                    w.id === s.id ? { ...w, box: bound(box, area()) } : w,
                  ),
                )
              }
            />
          ))}
        </div>
        <div className="fhTop">
          <button onClick={exit} aria-label={back} title={back}>
            <ArrowLeft />
            Forge
          </button>
          <span className="fhDevice">
            <span />
            {model}
          </span>
          <button
            ref={searchButton}
            className="fhSearch"
            onClick={() => toggle("apps")}
          >
            <Search />
            {t("Cari aplikasi", "Search apps")}
            <kbd>Ctrl K</kbd>
          </button>
        </div>
        <div className="fhTime">
          <div>{time(now)}</div>
          {now.toLocaleDateString(t("id-ID", "en-GB"), {
            weekday: "long",
            day: "numeric",
            month: "long",
          })}
        </div>
        <div className="fhShort">
          {mirror && (
            <button onClick={() => open("Mirror")}>
              <Glyph pkg="Mirror" name="Mirror" />
              <span>Mirror</span>
            </button>
          )}
          {shortlist.map((p) => (
            <button
              key={p}
              title={p}
              disabled={blocked}
              onClick={() => open(p)}
            >
              <Glyph pkg={p} name={title(p)} />
              <span>{title(p)}</span>
            </button>
          ))}
        </div>
        {blocked && (
          <div className="fhBlocked">
            {t(
              "Matikan Hanya lihat untuk membuka aplikasi.",
              "Disable View only to open apps.",
            )}
          </div>
        )}
        {panel && <div className="fhShade" onClick={() => show("")} />}
        {panel === "apps" && (
          <div className="fhPanel fhDrawer">
            <div className="fhLine">
              <h2>{allApps}</h2>
              <small>{loading ? "…" : rows.length}</small>
              <button
                style={{ marginLeft: "auto" }}
                title={t("Muat ulang", "Refresh")}
                disabled={loading}
                onClick={() => reload(rev + 1)}
              >
                <RefreshCw />
              </button>
              <button aria-label={t("Tutup", "Close")} onClick={close}>
                <X />
              </button>
            </div>
            <label className="fhInput">
              <Search />
              <input
                aria-label={t("Cari aplikasi HP", "Search phone apps")}
                ref={search}
                placeholder={t(
                  "Cari nama aplikasi atau paket…",
                  "Search by name or package…",
                )}
                value={query}
                onChange={(e) => type(e.target.value)}
                onKeyDown={(e) => {
                  if (
                    e.key !== "Enter" ||
                    !query.trim() ||
                    e.nativeEvent.isComposing ||
                    blocked ||
                    loading
                  )
                    return;
                  e.preventDefault();
                  e.stopPropagation();
                  const term = query.trim().toLowerCase();
                  const exact = rows.filter(
                    (p) =>
                      p.toLowerCase() === term ||
                      title(p).toLowerCase() === term,
                  );
                  if (rows.length === 1) open(rows[0]);
                  else if (exact.length === 1) open(exact[0]);
                }}
              />
            </label>
            <small>
              {fallback
                ? t(
                    "Daftar paket cadangan. Sebagian paket mungkin tidak bisa dibuka.",
                    "Fallback package list. Some packages may not open.",
                  )
                : t(
                    "Klik bintang untuk menaruh pintasan di desktop.",
                    "Star an app to put it on your desktop.",
                  )}
            </small>
            {!rows.length && (
              <p>
                {loading
                  ? t("Membaca aplikasi…", "Loading apps…")
                  : t("Tidak ada aplikasi yang cocok.", "No matching apps.")}
              </p>
            )}
            <div className="fhGrid" ref={grid}>
              {rows.map((p) => (
                <div key={p}>
                  <button
                    className="fhLaunch"
                    disabled={blocked}
                    title={p}
                    onClick={() => open(p)}
                  >
                    <Glyph pkg={p} name={title(p)} />
                    <span>{title(p)}</span>
                  </button>
                  <button
                    className="fhStar"
                    aria-label={
                      (pins.includes(p)
                        ? t("Lepas ", "Unpin ")
                        : t("Sematkan ", "Pin ")) + title(p)
                    }
                    aria-pressed={pins.includes(p)}
                    onClick={() => pin(p)}
                  >
                    <Star fill={pins.includes(p) ? "currentColor" : "none"} />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}
        {panel === "settings" && (
          <div className="fhPanel fhQuick">
            <div className="fhLine">
              <h2>{settings}</h2>
              <button
                style={{ marginLeft: "auto" }}
                aria-label={t("Tutup", "Close")}
                onClick={close}
              >
                <X />
              </button>
            </div>
            <label>
              {t("Wallpaper", "Wallpaper")}
              <select
                value={theme}
                onChange={(e) => {
                  paint(e.target.value);
                  try {
                    localStorage.forgeSky = e.target.value;
                  } catch {}
                }}
              >
                <option value="current">Arus</option>
                <option value="lagoon">Telaga</option>
                <option value="dusk">Senja</option>
                <option value="night">Malam</option>
              </select>
            </label>
            <label>
              {t("Bentuk aplikasi", "App layout")}
              <select
                value={o.appLayout}
                onChange={(e) => change({ appLayout: e.target.value })}
              >
                <option value="portrait">
                  {t("Tegak", "Portrait")} · 9:16
                </option>
                <option value="landscape">
                  {t("Mendatar", "Landscape")} · 16:9
                </option>
                <option value="inherit">
                  {t("Ikuti Desktop", "Use Desktop")}
                </option>
              </select>
            </label>
            <label>
              {t("Ukuran jendela", "Window size")}
              <select
                value={o.appSize}
                disabled={o.appLayout === "inherit"}
                onChange={(e) => change({ appSize: e.target.value })}
              >
                <option value="55">Mini</option>
                <option value="70">{t("Ringkas", "Compact")}</option>
                <option value="85">{t("Besar", "Large")}</option>
              </select>
            </label>
            <label>
              {t("Teks & ikon", "Text & icons")}
              <select
                value={o.appDpi}
                disabled={o.appLayout === "inherit"}
                onChange={(e) => change({ appDpi: e.target.value })}
              >
                {["200", "240", "280", "320"].map((d) => (
                  <option key={d} value={d}>
                    {d} DPI
                  </option>
                ))}
              </select>
            </label>
            <small>
              {t(
                "Buka ulang aplikasi untuk menerapkan ukuran baru.",
                "Reopen an app to apply resizing.",
              )}
            </small>
            <div className="fhLine fhMedia">
              {[
                [
                  t("Kecilkan volume", "Volume down"),
                  Volume1,
                  () => volume("DOWN"),
                ],
                [
                  t("Sebelumnya", "Previous"),
                  SkipBack,
                  () => media("PREVIOUS"),
                ],
                [
                  t("Putar atau jeda", "Play or pause"),
                  Pause,
                  () => media("PLAY_PAUSE"),
                ],
                [t("Berikutnya", "Next"), SkipForward, () => media("NEXT")],
                [
                  t("Besarkan volume", "Volume up"),
                  Volume2,
                  () => volume("UP"),
                ],
              ].map(([label, Icon, fn]) => {
                const I = Icon as LucideIcon;
                return (
                  <button
                    key={String(label)}
                    title={String(label)}
                    aria-label={String(label)}
                    disabled={o.viewOnly}
                    onClick={fn as () => void}
                  >
                    <I />
                  </button>
                );
              })}
            </div>
          </div>
        )}
        {panel === "tasks" && (
          <div className="fhPanel fhTasks">
            <div className="fhLine">
              <h2>{t("Jendela terbuka", "Open windows")}</h2>
              <button
                style={{ marginLeft: "auto" }}
                aria-label={t("Tutup", "Close")}
                onClick={close}
              >
                <X />
              </button>
            </div>
            {!running.length && (
              <p>
                {t(
                  "Buka aplikasi lewat tombol kisi di taskbar.",
                  "Open apps from the grid button in the taskbar.",
                )}
              </p>
            )}
            {running.map((s) => (
              <div className="fhLine" key={s.id}>
                <button
                  className="fhTask"
                  onClick={() => {
                    show("");
                    action(s, "focus");
                  }}
                >
                  <Glyph name={title(s.label)} pkg={s.label} />
                  <span>{title(s.label)}</span>
                </button>
                <button
                  title={t("Sematkan atau lepas", "Toggle always on top")}
                  aria-pressed={s.pin}
                  onClick={() => action(s, "pin")}
                >
                  <Pin />
                </button>
                <button
                  title={t("Minimalkan", "Minimize")}
                  onClick={() => action(s, "minimize")}
                >
                  <Minus />
                </button>
                <button
                  title={t("Pulihkan", "Restore")}
                  onClick={() => {
                    show("");
                    action(s, "restore");
                  }}
                >
                  <Maximize2 />
                </button>
              </div>
            ))}
          </div>
        )}
        {(warning || error) && (
          <div className="fhWarn" role="alert">
            <div>
              {warning ||
                t(
                  "Sesi gagal. Coba Mirror atau periksa log di Forge.",
                  "Session failed. Try Mirror or see the log in Forge.",
                )}
            </div>
            <button
              aria-label={t("Tutup pesan", "Dismiss")}
              onClick={() => {
                warn("");
                dismiss();
              }}
            >
              <X />
            </button>
          </div>
        )}
        <div className="fhBar">
          <div className="fhLeft">
            <button
              title={layout}
              aria-label={layout}
              disabled={!available.length}
              onClick={() => {
                show("");
                update((old) => arrange(old, area(), percent, true));
              }}
            >
              <Columns3 />
            </button>
            <button
              title={t("Tampilkan desktop", "Show desktop")}
              aria-label={t("Tampilkan desktop", "Show desktop")}
              disabled={!running.length}
              onClick={() => {
                update((old) => old.map((s) => ({ ...s, min: true })));
                show("");
              }}
            >
              <PanelBottom />
            </button>
          </div>
          <div className="fhCenter">
            <button
              title={allApps}
              aria-label={allApps}
              aria-pressed={panel === "apps"}
              onClick={() => toggle("apps")}
            >
              <LayoutGrid />
            </button>
            <button
              title={t("Jendela terbuka", "Open windows")}
              aria-label={t("Jendela terbuka", "Open windows")}
              aria-pressed={panel === "tasks"}
              onClick={() => toggle("tasks")}
            >
              <Layers />
            </button>
            {shortlist
              .filter((p) => !running.some((s) => s.label === p))
              .slice(0, Math.max(0, 4 - running.length))
              .map((p) => (
                <button
                  key={p}
                  className="fhDock"
                  title={title(p)}
                  disabled={blocked}
                  aria-label={t("Buka ", "Open ") + title(p)}
                  onClick={() => open(p)}
                >
                  <Glyph pkg={p} name={title(p)} />
                </button>
              ))}
            {running.map((s) => (
              <button
                key={s.id}
                title={title(s.label)}
                aria-label={t("Fokus ", "Focus ") + title(s.label)}
                className={
                  "fhRunning" +
                  (s.min ? " minimized" : s.id === front ? " current" : "")
                }
                onClick={() => {
                  show("");
                  action(s, "focus");
                }}
              >
                <Glyph name={title(s.label)} pkg={s.label} />
              </button>
            ))}
          </div>
          <div className="fhRight">
            <button
              title={settings}
              aria-label={settings}
              aria-pressed={panel === "settings"}
              onClick={() => toggle("settings")}
            >
              {battery && (
                <>
                  <BatteryMedium />
                  {battery}
                </>
              )}
              <Settings2 />
            </button>
            <span>{time(now)}</span>
          </div>
        </div>
      </dialog>
    </PhoneIcons.Provider>,
    document.body,
  );
}
