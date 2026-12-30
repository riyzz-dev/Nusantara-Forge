import { strict as assert } from "node:assert";
import {
  capabilities,
  command,
  defaults,
  packages,
  readSettings,
  virtualSize,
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
