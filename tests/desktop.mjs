import { strict as assert } from "node:assert";
import {
  capabilities,
  command,
  defaults,
  packages,
  readSettings,
  virtualSize,
  floatingSize,
  appName,
  appLabels,
  batteryPercent,
} from "../src/desktopOptions.ts";

const old = capabilities("scrcpy 2.4 --fullscreen --no-audio --video-bit-rate");
const fixed = capabilities(
  "scrcpy 3.2 --fullscreen --no-audio --new-display --start-app",
);
const modern = capabilities(
  "scrcpy 4.0 --fullscreen --no-audio --new-display --start-app --flex-display --gamepad --stay-awake --video-bit-rate",
);
const app = { pkg: "com.android.settings", virtual: true };
assert.equal(modern.version, "4.0");
assert.equal(old.virtual, false);
assert.throws(() => command(defaults, old, app, false));
assert.throws(() =>
  command(defaults, modern, { ...app, pkg: "--fullscreen" }, false),
);
assert.equal(virtualSize({ ...defaults, ratio: "classic" }), "1280x960");
assert.equal(
  virtualSize({ ...defaults, ratio: "portrait", resolution: "1920x1080" }),
  "1080x1920",
);
const profile = {
  ...defaults,
  appLayout: "inherit",
  fit: "full",
  resolution: "1280x720",
  top: true,
  bitrate: "4",
  density: "240",
  ratio: "portrait",
  pad: true,
  awake: true,
};
for (const caps of [fixed, modern]) {
  const args = command(profile, caps, app, true);
  assert.ok(args.includes("--always-on-top") && !args.includes("--fullscreen"));
  assert.ok(
    args.includes("--no-audio") && args.includes("--new-display=720x1280/240"),
  );
  assert.ok(args.includes("--start-app=com.android.settings"));
  assert.equal(args.includes("--flex-display"), caps.flex);
  assert.equal(args.includes("--video-bit-rate=4M"), caps.bitrate);
  assert.ok(!args.some((x) => /^--window-(width|height)/.test(x)));
  const mirror = command(profile, caps, { virtual: false }, false);
  assert.ok(
    mirror.includes("--fullscreen") && !mirror.includes("--always-on-top"),
  );
  assert.ok(
    mirror.includes("--max-size=1280") && !mirror.includes("--flex-display"),
  );
  assert.ok(!mirror.some((x) => /^--window-(width|height)/.test(x)));
}
const locked = { ...profile, viewOnly: true };
const limited = command(locked, modern, { virtual: true }, false);
assert.ok(limited.includes("--no-control"));
assert.ok(
  !limited.some((x) =>
    /^--(gamepad|stay-awake|flex-display|start-app)/.test(x),
  ),
);
assert.throws(() => command(locked, modern, app, false));
assert.deepEqual(
  packages(
    "org.one/.Home\norg.one/.Second\ncom.example/com.example.Launcher\nInvalid package\n",
    true,
  ),
  ["com.example", "org.one"],
);
assert.deepEqual(
  packages("package:org.test\r\npackage:org.test\ninvalid", false),
  ["org.test"],
);
globalThis.localStorage = {
  getItem: () =>
    JSON.stringify({
      fit: "full",
      density: "320",
      fps: "--flag",
      pad: "yes",
      resolution: "99999x55",
      sound: false,
    }),
};
assert.deepEqual(readSettings(), {
  ...defaults,
  fit: "full",
  density: "320",
  sound: false,
});
console.log(
  "PASS native fitting, virtual sizes, scrcpy feature gates, app validation, view-only, audio and settings",
);

const desktop = capabilities(
  "scrcpy 4.1 --vd-desktop-mode --no-vd-system-decorations --fullscreen --no-audio --new-display --start-app --flex-display",
);
for (const area of [
  { width: 800, height: 500 },
  { width: 1366, height: 728 },
  { width: 1920, height: 1040 },
]) {
  for (const appLayout of ["portrait", "landscape"]) {
    const settings = {
      ...defaults,
      fit: "full",
      appLayout,
      androidDesktop: true,
    };
    let previous = 0;
    for (const appSize of ["55", "70", "85"]) {
      const opts = { ...settings, appSize };
      const size = floatingSize(opts, area);
      assert.ok(
        size.width <= area.width - 48 &&
          size.height <= area.height - 84 &&
          size.height > previous,
      );
      previous = size.height;
      const args = command(opts, desktop, app, false, area);
      assert.ok(args.includes("--window-height=" + size.height));
      assert.ok(
        args.includes("--always-on-top") &&
          args.includes("--no-vd-system-decorations"),
      );
      assert.ok(
        args.includes(
          "--new-display=" +
            (appLayout === "portrait" ? "720x1280" : "1280x720") +
            "/240",
        ),
      );
      assert.ok(
        !args.some((v) =>
          /^--(flex-display|fullscreen|vd-desktop-mode|window-width)/.test(v),
        ),
      );
      const small = command(
        { ...opts, appPin: false, appDpi: "200" },
        fixed,
        app,
        false,
        area,
      );
      assert.ok(small.includes("--window-height=" + size.height));
      assert.ok(
        !small.includes("--always-on-top") &&
          !small.includes("--no-vd-system-decorations"),
      );
      assert.ok(small.some((v) => v.endsWith("/200")));
    }
  }
}
assert.equal(appName("com.zhiliaoapp.musically"), "TikTok");
assert.ok(
  command(
    { ...defaults, androidDesktop: true },
    desktop,
    { virtual: true },
    false,
  ).includes("--vd-desktop-mode"),
);
assert.ok(
  !command(
    { ...defaults, androidDesktop: true },
    modern,
    { virtual: true },
    false,
  ).includes("--vd-desktop-mode"),
);
console.log(
  "PASS compact sizing, independent DPI, app windows and native desktop capability",
);

const labels = appLabels(
  "List of apps:\r\n * Setelan                  com.android.settings\r\n - A long app name that exceeds thirty characters\n                                 org.example.app\n - Unexpected org.not.installed",
  ["com.android.settings", "org.example.app"],
);
assert.equal(labels.size, 2);
assert.equal(
  labels.get("org.example.app"),
  "A long app name that exceeds thirty characters",
);
assert.equal(labels.get("com.android.settings"), "Setelan");
assert.ok(capabilities("--list-apps --fullscreen --no-audio").listApps);
assert.equal(old.listApps, false);
console.log("PASS launcher labels and installed package filtering");

assert.equal(batteryPercent("level: 1\r\nscale: 2"), "50");
assert.equal(batteryPercent("level: 0"), "0");
assert.equal(batteryPercent("level: 50\nscale: 0"), "");
assert.equal(batteryPercent("level: 134\nscale: 100"), "");
assert.equal(batteryPercent("unavailable"), "");
console.log("PASS battery scale, zero charge and unavailable readings");
