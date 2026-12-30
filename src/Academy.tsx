import React, { useState } from "react";
import { vendor, type Context } from "./DeviceLab";
import { load } from "./Navigator";
import { diagnose } from "./diagnosis";
import type { T } from "./Tools";
export function Academy({ t, go }: Context) {
  const [step, next] = useState(0),
    [answer, pick] = useState(-1),
    [q, search] = useState("");
  const lessons: [string, string, string, string, number, number][] = [
    [
      "USB · unauthorized",
      t("HP belum mengizinkan PC.", "The device has not approved this PC."),
      t("Cek izin debugging di HP", "Check debugging permission on device"),
      "Flash",
      0,
      5,
    ],
    [
      "Fastboot",
      t(
        "ADB berhenti melihat HP setelah masuk bootloader.",
        "ADB lost the device after entering the bootloader.",
      ),
      t("Hapus data", "Wipe data"),
      t("Cek driver dan daftar Fastboot", "Check drivers and Fastboot devices"),
      1,
      10,
    ],
    [
      "OrangeFox",
      t(
        "Kode perangkat tidak cocok dengan file recovery.",
        "Recovery codename mismatch.",
      ),
      t("Tetap pasang", "Install anyway"),
      t("Berhenti dan periksa sumber", "Stop and check source"),
      1,
      15,
    ],
    [
      "Bootloop",
      t(
        "HP restart terus setelah pembaruan.",
        "Phone keeps rebooting after update.",
      ),
      t(
        "Periksa status dan log jika terbaca",
        "Check status and available logs",
      ),
      t("Coba image acak", "Try a random image"),
      0,
      13,
    ],
    [
      "Full OTA",
      t(
        "SHA-256 berbeda dari penerbit.",
        "SHA-256 differs from the publisher.",
      ),
      t("Lanjutkan", "Continue"),
      t("Hentikan dan periksa unduhan", "Stop and verify the download"),
      1,
      18,
    ],
  ];
  const [title, reason, a, b, right, page] = lessons[step];
  const terms = [
    [
      "ADB",
      t(
        "Penghubung ke Android yang sudah memberi izin debugging.",
        "Bridge to Android after debugging authorization.",
      ),
    ],
    [
      "Fastboot",
      t(
        "Antarmuka bootloader. Fastbootd berjalan di ruang pengguna Android.",
        "Bootloader interface. Fastbootd runs in Android userspace.",
      ),
    ],
    [
      "Recovery",
      t(
        "Lingkungan terpisah untuk pemulihan dan pembaruan.",
        "Separate environment for repairs and updates.",
      ),
    ],
    [
      "A/B",
      t(
        "Dua slot untuk sebagian partisi. Slot aktif bisa berubah saat pembaruan.",
        "Two slots for some partitions. Updates may switch the active slot.",
      ),
    ],
    [
      "GSI",
      t(
        "Image sistem Android generik dengan persyaratan kompatibilitas.",
        "Generic Android system image with compatibility requirements.",
      ),
    ],
    [
      "OTA",
      t(
        "Paket pembaruan sistem khusus untuk perangkat tertentu.",
        "Device-specific system update package.",
      ),
    ],
    [
      "SHA-256",
      t(
        "Sidik jari berkas. Bandingkan dengan nilai dari sumber tepercaya.",
        "File fingerprint. Compare it with a trusted source.",
      ),
    ],
    [
      "Kernel",
      t(
        "Inti sistem yang mengelola perangkat keras.",
        "Core system managing the hardware.",
      ),
    ],
  ];
  return (
    <>
      <section>
        <small>
          {t("LATIHAN • TANPA PERINTAH", "PRACTICE • NO COMMANDS")}　{step + 1}{" "}
          / {lessons.length}
        </small>
        <h2 className="nfTitle">{title}</h2>
        <p>{reason}</p>
        <div className="row wrap">
          {[a, b].map((s, i) => (
            <button
              key={s}
              className={answer === i ? "active" : ""}
              onClick={() => pick(i)}
            >
              {s}
            </button>
          ))}
        </div>
        {answer === right ? (
          <>
            <p>✓ {t("Benar", "Correct")}</p>
            <div className="row">
              <button
                className="white"
                onClick={() => {
                  pick(-1);
                  next((step + 1) % lessons.length);
                }}
              >
                {step === lessons.length - 1
                  ? t("Ulangi", "Repeat")
                  : t("Lanjut", "Next")}
              </button>
              <button onClick={() => go(page)}>
                {t("Buka alat terkait", "Open related tool")}
              </button>
            </div>
          </>
        ) : (
          answer >= 0 && (
            <p>
              {t(
                "Tindakan itu berisiko. Periksa dulu sebelum mengubah HP.",
                "That can damage the device. Verify before modifying it.",
              )}
            </p>
          )
        )}
      </section>
      <section>
        <h3>{t("Kamus oprek", "Glossary")}</h3>
        <input
          className="wide"
          value={q}
          placeholder={t("Cari istilah", "Find terms")}
          onChange={(e) => search(e.target.value)}
        />
        {terms
          .filter((x) => x.join(" ").toLowerCase().includes(q.toLowerCase()))
          .map(([k, s]) => (
            <p key={k}>
              <strong>{k}</strong>　{s}
            </p>
          ))}
        <button onClick={() => go(7)}>
          {t("Tutorial koneksi", "Connection guide")}
        </button>
      </section>
    </>
  );
}
type Shortcut = { name: string; page: number };
export function Plugins({
  t,
  go,
  task,
  titles,
}: Context & { titles: string[] }) {
  const [list, set] = useState<Shortcut[]>(() => load("shortcuts", [])),
    [text, edit] = useState('{"name":"OrangeFox","page":15}');
  function store(next: Shortcut[]) {
    localStorage.shortcuts = JSON.stringify(next);
    set(next);
  }
  let preview: Shortcut | undefined;
  try {
    const { name, page } = JSON.parse(text);
    if (
      typeof name === "string" &&
      name.trim() &&
      name.length <= 36 &&
      Number.isInteger(page) &&
      page >= 0 &&
      page < 20
    )
      preview = { name, page };
  } catch {}
  return (
    <section>
      <h3>Plugin Center · JSON</h3>
      <p>
        {t(
          "Pintasan komunitas hanya membuka menu bawaan. Kode, URL, dan perintah tidak dijalankan. Tinjau tujuan sebelum menambah.",
          "Community shortcuts open built-in pages only. No code, URLs or commands run. Review the target before adding.",
        )}
      </p>
      <details>
        <summary>{t("Nomor menu", "Page numbers")}</summary>
        {titles.slice(0, 20).map((s, i) => (
          <p key={s}>
            {i} · {s}
          </p>
        ))}
      </details>
      <textarea
        className="nfArea"
        value={text}
        maxLength={1000}
        onChange={(e) => edit(e.target.value)}
      />
      <div className="row wrap">
        <button
          className="white"
          disabled={!preview}
          onClick={() =>
            preview &&
            store(
              [preview, ...list.filter((x) => x.name !== preview!.name)].slice(
                0,
                20,
              ),
            )
          }
        >
          {preview
            ? "+ " + preview.name + " → " + titles[preview.page]
            : t("JSON tidak valid", "Invalid JSON")}
        </button>
        <button onClick={() => task(() => vendor("forge"))}>GitHub ↗</button>
      </div>
      {list.map((s, i) => (
        <div key={s.name} className="row nfTitle">
          <button onClick={() => go(s.page)}>
            {s.name} → {titles[s.page]}
          </button>
          <button onClick={() => store(list.filter((_, n) => n !== i))}>
            ×
          </button>
        </div>
      ))}
    </section>
  );
}
export function Suggestions({
  t,
  fb,
  cmd,
  input,
  last,
}: {
  t: T;
  fb: boolean;
  cmd: string;
  input: (s: string) => void;
  last: string;
}) {
  const finding = diagnose(last, t);
  const options = fb
    ? [
        ["getvar product", "Codename"],
        ["getvar current-slot", "Slot"],
        ["getvar is-userspace", "Fastbootd"],
      ]
    : [
        ["shell getprop ro.product.model", "Model"],
        ["shell df -h /data", "Storage"],
        ["shell dumpsys battery", "Battery"],
        ["shell uname -r", "Kernel"],
      ];
  return (
    <>
      <div className="row wrap">
        {options
          .filter(([s]) => s.includes(cmd.trim()))
          .map(([s, title]) => (
            <button key={s} title={s} onClick={() => input(s)}>
              {title}
            </button>
          ))}
      </div>
      {finding && (
        <p>
          {finding.title} · {finding.advice}
        </p>
      )}
    </>
  );
}
