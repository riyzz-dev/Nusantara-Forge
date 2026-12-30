import { findTools } from "./search";
import React, { useState, useEffect, useRef } from "react";
import {
  Search,
  Star,
  ArrowUpRight,
  ChevronRight,
  Bell,
  Home,
  X,
  BookOpen,
  type LucideIcon,
} from "lucide-react";
import { Ask } from "./ForgeAI";
import type { T } from "./Tools";
export function load<T>(key: string, init: T): T {
  try {
    return JSON.parse(localStorage.getItem(key) ?? "null") ?? init;
  } catch {
    return init;
  }
}
export function useNavigation(
  t: T,
  page: number,
  go: (p: number) => void,
  titles: string[],
  icons: LucideIcon[],
  intro: boolean,
) {
  const [fav, save] = useState<number[]>(() => load("pins", [])),
    [recent, log] = useState<number[]>(() => load("visited", [])),
    [popup, show] = useState(""),
    [search, filter] = useState(""),
    [notices, update] = useState<string[]>([]),
    [alerts, enable] = useState(localStorage.notify === "1"),
    [scale, size] = useState(localStorage.fontSize || "14");
  const dialog = useRef<HTMLDialogElement>(null);
  const descriptions = [
    t("Pilih tujuan untuk mulai.", "Choose a task to start."),
    t(
      "Tampilkan layar, rekam, atau buka aplikasi dalam jendela Windows.",
      "Mirror, record or open apps in separate windows.",
    ),
    t(
      "Pindahkan berkas antara Windows dan penyimpanan HP.",
      "Move files between Windows and Android.",
    ),
    t(
      "Pasang APK dan kelola aplikasi pengguna.",
      "Install APKs and manage user apps.",
    ),
    t(
      "Ketik perintah sendiri. Tinjau tujuan sebelum menjalankan.",
      "Type commands and review the target before running.",
    ),
    t(
      "Hubungkan lewat Wi-Fi atau mulai ulang ke recovery dan bootloader.",
      "Connect over Wi-Fi or reboot to recovery and bootloader.",
    ),
    t(
      "Temukan ADB dan scrcpy yang sudah ada atau unduh alat resmi.",
      "Find installed tools or get official downloads.",
    ),
    t(
      "Petunjuk koneksi, pembaruan dan pemulihan.",
      "Connection, update and recovery instructions.",
    ),
    t(
      "Periksa image, tulis partisi yang didukung, atau pasang full OTA.",
      "Inspect images, write supported partitions or sideload a full OTA.",
    ),
    t(
      "Periksa rilis GitHub dan atur pengingat.",
      "Check GitHub releases and configure reminders.",
    ),
    t(
      "Cari driver USB berdasarkan perangkat yang terdeteksi.",
      "Find USB drivers for detected devices.",
    ),
    t("Periksa aktivitas di PC ini.", "Review local activity."),
    t(
      "Tanyakan error ke AI online tanpa membuat API key.",
      "Ask online about an error without an API key.",
    ),
    t(
      "Telusuri bootloop, layar gelap atau HP tidak terbaca.",
      "Diagnose boot loops, black screens or missing devices.",
    ),
    t(
      "Cek kondisi baterai, suhu, memori dan perangkat keras.",
      "Check battery, temperature, memory and hardware.",
    ),
    t(
      "Kenali recovery dan cari sumber resmi sesuai model.",
      "Identify recovery and find official sources by model.",
    ),
    t(
      "Lihat fungsi, slot dan ukuran partisi yang dilaporkan.",
      "Explore partition purpose, slots and reported sizes.",
    ),
    t(
      "Cadangkan data dan bandingkan kondisi HP sebelum dan sesudah.",
      "Back up files and compare device snapshots.",
    ),
    t(
      "Bandingkan image, hash, APK, arsip dan log tanpa flash.",
      "Compare images, hashes, APKs, archives and logs without flashing.",
    ),
    t(
      "Pelajari istilah dan latihan tanpa menyentuh HP.",
      "Learn terminology and practice without touching your device.",
    ),
    t(
      "Atur tampilan, notifikasi, dan pintasan komunitas.",
      "Customize text, notifications and community shortcuts.",
    ),
    t("Cari alat menurut kebutuhan.", "Find a tool by task."),
  ];
  const [cursor, highlight] = useState(0);
  const matches = findTools(search, titles, descriptions);
  const searchBox = useRef<HTMLInputElement>(null);
  const active = Math.min(cursor, Math.max(0, matches.length - 1));
  const change = (value: string) => {
    highlight(0);
    filter(value);
  };
  useEffect(() => {
    if (popup === "search") {
      const node = dialog.current?.querySelector('[aria-selected="true"]');
      if (!cursor) dialog.current?.scrollTo(0, 0);
      else node?.scrollIntoView({ block: "nearest" });
    }
  }, [cursor, popup, search]);
  useEffect(() => {
    if (page > 0 && page !== 21 && localStorage.historyOff !== "1") {
      const v = [page, ...recent.filter((x) => x !== page)].slice(0, 4);
      log(v);
      localStorage.visited = JSON.stringify(v);
    } else if (localStorage.historyOff === "1") {
      log([]);
      localStorage.removeItem("visited");
    }
  }, [page]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (
        e.ctrlKey &&
        e.key.toLowerCase() === "k" &&
        !intro &&
        !document.querySelector(".blocking,dialog[open]")
      ) {
        e.preventDefault();
        change("");
        show("search");
      }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [intro]);
  useEffect(() => {
    if (popup) {
      dialog.current?.showModal();
      searchBox.current?.focus();
    } else dialog.current?.close();
  }, [popup]);
  useEffect(() => {
    document.body.style.fontSize = scale + "px";
  }, [scale]);
  const nav = (i: number) => {
    show("");
    change("");
    go(i);
  };
  function pin(i: number) {
    const next = fav.includes(i) ? fav.filter((x) => x !== i) : [...fav, i];
    save(next);
    localStorage.pins = JSON.stringify(next);
  }
  const cards = (items: number[]) => (
    <div className="nfCards">
      {items.map((i) => {
        const Icon = icons[i];
        return (
          <button key={i} onClick={() => nav(i)}>
            <Icon />
            <span>
              <strong>{titles[i]}</strong>
              <small>{descriptions[i]}</small>
            </span>
            <ArrowUpRight />
          </button>
        );
      })}
    </div>
  );
  const field = (modal: boolean) => (
    <div className="row nfSearch">
      <Search />
      <input
        type="text"
        maxLength={96}
        ref={modal ? searchBox : undefined}
        aria-label={t("Cari fitur atau masalah", "Search tools or issues")}
        role={modal ? "combobox" : "searchbox"}
        aria-controls={modal ? "tool-results" : undefined}
        aria-expanded={modal ? true : undefined}
        aria-activedescendant={
          modal && matches.length ? "tool-option-" + matches[active] : undefined
        }
        autoComplete="off"
        spellCheck={false}
        value={search}
        placeholder={t(
          "Cari fitur atau masalah HP…",
          "Search tools or phone issues…",
        )}
        onChange={(e) => change(e.target.value)}
        onKeyDown={(e) => {
          if (e.nativeEvent.isComposing) return;
          if (
            modal &&
            matches.length &&
            ["ArrowDown", "ArrowUp"].includes(e.key)
          ) {
            e.preventDefault();
            highlight(
              (active + matches.length + (e.key === "ArrowDown" ? 1 : -1)) %
                matches.length,
            );
          }
          if (e.key === "Enter" && matches.length) {
            e.preventDefault();
            nav(matches[modal ? active : 0]);
          }
          if (!modal && e.key === "Escape") change("");
        }}
      />
      {search && (
        <button
          className="clearSearch"
          title={t("Hapus pencarian", "Clear search")}
          onClick={(e) => {
            change("");
            e.currentTarget.parentElement?.querySelector("input")?.focus();
          }}
        >
          <X />
        </button>
      )}
    </div>
  );
  const examples = (
    <div className="row wrap nfExamples">
      {[
        t("Mentok logo", "Stuck on logo"),
        "OrangeFox",
        t("Layar kepotong", "Screen cropped"),
        "Backup",
      ].map((word) => (
        <button
          key={word}
          onClick={() => {
            change(word);
            searchBox.current?.focus();
          }}
        >
          {word}
        </button>
      ))}
    </div>
  );
  const empty = (
    <div className="nfEmpty">
      <strong>{t("Belum ketemu", "No tools found")}</strong>
      <p>
        {t(
          "Coba nama alat atau gejala lain. Pencarian ini hanya memeriksa daftar fitur.",
          "Try a tool name or another symptom. Only tool descriptions are searched.",
        )}
      </p>
      {examples}
    </div>
  );
  const links = (ids: number[]) =>
    ids.length > 0 && (
      <div className="row wrap">
        {ids.map((i) => (
          <button key={i} onClick={() => nav(i)}>
            {titles[i]}
            <ChevronRight />
          </button>
        ))}
      </div>
    );
  return {
    header: (
      <>
        <button
          className="searchLaunch"
          title="Ctrl + K"
          aria-keyshortcuts="Control+K"
          aria-haspopup="dialog"
          onClick={() => {
            change("");
            show("search");
          }}
        >
          <Search />
          <span>{t("Cari fitur atau masalah…", "Find a tool or issue…")}</span>
          <kbd>Ctrl K</kbd>
        </button>
        <button
          title={t("Notifikasi", "Notifications")}
          onClick={() => show("alerts")}
        >
          <Bell />
          {notices.length || ""}
        </button>
      </>
    ),
    modal: (
      <dialog
        className="nfDialog"
        aria-label={
          popup === "search" ? titles[21] : t("Notifikasi", "Notifications")
        }
        ref={dialog}
        onCancel={() => show("")}
      >
        <div className="nfDialogHead">
          <div className="row">
            <strong className="fill">
              {popup === "search"
                ? t("Cari di Nusantara Forge", "Search Nusantara Forge")
                : t("Notifikasi sesi", "Session notifications")}
            </strong>
            <button title="Esc" onClick={() => show("")}>
              <X />
            </button>
          </div>
          {popup === "search" && field(true)}
        </div>
        {popup === "search" ? (
          <>
            {!search && examples}
            <div className="nfCounter">
              <small role="status">
                {matches.length} {t("hasil", "results")}
              </small>
              <small>
                ↑ ↓ {t("pilih", "select")}　 Enter {t("buka", "open")}　 Esc{" "}
                {t("tutup", "close")}
              </small>
            </div>
            <div role="listbox" aria-label={titles[21]} id="tool-results">
              {matches.map((i, n) => {
                const Icon = icons[i];
                return (
                  <button
                    id={"tool-option-" + i}
                    role="option"
                    tabIndex={-1}
                    aria-selected={n === active}
                    key={i}
                    className="nfResult"
                    onClick={() => nav(i)}
                  >
                    <Icon />
                    <span>
                      <strong>{titles[i]}</strong>
                      <small>{descriptions[i]}</small>
                    </span>
                    {n === active && <ChevronRight />}
                  </button>
                );
              })}
            </div>
            {!matches.length && empty}
          </>
        ) : (
          <>
            {notices.map((s, i) => (
              <p key={i}>{s}</p>
            ))}
            {!notices.length ? (
              <p>{t("Belum ada aktivitas.", "No activity.")}</p>
            ) : (
              <button onClick={() => update([])}>
                {t("Bersihkan", "Clear")}
              </button>
            )}
          </>
        )}
      </dialog>
    ),
    note: (s: string) =>
      update((rows) =>
        [new Date().toLocaleTimeString() + " · " + s, ...rows].slice(0, 25),
      ),
    bar: (
      <>
        <div className="row nfPath">
          <button onClick={() => nav(0)}>
            <Home />
            {titles[0]}
          </button>
          <ChevronRight />
          <span>{titles[page]}</span>
          <div className="fill" />
          <button title="Favorite" onClick={() => pin(page)}>
            <Star fill={fav.includes(page) ? "currentColor" : "none"} />
          </button>
          <Ask
            s={
              t(
                "Bantu jelaskan kegunaan, langkah dan risiko menu ",
                "Explain purpose, steps and risks for ",
              ) + titles[page]
            }
          />
        </div>
        <h1>{titles[page]}</h1>
        <p className="nfIntro">{descriptions[page]}</p>
        {[1, 2, 3, 4, 5, 8, 10, 15, 17].includes(page) && (
          <details className="nfHint">
            <summary>
              {t("Syarat dan risiko", "Requirements and risks")}
            </summary>
            <p>
              {page === 8
                ? t(
                    "Siapkan cadangan dan firmware resmi untuk varian yang sama. Salah partisi bisa membuat HP gagal menyala dan data hilang.",
                    "Back up and match the exact firmware variant. Wrong partitions risk data loss or boot failure.",
                  )
                : page === 10
                  ? t(
                      "Cocokkan ID USB dan penerbit. Pemasangan mengubah driver Windows.",
                      "Match USB ID and publisher. Installation changes Windows drivers.",
                    )
                  : page === 15
                    ? t(
                        "Cek kode model pada halaman pengelola. Jangan memasang file model lain.",
                        "Match the exact device code. Avoid other models.",
                      )
                    : t(
                        "Gunakan PC dan HP milikmu. Pilih serial yang benar dan setujui debugging. Periksa tujuan sebelum transfer, perintah, atau perubahan aplikasi.",
                        "Use your devices. Check serial and debugging permission. Review file destinations, commands and app changes.",
                      )}
            </p>
            <button onClick={() => nav(19)}>
              <BookOpen />
              Forge Academy
            </button>
          </details>
        )}
      </>
    ),
    home: (
      <>
        <div className="row nfTitle">
          <h3>{t("Mau melakukan apa?", "What would you like to do?")}</h3>
          <div className="fill" />
          <button onClick={() => nav(21)}>
            {titles[21]} <ChevronRight />
          </button>
        </div>
        {cards([1, 14, 13, 17, 15, 19])}
        {fav.length > 0 && (
          <>
            <h3 className="nfTitle">{t("Favorit", "Favorites")}</h3>
            {links(fav)}
          </>
        )}
        {recent.length > 0 && (
          <>
            <h3 className="nfTitle">
              {t("Terakhir dibuka", "Recently visited")}
            </h3>
            {links(recent)}
          </>
        )}
      </>
    ),
    directory: (
      <>
        {field(false)}
        {matches.length ? cards(matches) : empty}
      </>
    ),
    prefs: (
      <section>
        <div className="row wrap">
          {t("Ukuran teks", "Text size")}
          <select
            value={scale}
            onChange={(e) => {
              size(e.target.value);
              localStorage.fontSize = e.target.value;
            }}
          >
            {[13, 14, 15, 16].map((n) => (
              <option key={n}>{n}</option>
            ))}
          </select>
          <label>
            <input
              type="checkbox"
              checked={alerts}
              onChange={(e) => {
                enable(e.target.checked);
                localStorage.notify = e.target.checked ? "1" : "0";
              }}
            />
            {t(
              "Notifikasi Windows untuk unduhan dan pencadangan",
              "Windows notifications for downloads and backups",
            )}
          </label>
        </div>
      </section>
    ),
  };
}
