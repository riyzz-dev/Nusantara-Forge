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
  resolution: "",
  fps: "30",
  bitrate: "",
  density: "",
  ratio: "wide",
  sound: true,
  top: false,
  pad: false,
  viewOnly: false,
  awake: false,
};
export type Options = typeof defaults;
export type Caps = {
  version: string;
  known: boolean;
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
    for (const key of ["sound", "top", "pad", "viewOnly", "awake"]) {
      if (typeof data[key] === "boolean")
        Object.assign(out, { [key]: data[key] });
    }
  } catch {
    /* Fall back to built-in values for invalid preferences. */
  }
  return out;
}
export function virtualSize(o: Options) {
  const [w, h] = [1280, 720];
  if (o.ratio === "portrait") return h + "x" + w;
  if (o.ratio === "classic") return "960x720";
  return w + "x" + h;
}
export function command(o: Options, c: Caps, target: Target, mute: boolean) {
  const { virtual, pkg } = target;
  const args: string[] = [];
  if (virtual || pkg) throw Error("Forge Display handles virtual screens");
  args.push("--window-title=Forge · " + (target.record ? "Record" : "Mirror"));
  if (o.fit === "full") args.push("--fullscreen");
  else if (o.top) args.push("--always-on-top");
  if (o.resolution) args.push("--max-size=" + o.resolution.split("x")[0]);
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
