// The physical display size is known to scrcpy after the first video frame.
// Do not force Windows dimensions based on a guessed aspect ratio or WebView scale.
export const sizes = [
  "",
  "960x540",
  "1280x720",
  "1600x900",
  "1920x1080",
  "2560x1440",
  "3840x2160",
];
export const rates = ["", "24", "30", "45", "60", "90", "120"];
export const bitrates = ["", "1", "2", "4", "6", "8", "12", "16", "24"];
export const densities = ["", "160", "200", "240", "280", "320", "400"];
export const defaults = {
  fit: "fit",
  appLayout: "portrait",
  appSize: "70",
  appDpi: "240",
  appPin: true,
  androidDesktop: false,
  resolution: "",
  fps: "30",
  bitrate: "",
  density: "",
  ratio: "wide",
  sound: true,
  top: false,
  pad: false,
  flex: true,
  viewOnly: false,
  awake: false,
};
export type Options = typeof defaults;
export type Caps = {
  version: string;
  known: boolean;
  listApps: boolean;
  virtual: boolean;
  desktop: boolean;
  bare: boolean;
  apps: boolean;
  flex: boolean;
  bitrate: boolean;
  pad: boolean;
  awake: boolean;
};
export type Target = { virtual: boolean; pkg?: string; record?: boolean };
export const packageId = /^[a-zA-Z0-9_]+(?:\.[a-zA-Z0-9_]+)+$/;
export function capabilities(help: string): Caps {
  const flags = new Set(help.match(/--[a-z][a-z-]*/g) || []);
  const known = flags.has("--fullscreen") && flags.has("--no-audio");
  const supports = (flag: string) => flags.has("--" + flag);
  return {
    version: help.match(/\bscrcpy\s+v?(\d+(?:\.\d+){1,3})/i)?.[1] || "",
    known,
    listApps: supports("list-apps"),
    bare: supports("no-vd-system-decorations"),
    desktop: supports("vd-desktop-mode"),
    virtual: !known || supports("new-display"),
    apps: !known || supports("start-app"),
    flex: supports("flex-display"),
    bitrate: supports("video-bit-rate"),
    pad: !known || supports("gamepad"),
    awake: !known || supports("stay-awake"),
  };
}
export function readSettings(): Options {
  const out = { ...defaults };
  try {
    const data = JSON.parse(localStorage.getItem("desktop.v1") || "null") ?? {
      fit: localStorage.fit,
    };
    for (const [key, allowed] of Object.entries({
      fit: ["fit", "full"],
      appLayout: ["portrait", "landscape", "inherit"],
      appSize: ["55", "70", "85"],
      appDpi: ["200", "240", "280", "320"],
      resolution: sizes,
      fps: rates,
      bitrate: bitrates,
      density: densities,
      ratio: ["wide", "portrait", "classic"],
    })) {
      if (allowed.includes(data[key])) Object.assign(out, { [key]: data[key] });
    }
    for (const key of [
      "sound",
      "top",
      "pad",
      "flex",
      "viewOnly",
      "awake",
      "appPin",
      "androidDesktop",
    ]) {
      if (typeof data[key] === "boolean")
        Object.assign(out, { [key]: data[key] });
    }
  } catch {
    /* Fall back to built-in values for invalid preferences. */
  }
  return out;
}
export function virtualSize(o: Options) {
  const [w, h] = (o.resolution || "1280x720").split("x").map(Number);
  if (o.ratio === "portrait") return h + "x" + w;
  if (o.ratio === "classic") return w + "x" + (w * 3) / 4;
  return w + "x" + h;
}
// A floating app has its own Android canvas. Windows scaling must never shrink
// the Android layout itself: that would enlarge text each time the frame shrinks.
export type WorkArea = { width: number; height: number };
export function floatingSize(o: Options, area: WorkArea) {
  const wide = o.appLayout === "landscape";
  const [vw, vh] = wide ? [1280, 720] : [720, 1280];
  const width = Math.max(1, area.width - 48);
  const height = Math.max(1, area.height - 84);
  const factor = Number(o.appSize) / 100;
  const scale = Math.min(width / vw, height / vh, 1) * factor;
  const h = Math.max(1, Math.floor(vh * scale));
  return {
    display: vw + "x" + vh + "/" + o.appDpi,
    height: h,
    width: Math.floor((h * vw) / vh),
  };
}
export function command(
  o: Options,
  c: Caps,
  target: Target,
  mute: boolean,
  area: WorkArea = { width: 1280, height: 720 },
) {
  const { virtual, pkg } = target;
  const args: string[] = [];
  if (pkg && (!packageId.test(pkg) || !virtual || !c.apps || o.viewOnly))
    throw Error("Invalid application");
  if (virtual && !c.virtual) throw Error("scrcpy --new-display");
  const full = o.fit === "full" && !pkg;
  const floating = !!pkg && o.appLayout !== "inherit";
  const flex =
    !floating && virtual && c.flex && o.flex && !o.viewOnly && !target.record;
  args.push(
    "--window-title=Forge · " +
      (pkg ||
        (target.record ? "Record" : virtual ? "Android Desktop" : "Mirror")),
  );
  if (full) args.push("--fullscreen");
  else if (floating ? o.appPin : o.top) args.push("--always-on-top");
  if (virtual) {
    if (floating) {
      const size = floatingSize(o, area);
      if (c.bare) args.push("--no-vd-system-decorations");
      // Setting just one dimension lets scrcpy preserve the video aspect ratio.
      args.push(
        "--new-display=" + size.display,
        "--window-height=" + size.height,
      );
    } else {
      const dpi = o.density || (o.ratio === "portrait" ? "240" : "160");
      args.push("--new-display=" + virtualSize(o) + "/" + dpi);
      if (flex) args.push("--flex-display");
      if (!pkg && c.desktop && o.androidDesktop) args.push("--vd-desktop-mode");
    }
    if (pkg) args.push("--start-app=" + pkg);
  } else if (o.resolution)
    args.push("--max-size=" + o.resolution.split("x")[0]);
  if (o.fps) args.push("--max-fps=" + o.fps);
  if (o.bitrate && c.bitrate) args.push("--video-bit-rate=" + o.bitrate + "M");
  if (!o.sound || mute) args.push("--no-audio");
  if (o.viewOnly) args.push("--no-control");
  else {
    if (o.pad && c.pad) args.push("--gamepad=uhid");
    if (o.awake && c.awake) args.push("--stay-awake");
  }
  return args;
}

