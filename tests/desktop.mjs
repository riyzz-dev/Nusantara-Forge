import {
  bound,
  arrange,
  virtualScreen,
  touch,
  catalog,
} from "../src/forgeLayout.ts";
import { strict as assert } from "node:assert";
import {
  capabilities,
  command,
  defaults,
  packages,
  readSettings,
  virtualSize,
  appName,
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
assert.throws(() => command(defaults, modern, app, false));
assert.throws(() => command(defaults, old, app, false));
assert.throws(() =>
  command(defaults, modern, { ...app, pkg: "--fullscreen" }, false),
);
assert.equal(virtualSize({ ...defaults, ratio: "classic" }), "960x720");
assert.equal(
  virtualSize({ ...defaults, ratio: "portrait", resolution: "1920x1080" }),
  "720x1280",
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
const limited = command(locked, modern, { virtual: false }, false);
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

assert.equal(appName("com.zhiliaoapp.musically"), "TikTok");
for (const area of [
  { w: 780, h: 413 },
  { w: 1346, h: 601 },
  { w: 1900, h: 920 },
]) {
  for (const appLayout of ["portrait", "landscape", "inherit"]) {
    const { screen, dpi } = virtualScreen({
      ...defaults,
      appLayout,
      appDpi: "200",
    });
    assert.equal(dpi, appLayout === "inherit" ? 240 : 200);
    for (let n = 1; n <= 6; n++) {
      const frames = arrange(
        Array.from({ length: n }, () => ({ screen, min: false })),
        area,
        70,
      );
      for (const { box } of frames) {
        assert.deepEqual(bound(box, area), box);
        assert.ok(box.w >= 148 && box.h >= 112);
      }
    }
  }
}
const rect = { width: 500, height: 500, left: 40, top: 60 },
  phone = { w: 720, h: 1280 };
assert.deepEqual(touch(290, 310, rect, phone), [360, 640]);
assert.equal(touch(41, 61, rect, phone), undefined);
const names = catalog(
  '{"id":"a.b","label":"Setelan","icon":"iVBORw0KGgoA"}\n{"id":"x.y","label":"Other"}',
  ["a.b"],
);
assert.equal(names.names.get("a.b"), "Setelan");
assert.equal(names.names.size, 1);
assert.ok(names.icons.get("a.b").startsWith("data:image/png;"));
console.log(
  "PASS display tiling, independent DPI, letterboxing, icons, package filtering",
);
assert.equal(batteryPercent("level: 1\r\nscale: 2"), "50");
assert.equal(batteryPercent("level: 0"), "0");
assert.equal(batteryPercent("level: 50\nscale: 0"), "");
assert.equal(batteryPercent("level: 134\nscale: 100"), "");
assert.equal(batteryPercent("unavailable"), "");
console.log("PASS battery scale, zero charge and unavailable readings");

import { displayFailure } from "../src/forgeErrors.ts";
const id = (i, e) => i;
const stopped = displayFailure(
  "FD/boot API 37\nFD/context API 37\nAborted",
  id,
);
assert.equal(stopped.code, "FD/context · API 37");
assert.equal(stopped.detail, "Aborted");
assert.ok(stopped.message.includes("dimulai"));
assert.ok(
  displayFailure("Aborted", id).message.includes("sebelum mengirim gambar"),
);
assert.ok(
  displayFailure(
    "FD/launch API 37\nFD/error java.lang.SecurityException: denied",
    id,
  ).message.includes("menolak"),
);
assert.ok(displayFailure("error: device offline", id).message.includes("ADB"));
console.log("PASS Android startup, launch and transport diagnostics");
assert.equal(displayFailure("FD/transfer", id).code, "FD/transfer");
