import type { Options } from "./desktopOptions";
export type Size = { w: number; h: number };
export type Box = Size & { x: number; y: number };
export type DeskApp = {
  id: string;
  label: string;
  serial: string;
  dpi: number;
  screen: Size;
  box: Box;
  min: boolean;
  max: boolean;
  pin: boolean;
};
export function virtualScreen(o: Options) {
  const wide =
    o.appLayout === "landscape" ||
    (o.appLayout === "inherit" && o.ratio === "wide");
  const classic = o.appLayout === "inherit" && o.ratio === "classic";
  return {
    screen: classic
      ? { w: 960, h: 720 }
      : wide
        ? { w: 1280, h: 720 }
        : { w: 720, h: 1280 },
    dpi:
      o.appLayout === "inherit" ? Number(o.density || 240) : Number(o.appDpi),
  };
}
export function fitBox(
  screen: Size,
  area: Size,
  index: number,
  count: number,
  percent: number,
): Box {
  const cols = Math.min(3, Math.max(1, count)),
    rows = Math.ceil(Math.max(1, count) / cols);
  const w = area.w / cols,
    h = area.h / rows;
  const ratio =
    (Math.min((w - 16) / screen.w, (h - 50) / screen.h) * percent) / 100;
  const width = Math.min(w - 8, Math.max(148, screen.w * ratio + 2)),
    height = Math.min(h - 8, Math.max(112, screen.h * ratio + 36));
  return {
    x: Math.round((index % cols) * w + (w - width) / 2),
    y: Math.round(Math.floor(index / cols) * h + (h - height) / 2),
    w: Math.floor(width),
    h: Math.floor(height),
  };
}
export function bound(box: Box, area: Size): Box {
  const w = Math.min(area.w, Math.max(148, box.w)),
    h = Math.min(area.h, Math.max(112, box.h));
  return {
    w,
    h,
    x: Math.max(0, Math.min(box.x, area.w - w)),
    y: Math.max(0, Math.min(box.y, area.h - h)),
  };
}
export function arrange(
  frames: DeskApp[],
  area: Size,
  percent: number,
  restore = false,
) {
  const n = frames.filter((s) => restore || !s.min).length;
  let i = 0;
  return frames.map((s) =>
    s.min && !restore
      ? s
      : {
          ...s,
          min: false,
          max: false,
          box: fitBox(s.screen, area, i++, n, percent),
        },
  );
}
export function touch(
  x: number,
  y: number,
  r: { width: number; height: number; left: number; top: number },
  screen: Size,
) {
  const scale = Math.min(r.width / screen.w, r.height / screen.h);
  if (!scale) return;
  const u = Math.floor((x - r.left - r.width / 2) / scale + screen.w / 2),
    v = Math.floor((y - r.top - r.height / 2) / scale + screen.h / 2);
  if (u < 0 || v < 0 || u >= screen.w || v >= screen.h) return;
  return [u, v];
}
export function catalog(raw: string, allowed: string[]) {
  const ids = new Set(allowed),
    names = new Map<string, string>(),
    icons = new Map<string, string>();
  for (const line of raw.split("\n")) {
    if (!line.startsWith("{") || line.length > 40000) continue;
    try {
      const { id, label, icon } = JSON.parse(line);
      if (!ids.has(id)) continue;
      if (typeof label === "string" && label.trim())
        names.set(
          id,
          label
            .replace(/[\u0000-\u001f\u202a-\u202e\u2066-\u2069]/g, "")
            .trim()
            .slice(0, 90),
        );
      if (
        typeof icon === "string" &&
        /^iVBORw0KGgo[A-Za-z0-9+/]+=*$/.test(icon)
      )
        icons.set(id, "data:image/png;base64," + icon);
    } catch {}
  }
  return { names, icons };
}
