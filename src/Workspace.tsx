import React, { useState, useEffect } from "react";
import { invoke, isTauri } from "@tauri-apps/api/core";
import { open, confirm } from "@tauri-apps/plugin-dialog";
import { getCurrentWebview } from "@tauri-apps/api/webview";
import { type Context, profile, vendor } from "./DeviceLab";
import { Ask } from "./ForgeAI";
import { load } from "./Navigator";
import { record } from "./Tools";

type Snap = { date: string; data: Record<string, string> };
type Project = { notes: string; files: string[]; snaps: Snap[] };
const blank: Project = { notes: "", files: [], snaps: [] };
const filename = (s: string) => s.split(/[\\/]/).pop();
export function Workspace({
  info,
  serial,
  adb,
  run,
  t,
  task,
  go,
  model,
}: Context) {
  const [id, select] = useState(""),
    [data, set] = useState<Project>(blank),
    [prior, remember] = useState<Project>(),
    [checks, tick] = useState<number[]>([]),
    [dirs, choose] = useState<string[]>([]),
    [busy, wait] = useState(""),
    [pkg, app] = useState(""),
    [index, at] = useState(0);
  useEffect(() => {
    if (!serial) return;
    let live = true;
    crypto.subtle
      .digest("SHA-256", new TextEncoder().encode(serial))
      .then((hash) => {
        if (!live) return;
        const k =
          "project-" +
          Array.from(new Uint8Array(hash))
            .map((n) => n.toString(16).padStart(2, "0"))
            .join("");
        select(k);
        set(load(k, blank));
      });
    return () => {
      live = false;
    };
  }, [serial]);
  function change(p: Project) {
    if (!id) return;
    localStorage.setItem(id, JSON.stringify(p));
    remember(data);
    set(p);
  }
  const now = {
    ...profile(info),
    "Battery %": info.battery,
    "Storage %": info.storage,
  };
  const snap = data.snaps[index];
  async function backup() {
    const dest = await open({ directory: true });
    if (!dest) return;
    const jobs = dirs.map((x) => "/sdcard/" + x);
    if (pkg) {
      if (!/^[a-zA-Z0-9_.]+$/.test(pkg)) throw "Package ID";
      const paths = (await run(["shell", "pm", "path", pkg]))
        .split(/\r?\n/)
        .filter((x) => /^package:\/[a-zA-Z0-9_+\/=.~-]+\.apk$/.test(x))
        .map((s) => s.slice(8));
      if (!paths.length) throw "APK unavailable";
      jobs.push(...paths);
    }
    if (
      !(await confirm(
        model + " → " + dest + "\n" + jobs.map(filename).join("\n"),
      ))
    )
      return;
    const prefix = dest + "\\Forge-" + Date.now() + "-";
    try {
      for (const [i, src] of jobs.entries()) {
        wait(i + 1 + "/" + jobs.length + " · " + filename(src));
        await run(["pull", src, prefix + filename(src)]);
      }
      record(model, "Backup", jobs.map(filename).join(", "));
      return t("Salinan tersimpan di ", "Saved to ") + dest;
    } finally {
      wait("");
    }
  }
  return (
    <>
      <section>
        <h3>{model || t("Pilih HP", "Select phone")}</h3>
        <p>
          {t(
            "Proyek disimpan di PC per serial koneksi. Catatan dan lokasi berkas tidak dienkripsi. Jangan simpan sandi.",
            "Projects are local per connection serial. Notes and file paths are unencrypted. Keep passwords out.",
          )}
        </p>
        <textarea
          className="nfArea"
          disabled={!id}
          maxLength={5000}
          placeholder={t(
            "Catatan ROM, build, dan langkah terakhir…",
            "ROM, build and last steps…",
          )}
          value={data.notes}
          onChange={(e) => change({ ...data, notes: e.target.value })}
        />
        <div className="row wrap">
          <button
            disabled={!id}
            onClick={() =>
              task(async () => {
                const file = await open({
                  filters: [
                    {
                      name: "ROM",
                      extensions: ["zip", "img", "tgz", "bin", "7z"],
                    },
                  ],
                });
                if (file)
                  change({
                    ...data,
                    files: [
                      file,
                      ...data.files.filter((x) => x !== file),
                    ].slice(0, 20),
                  });
              })
            }
          >
            + ROM
          </button>
          <button
            disabled={!prior}
            onClick={() => {
              if (prior) {
                change(prior);
                remember(undefined);
                at(0);
              }
            }}
          >
            {t("Urungkan", "Undo")}
          </button>
          <button
            disabled={!id}
            onClick={() =>
              task(async () => {
                if (
                  await confirm(
                    t(
                      "Hapus catatan, daftar ROM dan snapshot lokal proyek ini?",
                      "Clear project notes, ROM list and snapshots?",
                    ),
                  )
                ) {
                  change(blank);
                  at(0);
                }
              })
            }
          >
            {t("Bersihkan proyek", "Clear project")}
          </button>
        </div>
        {data.files.map((f) => (
          <p key={f}>
            {f}{" "}
            <button
              onClick={() =>
                change({ ...data, files: data.files.filter((x) => x !== f) })
              }
            >
              ×
            </button>
          </p>
        ))}
      </section>
      <section>
        <h3>{t("Bandingkan kondisi", "Compare snapshots")}</h3>
        <p>
          {t(
            "Snapshot hanya berisi profil dan versi perangkat.",
            "Snapshots contain device information only.",
          )}
        </p>
        <div className="row wrap">
          <button
            disabled={!id || !adb || !now.Codename}
            onClick={() => {
              change({
                ...data,
                snaps: [
                  { date: new Date().toLocaleString(), data: now },
                  ...data.snaps,
                ].slice(0, 12),
              });
              at(0);
            }}
          >
            {t("Simpan snapshot", "Save snapshot")}
          </button>
          {data.snaps.length > 0 && (
            <select value={index} onChange={(e) => at(+e.target.value)}>
              {data.snaps.map((s, i) => (
                <option value={i} key={i}>
                  {s.date}
                </option>
              ))}
            </select>
          )}
        </div>
        {snap && (
          <div className="nfTable">
            {Object.entries(now).map(([k, v]) => (
              <div key={k} className={snap.data[k] !== v ? "changed" : ""}>
                <strong>{k}</strong>
                <span>{snap.data[k] || "—"}</span>
                <span>→ {v || "—"}</span>
              </div>
            ))}
          </div>
        )}
      </section>
      <section>
        <h3>{t("Cadangkan ke PC", "Back up to PC")}</h3>
        <p>
          {t(
            "Salin folder bersama dan APK yang dapat dibaca, termasuk split. Data pribadi aplikasi tidak ikut. Pastikan ruang cukup. Tetap di halaman ini selama transfer.",
            "Copy shared folders and readable APKs including splits. Private app data is excluded. Check free space and keep this page open.",
          )}
        </p>
        <div className="row wrap">
          {["DCIM", "Pictures", "Movies", "Download", "Documents", "Music"].map(
            (d) => (
              <label key={d}>
                <input
                  type="checkbox"
                  checked={dirs.includes(d)}
                  onChange={() =>
                    choose(
                      dirs.includes(d)
                        ? dirs.filter((v) => v !== d)
                        : [...dirs, d],
                    )
                  }
                />
                {d}
              </label>
            ),
          )}
        </div>
        <div className="row wrap nfTitle">
          <input
            className="fill"
            placeholder="APK · com.example.app"
            value={pkg}
            onChange={(e) => app(e.target.value.trim())}
          />
          <button
            className="white"
            disabled={!adb || !!busy || (!dirs.length && !pkg)}
            onClick={() => task(backup)}
          >
            {busy || t("Pilih tujuan", "Select destination")}
          </button>
        </div>
      </section>
      <section>
        <h3>{t("Sebelum memulai flash", "Before flashing")}</h3>
        {[
          t("Salinan bisa dibuka", "Verified backup"),
          t(
            "Model, wilayah dan build cocok",
            "Matching model, region and build",
          ),
          t("Hash sesuai sumber resmi", "Hash matches publisher"),
          t("Daya cukup dan USB stabil", "Power and USB stable"),
        ].map((s, i) => (
          <div key={i}>
            <label>
              <input
                type="checkbox"
                checked={checks.includes(i)}
                onChange={() =>
                  tick(
                    checks.includes(i)
                      ? checks.filter((x) => x !== i)
                      : [...checks, i],
                  )
                }
              />
              {s}
            </label>
          </div>
        ))}
        <button disabled={checks.length !== 4} onClick={() => go(8)}>
          Flash Center →
        </button>
      </section>
    </>
  );
}
type Entry = {
  path: string;
  kind: string;
  sha: string;
  size: number;
  hex: string;
  text: string;
  entries: string[];
};
export function Lab({ task, t, go }: Context) {
  const [rows, set] = useState<Entry[]>([]),
    [busy, wait] = useState(""),
    [hash, edit] = useState(""),
    [report, display] = useState("");
  const lock = React.useRef(false);
  async function inspect(paths: string[]) {
    if (lock.current) return;
    lock.current = true;
    display("");
    try {
      for (const path of paths.slice(0, 12)) {
        wait(filename(path) || "…");
        const item = await invoke<Entry>("inspect_local", {
          path,
          action: "inspect",
        });
        set((list) =>
          [item, ...list.filter((x) => x.path !== path)].slice(0, 12),
        );
      }
    } finally {
      wait("");
      lock.current = false;
    }
  }
  useEffect(() => {
    if (!isTauri()) return;
    let live = true;
    const event = getCurrentWebview().onDragDropEvent((e) => {
      if (live && e.payload.type === "drop") {
        const paths = e.payload.paths;
        task(() => inspect(paths));
      }
    });
    return () => {
      live = false;
      event.then((off) => off?.()).catch(() => {});
    };
  }, []);
  const first = rows[0],
    second = rows[1];
  return (
    <>
      <section className="dropzone">
        <h3>{t("Tarik berkas ke sini", "Drop files here")}</h3>
        <p>
          {t(
            "Hingga 12 file. SHA-256 dibaca dari seluruh berkas. Pratinjau teks 32 KiB, hex 512 byte dan 200 nama di ZIP. Header saja tidak menjamin kecocokan ROM.",
            "Up to 12 files. Full SHA-256, 32 KiB text, 512 bytes of hex and 200 ZIP names. Headers cannot guarantee compatibility.",
          )}
        </p>
        <div className="row wrap">
          <button
            className="white"
            disabled={!!busy}
            onClick={() =>
              task(async () => {
                const paths = await open({ multiple: true });
                if (paths) await inspect(paths);
              })
            }
          >
            {busy || t("Pilih berkas", "Choose files")}
          </button>
          <button
            onClick={() => {
              set([]);
              display("");
              edit("");
            }}
            disabled={!!busy}
          >
            {t("Bersihkan", "Clear")}
          </button>
          <button onClick={() => go(8)}>OTA · Flash Center</button>
        </div>
      </section>
      {first && (
        <section>
          <input
            className="wide"
            placeholder="SHA-256"
            value={hash}
            onChange={(e) => edit(e.target.value.trim().toLowerCase())}
          />
          {hash && (
            <p>
              {filename(first.path)} ·{" "}
              {hash === first.sha
                ? t("Hash cocok", "Hash matches")
                : t("Tidak cocok", "Mismatch")}
            </p>
          )}
          {second && (
            <p>
              {filename(first.path)} ↔ {filename(second.path)} ·{" "}
              {first.sha === second.sha
                ? t("Identik", "Identical")
                : t("Isi berbeda", "Different content")}{" "}
              · Δ {Math.abs(first.size - second.size)} B
            </p>
          )}
        </section>
      )}
      {rows.map((item) => (
        <section key={item.path}>
          <small>
            {item.kind} · {item.size.toLocaleString()} B{" "}
            {rows.some((x) => x.sha === item.sha && x.path !== item.path)
              ? t("· Duplikat", "· Duplicate")
              : ""}
          </small>
          <h3>{filename(item.path)}</h3>
          <p>{item.sha}</p>
          <div className="row wrap">
            <button onClick={() => navigator.clipboard.writeText(item.sha)}>
              SHA-256
            </button>
            {/\.(apk|zip|tgz|gz|7z|xz|tar)$/i.test(item.path) && (
              <button
                onClick={() =>
                  task(() =>
                    invoke<string>("inspect_local", {
                      path: item.path,
                      action: "archive",
                    }),
                  )
                }
              >
                {t("Ekstrak di 7-Zip", "Extract in 7-Zip")} ↗
              </button>
            )}
            {/\.apk$/i.test(item.path) && (
              <>
                <button
                  onClick={() =>
                    task(async () => {
                      display("");
                      display(
                        item.path +
                          "\n" +
                          (await invoke<string>("inspect_local", {
                            path: item.path,
                            action: "apk",
                          })),
                      );
                    })
                  }
                >
                  aapt + apksigner
                </button>
                <button onClick={() => task(() => vendor("sdk"))}>SDK ↗</button>
              </>
            )}
          </div>
          {report.startsWith(item.path + "\n") && <pre>{report}</pre>}
          {item.text && (
            <details>
              <summary>{t("Teks", "Text")}</summary>
              <pre>{item.text}</pre>
              <Ask s={item.text} />
            </details>
          )}
          {item.entries.length > 0 && (
            <details>
              <summary>ZIP</summary>
              <pre>{item.entries.join("\n")}</pre>
            </details>
          )}
          <details>
            <summary>Hex</summary>
            <pre>{item.hex}</pre>
          </details>
        </section>
      ))}
    </>
  );
}
export function Transfer({
  dir,
  valid,
  refresh,
  children,
  ctx: { adb, serial, t, task, run },
}: {
  dir: string;
  valid: boolean;
  refresh: () => Promise<void>;
  children: React.ReactNode;
  ctx: Context;
}) {
  const [paths, set] = useState<string[]>([]),
    [busy, wait] = useState(false);
  useEffect(() => {
    if (!isTauri()) return;
    let live = true;
    const event = getCurrentWebview().onDragDropEvent((e) => {
      if (live && e.payload.type === "drop") set(e.payload.paths.slice(0, 20));
    });
    return () => {
      live = false;
      event.then((off) => off?.()).catch(() => {});
    };
  }, []);
  async function send() {
    const target = dir.replace(/\/$/, "") + "/";
    if (
      !valid ||
      !adb ||
      !(await confirm(
        t(
          "Kirim ke HP? Berkas dengan nama sama bisa tertimpa.",
          "Send to phone? Matching filenames may be overwritten.",
        ) +
          "\n" +
          serial +
          " → " +
          target +
          "\n" +
          paths.map(filename).join("\n"),
      ))
    )
      return;
    wait(true);
    try {
      for (const f of paths) await run(["push", f, target]);
      set([]);
      await refresh();
    } finally {
      wait(false);
    }
  }
  return (
    <div className="nfTransfer">
      <section className="dropzone">
        <h3>Windows</h3>
        <p>
          {t(
            "Tarik ke sini atau pilih hingga 20 berkas.",
            "Drop here or select up to 20 files.",
          )}
        </p>
        <button
          disabled={busy}
          onClick={() =>
            task(async () => {
              const p = await open({ multiple: true });
              if (p) set(p.slice(0, 20));
            })
          }
        >
          {t("Pilih berkas", "Select files")}
        </button>
        {paths.map((p) => (
          <p key={p}>{filename(p)}</p>
        ))}
        {!!paths.length && (
          <div className="row">
            <button
              className="white"
              disabled={!valid || !adb || busy}
              onClick={() => task(send)}
            >
              {busy ? "…" : t("Kirim", "Send")} →
            </button>
            <button disabled={busy} onClick={() => set([])}>
              ×
            </button>
          </div>
        )}
      </section>
      <section>
        <h3>Android</h3>
        <p>{dir}</p>
        {children}
      </section>
    </div>
  );
}
