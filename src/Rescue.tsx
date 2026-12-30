import React, { useEffect, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import {
  Activity,
  BrainCircuit,
  Check,
  Copy,
  LifeBuoy,
  ScanLine,
  Usb,
} from "lucide-react";
import { Drivers, type T } from "./Tools";
import { scrub } from "./diagnosis";
import {
  bootStatus,
  findings,
  observe,
  probe,
  usbAdvice,
  type Device,
  type Reading,
  type Seen,
  type Usb as Port,
} from "./rescueDiagnostics";
import type { OpenFlash } from "./Flash";
import { RescueFirmware, Vendor } from "./RescueFirmware";
import "./rescue.css";

type Props = {
  t: T;
  device?: Device;
  count: number;
  paths: Record<string, string>;
  scan: () => Promise<void>;
  go: (i: number) => void;
  flash: OpenFlash;
  ai: (draft: string) => void;
  aiBusy: boolean;
};
const stamp = (ms: number) => new Date(ms).toLocaleTimeString();
const idPair = (id: string) =>
  id
    .match(/VID_([A-F0-9]{4})&PID_([A-F0-9]{4})/i)
    ?.slice(1)
    .join(":") || "USB";
const slots = ["a", "b"];
const empty = "—";

function usePorts() {
  const [ports, setPorts] = useState<Seen[]>([]),
    [remaining, tick] = useState(0),
    [error, fail] = useState(""),
    [scanned, last] = useState(0);
  const gen = useRef(0),
    timer = useRef<number | undefined>(undefined);
  function stop() {
    ++gen.current;
    window.clearTimeout(timer.current);
    tick(0);
  }
  function start(seconds = 0) {
    stop();
    fail("");
    tick(seconds);
    const end = Date.now() + seconds * 1000,
      id = gen.current;
    async function poll() {
      try {
        const rows = await invoke<Port[]>("rescue_usb");
        if (id !== gen.current) return;
        const now = Date.now();
        setPorts((old) => observe(old, rows, now));
        last(now);
        const left = Math.max(0, Math.ceil((end - now) / 1000));
        tick(left);
        if (left) timer.current = window.setTimeout(poll, 500);
      } catch (e) {
        if (id === gen.current) {
          fail(String(e));
          tick(0);
          setPorts((old) => observe(old, [], Date.now()));
        }
      }
    }
    void poll();
  }
  useEffect(() => {
    start();
    return () => {
      ++gen.current;
      window.clearTimeout(timer.current);
    };
  }, []);
  return {
    ports,
    remaining,
    error,
    scanned,
    start,
    stop,
    clear: () => {
      stop();
      setPorts([]);
      last(0);
      fail("");
    },
  };
}

export function Rescue({
  t,
  device: d,
  count,
  paths,
  scan,
  go,
  flash,
  ai,
  aiBusy,
}: Props) {
  const usb = usePorts();
  const [tab, show] = useState(0),
    [trigger, triggerScan] = useState(0),
    [busy, work] = useState(false),
    [error, fail] = useState(""),
    [samples, setSamples] = useState<{ id: string; r: Reading }>(),
    [note, type] = useState(""),
    [symptom, choose] = useState(0),
    [log, setLog] = useState(""),
    [logBusy, wait] = useState(false),
    [logError, logFail] = useState(false),
    [copied, copy] = useState(false),
    [driver, selectDriver] = useState("");
  const target = d ? JSON.stringify([d.id, d.mode, d.state]) : "";
  const pending = useRef(0);
  // Keep the last valid uptime across a short disconnect, never across serials.
  const previous = useRef<{ id: string; r: Reading } | undefined>(undefined);
  const watching = usb.remaining > 0;
  const r = samples?.id === target ? samples?.r : undefined;
  const p = r?.data ?? {};
  const [code, slot, brand] = [
    p.product || p["ro.product.device"],
    p["current-slot"] || p["ro.boot.slot_suffix"]?.replace(/^_/, ""),
    [p["ro.product.manufacturer"], p["ro.product.model"], p.product]
      .filter(Boolean)
      .join(" "),
  ];
  const soc = [
    p["ro.soc.manufacturer"],
    p["ro.soc.model"] || p["ro.board.platform"],
  ]
    .filter(Boolean)
    .join(" ");
  const build = p["ro.build.display.id"] || p["ro.build.version.incremental"];
  const supported = !!d && ["device", "recovery", "fastboot"].includes(d.state);
  useEffect(() => {
    setLog("");
    logFail(false);
    wait(false);
    type("");
    choose(0);
    copy(false);
    fail("");
    return () => {
      pending.current++;
    };
  }, [target]);
  useEffect(() => {
    let live = true,
      timer: number;
    work(false);
    if (d && previous.current?.id !== target && supported)
      previous.current = undefined;
    if (!supported || !d) return;
    const subject = d;
    async function read() {
      work(true);
      fail("");
      try {
        const snap = await probe(subject);
        if (!live) return;
        {
          const prev =
            previous.current?.id === target ? previous.current.r : undefined;
          const reset =
            prev?.uptime != null &&
            snap.uptime != null &&
            prev.uptime > snap.uptime + 1;
          const sample = {
            id: target,
            r: {
              ...snap,
              samples: (prev?.samples ?? 0) + 1,
              restarts: (prev?.restarts ?? 0) + Number(reset),
            },
          };
          previous.current = sample;
          setSamples(sample);
        }
      } catch (e) {
        if (live) {
          fail(String(e));
          setSamples(undefined);
        }
      } finally {
        if (live) {
          work(false);
          if (watching && subject.state === "device")
            timer = window.setTimeout(read, 3500);
        }
      }
    }
    void read();
    return () => {
      live = false;
      window.clearTimeout(timer);
    };
  }, [target, trigger, watching]);
  const diagnosis = bootStatus(d, r, t);
  const current = usb.ports.filter((x) => x.connected);
  const low = usb.ports.filter((x) => x.mode).sort((a, b) => b.last - a.last);
  const symptoms = [
    [
      t("Belum diketahui", "Unknown"),
      t(
        "Catat gejala, build dan perubahan terakhir sebelum memilih berkas.",
        "Record the symptoms, build and last change before choosing files.",
      ),
    ],
    [
      t("Selesai update OTA", "After an OTA"),
      t(
        "Cek apakah proses update masih berlangsung. Tunggu proses aktif selesai. Jika gagal, catat kode error recovery dan cek paket full OTA resmi untuk varian ini.",
        "Check if the update is still running. Let it finish. For failures, record the recovery error and check the matching official full OTA.",
      ),
    ],
    [
      t("Setelah custom ROM / GSI", "After custom ROM / GSI"),
      t(
        "Cocokkan versi vendor dan firmware dasar dengan persyaratan ROM. Catat partisi yang berubah. Memulihkan boot saja tidak memperbaiki system yang kosong.",
        "Compare vendor and base firmware with ROM requirements. Identify the changed partitions. Restoring boot alone cannot repair an empty system.",
      ),
    ],
    [
      t("Setelah mengubah boot atau modul", "After boot or module changes"),
      t(
        "Catat perubahan terakhir dan cek cadangan asli untuk build serta slot yang benar. Jangan pakai image pinjaman dari model serupa.",
        "Check the last change and original backup for the exact build and slot. Avoid borrowed images from similar phones.",
      ),
    ],
    [
      t("Setelah memasang aplikasi", "After installing an app"),
      t(
        "Jika didukung, coba mode aman sesuai panduan produsen. Jika berhasil, cadangkan data dan periksa aplikasi terbaru.",
        "If supported, try the manufacturer's safe mode procedure. If it boots, back up data and check recent apps.",
      ),
    ],
    [
      t("Mati mendadak / layar hitam", "Sudden shutdown / black screen"),
      t(
        "Jangan simpulkan kerusakan memori dari layar hitam. Periksa respons panggilan, daya dan kabel data. Jika HP basah, bengkak atau panas berlebihan, lepaskan kabel dan bawa ke servis.",
        "A black screen cannot diagnose storage failure. Check power, cable and incoming calls. Disconnect a wet, swollen or overheating phone and seek service.",
      ),
    ],
  ];
  const issues = findings(
    [note, log, p["sys.boot.reason"], p["ro.boot.bootreason"]].join("\n"),
    t,
  );
  const lines = [
    diagnosis.name,
    code,
    brand,
    soc,
    build,
    slot ? "Slot " + slot : "",
    p["sys.boot.reason"] || p["ro.boot.bootreason"],
    r?.restarts ? "Restarts " + r.restarts : "",
    ...slots.map((s) =>
      p["slot-successful:" + s]
        ? "Slot " +
          s +
          " successful=" +
          p["slot-successful:" + s] +
          " unbootable=" +
          (p["slot-unbootable:" + s] || "?")
        : "",
    ),
    symptoms[symptom][0],
    ...issues.map((x) => x.action),
    ...usb.ports
      .slice(0, 8)
      .map(
        (x) =>
          "USB Windows · " +
          (x.mode || idPair(x.id)) +
          " · Code " +
          (x.code ?? "?") +
          " · " +
          (x.connected ? "present" : "previously seen"),
      ),
  ];
  const summary = scrub(lines.filter(Boolean).join("\n")).slice(0, 1800);
  const report = d?.id ? summary.replaceAll(d.id, "[device]") : summary;
  async function logs() {
    if (!d || d.state !== "device" || logBusy) return;
    const id = pending.current;
    wait(true);
    logFail(false);
    setLog("");
    try {
      const raw = await invoke<string>("execute", {
        name: "adb",
        serial: d.id,
        args: ["logcat", "-d", "-t", "120", "-b", "system", "-b", "crash"],
      });
      if (id === pending.current)
        setLog(scrub(raw.slice(-32000).replaceAll(d.id, "[device]")) || "—");
    } catch {
      if (id === pending.current) logFail(true);
    } finally {
      if (id === pending.current) wait(false);
    }
  }
  function drivers(id = "") {
    selectDriver(id);
    show(3);
  }
  function scanNow() {
    usb.start();
    triggerScan((n) => n + 1);
    void scan().catch((e) => fail(String(e)));
  }
  const tabs = [
    "Bootloop",
    "Hardbrick",
    "Firmware",
    t("Driver", "Drivers"),
    "Forge AI",
  ];
  const usbTab = (
    <>
      <section>
        <div className="row wrap">
          <Usb />
          <h3 className="fill">
            {t("Antarmuka USB Windows", "Windows USB interfaces")}
          </h3>
          <button onClick={usb.clear}>{t("Bersihkan", "Clear")}</button>
        </div>
        <p>
          {t(
            "Pantau sambil menyambungkan HP dengan kabel data. Antarmuka yang muncul sebentar akan dicatat bila tertangkap. Daftar ini mencakup seluruh PC, termasuk USB lain yang bermasalah.",
            "Monitor while connecting the phone with a data cable. Brief interfaces are retained if sampled. Results cover the whole PC, including unrelated USB problems.",
          )}
        </p>
        {!usb.ports.length && !usb.error && (
          <p className="res-note">
            {!usb.scanned
              ? t("Belum dipindai.", "Not scanned yet.")
              : t(
                  "Belum terlihat BROM, Preloader, EDL 9008 atau masalah USB. Coba port dan kabel lain. Jika HP tetap tidak merespons, minta pemeriksaan daya, layar dan konektor di pusat servis.",
                  "No BROM, Preloader, EDL 9008 or USB error observed. Try another port and cable. If unresponsive, ask a service center to check power, display and connector.",
                )}
          </p>
        )}
        {usb.ports.map((x) => (
          <div className="res-port" key={x.id}>
            <div className="row wrap">
              <strong>{x.mode || t("USB lain", "Other USB")}</strong>
              <code>{idPair(x.id)}</code>
              <small className={x.connected ? "res-ok" : ""}>
                {x.connected
                  ? t("Terlihat", "Present")
                  : t("Sudah terputus", "Disconnected")}{" "}
                · {stamp(x.last)} · ×{x.count}
              </small>
            </div>
            <p>
              Code {x.code ?? "?"} · {usbAdvice(x.code, t)}
            </p>
            {x.mode && (
              <p>
                {t(
                  "Identitas USB ini memberi petunjuk chipset. Firmware dan metode pemulihan perlu dikonfirmasi produsen. Forge tidak menulis lewat port ini.",
                  "This USB identity suggests a chipset family. Confirm firmware and recovery with the manufacturer. Forge cannot write through this port.",
                )}
              </p>
            )}
            {x.connected && (
              <button onClick={() => drivers(x.id)}>
                {t("Periksa driver", "Inspect driver")}
              </button>
            )}
          </div>
        ))}
      </section>
      <section>
        <h3>{t("Jalur pemulihan resmi", "Official recovery")}</h3>
        <p>
          {t(
            "Pilih merek pada label HP. Catat kapan perangkat terakhir menyala. Jika data penting, minta teknisi mengonfirmasi risiko sebelum melakukan tindakan.",
            "Use the brand on the phone label. Note when it last worked. If data matters, ask the technician to explain risks first.",
          )}
        </p>
        <Vendor t={t} brand="" />
      </section>
    </>
  );
  return (
    <div className="rescue">
      <section className="res-banner">
        <div className="row wrap">
          <div className="res-kicker">
            <LifeBuoy />
            {t("DIAGNOSIS • HANYA BACA", "READ-ONLY DIAGNOSTICS")}
          </div>
          <div className="fill" />
          <button
            disabled={busy || watching}
            className="white"
            onClick={scanNow}
          >
            <ScanLine />
            {busy
              ? t("Memeriksa…", "Scanning…")
              : t("Pindai ulang", "Scan again")}
          </button>
          <button onClick={() => (watching ? usb.stop() : usb.start(30))}>
            <Activity />
            {watching
              ? t("Hentikan ", "Stop ") + usb.remaining + " s"
              : t("Pantau 30 dtk", "Monitor 30 s")}
          </button>
        </div>
        <h2 aria-live="polite">
          {!d && current.some((x) => x.mode)
            ? t("Port pemulihan terlihat", "Recovery port observed")
            : !d && count
              ? t("Pilih HP di atas", "Select a phone above")
              : diagnosis.name}
        </h2>
        <p>
          {!d && current.some((x) => x.mode)
            ? t(
                "Buka Hardbrick untuk memeriksa antarmuka. Jangan pilih firmware berdasarkan ID USB saja.",
                "Open Hardbrick for interface details. Never choose firmware by USB ID alone.",
              )
            : diagnosis.action}
        </p>
        <div className="res-stats">
          <span>
            {t("Target terpilih", "Selected target")}
            <strong>{d?.state || empty}</strong>
          </span>
          <span>
            {t("Chipset / platform", "Chipset / platform")}
            <strong>{soc || empty}</strong>
          </span>
          <span>
            {t("Slot aktif", "Active slot")}
            <strong>{slot || empty}</strong>
          </span>
          <span>
            {t("Port khusus terakhir", "Last special port")}
            <strong>{low[0]?.mode || empty}</strong>
          </span>
        </div>
        {usb.error && <p role="alert">USB · {usb.error}</p>}
        {error && (
          <p role="alert">
            {t("Pembacaan terbatas", "Partial read")} · {error.slice(0, 200)}
          </p>
        )}
        {(!paths.adb || !paths.fastboot) && (
          <button onClick={() => go(6)}>
            {t("Siapkan Platform Tools", "Set up Platform Tools")}
          </button>
        )}
      </section>
      <nav aria-label="Rescue Center">
        {tabs.map((label, i) => (
          <button key={i} aria-pressed={tab === i} onClick={() => show(i)}>
            {label}
            {i === 1 && usb.ports.length > 0
              ? " (" + usb.ports.length + ")"
              : ""}
          </button>
        ))}
      </nav>
      {tab === 0 && (
        <>
          <section>
            <h3>
              {t(
                "Apa yang terjadi sebelum gagal boot?",
                "What happened before boot failed?",
              )}
            </h3>
            <select
              aria-label="Symptom"
              value={symptom}
              onChange={(e) => choose(Number(e.target.value))}
            >
              {symptoms.map(([s], i) => (
                <option key={i} value={i}>
                  {s}
                </option>
              ))}
            </select>
            <p>{symptoms[symptom][1]}</p>
            <div className="row wrap">
              <button onClick={() => show(1)}>
                {t("Cek USB Windows", "Check Windows USB")}
              </button>
              <button onClick={() => show(2)}>
                {t("Cek firmware", "Check firmware")}
              </button>
              {d?.state === "device" && (
                <button onClick={() => go(2)}>
                  {t("Salin data", "Copy files")}
                </button>
              )}
              {d?.state === "sideload" && (
                <button onClick={() => flash(1)}>Full OTA</button>
              )}
              {d?.state === "fastboot" &&
                p.unlocked === "yes" &&
                p["is-userspace"] === "no" && (
                  <button onClick={() => flash(0)}>
                    {t("Periksa boot asli", "Check original boot")}
                  </button>
                )}
            </div>
          </section>
          {r && supported && (
            <section>
              <div className="row wrap">
                <h3 className="fill">
                  {t("Hasil perangkat", "Device readings")}
                </h3>
                <small>
                  {stamp(r.time)} · {r.samples}×
                </small>
              </div>
              <div className="res-facts">
                {[
                  [t("Model / produk", "Model / product"), brand],
                  [t("Kode perangkat", "Codename"), code],
                  ["Build", build],
                  [
                    t("Alasan boot", "Boot reason"),
                    p["sys.boot.reason"] || p["ro.boot.bootreason"],
                  ],
                  [
                    "Uptime",
                    r.uptime != null ? Math.floor(r.uptime) + " s" : "",
                  ],
                  [
                    t("Restart teramati", "Observed restarts"),
                    r.uptime != null ? String(r.restarts) : "",
                  ],
                  ["Verified Boot", p["ro.boot.verifiedbootstate"]],
                  ["Unlocked", p.unlocked],
                  ["A/B", p["slot-count"] || p["has-slot:boot"]],
                ].map(([k, v]) => (
                  <div key={k}>
                    <small>{k}</small>
                    <strong>{v || empty}</strong>
                  </div>
                ))}
              </div>
              {d?.state === "fastboot" && (
                <>
                  <div className="res-slots">
                    <strong>Slot</strong>
                    <strong>Successful</strong>
                    <strong>Unbootable</strong>
                    <strong>Retry</strong>
                    {slots.map((s) => (
                      <React.Fragment key={s}>
                        <strong>
                          {s.toUpperCase()}
                          {s === slot ? " •" : ""}
                        </strong>
                        {["successful", "unbootable", "retry-count"].map(
                          (k) => (
                            <span key={k}>
                              {p["slot-" + k + ":" + s] || empty}
                            </span>
                          ),
                        )}
                      </React.Fragment>
                    ))}
                  </div>
                  <small>
                    {t(
                      "Tanda — berarti tidak dilaporkan. Tidak ada perubahan slot.",
                      "A dash means unreported. No slots are changed.",
                    )}
                  </small>
                </>
              )}
            </section>
          )}
        </>
      )}
      {tab === 1 && usbTab}
      <div hidden={tab !== 2}>
        <RescueFirmware
          key={target}
          t={t}
          brand={brand}
          state={d?.state || ""}
          data={p}
          flash={flash}
        />
      </div>
      {tab === 3 && (
        <>
          <p>
            {t(
              "Pilih antarmuka HP yang sesuai. Cari driver hanya setelah ID cocok. Pemasangan butuh konfirmasi terpisah.",
              "Select the matching phone interface. Check the ID before searching. Installation requires separate approval.",
            )}
          </p>
          <Drivers t={t} model={brand} initialId={driver} />
        </>
      )}
      {tab === 4 && (
        <section>
          <h3>{t("Diagnosis log", "Log analysis")}</h3>
          <p>
            {t(
              "Tempel potongan error atau baca maksimal 120 baris log sistem dan crash. Log bisa berisi data pribadi. Analisis awal berjalan di PC.",
              "Paste an error excerpt or read up to 120 system and crash log lines. Logs can contain personal data. The first analysis stays on this PC.",
            )}
          </p>
          <textarea
            maxLength={12000}
            value={note}
            onChange={(e) => type(e.target.value)}
            placeholder={t(
              "Tempel pesan error tanpa data pribadi",
              "Paste an error with no personal data",
            )}
          />
          <div className="row wrap">
            <button disabled={d?.state !== "device" || logBusy} onClick={logs}>
              {logBusy ? "…" : t("Baca log ADB", "Read ADB log")}
            </button>
            <button
              onClick={() => {
                pending.current++;
                setLog("");
                type("");
                logFail(false);
                wait(false);
              }}
            >
              {t("Hapus log", "Clear logs")}
            </button>
          </div>
          {logError && (
            <p role="alert">
              {t(
                "Log belum dapat dibaca. Cek izin ADB.",
                "Could not read logs. Check ADB authorization.",
              )}
            </p>
          )}
          {log && (
            <details>
              <summary>{t("Lihat log lokal", "View local log")}</summary>
              <pre>{log}</pre>
            </details>
          )}
          {issues.length ? (
            issues.map((x) => (
              <p className="res-note" key={x.action}>
                {x.action}
              </p>
            ))
          ) : (
            <p>
              {t(
                "Belum ada pola error yang dikenali. Penyebab belum dapat dipastikan.",
                "No recognized error pattern yet. The cause is unconfirmed.",
              )}
            </p>
          )}
          <h3>{t("Ringkasan untuk Forge AI", "Summary for Forge AI")}</h3>
          <pre>{report}</pre>
          <p>
            {t(
              "Log mentah tidak disertakan. Cek ringkasan sebelum dikirim. Pilih Online di Forge AI jika ingin memakai Kenari.",
              "Raw logs are excluded. Review the summary before sending. Select Online in Forge AI to use Kenari.",
            )}
          </p>
          <div className="row wrap">
            <button
              className="white"
              disabled={aiBusy}
              onClick={() =>
                ai(
                  t(
                    "Jelaskan kemungkinan penyebab dan langkah aman tanpa menulis partisi.\n",
                    "Explain likely causes and safe checks without partition writes.\n",
                  ) + report,
                )
              }
            >
              <BrainCircuit />
              {t("Siapkan di Forge AI", "Prepare in Forge AI")}
            </button>
            <button
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(report);
                  copy(true);
                  setTimeout(() => copy(false), 1800);
                } catch {
                  fail(t("Salin manual", "Copy manually"));
                }
              }}
            >
              {copied ? <Check /> : <Copy />}
              {copied
                ? t("Tersalin", "Copied")
                : t("Salin ringkasan", "Copy summary")}
            </button>
          </div>
        </section>
      )}
    </div>
  );
}
