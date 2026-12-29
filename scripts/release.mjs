import {
  generateKeyPairSync,
  createHash,
  sign,
  createPublicKey,
} from "node:crypto";
import { writeFileSync, readFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
const [action, keyPath, appPath, output = "release"] = process.argv.slice(2);
if (!keyPath || !["init", "sign"].includes(action))
  throw Error("init <private.pem> | sign <private.pem> <app.exe> [output]");
if (action === "init") {
  const { privateKey } = generateKeyPairSync("ed25519");
  writeFileSync(keyPath, privateKey.export({ type: "pkcs8", format: "pem" }), {
    mode: 0o600,
    flag: "wx",
  });
}
const key = readFileSync(keyPath);
const pub = Buffer.from(
  createPublicKey(key).export({ format: "jwk" }).x,
  "base64url",
).toString("hex");
console.log("Public key", pub);
if (action === "sign") {
  const { version } = JSON.parse(
    readFileSync(new URL("../src-tauri/tauri.conf.json", import.meta.url)),
  );
  const exe = readFileSync(appPath);
  const pe = exe.readUInt32LE(60);
  if (
    exe.toString("ascii", 0, 2) !== "MZ" ||
    exe.readUInt32LE(pe) !== 0x4550 ||
    exe.readUInt16LE(pe + 4) !== 0x8664
  )
    throw Error("Expected x64 Windows application, not installer");
  const sha256 = createHash("sha256").update(exe).digest("hex");
  const size = exe.length;
  const signature = sign(
    null,
    Buffer.from(
      "NusantaraForge/windows-x64/" + version + "/" + size + "/" + sha256,
    ),
    key,
  ).toString("hex");
  mkdirSync(output, { recursive: true });
  writeFileSync(join(output, "forge-update.exe"), exe);
  writeFileSync(join(output, "public.txt"), pub);
  writeFileSync(
    join(output, "forge.json"),
    JSON.stringify({ version, size, sha256, signature }, null, 2),
  );
}
