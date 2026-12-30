import React, { useEffect, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import {
  AppWindow,
  BrainCircuit,
  PanelRight,
  Maximize2,
  Paperclip,
  X,
  Send,
  Trash2,
  ShieldCheck,
} from "lucide-react";
import { scrub } from "./diagnosis";
import type { T } from "./Tools";
import "./ai.css";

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

type Props = {
  t: T;
  page: number;
  go: (id: number) => void;
  titles: string[];
  serial: string;
  state: string;
  mode: string;
  info: Record<string, string>;
};
type Exchange = {
  prompt: string;
  answer: string;
  provider: string;
  left?: number;
};
async function resize(file: File) {
  if (file.size > 10 * 1024 * 1024) throw Error("10 MB");
  const photo = await createImageBitmap(file);
  try {
    const ratio = Math.min(1, 1280 / Math.max(photo.width, photo.height));
    const canvas = document.createElement("canvas");
    canvas.width = photo.width * ratio;
    canvas.height = photo.height * ratio;
    canvas
      .getContext("2d")!
      .drawImage(photo, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/jpeg", 0.82);
  } finally {
    photo.close();
  }
}
export function useAI({
  t,
  go,
  page,
  titles,
  serial,
  mode,
  state,
  info,
}: Props) {
  const [view, panel] = useState(""),
    [text, edit] = useState(""),
    [image, photo] = useState(""),
    [preview, review] = useState(""),
    [pending, wait] = useState(false),
    [err, error] = useState(""),
    [rows, save] = useState<Exchange[]>([]),
    [previous, reuse] = useState(false);
  const scroll = useRef<HTMLDivElement>(null),
    origin = useRef(0),
    lock = useRef(false);
  const full = page === 12;
  const provider = image ? "BlockRun · Nemotron Bolt" : "APIAIFree · free-ai";
  const clean = (s: string) =>
    scrub(serial ? s.replaceAll(serial, "[device]") : s)
      .replace(/(\b(?:pair|pin|otp|passcode)\b[^\r\n]*)/gi, "[hidden]")
      .slice(0, 12000);
  const open = () => {
    if (!full) panel(view || "right");
  };
  function draft(s: string) {
    if (lock.current) return;
    edit(clean(s));
    review("");
    photo("");
    error("");
    reuse(false);
    open();
  }
  useEffect(() => {
    if (!full) origin.current = page;
    else panel("");
  }, [page]);
  useEffect(() => {
    const listen = (e: Event) => draft((e as CustomEvent<string>).detail);
    window.addEventListener("forge-help", listen);
    return () => window.removeEventListener("forge-help", listen);
  });
  useEffect(() => {
    if (scroll.current)
      scroll.current.scrollTop =
        preview || rows.length || err ? scroll.current.scrollHeight : 0;
  }, [rows, err, preview, view, page]);
  function switchTo(target: string) {
    if (full) go(origin.current);
    panel(target);
  }
  async function send() {
    if (!preview || lock.current) return;
    lock.current = true;
    wait(true);
    error("");
    try {
      const result = await invoke<{ answer: string; left?: number }>("ai_ask", {
        prompt: preview,
        image,
        english: t("id", "en") === "en",
      });
      save((list) => [
        ...list.slice(-11),
        { ...result, prompt: preview, provider },
      ]);
      edit("");
      photo("");
      review("");
      reuse(false);
    } catch (e) {
      error(
        (/429|402|503/.test(String(e))
          ? t(
              "Kuota atau kapasitas server habis. Coba lagi nanti.",
              "Service at capacity. Retry later.",
            )
          : t(
              "Gagal terhubung. Periksa internet atau coba lagi.",
              "Could not get an answer. Check your network or retry.",
            )) +
          " · " +
          String(e),
      );
    } finally {
      lock.current = false;
      wait(false);
    }
  }
  const last = rows.at(-1);
  const ui =
    !full && !view ? null : (
      <div className={"forge-ai " + (full ? "pageAI" : view)}>
        <div
          className="ai-bar"
          onPointerDown={(e) => {
            if (
              view !== "floating" ||
              (e.target as HTMLElement).closest("button")
            )
              return;
            const bar = e.currentTarget,
              node = bar.parentElement!,
              rect = node.getBoundingClientRect();
            const x = e.clientX - rect.left,
              y = e.clientY - rect.top;
            bar.setPointerCapture(e.pointerId);
            bar.onpointermove = (m) => {
              node.style.left =
                Math.max(0, Math.min(innerWidth - rect.width, m.clientX - x)) +
                "px";
              node.style.top =
                Math.max(0, Math.min(innerHeight - 45, m.clientY - y)) + "px";
              node.style.bottom = "auto";
              node.style.right = "auto";
            };
            bar.onlostpointercapture = () => (bar.onpointermove = null);
          }}
        >
          <BrainCircuit />
          <strong>Forge AI</strong>
          <small>ONLINE</small>
          <div className="fill" />
          <button title="Floating" onClick={() => switchTo("floating")}>
            <AppWindow />
          </button>
          <button title="Sidebar" onClick={() => switchTo("right")}>
            <PanelRight />
          </button>
          {!full && (
            <button title="Full" onClick={() => go(12)}>
              <Maximize2 />
            </button>
          )}
          <button title="Close AI" onClick={() => switchTo("")}>
            <X />
          </button>
        </div>
        <div className="chatScroll" ref={scroll}>
          {!rows.length && !preview && (
            <>
              <h2>{t("Mau dibantu apa?", "How can I help?")}</h2>
              <p>
                {t(
                  "Ceritakan gejalanya atau pilih contoh. Jawaban AI bisa keliru. Forge tidak menjalankan saran AI.",
                  "Describe the symptoms or choose an example. Answers can be wrong. Forge never runs AI suggestions.",
                )}
              </p>
              <div className="row wrap">
                {[
                  "ADB unauthorized",
                  t("HP berhenti di logo", "Stuck on boot logo"),
                  t("Apa fungsi OrangeFox?", "What is OrangeFox?"),
                  t("Jelaskan menu ", "Explain ") + titles[origin.current],
                ].map((x) => (
                  <button key={x} disabled={pending} onClick={() => edit(x)}>
                    {x}
                  </button>
                ))}
              </div>
            </>
          )}
          {rows.map((r, i) => (
            <div key={i} className="exchange">
              <small>{r.provider}</small>
              <p>{r.prompt}</p>
              <div style={{ whiteSpace: "pre-wrap" }}>{r.answer}</div>
              {r.left != null && (
                <small>
                  {t("Sisa", "Remaining")} {r.left}
                </small>
              )}
              <button onClick={() => navigator.clipboard.writeText(r.answer)}>
                {t("Salin", "Copy")}
              </button>
            </div>
          ))}
          {preview && (
            <div className="ai-review">
              <strong>{provider}</strong>
              <p>
                {t(
                  "Hanya teks di bawah dan gambar yang terlihat akan dikirim ke layanan publik. Periksa dan hapus data pribadi dulu.",
                  "Only this text and any pictured attachment go to a public service. Remove personal information first.",
                )}
              </p>
              <textarea readOnly value={preview} />
              {image && <img className="attachment" src={image} alt="JPEG" />}
            </div>
          )}
          {err && <p role="alert">{err}</p>}
        </div>
        {preview ? (
          <div className="ai-input">
            <div className="row">
              <button
                disabled={pending}
                onClick={() => {
                  review("");
                  error("");
                }}
              >
                {t("Batal", "Cancel")}
              </button>
              <button className="white" disabled={pending} onClick={send}>
                <Send />
                {pending
                  ? t("Menunggu…", "Waiting…")
                  : t("Kirim ke server", "Send to server")}
              </button>
            </div>
          </div>
        ) : (
          <div className="ai-input">
            <small>
              {provider} · {t("tanpa kunci", "no key")}{" "}
              {image ? "" : " · reset 07.00 WIB"}
            </small>
            {last && (
              <label>
                <input
                  type="checkbox"
                  checked={previous}
                  onChange={(e) => reuse(e.target.checked)}
                />
                {t("Sertakan jawaban terakhir", "Include last answer")}
              </label>
            )}
            {image && (
              <button onClick={() => photo("")}>
                JPEG <X />
              </button>
            )}
            <textarea
              maxLength={12000}
              placeholder={t(
                "Tulis pertanyaan atau tempel error…",
                "Ask a question or paste an error…",
              )}
              value={text}
              onChange={(e) => edit(e.target.value)}
            />
            <div className="row wrap">
              <label className="attach" title="Log / JPEG / PNG">
                <Paperclip />
                <input
                  type="file"
                  hidden
                  accept=".txt,.log,.xml,.json,.png,.jpg,.jpeg,.webp"
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    e.target.value = "";
                    if (!f) return;
                    error("");
                    lock.current = true;
                    wait(true);
                    try {
                      if (/^image\/(jpeg|png|webp)$/.test(f.type)) {
                        photo(await resize(f));
                        if (!text)
                          edit(
                            t(
                              "Jelaskan gambar ini.",
                              "Explain this screenshot.",
                            ),
                          );
                      } else {
                        const log = await f.slice(0, 12000).text();
                        edit((v) => clean(v + "\n" + log));
                      }
                    } catch (e) {
                      error(String(e));
                    } finally {
                      lock.current = false;
                      wait(false);
                    }
                  }}
                  disabled={pending}
                />
              </label>
              {serial && (
                <button
                  disabled={pending}
                  onClick={() =>
                    edit((x) =>
                      clean(
                        x +
                          "\n" +
                          [
                            mode,
                            state,
                            info["ro.product.model"],
                            info["ro.build.version.release"],
                            info["ro.product.cpu.abi"],
                          ]
                            .filter(Boolean)
                            .join(" · "),
                      ),
                    )
                  }
                >
                  + {t("Info HP", "Device")}
                </button>
              )}
              <button
                title="Clear chat"
                disabled={pending}
                onClick={() => {
                  save([]);
                  draft("");
                }}
              >
                <Trash2 />
              </button>
              <div className="fill" />
              <button
                className="white"
                title="Kirim"
                disabled={pending || !text.trim()}
                onClick={() => {
                  error("");
                  review(
                    clean(
                      text.trim() +
                        (previous && last ? "\n\n" + last.answer : ""),
                    ),
                  );
                }}
              >
                <ShieldCheck />
                {t("Tinjau", "Review")}
              </button>
            </div>
          </div>
        )}
      </div>
    );
  return { ui, open, rescue: draft, occupied: pending };
}