export function batteryPercent(output: string) {
  const level = Number(output.match(/^\s*level:\s*(-?\d+)/m)?.[1]);
  const scale = Number(output.match(/^\s*scale:\s*(-?\d+)/m)?.[1] ?? 100);
  return level >= 0 && scale > 0 && level <= scale
    ? String(Math.round((level * 100) / scale))
    : "";
}

export function packages(raw: string, launcher: boolean) {
  const ids = raw
    .split(/\r?\n/)
    .map((line) =>
      launcher
        ? line.trim().match(/^([a-zA-Z0-9_.]+)\/[a-zA-Z0-9_.$]+$/)?.[1] || ""
        : line.replace(/^package:/, "").trim(),
    );
  return [...new Set(ids.filter((p) => packageId.test(p)))].sort();
}

export function appName(pkg: string) {
  switch (pkg) {
    case "com.zhiliaoapp.musically":
    case "com.ss.android.ugc.trill":
      return "TikTok";
    case "com.zhiliaoapp.musically.go":
      return "TikTok Lite";
    case "com.android.settings":
      return "Settings";
    default:
      return "";
  }
}

// scrcpy prints long labels on their own line. Never derive a launch target
// from the label list; intersect with the device's launcher package IDs.
export function appLabels(raw: string, launchers: string[]) {
  const allowed = new Set(launchers),
    names = new Map<string, string>();
  for (const row of raw
    .replace(/\r/g, "")
    .replace(/\n {8,}/g, " ")
    .split("\n")) {
    const m = row.match(/^\s*[-*]\s+(.+?)\s+([\w.]+)\s*$/);
    if (!m || !allowed.has(m[2])) continue;
    const title = m[1]
      .replace(/[\u0000-\u001f\u202a-\u202e\u2066-\u2069]/g, "")
      .trim()
      .slice(0, 80);
    if (title) names.set(m[2], title);
  }
  return names;
}
