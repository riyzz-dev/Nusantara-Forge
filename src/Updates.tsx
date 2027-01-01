import { version } from "../package.json";
import React, { useEffect, useState, useRef } from "react";
import { invoke, isTauri } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { confirm, open } from "@tauri-apps/plugin-dialog";
import { Folder, RefreshCw, Download, ShieldCheck } from "lucide-react";
type Config = {
  repo: string;
  folder: string;
  key: string;
  auto: boolean;
  local: boolean;
};
type Manifest = {
  version: string;
  size: number;
  sha256: string;
  signature: string;
};
const official = "riyzz-dev/Nusantara-Forge";
const empty: Config = {
  repo: official,
  folder: "",
  key: "",
  auto: true,
  local: false,
};
function load(): Config {
  try {
    return { ...empty, ...JSON.parse(localStorage.forgeSource || "{}") };
  } catch {
    return empty;
  }
}
const mb = (n: number) => (n / 1048576).toFixed(2);
type Translate = (a: string, b: string) => string;
type Announcement = { version: string; direct: boolean };
function UpdatePrompt({
  t,
  target,
  manual,
  later,
  start,
}: {
  t: Translate;
  target: string;
  manual: boolean;
  later: () => void;
  start: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-labelledby="release-title"
      className="update-prompt"
      onCancel={later}
    >
      <div className="row">
        <Download size={18} /> Nusantara Forge
      </div>
      <h2 id="release-title">{t("Pembaruan tersedia", "Update available")}</h2>
      <div className="row">
        <small>v{version} Alpha</small> → <strong>v{target}</strong>
      </div>
      <p>
        {manual
          ? t(
              "Buka GitHub Releases untuk mengunduh Setup atau ZIP portable. Simpan pekerjaan lalu tutup Forge sebelum memasang.",
              "Open GitHub Releases for Setup or the portable ZIP. Save your work and close Forge before installing.",
            )
          : t(
              "Simpan pekerjaan dan tutup sesi Android Desktop. Forge akan meminta konfirmasi sebelum memasang dan mulai ulang.",
              "Save your work and close Android Desktop. Forge will ask before installing and restarting.",
            )}
      </p>
      <div className="row">
        <button onClick={later}>{t("Nanti", "Later")}</button>
        <button className="white" onClick={start}>
          {t("Update sekarang", "Update now")}
        </button>
      </div>
    </dialog>
  );
}
export function useUpdates(t: Translate, openUpdates: () => void) {
  const [cfg, set] = useState(load),
    [status, msg] = useState(""),
    [release, available] = useState<Manifest | null>(null),
    [busy, work] = useState(""),
    [progress, report] = useState([0, 0, 0]),
    [result, notice] = useState("");
  const [announcement, announce] = useState<Announcement | null>(null);
  const [prompt, showPrompt] = useState(false);
  const announced = announcement?.version;
  const openReleases = () =>
    invoke("open_releases").catch((e) => msg(String(e)));
  const publicOnly = !cfg.local && cfg.repo === official && !cfg.key;
  const edit = (v: Partial<Config>) => {
    announce(null);
    set({ ...cfg, ...v });
    available(null);
    msg("");
  };
  const valid =
    publicOnly ||
    (/^[0-9a-f]{64}$/i.test(cfg.key) && !!(cfg.local ? cfg.folder : cfg.repo));
  async function installOfficial() {
    if (busy || !publicOnly || !announcement?.direct || !announced) return;
    work("check");
    msg("");
    report([0, 0, 0]);
    try {
      const expected = await invoke<
        Pick<Manifest, "sha256" | "size" | "version">
      >("official_package", { requested: announced, expected: null });
      if (
        !(await confirm(
          t(
            "Pasang dari rilis GitHub resmi yang dikunci? Forge memeriksa SHA-256 GitHub. Paket ini tidak memakai tanda tangan pembaruan Forge. Tutup sesi lain dan simpan pekerjaan sebelum mulai ulang.",
            "Install from an immutable official GitHub release? Forge checks the GitHub SHA-256. This package has no Forge update signature. Close sessions and save your work before restart.",
          ) +
            "\nriyzz-dev/Nusantara-Forge · " +
            expected.version +
            " · " +
            mb(expected.size) +
            " MiB\nSHA-256 " +
            expected.sha256,
          { kind: "warning" },
        ))
      )
        return;
      work("install");
      await invoke("official_package", { requested: announced, expected });
    } catch (e) {
      msg(String(e));
    } finally {
      work("");
    }
  }
  async function check(install = false, startup = false) {
    if (!valid || busy) return;
    const expected = install ? release : null;
    if (
      install &&
      (!expected ||
        !(await confirm(
          t(
            "Tutup sesi Android Desktop dan simpan pekerjaan dulu. Pasang versi ",
            "Close Android Desktop and save your work. Install version ",
          ) +
            expected.version +
            t(" lalu mulai ulang Forge?", " and restart Forge?"),
        )))
    )
      return;
    work(install ? "install" : "check");
    msg("");
    report([0, 0, 0]);
    try {
      if (publicOnly) {
        if (install) return;
        const item = await invoke<Announcement | null>("official_release");
        announce(item);
        if (startup && item) showPrompt(true);
        msg(
          item
            ? t(
                "Versi baru tersedia di GitHub.",
                "A new release is available on GitHub.",
              )
            : t(
                "Tidak ada versi yang lebih baru.",
                "No newer version available.",
              ),
        );
        return;
      }
      const r = await invoke<{ newer: boolean; manifest: Manifest }>(
        "upgrade",
        {
          repo: cfg.local ? "" : cfg.repo,
          folder: cfg.local ? cfg.folder : "",
          key: cfg.key,
          expected,
        },
      );
      if (install) return;
      available(r.newer ? r.manifest : null);
      if (startup && r.newer) showPrompt(true);
      if (!r.newer)
        msg(
          t("Tidak ada versi yang lebih baru.", "No newer version available."),
        );
    } catch (e) {
      announce(null);
      available(null);
      showPrompt(false);
      msg(String(e));
    } finally {
      work("");
    }
  }
  useEffect(() => {
    if (!isTauri()) return;
    const sub = listen<number[]>("forge-progress", (e) => report(e.payload));
    invoke<string>("forge_ready")
      .then((v) => {
        if (v) notice(v);
      })
      .catch((e) => msg(String(e)));
    if (cfg.auto && valid) void check(false, true);
    return () => {
      sub.then((off) => off());
    };
  }, []);
  const [done, total, speed] = progress;
  const pct = total ? Math.floor((100 * done) / total) : 0;
  const badge = announced
    ? "v" + announced
    : release
      ? "v" + release.version
      : result === "OK"
        ? "✓"
        : result
          ? "!"
          : "";
  const content = (
    <div className="updates">
      <section>
        <div className="row">
          <ShieldCheck />
          <strong>Nusantara Forge　{version} Alpha</strong>
          <div className="fill" />
          <small>Windows x64</small>
        </div>
        {result && (
          <p>
            {result === "OK"
              ? t("Versi baru berhasil dibuka.", "New version launched.")
              : result === "ROLLBACK"
                ? t(
                    "Versi baru gagal dibuka. Versi sebelumnya dipulihkan.",
                    "Startup failed. Previous version restored.",
                  )
                : result}
          </p>
        )}
        {publicOnly ? (
          <>
            <p>
              {t(
                "Pembaruan langsung tersedia untuk rilis Stable resmi yang dikunci di GitHub. Untuk Alpha, Beta atau rilis yang belum dikunci, unduh lewat GitHub Releases.",
                "In-app upgrades require immutable official Stable releases. Browse Alpha and Beta on GitHub Releases.",
              )}
            </p>
            {announcement?.direct && (
              <button
                className="white"
                disabled={!!busy}
                onClick={installOfficial}
              >
                <Download />
                {t("Periksa & pasang", "Review & install")} v{announced}
              </button>
            )}
            <button onClick={openReleases}>
              <Download />
              GitHub Releases {announced && "· v" + announced}
            </button>
          </>
        ) : release ? (
          <>
            <h2>
              v{release.version} · {mb(release.size)} MB
            </h2>
            <p>SHA-256　{release.sha256}</p>
            <button
              className="white"
              disabled={!!busy}
              onClick={() => check(true)}
            >
              <Download />
              {t("Pasang & mulai ulang", "Install & restart")}
            </button>
          </>
        ) : (
          <p>
            {valid
              ? t(
                  "Cek versi terbaru dari sumber pilihanmu.",
                  "Check the configured source.",
                )
              : t(
                  "Sumber belum diatur. Pilih folder rilis lokal atau GitHub Releases.",
                  "No source configured. Choose a local release folder or GitHub Releases.",
                )}
          </p>
        )}
        {status && <p role="status">{status}</p>}
      </section>
      <section>
        <h3>{t("Sumber pembaruan", "Update source")}</h3>
        <fieldset disabled={!!busy}>
          <div className="row">
            <select
              value={cfg.local ? "local" : "github"}
              onChange={(e) => edit({ local: e.target.value === "local" })}
            >
              <option value="local">{t("Folder lokal", "Local folder")}</option>
              <option value="github">GitHub Releases</option>
            </select>
            {cfg.local ? (
              <button
                onClick={async () => {
                  const folder = await open({ directory: true });
                  if (folder) edit({ folder });
                }}
              >
                <Folder />
                {t("Pilih folder", "Choose folder")}
              </button>
            ) : (
              <input
                className="fill"
                value={cfg.repo}
                onChange={(e) =>
                  edit({
                    repo: e.target.value
                      .trim()
                      .replace(/^https:\/\/github.com\//, "")
                      .replace(/\/$/, ""),
                  })
                }
                placeholder="owner/repository"
              />
            )}
          </div>
          {cfg.local && (
            <p>
              {cfg.folder ||
                t(
                  "Folder berisi forge.json dan forge-update.exe.",
                  "Folder containing forge.json and forge-update.exe.",
                )}
            </p>
          )}
          <p>
            {t(
              "Gunakan kunci publik dari pengembang yang kamu percaya. Jangan masukkan kunci privat.",
              "Use the public key of a trusted publisher. Never enter a private key.",
            )}
          </p>
          <input
            className="publicKey"
            maxLength={128}
            value={cfg.key}
            onChange={(e) => edit({ key: e.target.value.trim() })}
            placeholder="Ed25519 · 64 hex"
          />
          <label className="row">
            <input
              type="checkbox"
              checked={cfg.auto}
              onChange={(e) => edit({ auto: e.target.checked })}
            />
            {t(
              "Cek otomatis saat Forge dibuka",
              "Check automatically on startup",
            )}
          </label>
          <div className="row wrap">
            <button
              disabled={!valid}
              className="white"
              onClick={() => {
                localStorage.forgeSource = JSON.stringify(cfg);
                check();
              }}
            >
              <RefreshCw />
              {busy === "check"
                ? t("Memeriksa…", "Checking…")
                : t("Simpan & cek", "Save & check")}
            </button>
            <button
              onClick={() => {
                localStorage.removeItem("forgeSource");
                announce(null);
                set(empty);
                available(null);
                msg("");
              }}
            >
              Reset
            </button>
          </div>
        </fieldset>
      </section>
    </div>
  );
  const overlay =
    busy === "install" ? (
      <div className="blocking">
        <section>
          <h3>{t("Menyiapkan pembaruan", "Preparing update")}</h3>
          <p>
            {pct}% · {mb(done)} / {mb(total)} MB · {mb(speed)} MB/s
          </p>
          <progress value={pct} max={100} />
          <p>
            {t(
              "Tunggu sampai Forge terbuka kembali. Jangan cabut flashdisk.",
              "Wait for Forge to reopen. Keep the drive connected.",
            )}
          </p>
        </section>
      </div>
    ) : prompt && (announced || release) ? (
      <UpdatePrompt
        t={t}
        target={announced || release!.version}
        manual={publicOnly && !announcement?.direct}
        later={() => showPrompt(false)}
        start={() => {
          showPrompt(false);
          openUpdates();
          if (!publicOnly) void check(true);
          else if (announcement?.direct) void installOfficial();
          else void openReleases();
        }}
      />
    ) : null;
  return { badge, content, overlay };
}
