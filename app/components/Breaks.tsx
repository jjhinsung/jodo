"use client";

import { useState } from "react";
import { DECIDE_SECONDS, formatClock, resumePlan, type Pause } from "../lib/jodo";

const BREAK_OPTIONS = [2, 5, 10, 15];

/** "How long are you pausing for?" */
export function BreakPicker({
  onPick,
  onCancel,
  cancelLabel = "Never mind, keep going",
  note = "Your timers freeze. When the break runs out, you're back on.",
}: {
  onPick: (min: number) => void;
  onCancel: () => void;
  cancelLabel?: string;
  note?: string;
}) {
  const [custom, setCustom] = useState("");
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center px-5">
      <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={onCancel} />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="break-title"
        className="relative w-full max-w-sm rounded-2xl border border-neutral-700 bg-neutral-900 p-6"
      >
        <h3 id="break-title" className="text-xl font-extrabold">
          How long are you pausing?
        </h3>
        <p className="mt-1 text-sm text-neutral-400">{note}</p>
        <div className="mt-5 grid grid-cols-4 gap-2">
          {BREAK_OPTIONS.map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => onPick(m)}
              className="rounded-xl border border-neutral-700 py-3 font-bold transition-colors hover:border-sky-400 hover:bg-sky-400 hover:text-neutral-950"
            >
              {m}
              <span className="block text-[11px] font-medium opacity-70">min</span>
            </button>
          ))}
        </div>
        <form
          className="mt-3 flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            const m = Number(custom);
            if (m > 0) onPick(Math.min(m, 120));
          }}
        >
          <input
            type="number"
            min={1}
            max={120}
            value={custom}
            onChange={(e) => setCustom(e.target.value)}
            placeholder="Other (min)"
            className="min-w-0 flex-1 rounded-lg border border-neutral-700 bg-neutral-950 px-3 py-2 text-sm focus:border-sky-400 focus:outline-none"
          />
          <button
            type="submit"
            disabled={!(Number(custom) > 0)}
            className="rounded-lg bg-sky-400 px-4 text-sm font-bold text-neutral-950 disabled:opacity-40"
          >
            Start break
          </button>
        </form>
        <button type="button" onClick={onCancel} className="mt-4 w-full text-sm text-neutral-500 hover:text-neutral-300">
          {cancelLabel}
        </button>
      </div>
    </div>
  );
}

/** Big PAUSED pop-up over a slightly darkened page, with the break's time left. */
export function BreakTimer({
  pause,
  now,
  thenPick,
  onResume = resumePlan,
}: {
  pause: Pause;
  now: number;
  thenPick: boolean;
  /** ends the break early (a plan's break by default) */
  onResume?: () => void;
}) {
  const total = Math.max(1, Math.round((pause.until - pause.startedAt) / 1000));
  const remaining = Math.max(0, Math.round((pause.until - now) / 1000));
  const frac = remaining / total;
  const urgent = remaining <= 10;
  const warning = remaining <= 30;
  const color = urgent ? "#ef4444" : warning ? "#facc15" : "#7dd3fc";

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 px-5 backdrop-blur-[2px]">
      <div
        role="status"
        aria-live="polite"
        className="paused-pop w-full max-w-md rounded-3xl border-2 border-sky-400/50 bg-neutral-950/90 px-8 py-9 text-center shadow-[0_30px_80px_rgba(0,0,0,0.6)]"
      >
        <p className="paused-pulse text-6xl sm:text-7xl font-black tracking-[0.08em] text-sky-300">PAUSED</p>

        <p
          className={`mt-5 font-mono text-6xl font-extrabold tabular-nums ${urgent ? "animate-pulse" : ""}`}
          style={{ color }}
        >
          {formatClock(remaining)}
        </p>
        <p className="mt-1 text-sm font-semibold uppercase tracking-[0.25em] text-neutral-400">left on your break</p>

        <div className="mt-6 h-2 overflow-hidden rounded-full bg-neutral-800">
          <div
            className="h-full rounded-full"
            style={{ width: `${frac * 100}%`, background: color, transition: "width 1s linear, background 0.3s" }}
          />
        </div>

        <p className="mt-5 text-neutral-300">
          {urgent ? "Almost time. Get ready." : warning ? "Wrap it up — break's nearly over." : "Breathe. Water. Stretch. The clock is running."}
        </p>
        {thenPick && (
          <p className="mt-3 text-sm text-neutral-400">
            When it ends you&apos;ll pick your next task — you get {DECIDE_SECONDS / 60} minute before one is picked for you.
          </p>
        )}
        <button
          type="button"
          onClick={() => onResume()}
          className="mt-6 rounded-xl bg-[#F2E9DC] px-6 py-3 font-bold text-neutral-950 transition-colors hover:bg-white"
        >
          {thenPick ? "I'm back — pick my next task" : "I'm back — resume now"}
        </button>
      </div>
    </div>
  );
}
