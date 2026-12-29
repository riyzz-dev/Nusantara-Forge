import React, { useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { open, confirm } from "@tauri-apps/plugin-dialog";
import { FileUp, ShieldCheck, HardDrive } from "lucide-react";
type Plan = {
  serial: string;
  product: string;
  target: string;
  length: number;
  capacity: number;
  sha: string;
  path: string;
  tool: string;
};
export function Flash({
  serial,
  t,
}: {
  serial: string;
  t: (a: string, b: string) => string;
}) {
  const [part, setPart] = useState("boot"),
    [path, setPath] = useState(""),
    [plan, review] = useState<Plan | null>(null),
    [phrase, type] = useState(""),
    [busy, lock] = useState(false),
    [log, report] = useState(""),
    [checked, agree] = useState(false);
  function reset() {
    review(null);
    type("");
    agree(false);
    report("");
  }
  async function inspect(write: boolean) {
    if (!serial || !path || busy) return;
    lock(true);
    try {
      if (write) {
        if (!plan || !checked || phrase !== "FLASH " + plan.target) return;
        if (
          !(await confirm(
            t(
              "Penulisan permanen. Image yang salah bisa membuat HP gagal boot. Lanjut?",
              "Permanent write. A wrong image can prevent boot. Continue?",
            ) +
              "\n\n" +
              serial +
              " · " +
              plan.product +
              " → " +
              plan.target +
              "\n" +
              path +
              "\nSHA-256 " +
              plan.sha,
            { kind: "warning" },
          ))
        )
          return;
        const result = await invoke<{ log: string }>("flash_image", {
          serial,
          part,
          path,
          phrase,
          expected: plan,
        });
        reset();
        report("✓ " + plan.target + "\n" + result.log);
      } else {
        reset();
        review(
          await invoke<Plan>("flash_image", {
            serial,
            part,
            path,
            phrase: "",
            expected: null,
          }),
        );
      }
    } catch (e) {
      reset();
      report(String(e));
    } finally {
      lock(false);
    }
  }
  return (
    <div className="flash">
      <section>
        <div className="row">
          <HardDrive />
          <strong>Fastboot USB</strong>
          <div className="fill" />
          {serial || t("Belum terhubung", "Disconnected")}
        </div>
        <p>
          {serial
            ? t(
                "Target mengikuti slot aktif bila partisi memakai A/B. Forge tidak mengganti slot.",
                "Targets the current slot on A/B partitions. Forge does not switch slots.",
              )
            : t(
                "Masuk ke Fastboot, pindai ulang, lalu pilih serial HP di atas. Tidak mendukung scatter atau BROM.",
                "Enter Fastboot, rescan, then select the device above. No scatter or BROM support.",
              )}
        </p>
        <div className="row wrap">
          <select
            disabled={busy}
            value={part}
            onChange={(e) => {
              setPart(e.target.value);
              setPath("");
              reset();
            }}
          >
            {["boot", "init_boot", "vendor_boot", "recovery"].map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
          <button
            disabled={busy}
            onClick={async () => {
              const f = await open({
                filters: [{ name: "Android image", extensions: ["img"] }],
              });
              if (f) {
                reset();
                setPath(f);
              }
            }}
          >
            <FileUp />
            {t("Pilih .img", "Select .img")}
          </button>
          <button
            className="white"
            disabled={busy || !serial || !path}
            onClick={() => inspect(false)}
          >
            <ShieldCheck />
            {t("Periksa", "Check")}
          </button>
        </div>
        {path && <p>{path}</p>}
      </section>
      {plan && (
        <section>
          <h3>
            {plan.product}　→　{plan.target}
          </h3>
          <p>
            {plan.serial}　·　{(plan.length / 1048576).toFixed(2)} MiB /{" "}
            {(plan.capacity / 1048576).toFixed(2)} MiB
          </p>
          <p>SHA-256　{plan.sha}</p>
          <p>{plan.tool}</p>
          <p>
            {t(
              "Header dan ukuran lolos. Kecocokan model dan build ROM tetap harus kamu pastikan. Salah image bisa menyebabkan bootloop.",
              "Header and size passed. Verify the exact model and ROM build. A wrong image may cause a bootloop.",
            )}
          </p>
          <label className="row">
            <input
              type="checkbox"
              disabled={busy}
              checked={checked}
              onChange={(e) => agree(e.target.checked)}
            />
            {t(
              "Saya sudah memeriksa firmware dan punya cadangan.",
              "I verified the firmware and have a backup.",
            )}
          </label>
          <div className="row wrap">
            <input
              disabled={busy}
              placeholder={"FLASH " + plan.target}
              value={phrase}
              onChange={(e) => type(e.target.value)}
            />
            <button
              disabled={busy || !checked || phrase !== "FLASH " + plan.target}
              className="white"
              onClick={() => inspect(true)}
            >
              Flash {plan.target}
            </button>
          </div>
        </section>
      )}
      {busy && (
        <div className="blocking">
          <section>
            <progress />
            <p>
              {t(
                "Proses Fastboot berlangsung. Jangan cabut kabel atau tutup aplikasi.",
                "Fastboot in progress. Keep the cable connected and the app open.",
              )}
            </p>
          </section>
        </div>
      )}
      {log && <pre>{log}</pre>}
      {!plan && !log && (
        <p>
          {t(
            "Pemeriksaan membaca status bootloader, produk, partisi, ukuran, header dan SHA-256. Belum ada data yang ditulis.",
            "Checks bootloader status, product, partition, size, header and SHA-256. No data is written during review.",
          )}
        </p>
      )}
    </div>
  );
}
