import React, { useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { open } from "@tauri-apps/plugin-dialog";
import { ExternalLink, FileSearch } from "lucide-react";
import type { T } from "./Tools";
import type { OpenFlash } from "./Flash";
import type { Fields } from "./rescueDiagnostics";

const sources: [string, string, RegExp][] = [
  ["carlcare", "Infinix / TECNO / itel · Carlcare", /infinix|tecno|\bitel\b/i],
  ["mi-support", "Xiaomi / Redmi / POCO", /xiaomi|redmi|poco/i],
  ["samsung-support", "Samsung · Smart Switch", /samsung|galaxy/i],
  ["pixel-ota", "Google Pixel · Full OTA", /google|pixel/i],
  ["motorola-support", "Motorola · Software Fix", /motorola|\bmoto\b/i],
  ["oppo", "OPPO", /oppo/i],
  ["vivo", "vivo", /vivo/i],
  ["realme", "realme", /realme/i],
  ["huawei", "Huawei", /huawei/i],
];

export function Vendor({ brand, t }: { brand: string; t: T }) {
  const [manual, setManual] = useState(""),
    [error, setError] = useState("");
  const id = manual || sources.find((x) => x[2].test(brand))?.[0] || "";
  return (
    <div className="res-vendor">
      <div className="row wrap">
        <select
          className="fill"
          aria-label={t("Merek", "Brand")}
          value={id}
          onChange={(e) => {
            setManual(e.target.value);
            setError("");
          }}
        >
          <option value="">{t("Pilih merek HP", "Select phone brand")}</option>
          {sources.map(([key, name]) => (
            <option key={key} value={key}>
              {name}
            </option>
          ))}
        </select>
        <button
          disabled={!id}
          onClick={() =>
            invoke("vendor_link", { id }).catch((e) => setError(String(e)))
          }
        >
          <ExternalLink />
          {t("Dukungan resmi", "Official support")}
        </button>
      </div>
      {error && <p role="alert">{error}</p>}
    </div>
  );
}

type FileCheck = {
  path: string;
  kind: string;
  size: number;
  sha: string;
  meta: string;
  devices: string[];
  targets: string[];
  fullOta: boolean;
  entries: string[];
};
export function RescueFirmware({
  t,
  data,
  brand,
  state,
  flash,
}: {
  t: T;
  data: Fields;
  brand: string;
  state: string;
  flash: OpenFlash;
}) {
  const [file, setFile] = useState<FileCheck>(),
    [digest, sum] = useState(""),
    [code, type] = useState(""),
    [busy, work] = useState(false),
    [error, fail] = useState(""),
    [pct, progress] = useState(0);
  const known = data.product || data["ro.product.device"] || "";
  const model = data["ro.product.model"];
  const build =
    data["ro.build.display.id"] || data["ro.build.version.incremental"];
  const device = known || code;
  useEffect(() => {
    if (!busy) return;
    const sub = listen<number[]>("image-progress", ({ payload: [a, b] }) => {
      if (b) progress(Math.floor((100 * a) / b));
    });
    return () => {
      sub.then((off) => off()).catch(() => {});
    };
  }, [busy]);
  async function pick() {
    work(true);
    fail("");
    progress(0);
    try {
      const path = await open({
        multiple: false,
        filters: [
          {
            name: "Firmware",
            extensions: ["img", "zip", "tgz", "gz", "bin", "txt", "xml"],
          },
        ],
      });
      if (!path) return;
      setFile(undefined);
      sum("");
      setFile(
        await invoke<FileCheck>("firmware", {
          action: "inspect",
          path,
          device: "",
          digest: "",
          serial: "",
          expected: null,
          phrase: "",
        }),
      );
    } catch (e) {
      fail(String(e));
    } finally {
      work(false);
    }
  }
  const ota = file?.kind === "Android OTA",
    img = file?.path.toLowerCase().endsWith(".img");
  const match =
    !!file &&
    /^[a-f0-9]{64}$/i.test(digest) &&
    file.sha === digest.toLowerCase();
  const compatible = !!file && !!device && file.devices.includes(device);
  const buildTarget = file?.meta?.match(/^post-build=(.+)$/m)?.[1];
  return (
    <>
      <section>
        <h3>{t("Cari firmware sesuai perangkat", "Find matching firmware")}</h3>
        <p>
          {[model, known, build].filter(Boolean).join(" · ") ||
            t(
              "Model dan build belum terbaca. Cek label atau kotak HP.",
              "No confirmed model or build. Check the label or box.",
            )}
        </p>
        <Vendor key={brand} t={t} brand={brand} />
        <p>
          {t(
            "Cocokkan varian, kode perangkat, region dan build di situs produsen. Jika hanya ada layanan servis, jangan pakai ROM dari model yang mirip.",
            "Match variant, codename, region and build on the OEM site. If only service is offered, avoid ROMs for similar models.",
          )}
        </p>
      </section>
      <section>
        <div className="row wrap">
          <h3 className="fill">{t("Periksa firmware", "Check firmware")}</h3>
          <button disabled={busy} className="white" onClick={pick}>
            <FileSearch />
            {t("Pilih berkas", "Choose file")}
          </button>
        </div>
        <p>
          {t(
            "Baca format dan hitung SHA-256 tanpa menulis ke HP. Mendukung IMG, ZIP, TGZ, GZ, BIN, XML dan scatter TXT.",
            "Read format and calculate SHA-256 without writing to the phone. Supports IMG, ZIP, TGZ, GZ, BIN, XML and scatter TXT.",
          )}
        </p>
        {busy && (
          <progress aria-label="SHA-256" value={pct || undefined} max={100} />
        )}
        {error && <p role="alert">{error}</p>}
        {file && !busy && (
          <>
            <strong>
              {file.path.split(/[\\/]/).pop()} · {file.kind} ·{" "}
              {(file.size / 1048576).toFixed(1)} MiB
            </strong>
            <p>
              <code>SHA-256 · {file.sha}</code>
            </p>
            <label>
              SHA-256 {t("dari produsen", "from manufacturer")}
              <input
                aria-label="SHA-256"
                placeholder={t(
                  "Tempel 64 karakter dari sumber resmi",
                  "Paste 64 characters from the official source",
                )}
                value={digest}
                onChange={(e) => sum(e.target.value.trim())}
              />
            </label>
            {digest && (
              <p className={match ? "res-ok" : "res-warn"}>
                {match
                  ? t(
                      "SHA-256 cocok. Kecocokan perangkat tetap perlu dicek.",
                      "SHA-256 matches. Check compatibility separately.",
                    )
                  : t(
                      "SHA-256 tidak cocok atau tidak lengkap. Jangan pasang.",
                      "SHA-256 is incomplete or mismatched. Do not install.",
                    )}
              </p>
            )}
            {ota && (
              <>
                <p>
                  {file.devices.join(", ") || "—"} · {buildTarget || "—"}
                </p>
                <label>
                  {t("Kode perangkat", "Device codename")}
                  <input
                    aria-label="Codename"
                    value={device}
                    readOnly={!!known}
                    placeholder="ro.product.device"
                    onChange={(e) => type(e.target.value.trim())}
                  />
                </label>
                <p
                  className={file.fullOta && compatible ? "res-ok" : "res-warn"}
                >
                  {!file.fullOta
                    ? t(
                        "Paket gagal pemeriksaan awal Full OTA. Hentikan proses.",
                        "Package failed preliminary full OTA checks. Stop here.",
                      )
                    : compatible
                      ? t(
                          "Kode ada di metadata. Periksa region dan versi target.",
                          "Code listed in metadata. Verify region and target version.",
                        )
                      : t(
                          "Kode belum cocok dengan metadata OTA. Jangan pasang.",
                          "No matching device code in OTA metadata. Do not install.",
                        )}
                </p>
                {state === "sideload" &&
                  file.fullOta &&
                  compatible &&
                  match && (
                    <button
                      onClick={() =>
                        flash(1, { path: file.path, device, digest })
                      }
                    >
                      {t(
                        "Lanjut ke pemeriksaan Full OTA",
                        "Open Full OTA preflight",
                      )}
                    </button>
                  )}
              </>
            )}
            {img && (
              <>
                <p>
                  {file.targets?.length
                    ? t(
                        "Struktur header terdeteksi untuk",
                        "Header structure recognized for",
                      ) +
                      " " +
                      file.targets.join(" / ")
                    : t(
                        "Header boot tidak dikenali atau tidak lengkap. Jangan gunakan untuk pemulihan boot.",
                        "Unknown or incomplete boot header. Do not use for boot recovery.",
                      )}
                </p>
                <p>
                  {t(
                    "Header tidak membuktikan asal berkas. Gunakan hanya cadangan asli dari build yang sama.",
                    "Headers cannot establish provenance. Use only an original backup from the same build.",
                  )}
                </p>
                {file.targets?.length > 0 &&
                  match &&
                  state === "fastboot" &&
                  data.unlocked === "yes" &&
                  data["is-userspace"] === "no" && (
                    <button onClick={() => flash(0)}>
                      {t(
                        "Buka pemeriksaan Fastboot",
                        "Open Fastboot preflight",
                      )}
                    </button>
                  )}
              </>
            )}
            <details>
              <summary>{t("Isi berkas", "File contents")}</summary>
              <pre>{file.entries.join("\n") || "—"}</pre>
            </details>
          </>
        )}
      </section>
    </>
  );
}
