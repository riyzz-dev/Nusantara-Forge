import React, { useState, useRef, useEffect } from "react";
import { invoke } from "@tauri-apps/api/core";
import { open, confirm } from "@tauri-apps/plugin-dialog";
import { listen } from "@tauri-apps/api/event";
import {
  BrainCircuit,
  ShieldCheck,
  ArrowUpRight,
  PanelRight,
  AppWindow,
  Maximize2,
  Settings2,
  Paperclip,
  X,
  Send,
  Usb,
  Download,
  Pause,
  Trash2,
  BookOpen,
  ChevronRight,
  FolderOpen,
  RotateCw,
} from "lucide-react";
import { diagnose, scrub, Finding } from "./diagnosis";
import type { T } from "./Tools";
import "./ai.css";
type Assets = {
  engine: boolean;
  model: boolean;
  dir: string;
  ram: number;
  free: number;
  partial: number;
  cpu: number;
};
const defaults = {
  folder: "",
  custom: "",
  cpu: 0,
  ram: 0,
  tokens: 224,
  lang: "auto",
};
type Settings = typeof defaults;
type Row = { question: string; answer: string; by: string; finding?: Finding };
type Props = {
  t: T;
  page: number;
  go: (p: number) => void;
  titles: string[];
  serial: string;
  mode: string;
  state: string;
  info: Record<string, string>;
  stage: (s: string) => void;
};
const mb = (x: number) => (x / 1048576).toFixed(1) + " MiB";
export function Ask({ s }: { s: string }) {
  return (
    <button
      className="ask"
      disabled={!s}
      onClick={() =>
        window.dispatchEvent(new CustomEvent("forge-help", { detail: s }))
      }
    >
      <BrainCircuit />
      Forge AI
    </button>
  );
}
const init = (): Settings => {
  try {
    const data = JSON.parse(localStorage.forgeAiPrefs || "{}");
    return {
      ...defaults,
      ...Object.fromEntries(
        Object.keys(defaults).map((k) => [
          k,
          data[k] ?? defaults[k as keyof Settings],
        ]),
      ),
    };
  } catch {
    return defaults;
  }
};
export function useAI({
  page,
  go,
  t,
  titles,
  serial,
  state,
  mode,
  info,
  stage,
}: Props) {
  const [dock, position] = useState(""),
    [tab, view] = useState(0),
    [cfg, configure] = useState(init),
    [assets, setAssets] = useState<Assets>(),
    [status, notify] = useState(""),
    [transfer, busy] = useState(""),
    [prog, progress] = useState<[string, number, number]>(["", 0, 0]);
  const [prompt, type] = useState(""),
    [rows, show] = useState<Row[]>([]),
    [pending, wait] = useState(false),
    [force, engine] = useState("auto"),
    [pic, image] = useState(""),
    [note, notice] = useState(""),
    [attach, file] = useState(""),
    [kenari, setKenari] = useState(true),
    [saved, hasKey] = useState(false),
    [saving, locking] = useState(true),
    [credentialError, keyError] = useState(""),
    [key, secret] = useState(""),
    [customUrl, endpoint] = useState(""),
    [customModel, name] = useState(""),
    [preview, review] = useState(""),
    [step, move] = useState(0);
  const url = kenari ? "https://kenari.id/v1/chat/completions" : customUrl;
  const model = kenari ? "kenari-free" : customModel;
  async function credential(action: "status" | "save" | "forget") {
    locking(true);
    keyError("");
    try {
      const exists = await invoke<boolean>("kenari_key", {
        action,
        key: action === "save" ? key : null,
      });
      hasKey(exists);
      if (action !== "status") {
        secret("");
        review("");
      }
    } catch (e) {
      keyError(String(e));
    } finally {
      locking(false);
    }
  }
  useEffect(() => {
    void credential("status");
  }, []);
  const [xy, place] = useState({
    x: Math.max(0, window.innerWidth - 466),
    y: 22,
  });
  const windowRef = useRef<HTMLDivElement>(null),
    log = useRef<HTMLDivElement>(null),
    drag = useRef<number[]>([]),
    gen = useRef(0);
  const full = page === 12,
    ready = assets?.model && assets.engine;
  const hide = () => {
    position("");
    if (full) go(0);
  };
  function clear() {
    gen.current++;
    show([]);
    notice("");
    type("");
    file("");
    image("");
    review("");
    wait(false);
  }
  function settings(p: Partial<Settings>) {
    const c = { ...cfg, ...p };
    configure(c);
    localStorage.forgeAiPrefs = JSON.stringify(c);
  }
  async function assetsAction(action = "status") {
    if (transfer) return;
    if (
      action === "delete" &&
      !(await confirm(
        t(
          "Hapus unduhan bawaan Forge AI dan progresnya dari folder ini? File GGUF pilihanmu tetap ada.",
          "Delete the bundled model, engine and partial downloads from this folder? External GGUF files stay intact.",
        ) +
          "\n" +
          assets?.dir,
      ))
    )
      return;
    if (action !== "status") {
      busy(action);
      progress(["", 0, 0]);
    }
    notify("");
    try {
      const x = await invoke<Assets>("ai_assets", {
        action,
        folder: cfg.folder,
        custom: cfg.custom,
      });
      setAssets(x);
      if (action !== "status")
        notify(
          action === "delete"
            ? t("Paket dihapus.", "Packages removed.")
            : x.partial
              ? t("Progres tersimpan.", "Progress saved.")
              : t("Unduhan terverifikasi.", "Download verified."),
        );
    } catch (e) {
      notify(String(e));
      if (action === "status") setAssets(undefined);
    } finally {
      if (action !== "status") busy("");
    }
  }
  useEffect(() => {
    void assetsAction();
  }, [cfg.folder, cfg.custom]);
  useEffect(() => {
    const l = listen<[string, number, number]>("ai-progress", (e) =>
      progress(e.payload),
    );
    return () => {
      l.then((f) => f()).catch(() => {});
    };
  }, []);
  useEffect(() => {
    if (full) position("");
  }, [full]);
  useEffect(() => {
    clear();
  }, [serial, state]);
  useEffect(() => {
    if (log.current) log.current.scrollTop = log.current.scrollHeight;
  }, [rows, pending, tab, dock, full]);
  useEffect(() => {
    const resize = () =>
      place((p) => ({
        x: Math.max(
          0,
          Math.min(innerWidth - (windowRef.current?.offsetWidth || 440), p.x),
        ),
        y: Math.max(0, Math.min(innerHeight - 66, p.y)),
      }));
    window.addEventListener("resize", resize);
    return () => window.removeEventListener("resize", resize);
  }, []);
  const redact = (s: string) =>
    scrub(serial ? s.replaceAll(serial, "[device]") : s);
  function add(
    question: string,
    by: string,
    answer: string,
    finding?: Finding,
  ) {
    show((old) => [...old.slice(-9), { question, by, answer, finding }]);
    type("");
    file("");
    image("");
    notice("");
    review("");
  }
  const tr = (s: string): T => {
    const en =
      cfg.lang === "en" ||
      (cfg.lang === "auto" &&
        (/\b(why|what|how|please|explain)\b/i.test(s) ||
          (t("id", "en") === "en" &&
            !/\b(apa|kenapa|gimana|gagal|izin)\b/i.test(s))));
    return (a, b) => (en ? b : a);
  };
  function inspect(raw: string) {
    const s = redact(raw.slice(-3500)),
      f = diagnose(s, tr(s));
    view(0);
    if (!full) position("right");
    if (f) add(s, t("Diagnosis lokal", "On-device checks"), f.advice, f);
    else {
      type(s);
      notice(
        t(
          "Belum ada kecocokan pasti. Pilih sumber analisis lalu kirim.",
          "No confirmed match. Choose an analysis source and send.",
        ),
      );
    }
  }
  useEffect(() => {
    const fn = (e: Event) => {
      if (!pending && !preview) inspect((e as CustomEvent<string>).detail);
    };
    window.addEventListener("forge-help", fn);
    return () => window.removeEventListener("forge-help", fn);
  });
  async function attachFile(f: File) {
    const id = gen.current;
    try {
      if (f.size > 5 * 1024 * 1024)
        throw t("Maksimal 5 MiB.", "5 MiB maximum.");
      if (/\.(png|jpe?g|webp)$/i.test(f.name)) {
        const bmp = await createImageBitmap(f);
        const c = document.createElement("canvas"),
          ratio = Math.min(1, 1280 / Math.max(bmp.width, bmp.height));
        c.width = Math.max(1, Math.floor(bmp.width * ratio));
        c.height = Math.max(1, Math.floor(bmp.height * ratio));
        c.getContext("2d")!.drawImage(bmp, 0, 0, c.width, c.height);
        bmp.close();
        if (id !== gen.current) return;
        image(c.toDataURL("image/jpeg", 0.8));
        file("");
        notice(
          t(
            "Gambar hanya untuk model online dengan dukungan visual. Sensor data pribadi dulu.",
            "Only a vision-capable online model can read this. Hide private data first.",
          ),
        );
      } else if (/\.(txt|log|xml|json)$/i.test(f.name)) {
        const raw = await f.text();
        if (id !== gen.current) return;
        file(
          redact(
            raw.length > 5000
              ? raw.slice(0, 1800) + "\n…\n" + raw.slice(-3100)
              : raw,
          ),
        );
        image("");
        notice(
          t(
            "Cuplikan teks dimuat. Periksa sebelum mengirim.",
            "Text excerpt loaded. Review before sending.",
          ),
        );
      } else throw "TXT · LOG · XML · JSON · JPG · PNG · WEBP";
    } catch (e) {
      notice(String(e));
    }
  }
  async function ask(approved = false) {
    if (pending) return;
    const question = redact(
        prompt.trim() || t("Jelaskan masalah ini", "Explain this problem"),
      ),
      all = question + "\n" + attach;
    const lang = tr(question)("Indonesian", "English");
    const finding = diagnose(all, tr(question));
    if (
      !approved &&
      !pic &&
      (force === "rules" || (force === "auto" && finding))
    ) {
      if (!finding) {
        notice(
          t(
            "Tidak ada pola yang dikenal. Tambahkan baris error atau pilih model lokal.",
            "No match. Add the error line or choose a local model.",
          ),
        );
        return;
      }
      add(
        question,
        t("Diagnosis lokal", "On-device checks"),
        finding.advice,
        finding,
      );
      return;
    }
    const online =
      approved ||
      force === "online" ||
      !!pic ||
      (force === "auto" && !ready && !!url && !!model);
    if (!online && !ready) {
      notice(
        t(
          "Belum ada model lokal. Buka Pengaturan untuk mengunduh Qwen atau pilih GGUF.",
          "Set up Qwen or choose a GGUF in Settings.",
        ),
      );
      return;
    }
    const text =
      "Reply in " +
      lang +
      " as an Android technician. Give the likely cause, a safe check and when to stop.\n" +
      question +
      (attach ? "\nDiagnostic excerpt:\n" + attach : "");
    if (online && kenari && (!saved || saving || !!key)) {
      notice(
        t(
          "Buka Pengaturan dan simpan API key Kenari dulu. Belum ada data terkirim.",
          "Save your Kenari API key in Settings first. No data sent.",
        ),
      );
      return;
    }
    if (online && !approved) {
      if (!/^https:\/\/.+\/chat\/completions$/.test(url) || !model.trim()) {
        notice(
          t(
            "Isi endpoint HTTPS dan nama model milikmu di Pengaturan. Tidak ada data terkirim.",
            "Configure your HTTPS endpoint and model in Settings first. No data sent.",
          ),
        );
        return;
      }
      review(text);
      return;
    }
    const id = gen.current;
    wait(true);
    notice("");
    try {
      const result = await invoke<string>("ai_ask", {
        cfg: {
          ...cfg,
          online,
          kenari: online && kenari,
          url: online && !kenari ? url : "",
          model: online && !kenari ? model : "",
          key: online && !kenari ? key : "",
        },
        prompt: online ? preview : text.slice(0, 1450),
        image: online ? pic : "",
      });
      if (id === gen.current)
        add(
          question,
          online ? model : cfg.custom ? "GGUF" : "Qwen 2.5 · 0.5B",
          result,
        );
    } catch (e) {
      if (id === gen.current) {
        review("");
        const error = String(e);
        const limit = /^KENARI_LIMIT (\d+)$/.exec(error);
        const message =
          error === "KENARI_AUTH"
            ? t(
                "Kenari menolak akses. Cek API key di Pengaturan.",
                "Kenari denied access. Check your API key in Settings.",
              )
            : limit
              ? t("Batas Kenari tercapai.", "Kenari rate limit reached.") +
                (Number(limit[1])
                  ? t(" Coba lagi dalam ", " Retry in ") +
                    limit[1] +
                    t(" detik.", " seconds.")
                  : "")
              : error;
        notice(
          message + " · " + t("Coba diagnosis lokal.", "Try local checks."),
        );
      }
    } finally {
      if (id === gen.current) wait(false);
    }
  }
  async function diagnostic() {
    const id = gen.current;
    if (!serial || !["device", "fastboot"].includes(state)) return;
    const args =
      mode === "fastboot"
        ? ["getvar", "product"]
        : [
            "shell",
            "getprop ro.product.device; getprop ro.build.version.release; getprop ro.boot.slot_suffix; uname -r",
          ];
    if (
      !(await confirm(
        t(
          "Baca informasi HP terpilih secara lokal?",
          "Read selected device information locally?",
        ) +
          "\n" +
          serial +
          "\n" +
          mode +
          " " +
          args.join(" "),
      )) ||
      id !== gen.current
    )
      return;
    try {
      const result = await invoke<string>("execute", {
        name: mode,
        serial,
        args,
      });
      if (id === gen.current) {
        const text = redact(
          [
            info["ro.product.manufacturer"],
            info["ro.product.model"],
            info["ro.build.display.id"],
            result,
          ]
            .filter(Boolean)
            .join("\n"),
        );
        file(text);
        image("");
        notice(t("Hasil lokal dilampirkan.", "Local results attached."));
      }
    } catch (e) {
      if (id === gen.current) inspect(String(e));
    }
  }
  const downloads = (
    <section className="ai-assets">
      <div className="row wrap">
        <BrainCircuit />
        <strong>Forge AI　/　Qwen 2.5 · 0.5B</strong>
        <div className="fill" />
        <small>
          {ready ? t("Tersedia", "Available") : t("Opsional", "Optional")}
        </small>
      </div>
      <p>
        Q4_K_M · 491 MB　+　llama.cpp · 28 MB　/　
        {t("Saran RAM 4 GB atau lebih", "4 GB RAM or more suggested")}
      </p>
      <small>{assets?.dir || cfg.folder || "ForgeData / ForgeAI"}</small>
      {cfg.custom && <p>GGUF · {cfg.custom}</p>}
      {!!assets?.partial && !transfer && (
        <p>
          {t("Tersimpan", "Saved")} · {mb(assets.partial)}
        </p>
      )}
      {transfer ? (
        <>
          <p>
            {prog[0] || transfer} · {mb(prog[1])} / {mb(prog[2])}
          </p>
          <progress value={prog[2] ? prog[1] : undefined} max={prog[2] || 1} />
          <button onClick={() => invoke("ai_pause")}>
            <Pause />
            {t("Jeda", "Pause")}
          </button>
        </>
      ) : (
        <div className="row wrap">
          <button
            className="white"
            disabled={!!ready || pending}
            onClick={() => assetsAction(cfg.custom ? "engine" : "download")}
          >
            <Download />
            {assets?.partial
              ? t("Lanjutkan", "Resume")
              : cfg.custom
                ? "llama.cpp"
                : t("Unduh AI", "Download AI")}
          </button>
          <button
            disabled={pending}
            onClick={async () => {
              const d = await open({ directory: true });
              if (d) settings({ folder: d });
            }}
          >
            <FolderOpen />
            {t("Lokasi", "Location")}
          </button>
          <button
            disabled={pending}
            onClick={async () => {
              const f = await open({
                filters: [{ name: "GGUF", extensions: ["gguf"] }],
              });
              if (
                f &&
                (await confirm(
                  t(
                    "Gunakan hanya GGUF tepercaya. Dukungan mengikuti llama.cpp.",
                    "Only use trusted GGUF files compatible with llama.cpp.",
                  ) +
                    "\n" +
                    f,
                ))
              )
                settings({ custom: f });
            }}
          >
            GGUF
          </button>
          {(cfg.custom || cfg.folder) && (
            <button onClick={() => settings({ folder: "", custom: "" })}>
              {t("Bawaan", "Default")}
            </button>
          )}
          <button title="Refresh AI" onClick={() => assetsAction()}>
            <RotateCw />
          </button>
          <button
            title={t("Hapus paket AI", "Remove AI packages")}
            disabled={pending}
            onClick={() => assetsAction("delete")}
          >
            <Trash2 />
          </button>
        </div>
      )}
      {status && <p role="status">{status}</p>}
    </section>
  );
  const guide = [
    [
      6,
      t("Cek alat", "Check tools"),
      t(
        "Di Unduhan, pastikan ADB dan Fastboot terdeteksi. Pilih folder yang sudah ada dahulu.",
        "In Downloads, reuse your existing ADB and Fastboot folder.",
      ),
    ],
    [
      10,
      t("Periksa USB", "Check USB"),
      t(
        "Hubungkan HP milikmu. Pilih antarmuka USB. Jika driver aktif, lanjut tanpa memasang ulang.",
        "Connect your phone. Select the USB interface. Skip installation for an active driver.",
      ),
    ],
    [
      0,
      t("Pilih HP", "Select phone"),
      t(
        "Aktifkan USB debugging, izinkan PC tepercaya dan pilih serial HP. Cek model dan kode perangkat.",
        "Enable USB debugging, approve your trusted PC, select the serial and check the device code.",
      ),
    ],
    [
      1,
      "Android Desktop",
      t(
        "Mulai dari Mirror 720p. Gunakan Muat aplikasi untuk membuka satu jendela terpisah.",
        "Start with 720p Mirror. Load apps to open one separate window.",
      ),
    ],
    [
      8,
      "Flash Center",
      t(
        "Gunakan Periksa berkas untuk membaca metadata tanpa menulis. Kecocokan slot dan kode saja tidak menjamin ROM aman.",
        "Use File inspector for read-only metadata. Slot and device code alone do not guarantee compatibility.",
      ),
    ],
  ] as const;
  function jump(n: number) {
    go(n);
    if (innerWidth < 1050) position("");
    else position("right");
  }
  const prefs = (
    <div className="ai-prefs">
      <section className="online-prefs">
        <label>
          <strong>AI online</strong>
          <select
            aria-label="Provider"
            value={kenari ? "kenari" : "custom"}
            disabled={saving || pending}
            onChange={(e) => {
              setKenari(e.target.value === "kenari");
              secret("");
              review("");
              keyError("");
            }}
          >
            <option value="kenari">Kenari</option>
            <option value="custom">{t("Server lain", "Custom server")}</option>
          </select>
        </label>
        {kenari ? (
          <>
            <small>kenari.id · kenari-free</small>
            <p>
              {t(
                "Simpan sekali di Windows Credential Manager. Key hanya dipakai untuk Kenari di akun Windows dan PC ini, termasuk saat memakai versi portable.",
                "Save once in Windows Credential Manager. The key is used only for Kenari on this Windows account and PC, including portable installs.",
              )}
            </p>
            {saved && (
              <div className="row key-saved" role="status">
                <ShieldCheck size={17} />
                {t("Key tersimpan di Windows", "Key saved in Windows")}
              </div>
            )}
          </>
        ) : (
          <>
            <p>
              {t(
                "Koneksi ini hanya berlaku selama sesi ini.",
                "This connection lasts for this session only.",
              )}
            </p>
            <input
              type="url"
              autoComplete="off"
              placeholder="https://…/v1/chat/completions"
              value={url}
              onChange={(e) => {
                endpoint(e.target.value.trim());
                review("");
              }}
            />
            <input
              placeholder="Model ID"
              value={model}
              onChange={(e) => {
                name(e.target.value.trim());
                review("");
              }}
            />
          </>
        )}
        <input
          type="password"
          autoComplete="new-password"
          spellCheck={false}
          disabled={pending || (kenari && saving)}
          maxLength={1024}
          placeholder={
            kenari && saved ? t("API key baru", "New API key") : "API key"
          }
          value={key}
          onChange={(e) => {
            secret(e.target.value.trim());
            keyError("");
            review("");
          }}
        />
        {credentialError && <p role="alert">{credentialError}</p>}
        <div className="row wrap">
          {kenari && (
            <button
              className="white"
              disabled={pending || saving || !key}
              onClick={() => credential("save")}
            >
              {saved
                ? t("Ganti key", "Replace key")
                : t("Simpan key", "Save key")}
            </button>
          )}
          {kenari && saved && (
            <button
              disabled={pending || saving}
              onClick={() => credential("forget")}
            >
              {t("Hapus dari Windows", "Remove from Windows")}
            </button>
          )}
          {!kenari && (
            <button
              disabled={pending}
              onClick={() => {
                secret("");
                endpoint("");
                name("");
                review("");
              }}
            >
              {t("Lupakan koneksi", "Forget connection")}
            </button>
          )}
        </div>
      </section>
      {downloads}
      <section>
        <h3>{t("Kinerja lokal", "Local performance")}</h3>
        <p>
          {assets?.cpu || "—"} CPU · {assets?.free || "—"} /{" "}
          {assets?.ram || "—"} MiB {t("RAM bebas / total", "free / total RAM")}
        </p>
        {(
          [
            ["cpu", "CPU", [0, 1, 2, 4, 6, 8]],
            [
              "ram",
              t("Batas memori proses (MiB)", "Process memory limit (MiB)"),
              [0, 768, 1024, 1536, 2048, 4096],
            ],
            [
              "tokens",
              t("Panjang jawaban (token)", "Response tokens"),
              [128, 224, 384, 512],
            ],
          ] as const
        ).map(([k, label, choices]) => (
          <label key={k}>
            {label}
            <select
              value={cfg[k]}
              onChange={(e) => settings({ [k]: Number(e.target.value) })}
            >
              {choices.map((i) => (
                <option value={i} key={i}>
                  {i || "Auto"}
                </option>
              ))}
            </select>
          </label>
        ))}
        <label>
          {t("Bahasa jawaban", "Reply language")}
          <select
            value={cfg.lang}
            onChange={(e) => settings({ lang: e.target.value })}
          >
            <option value="auto">Auto</option>
            <option value="id">Indonesia</option>
            <option value="en">English</option>
          </select>
        </label>
      </section>
    </div>
  );
  const chat = (
    <>
      <div className="ai-thread" ref={log}>
        {!rows.length && (
          <div className="welcomeAI">
            <BrainCircuit />
            <h2>{t("Apa yang bermasalah?", "What went wrong?")}</h2>
            <p>
              {t(
                "Tempel error atau pilih topik. Diagnosis dasar berjalan offline. Chat tidak disimpan ke disk.",
                "Paste an error or select a topic. Basic checks work offline. No chat history on disk.",
              )}
            </p>
            <div className="ai-topics">
              {[
                "ADB unauthorized",
                "USB · Code 28",
                "Bootloop",
                "Android Desktop · scrcpy",
              ].map((v) => (
                <button key={v} onClick={() => inspect(v)}>
                  {v}
                  <ChevronRight />
                </button>
              ))}
            </div>
          </div>
        )}
        {rows.map((row, i) => (
          <div className="exchange" key={i}>
            <div className="question">{row.question}</div>
            <small>FORGE AI　/　{row.by}</small>
            {row.finding && <h3>{row.finding.title}</h3>}
            <div className="response">{row.answer}</div>
            {!row.finding && (
              <small>
                {t(
                  "Verifikasi saran model. Jangan jalankan perintah berisiko.",
                  "Verify the model output. Avoid risky commands.",
                )}
              </small>
            )}
            {row.finding?.cmd && (
              <div className="recommend">
                <code>{row.finding.cmd}</code>
                <p>{row.finding.meaning}</p>
                <button
                  disabled={
                    !serial ||
                    !["device", "fastboot"].includes(state) ||
                    row.finding.cmd.startsWith("getvar") !==
                      (mode === "fastboot")
                  }
                  onClick={() => {
                    stage(row.finding!.cmd!);
                    jump(4);
                  }}
                >
                  {t(
                    "Isi terminal tanpa menjalankan",
                    "Stage in terminal only",
                  )}
                </button>
              </div>
            )}
            {row.finding && (
              <button onClick={() => jump(row.finding!.page)}>
                {titles[row.finding.page]}
                <ArrowUpRight />
              </button>
            )}
          </div>
        ))}
        {pending && <p role="status">{t("Menganalisis…", "Analyzing…")}</p>}
      </div>
      {preview ? (
        <div className="ai-review">
          <strong>{t("Tinjau sebelum kirim", "Review before sending")}</strong>
          <p>
            {url} · {model}
          </p>
          <p>
            {t(
              "Cek data pribadi yang belum tersamarkan. Server tujuan dapat menyimpan kiriman.",
              "Check for any private data still visible. The server may retain your submission.",
            )}
          </p>
          <textarea
            value={preview}
            onChange={(e) => review(e.target.value || " ")}
          />
          {pic && <img src={pic} alt="Preview" />}
          <div className="row">
            <button onClick={() => review("")} disabled={pending}>
              {t("Batal", "Cancel")}
            </button>
            <button
              className="white"
              disabled={pending || !preview.trim()}
              onClick={() => ask(true)}
            >
              {t("Kirim ke server", "Send to server")}
            </button>
          </div>
        </div>
      ) : (
        <div className="ai-input">
          {note && <p role="status">{note}</p>}
          {(pic || attach) && (
            <details>
              <summary>{t("Periksa lampiran", "Review attachment")}</summary>
              {pic ? (
                <img src={pic} alt="Preview" />
              ) : (
                <textarea
                  value={attach}
                  onChange={(e) => file(e.target.value)}
                />
              )}
              <button
                onClick={() => {
                  file("");
                  image("");
                  notice("");
                }}
              >
                {t("Lepas", "Remove")}
              </button>
            </details>
          )}
          <textarea
            disabled={pending}
            rows={2}
            maxLength={3200}
            placeholder={t(
              "Tempel log atau tanya Forge AI…",
              "Paste a log or ask Forge AI…",
            )}
            value={prompt}
            onChange={(e) => type(e.target.value)}
            onKeyDown={(e) => {
              if (
                e.key === "Enter" &&
                !e.shiftKey &&
                !e.nativeEvent.isComposing &&
                (prompt.trim() || attach || pic)
              ) {
                e.preventDefault();
                ask();
              }
            }}
          />
          <div className="row wrap">
            <label title="TXT, LOG, XML, JSON, PNG, JPG" className="attach">
              <Paperclip />
              <input
                hidden
                type="file"
                disabled={pending}
                accept=".txt,.log,.xml,.json,.png,.jpg,.jpeg,.webp"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) attachFile(f);
                  e.target.value = "";
                }}
              />
            </label>
            <button
              title={t("Baca informasi HP", "Read device info")}
              disabled={
                pending || !serial || !["device", "fastboot"].includes(state)
              }
              onClick={diagnostic}
            >
              <Usb />
            </button>
            <select
              aria-label="AI source"
              value={force}
              onChange={(e) => engine(e.target.value)}
            >
              <option value="auto">Auto</option>
              <option value="rules">{t("Diagnosis", "Checks")}</option>
              <option value="local">GGUF</option>
              <option value="online">Online</option>
            </select>
            <div className="fill" />
            <button
              className="white"
              title={t("Kirim", "Send")}
              disabled={pending || !(prompt.trim() || attach || pic)}
              onClick={() => ask()}
            >
              <Send />
            </button>
          </div>
        </div>
      )}
    </>
  );
  const visible = full || dock;
  const ui = visible && (
    <div
      ref={windowRef}
      className={"forge-ai " + (full ? "pageAI" : dock)}
      style={
        !full && dock === "floating" ? { left: xy.x, top: xy.y } : undefined
      }
    >
      <div
        className="ai-bar"
        onPointerDown={(e) => {
          if (
            full ||
            dock !== "floating" ||
            (e.target as HTMLElement).closest("button")
          )
            return;
          drag.current = [e.clientX - xy.x, e.clientY - xy.y];
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
          place({
            x: Math.max(
              0,
              Math.min(
                innerWidth - (windowRef.current?.offsetWidth || 435),
                e.clientX - drag.current[0],
              ),
            ),
            y: Math.max(
              0,
              Math.min(innerHeight - 60, e.clientY - drag.current[1]),
            ),
          });
        }}
      >
        <BrainCircuit />
        <strong>Forge AI</strong>
        <div className="fill" />
        <button
          title={t("Bersihkan sesi", "Clear session")}
          disabled={pending}
          onClick={clear}
        >
          <Trash2 />
        </button>
        {!full && (
          <button title="Full page" onClick={() => go(12)}>
            <Maximize2 />
          </button>
        )}
        <button
          title={dock === "floating" ? "Sidebar" : "Floating"}
          onClick={() => {
            if (full) go(0);
            position(dock === "floating" ? "right" : "floating");
          }}
        >
          {dock === "floating" ? <PanelRight /> : <AppWindow />}
        </button>
        <button
          title="Close AI"
          onClick={() => {
            clear();
            hide();
          }}
        >
          <X />
        </button>
      </div>
      <div className="ai-tabs">
        {[
          t("Diagnosis", "Diagnosis"),
          t("Panduan", "Guide"),
          t("Pengaturan", "Settings"),
        ].map((v, i) => (
          <button
            key={i}
            disabled={!!preview}
            className={tab === i ? "selected" : ""}
            onClick={() => view(i)}
          >
            {i === 0 ? <ShieldCheck /> : i === 1 ? <BookOpen /> : <Settings2 />}
            {v}
          </button>
        ))}
      </div>
      {tab === 0 ? (
        chat
      ) : tab === 2 ? (
        prefs
      ) : (
        <div className="ai-prefs">
          <section>
            <small>
              {step + 1} / {guide.length}
            </small>
            <h2>{guide[step][1]}</h2>
            <p>{guide[step][2]}</p>
            <button onClick={() => jump(guide[step][0])}>
              {titles[guide[step][0]]}
              <ArrowUpRight />
            </button>
          </section>
          <div className="row">
            <button disabled={!step} onClick={() => move(step - 1)}>
              ←
            </button>
            <button
              className="white"
              onClick={() =>
                step === guide.length - 1 ? view(0) : move(step + 1)
              }
            >
              {step === guide.length - 1
                ? t("Selesai", "Finish")
                : t("Lanjut", "Next")}
            </button>
          </div>
        </div>
      )}
    </div>
  );
  return {
    downloads,
    ui,
    occupied: pending || !!preview,
    rescue: (draft: string) => {
      if (pending || preview) return;
      view(0);
      position("right");
      if (prompt.trim() || attach || pic) {
        notice(
          t(
            "Selesaikan atau bersihkan draf ini, lalu pilih Siapkan di Forge AI lagi.",
            "Finish or clear this draft, then choose Prepare in Forge AI again.",
          ),
        );
        return;
      }
      type(redact(draft));
      notice(
        t(
          "Ringkasan Rescue Center siap ditinjau. Belum dikirim.",
          "Rescue Center summary ready for review. Nothing sent.",
        ),
      );
    },
    open: () => {
      if (full) view(0);
      else position(dock ? "" : "right");
    },
  };
}
