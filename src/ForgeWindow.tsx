import { displayFailure } from "./forgeErrors";
import React, { useEffect, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { ArrowLeft, Minus, Square, Copy, X, RefreshCw } from "lucide-react";
import type { T } from "./Tools";
import { touch, type DeskApp, type Box } from "./forgeLayout";
const codes: Record<string, number> = {
  ArrowUp: 19,
  ArrowDown: 20,
  ArrowLeft: 21,
  ArrowRight: 22,
  " ": 62,
  Enter: 66,
  Backspace: 67,
  Delete: 112,
};
export function ForgeWindow({
  app,
  title,
  t,
  icon,
  act,
  move,
  level,
}: {
  app: DeskApp;
  title: string;
  t: T;
  icon: React.ReactNode;
  act: (a: string) => void;
  move: (b: Box) => void;
  level: number;
}) {
  const canvas = useRef<HTMLCanvasElement>(null),
    controls = useRef<string[]>([]),
    hidden = useRef(app.min);
  const [error, fail] = useState(""),
    [ready, started] = useState(false),
    [revision, retry] = useState(0);
  const gesture = useRef<{ x: number; y: number; time: number } | null>(null);
  const drag = useRef<{
    x: number;
    y: number;
    resize: boolean;
    box: Box;
  } | null>(null);
  const { screen, box } = app;
  const failure = error ? displayFailure(error, t) : null;
  hidden.current = app.min;
  function send(input: string) {
    if (!ready || hidden.current || error) return;
    const q = controls.current;
    if (
      input.startsWith("text ") &&
      q.at(-1)?.startsWith("text ") &&
      q.at(-1)!.length < 99
    )
      q[q.length - 1] += input.slice(5);
    else if (q.length < 20) q.push(input);
  }
  useEffect(() => {
    let alive = true,
      timer = 0,
      loaded = false,
      paused = false;
    const token = crypto.randomUUID();
    const poll = (commands: string[]) =>
      invoke<ArrayBuffer>("forge_poll", { token, controls: commands });
    fail("");
    started(false);
    controls.current = [];
    const timeout = window.setTimeout(() => {
      if (alive && !loaded) {
        fail(
          t(
            "HP belum mengirim gambar. Periksa dukungan layar kedua.",
            "No frames. Check secondary screen support.",
          ),
        );
        stop();
      }
    }, 22000);
    function stop() {
      if (!alive) return;
      alive = false;
      clearTimeout(timer);
      clearTimeout(timeout);
      void poll(["stop"]).catch(() => {});
    }
    async function tick() {
      if (!alive) return;
      const cmds = controls.current.splice(0);
      const pause = loaded && (hidden.current || document.hidden);
      if (pause !== paused) {
        cmds.unshift(pause ? "pause" : "resume");
        paused = pause;
      }
      try {
        const raw = await poll(cmds);
        if (alive && raw.byteLength) {
          const b = await createImageBitmap(
            new Blob([raw], { type: "image/jpeg" }),
          );
          try {
            if (alive && canvas.current) {
              canvas.current
                .getContext("2d", { alpha: false })
                ?.drawImage(b, 0, 0, screen.w, screen.h);
              if (!loaded) {
                loaded = true;
                started(true);
                clearTimeout(timeout);
              }
            }
          } finally {
            b.close();
          }
        }
      } catch {
        /* forge_start reports the process error, including start-up failures */
      }
      if (alive) timer = window.setTimeout(tick, pause ? 260 : 55);
    }
    void invoke("forge_start", {
      serial: app.serial,
      token,
      package: app.label,
      w: screen.w,
      h: screen.h,
      dpi: app.dpi,
    }).then(
      () => {
        if (alive) {
          fail(t("Sesi berakhir.", "Session ended."));
          stop();
        }
      },
      (e) => {
        if (alive) {
          fail(
            String(e).slice(0, 480) ||
              t("Layar kedua ditolak.", "Secondary screen refused."),
          );
          stop();
        }
      },
    );
    timer = window.setTimeout(tick, 100);
    return stop;
  }, [app.id, revision]);
  const start = (e: React.PointerEvent, resize: boolean) => {
    if (
      app.max ||
      e.button !== 0 ||
      (e.target as HTMLElement).closest("button")
    )
      return;
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { x: e.clientX, y: e.clientY, box, resize };
  };
  const dragging = (e: React.PointerEvent) => {
    const p = drag.current;
    if (!p || !e.currentTarget.hasPointerCapture(e.pointerId)) return;
    const dx = e.clientX - p.x,
      dy = e.clientY - p.y;
    move(
      p.resize
        ? { ...p.box, w: p.box.w + dx, h: p.box.h + dy }
        : { ...p.box, x: p.box.x + dx, y: p.box.y + dy },
    );
  };
  function pointer(e: React.PointerEvent<HTMLCanvasElement>) {
    return touch(
      e.clientX,
      e.clientY,
      e.currentTarget.getBoundingClientRect(),
      screen,
    );
  }
  return (
    <div
      className="fw"
      hidden={app.min}
      data-app={app.label}
      style={{
        zIndex: level,
        ...(app.max
          ? { inset: 0 }
          : { left: box.x, top: box.y, width: box.w, height: box.h }),
      }}
      onPointerDownCapture={() => act("focus")}
    >
      <div
        className="fwHead"
        onPointerDown={(e) => start(e, false)}
        onPointerMove={dragging}
        onLostPointerCapture={() => (drag.current = null)}
        onDoubleClick={(e) => {
          if (!(e.target as HTMLElement).closest("button")) act("maximize");
        }}
      >
        {icon}
        <span title={title}>{title}</span>
        <button
          title={t("Kembali", "Back")}
          disabled={!ready}
          onClick={() => send("key 4")}
        >
          <ArrowLeft />
        </button>
        <button
          title={t("Minimalkan", "Minimize")}
          onClick={() => act("minimize")}
        >
          <Minus />
        </button>
        <button
          title={
            app.max ? t("Pulihkan", "Restore") : t("Maksimalkan", "Maximize")
          }
          onClick={() => act("maximize")}
        >
          {app.max ? <Copy /> : <Square />}
        </button>
        <button
          title={t("Tutup jendela", "Close window")}
          onClick={() => act("close")}
        >
          <X />
        </button>
      </div>
      <div className="fwBody">
        <canvas
          tabIndex={0}
          width={screen.w}
          height={screen.h}
          ref={canvas}
          aria-label={title}
          onContextMenu={(e) => {
            e.preventDefault();
            send("key 4");
          }}
          onPointerDown={(e) => {
            if (e.button !== 0) return;
            const point = pointer(e);
            if (!point) return;
            e.currentTarget.focus();
            e.currentTarget.setPointerCapture(e.pointerId);
            gesture.current = { x: point[0], y: point[1], time: Date.now() };
          }}
          onPointerCancel={() => (gesture.current = null)}
          onPointerUp={(e) => {
            const p = gesture.current;
            gesture.current = null;
            const point = pointer(e);
            if (!p || !point) return;
            const [x, y] = point,
              dt = Math.max(40, Math.min(2000, Date.now() - p.time));
            send(
              Math.hypot(x - p.x, y - p.y) < 8 && dt < 450
                ? "tap " + x + " " + y
                : ["swipe", p.x, p.y, x, y, dt].join(" "),
            );
          }}
          onWheel={(e) => {
            if (
              !e.deltaY ||
              controls.current.some((s) => s.startsWith("swipe"))
            )
              return;
            const a = Math.floor(screen.h * 0.68),
              b = Math.floor(screen.h * 0.32),
              x = Math.floor(screen.w / 2);
            send(
              [
                "swipe",
                x,
                e.deltaY > 0 ? a : b,
                x,
                e.deltaY > 0 ? b : a,
                200,
              ].join(" "),
            );
          }}
          onKeyDown={(e) => {
            if (e.ctrlKey || e.metaKey || e.altKey) return;
            const code = codes[e.key];
            if (code || /^[a-zA-Z0-9@_.,+-]$/.test(e.key)) {
              e.preventDefault();
              e.stopPropagation();
              send(code ? "key " + code : "text " + e.key);
            }
          }}
        />
        {(!ready || error) && (
          <div className="fwMessage">
            {error ? (
              <>
                <strong>
                  {t(
                    "Aplikasi belum bisa ditampilkan",
                    "App could not be displayed",
                  )}
                </strong>
                <small>{failure?.message}</small>
                <code>{failure?.code}</code>
                {failure?.detail && (
                  <details>
                    <summary>{t("Detail teknis", "Technical details")}</summary>
                    <small>{failure.detail}</small>
                  </details>
                )}
                <button onClick={() => retry(revision + 1)}>
                  <RefreshCw />
                  {t("Coba lagi", "Retry")}
                </button>
              </>
            ) : (
              t("Membuka di HP…", "Opening on phone…")
            )}
          </div>
        )}
      </div>
      {!app.max && (
        <div
          className="fwHandle"
          onPointerDown={(e) => start(e, true)}
          onPointerMove={dragging}
          onLostPointerCapture={() => (drag.current = null)}
        />
      )}
    </div>
  );
}
