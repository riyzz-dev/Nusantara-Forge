import { Ask } from "./ForgeAI";
import React, { useState, useEffect } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { getCurrentWebview } from "@tauri-apps/api/webview";
import { open, confirm } from "@tauri-apps/plugin-dialog";
import { RefreshCw, FolderOpen, ShieldCheck } from "lucide-react";
import { T, record, CopyLog, explain } from "./Tools";
type Plan = {
  serial: string;
  product: string;
  target: string;
  length: number;
  capacity?: number;
  sha: string;
  path: string;
  tool: string;
  build?: string;
};
type Info = {
  kind: string;
  entries: string[];
  size?: number;
  sha?: string;
  path?: string;
  meta?: string;
};
const parts = ["boot", "init_boot", "vendor_boot", "recovery"];
const base = (p: string) => p.split(/[\\/]/).pop() || "";
const mib = (n: number) => (n / 1048576).toFixed(2) + " MiB";
export type OtaDraft = { path: string; device: string; digest: string };
export type OpenFlash = (tab: 0 | 1, draft?: OtaDraft) => void;
export function Flash({
  draft,
  initialTab = 0,
  codename,
  serial,
  sideload,
  t,
}: {
  initialTab?: number;
  draft?: OtaDraft;
  codename: string;
  serial: string;
  sideload: string;
  t: T;
}) {
  const [tab, switchTo] = useState(initialTab),
    [part, select] = useState("boot"),
    [files, set] = useState<Record<string, string>>(
      draft ? { OTA: draft.path } : {},
    ),
    [map, list] = useState<Record<string, string>>({}),
    [info, show] = useState<Info | null>(null);
  const [device, code] = useState(draft?.device || ""),
    [digest, sum] = useState(draft?.digest || ""),
    [busy, lock] = useState(false),
    [log, report] = useState(""),
    [error, fail] = useState(false),
    [plan, review] = useState<Plan | null>(null),
    [phrase, type] = useState(""),
    [ok, agree] = useState(false);
  const [progress, update] = useState<number[]>([]),
    [live, append] = useState("");
  const ota = tab === 1,
    sn = ota ? sideload : serial,
    path = files[ota ? "OTA" : part],
    required = ota ? "OTA " + device : "FLASH " + plan?.target;
  const guard = React.useRef(false);
  function reset() {
    review(null);
    type("");
    agree(false);
    report("");
    fail(false);
  }
  function change(i: number) {
    reset();
    switchTo(i);
  }
  async function work(fn: () => Promise<void>) {
    if (guard.current) return;
    guard.current = true;
    lock(true);
    update([]);
    append("");
    report("");
    fail(false);
    try {
      await fn();
    } catch (e) {
      reset();
      fail(true);
      report(String(e));
      record(
        map.product || device || "Android",
        ["Fastboot", "Full OTA", "Inspect"][tab],
        String(e),
      );
    } finally {
      guard.current = false;
      lock(false);
    }
  }
  const drop = React.useRef((p: string[]) => {});
  drop.current = (paths) => {
    if (paths.length) void load(paths);
  };
  useEffect(() => {
    const listeners = [
      listen<string>("forge-log", (e) =>
        append((s) => (s + "\n" + e.payload).slice(-1800)),
      ),
      listen<number[]>("image-progress", (e) => update(e.payload)),
    ];
    try {
      listeners.push(
        getCurrentWebview().onDragDropEvent((e) => {
          if (e.payload.type === "drop") drop.current(e.payload.paths);
        }),
      );
    } catch {}
    return () =>
      listeners.forEach((p) => void p.then((off) => off()).catch(() => {}));
  }, []);
  function assign(entries: string[]) {
    const assigned: Record<string, string> = {};
    for (const name of parts) {
      const matches = entries.filter((x) =>
        new RegExp("^" + name + "(_[ab])?\\.img$", "i").test(base(x)),
      );
      if (matches.length === 1) assigned[name] = matches[0];
    }
    if (Object.keys(assigned).length) {
      set(assigned);
      select(Object.keys(assigned)[0]);
      switchTo(0);
      report(
        t(
          "Periksa slot dan nama file. Pilih manual bila ada lebih dari satu kandidat.",
          "Verify slot and filename. Select manually for ambiguous matches.",
        ),
      );
      return true;
    }
    return false;
  }
  async function load(paths: string[], target?: string) {
    await work(async () => {
      reset();
      show(null);
      const p = paths[0];
      if (target) {
        set({ ...files, [target]: p });
        if (target !== "OTA") select(target);
        return;
      }
      if (paths.length > 1) {
        if (!assign(paths))
          throw t(
            "Pilih satu file atau folder dengan nama partisi yang jelas.",
            "Select a single file or a folder with unambiguous partition names.",
          );
        return;
      }
      if (tab === 0 && /\.img$/i.test(p) && assign(paths)) return;
      if (ota && /\.zip$/i.test(p)) {
        set({ ...files, OTA: p });
        return;
      }
      const data = await invoke<Info>("firmware", {
        path: p,
        action: "inspect",
        device: "",
        digest: "",
        serial: "",
        expected: null,
        phrase: "",
      });
      show(data);
      if (tab === 0 && data.kind === "Folder" && assign(data.entries)) return;
      switchTo(2);
    });
  }
  async function pick(target?: string, folder = false) {
    try {
      const p = folder
        ? await open({ directory: true })
        : await open({
            filters: [
              {
                name: "Firmware",
                extensions: target
                  ? [target === "OTA" ? "zip" : "img"]
                  : ["zip", "tgz", "gz", "img", "bin", "xml", "txt"],
              },
            ],
          });
      if (p) await load([p], target);
    } catch (e) {
      reset();
      fail(true);
      report(String(e));
    }
  }
  async function check(write: boolean) {
    if (!path || !sn || (write && (!plan || !ok || phrase !== required)))
      return;
    await work(async () => {
      if (
        write &&
        !(await confirm(
          t(
            "Data bisa hilang atau HP gagal boot. Yakin lanjut?",
            "Data loss or boot failure is possible. Continue?",
          ) +
            "\n" +
            sn +
            " → " +
            plan!.product +
            " · " +
            plan!.target +
            "\n" +
            path +
            "\nSHA-256 " +
            plan!.sha,
          { kind: "warning" },
        ))
      )
        return;
      if (!write) reset();
      const args = {
        path,
        serial: sn,
        expected: write ? plan : null,
        phrase: write ? phrase : "",
      };
      const result = await invoke<Plan & { log: string }>(
        ota ? "firmware" : "flash_image",
        ota ? { ...args, device, digest, action: "ota" } : { ...args, part },
      );
      if (!write) {
        review(result);
        return;
      }
      reset();
      const note = ota
        ? t(
            "Transfer selesai. Pastikan recovery menyatakan instalasi berhasil sebelum reboot.",
            "Transfer finished. Verify installation in recovery before rebooting.",
          )
        : "✓ Flash " + plan!.target;
      report(note + "\n" + result.log);
      record(plan!.product, plan!.target, note);
    });
  }
  const [done, total, speed] = progress;
  return (
    <div className="flash">
      <div className="row wrap">
        {["Fastboot", "Full OTA", t("Periksa berkas", "File inspector")].map(
          (s, i) => (
            <button
              key={s}
              className={tab === i ? "white" : ""}
              onClick={() => change(i)}
            >
              {s}
            </button>
          ),
        )}
      </div>
      <section className="panel">
        <div className="row wrap">
          <strong>
            {tab === 2
              ? "IMG · ZIP · TGZ · BIN · XML · TXT / Scatter"
              : (ota ? "ADB sideload" : "Fastboot USB") +
                " · " +
                (sn || t("Belum terhubung", "Disconnected"))}
          </strong>
          <div className="fill" />
          {tab === 0 && (
            <button
              disabled={!serial}
              onClick={() =>
                work(async () => {
                  reset();
                  list({});
                  const m = await invoke<Record<string, string>>("partitions", {
                    serial,
                  });
                  list(m);
                  if (!Object.keys(m).length)
                    report(t("Data getvar tidak tersedia.", "No getvar data."));
                })
              }
            >
              <RefreshCw />
              {t("Baca partisi", "Read partitions")}
            </button>
          )}
          {!ota && (
            <button onClick={() => pick(undefined, true)}>
              <FolderOpen />
              {t("Folder", "Folder")}
            </button>
          )}
        </div>
        {tab === 0 && (
          <>
            <p>
              {t(
                "Masuk Fastboot dan pilih HP di atas. Seret IMG atau folder ke sini. Centang satu target. Forge memeriksa slot aktif sebelum menulis.",
                "Enter Fastboot and select the phone above. Drop images or a folder here. Select one target. Forge checks the active slot before writing.",
              )}
            </p>
            <p>
              Product　{map.product || "—"}　·　Slot　
              {map["current-slot"] || "—"}　·　Unlocked　{map.unlocked || "—"}
            </p>
            <div className="partitionTable">
              <table>
                <thead>
                  <tr>
                    <th>{t("Target", "Target")}</th>
                    <th>{t("Kapasitas", "Capacity")}</th>
                    <th>{t("Berkas", "File")}</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {parts.map((x) => {
                    const size =
                      map["partition-size:" + x + "_" + map["current-slot"]] ||
                      map["partition-size:" + x];
                    return (
                      <tr key={x} className={part === x ? "chosen" : ""}>
                        <td>
                          <label>
                            <input
                              type="checkbox"
                              checked={part === x}
                              onChange={() => {
                                reset();
                                select(x);
                              }}
                            />{" "}
                            {x}
                          </label>
                        </td>
                        <td>{Number(size) ? mib(Number(size)) : "—"}</td>
                        <td title={files[x]}>{base(files[x] || "—")}</td>
                        <td>
                          <button onClick={() => pick(x)}>
                            {t("Pilih .img", "Select .img")}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
        {ota && (
          <>
            <p>
              {t(
                "Cadangkan data. Gunakan full OTA resmi untuk model, region, dan build yang sesuai. Di recovery bawaan pilih Apply update from ADB. Pilih HP berstatus sideload.",
                "Back up first. Get a full OTA for your exact model, region and build. In stock recovery choose Apply update from ADB. Select the sideload device.",
              )}
            </p>
            <button onClick={() => pick("OTA")}>
              {t("Pilih ZIP resmi", "Choose official ZIP")}
            </button>
            <p>
              {t(
                "Masukkan kode perangkat dari Ringkasan dan SHA-256 dari situs produsen. Kode ini dibandingkan dengan metadata ZIP. Identitas HP di recovery harus kamu pastikan sendiri.",
                "Enter the device code from Overview and SHA-256 from the OEM. The code is checked against ZIP metadata. Verify the phone in recovery yourself.",
              )}
            </p>
            <input
              className="wide"
              placeholder="ro.product.device"
              value={device}
              onChange={(e) => {
                reset();
                code(e.target.value.trim());
              }}
            />
            <input
              className="wide"
              placeholder="SHA-256 · 64 hex"
              value={digest}
              onChange={(e) => {
                reset();
                sum(e.target.value.trim());
              }}
            />
          </>
        )}
        {tab === 2 ? (
          <>
            <p>
              {t(
                "Seret file atau pilih folder. Hanya baca. Daftar arsip dan teks dibatasi untuk pratinjau.",
                "Drop a file or choose a folder. Read only. Archive and text previews are limited.",
              )}
            </p>
            <button onClick={() => pick()}>
              {t("Pilih berkas", "Choose file")}
            </button>
            {info && (
              <>
                <h3>
                  {info.kind}　{info.size ? mib(info.size) : ""}
                </h3>
                <p>{info.path}</p>
                {info.sha && <p>SHA-256　{info.sha}</p>}
                {info.meta && <pre>{info.meta}</pre>}
                {info.kind !== "Folder" && (
                  <>
                    {info.meta && (
                      <p>
                        {(() => {
                          const ids = info.meta
                            .match(/^pre-device=(.+)$/m)?.[1]
                            ?.trim()
                            .split("|");
                          return !codename || !ids
                            ? t(
                                "Kode belum dapat dibandingkan.",
                                "Device code unavailable.",
                              )
                            : ids.includes(codename)
                              ? t(
                                  "Kode cocok. Tetap periksa region dan build.",
                                  "Device code matches. Verify region and build.",
                                )
                              : t(
                                  "Kode perangkat berbeda. Jangan flash.",
                                  "Device code mismatch. Do not flash.",
                                );
                        })()}
                      </p>
                    )}
                    <Ask
                      s={[
                        "Firmware " + info.kind,
                        info.size + " bytes",
                        codename,
                        info.meta,
                        info.entries.slice(0, 12).join("\n"),
                      ].join("\n")}
                    />
                  </>
                )}
                {info.kind === "Folder" ? (
                  <div className="entries">
                    {info.entries.map((f) => (
                      <button
                        className="line"
                        key={f}
                        onClick={() => load([f])}
                      >
                        {base(f)}
                      </button>
                    ))}
                  </div>
                ) : (
                  <pre>{info.entries.join("\n")}</pre>
                )}
              </>
            )}
          </>
        ) : (
          <>
            <p>
              {path ||
                t("Pilih file untuk diperiksa.", "Choose a file to check.")}
            </p>
            <button
              className="white"
              disabled={
                !sn ||
                !path ||
                busy ||
                (ota && (!device || !/^[a-f0-9]{64}$/i.test(digest)))
              }
              onClick={() => check(false)}
            >
              <ShieldCheck />
              {t("Periksa", "Check")}
            </button>
          </>
        )}
      </section>
      {plan && (
        <section className="review">
          <h3>
            {plan.product} → {plan.target}
          </h3>
          <p>
            {plan.serial} · {mib(plan.length)}{" "}
            {plan.capacity ? " / " + mib(plan.capacity) : plan.build}
          </p>
          <p>SHA-256　{plan.sha}</p>
          <p>{plan.tool}</p>
          <Ask
            s={[
              "Firmware · " + plan.target,
              plan.product,
              plan.build,
              plan.length + " bytes",
            ].join("\n")}
          />
          <p>
            {t(
              "Belum ada data ditulis. Firmware yang keliru bisa menghapus data atau menyebabkan bootloop.",
              "No data written yet. Wrong firmware can erase data or cause boot failure.",
            )}
          </p>
          <label className="row">
            <input
              type="checkbox"
              checked={ok}
              onChange={(e) => agree(e.target.checked)}
            />
            {t(
              "Saya sudah memeriksa firmware dan punya cadangan.",
              "I verified firmware and have a backup.",
            )}
          </label>
          <div className="row wrap">
            <input
              placeholder={required}
              value={phrase}
              onChange={(e) => type(e.target.value)}
            />
            <button
              className="white"
              disabled={!ok || phrase !== required || busy}
              onClick={() => check(true)}
            >
              {ota ? "ADB sideload" : "Flash " + plan.target}
            </button>
          </div>
        </section>
      )}
      {log && (
        <section>
          {error && <p>{explain(log, t)}</p>}
          <pre>{log}</pre>
          <CopyLog s={log} t={t} />
          {error && <Ask s={log} />}
        </section>
      )}
      {busy && (
        <div className="blocking">
          <section>
            <progress
              value={done < total ? done : undefined}
              max={total || 1}
            />
            {speed > 0 && (
              <p>
                SHA-256 · {mib(done)} / {mib(total)} · {mib(speed)}/s · ~
                {Math.ceil((total - done) / speed)} s
              </p>
            )}
            <p>
              {t(
                "Proses berlangsung. Jangan cabut kabel atau tutup aplikasi.",
                "Working. Keep the cable connected and app open.",
              )}
            </p>
            {live && <pre>{live.slice(-500)}</pre>}
          </section>
        </div>
      )}
    </div>
  );
}
