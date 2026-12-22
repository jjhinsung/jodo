"use client";

import { useEffect, useRef, useState } from "react";
import { Inter } from "next/font/google";
import { BreakPicker, BreakTimer } from "../../components/Breaks";
import ClassicSwitch from "../../components/ClassicSwitch";
import ClassicTabs from "../../components/ClassicTabs";
import ConfirmButton from "../../components/ConfirmButton";
import { useFloat } from "../../components/FloatingTimer";
import { FloatIcon, PauseIcon } from "../../components/Icons";
import SideTitle from "../../components/SideTitle";
import TransitionLink from "../../components/TransitionLink";
import { useJodoTransition } from "../../components/TransitionProvider";
import {
  CLASSIC_PRESETS,
  activeClassic,
  addClassic,
  addClassicItem,
  classicClock,
  classicSecondsLeft,
  classicStatus,
  classicTookMinutes,
  formatClock,
  formatMinutes,
  mayAutoAct,
  moveClassicItemsToPending,
  moveRestToPending,
  pauseClassic,
  resetClassic,
  resumeClassic,
  setClassicMinutes,
  setClassicNoTimer,
  startClassic,
  stopClassic,
  toggleClassicItem,
  useJodo,
} from "../../lib/jodo";
import { useAlarm } from "../../lib/useAlarm";

const inter = Inter({ subsets: ["latin"], weight: ["400", "500", "600", "700", "800"] });

/** Strike a Classic list: one clock for the whole list, tick things off in any order. */
export default function ClassicStrike() {
  const state = useJodo();
  const list = activeClassic(state);
  const float = useFloat();
  const now = float.now;
  const alarm = useAlarm();
  const rung = useRef(new Set<string>());
  const { go } = useJodoTransition();
  const [askBreak, setAskBreak] = useState<string | null>(null); // the strike it was opened for
  const [extra, setExtra] = useState("");
  const [swept, setSwept] = useState<string[]>([]); // ticked here just now → play the green wash

  const status = classicStatus(list);
  const striking = status === "striking";
  const open = list.items.filter((i) => !i.done);
  const done = list.items.filter((i) => i.done);
  const pause = striking ? list.pause : undefined;
  const noTimer = !!list.noTimer;
  const left = classicSecondsLeft(list, now);
  const clock = classicClock(list, now); // counts up when there's no timer
  const over = striking && !noTimer && left < 0;
  const strikeKey = `${list.id}:${list.startedAt ?? 0}`;
  const choosingBreak = askBreak === strikeKey && striking && !pause;

  // ring once when the list's time runs out
  useEffect(() => {
    if (striking && !noTimer && !pause && left <= 0 && left > -5 && !rung.current.has(strikeKey)) {
      rung.current.add(strikeKey);
      alarm.ring();
    }
  });

  // the break is over: ring and get back to it
  useEffect(() => {
    if (pause && now >= pause.until && mayAutoAct()) {
      if (now - pause.until < 5000) alarm.ring();
      resumeClassic(list.id);
    }
  });

  function start() {
    alarm.unlock();
    startClassic(list.id);
  }

  function addExtra(e: React.FormEvent) {
    e.preventDefault();
    if (!extra.trim()) return;
    addClassicItem(extra, list.id);
    setExtra("");
  }

  const total = list.minutes * 60;
  const frac = total > 0 ? Math.max(0, Math.min(1, left / total)) : 0;

  return (
    <div className={`${inter.className} flex min-h-screen bg-neutral-950 text-neutral-100`}>
      <SideTitle word="SWEEP" />

      <div className="flex-1 min-w-0 pt-10 pb-32">
        <main className="px-5 sm:px-10 max-w-2xl mx-auto space-y-6">
          <div>
            <ClassicSwitch current="sweep" theme="black" />
          </div>

          <div className="lg:hidden">
            <ClassicTabs lists={state.classics} activeId={list.id} theme="black" layout="row" />
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="min-w-[10rem] flex-1">
              <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#93C5FD]">Classic</p>
              <h2 className="truncate text-3xl font-extrabold tracking-tight">{list.name}</h2>
            </div>
            {float.mode && (
              <button
                type="button"
                onClick={() => {
                  alarm.unlock();
                  float.toggle();
                }}
                aria-pressed={float.open}
                className={`flex shrink-0 items-center gap-2 rounded-xl border-2 px-4 py-2 text-sm font-bold transition-colors ${
                  float.open
                    ? "border-[#3B82F6] bg-[#3B82F6] text-white hover:bg-[#2563EB]"
                    : "border-neutral-600 text-neutral-200 hover:border-neutral-400"
                }`}
              >
                <FloatIcon /> {float.open ? "Floating" : "Float timer"}
              </button>
            )}
            {striking && !pause && (
              <button
                type="button"
                onClick={() => {
                  alarm.unlock();
                  setAskBreak(strikeKey);
                }}
                className="flex shrink-0 items-center gap-2 rounded-xl border-2 border-sky-400/70 px-4 py-2 text-sm font-bold text-sky-300 transition-colors hover:bg-sky-400 hover:text-neutral-950"
              >
                <PauseIcon /> Pause
              </button>
            )}
          </div>

          {/* ---- not started yet ---- */}
          {status !== "striking" && open.length > 0 && (
            <section className="rounded-2xl border border-neutral-800 bg-neutral-900 p-6">
              <p className="text-lg font-bold">
                {open.length} {open.length === 1 ? "task" : "tasks"}, one clock.
              </p>
              <p className="mt-1 text-sm text-neutral-400">How long for the whole list? Do them in any order.</p>
              <div className="mt-4 flex flex-wrap gap-2">
                {CLASSIC_PRESETS.map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setClassicMinutes(m, list.id)}
                    className={`h-10 min-w-12 rounded-lg border px-3 text-sm font-semibold transition-colors ${
                      list.minutes === m && !noTimer
                        ? "border-neutral-100 bg-neutral-100 text-neutral-950"
                        : "border-neutral-700 text-neutral-300 hover:border-neutral-500"
                    }`}
                  >
                    {formatMinutes(m)}
                  </button>
                ))}
                <button
                  type="button"
                  aria-pressed={noTimer}
                  onClick={() => setClassicNoTimer(!noTimer, list.id)}
                  className={`h-10 rounded-lg border px-3 text-sm font-semibold transition-colors ${
                    noTimer
                      ? "border-[#93C5FD] bg-[#93C5FD] text-[#1E3A8A]"
                      : "border-dashed border-[#93C5FD]/60 text-[#93C5FD] hover:border-[#93C5FD]"
                  }`}
                >
                  ∞ No timer
                </button>
              </div>
              <button
                type="button"
                autoFocus
                onClick={start}
                className="mt-5 w-full rounded-xl bg-[#3B82F6] py-3.5 font-extrabold text-white transition hover:brightness-110"
              >
                {noTimer ? "Start — no timer" : `Start the clock — ${formatMinutes(list.minutes || 30)}`}
              </button>
            </section>
          )}

          {/* ---- the clock for the whole list ---- */}
          {striking && (
            <section
              className={`rounded-2xl border-2 px-6 py-6 text-center transition-colors ${
                over ? "border-red-500 bg-red-600 text-white" : "border-[#3B82F6]/50 bg-[#1E3A8A]/30"
              }`}
            >
              <p className={`text-xs font-bold uppercase tracking-[0.25em] ${over ? "text-red-100" : "text-[#93C5FD]"}`}>
                {over
                  ? "Over time — keep going"
                  : pause
                    ? "Paused"
                    : noTimer
                      ? "No timer · time spent"
                      : "Left for the whole list"}
              </p>
              <p className="mt-2 font-mono text-6xl sm:text-7xl font-extrabold tabular-nums">{formatClock(clock)}</p>
              {!over && !noTimer && (
                <div className="mx-auto mt-4 h-2 max-w-md overflow-hidden rounded-full bg-neutral-800">
                  <div
                    className="h-full rounded-full bg-[#3B82F6]"
                    style={{ width: `${frac * 100}%`, transition: "width 1s linear" }}
                  />
                </div>
              )}
              <p className={`mt-3 text-sm ${over ? "text-red-100" : "text-neutral-300"}`}>
                <span className="font-bold">
                  {done.length} of {list.items.length}
                </span>{" "}
                done · {noTimer ? "no time limit, finish whenever" : `${formatMinutes(list.minutes)} for the whole list`}
              </p>
            </section>
          )}

          {/* ---- finished ---- */}
          {list.items.length > 0 && open.length === 0 && (
            <section className="rounded-2xl border border-green-800 bg-green-950 px-6 py-7 text-center">
              <p className="text-sm font-bold uppercase tracking-[0.25em] text-green-400">✓ List cleared</p>
              {list.items.some((i) => i.moved) && (
                <p className="mt-1 text-sm text-green-300">
                  {list.items.filter((i) => i.moved).length} moved for tmmr
                </p>
              )}
              {list.finishedAt !== undefined && noTimer && (
                <p className="mt-2 text-2xl font-extrabold text-green-100">Took {formatMinutes(classicTookMinutes(list))}</p>
              )}
              {list.finishedAt !== undefined && list.minutes > 0 && !noTimer && (
                <p className="mt-2 text-2xl font-extrabold text-green-100">
                  {classicTookMinutes(list)} min
                  <span className="text-base font-semibold text-green-300">
                    {" "}
                    {classicTookMinutes(list) <= list.minutes
                      ? `· ${list.minutes - classicTookMinutes(list)} min to spare`
                      : `· ${classicTookMinutes(list) - list.minutes} min over`}
                  </span>
                </p>
              )}
              <div className="mt-5 flex flex-wrap justify-center gap-2">
                <button
                  type="button"
                  onClick={() => resetClassic(list.id)}
                  className="rounded-lg bg-green-200 px-4 py-2 text-sm font-bold text-green-950 hover:bg-white"
                >
                  Run it again
                </button>
                <button
                  type="button"
                  onClick={() => {
                    addClassic();
                    go("/classic", "warp");
                  }}
                  className="rounded-lg border border-green-700 px-4 py-2 text-sm font-bold text-green-200 hover:border-green-400"
                >
                  New list
                </button>
              </div>
            </section>
          )}

          {/* ---- the list: ticked tasks turn green right where they are ---- */}
          {list.items.length > 0 && (
            <section>
              <h2 className="mb-3 text-sm font-extrabold uppercase tracking-[0.2em] text-[#93C5FD]">
                The list · <span className="text-green-400">{done.length}</span>/{list.items.length}
              </h2>
              <ul className="space-y-[3px]">
                {list.items.map((item) => (
                  <li key={item.id} className="group/row relative">
                    <button
                      type="button"
                      role="checkbox"
                      aria-checked={item.done}
                      onClick={() => {
                        if (!item.done) setSwept((ids) => [...ids, item.id]);
                        toggleClassicItem(item.id, list.id);
                      }}
                      title={item.moved ? "Moved for tmmr. Tap to bring it back" : item.done ? "Tap to untick" : undefined}
                      className={`group relative flex w-full items-center gap-4 overflow-hidden rounded-lg border px-4 py-3.5 text-left transition-colors duration-200 ${
                        item.done
                          ? "border-green-600 bg-green-700 text-white hover:bg-green-600"
                          : "border-neutral-800 bg-neutral-900 pr-28 hover:border-[#3B82F6]/70"
                      }`}
                    >
                      {/* on tick: the block flashes blue and a green wash sweeps over it */}
                      {item.done && swept.includes(item.id) && (
                        <span key={item.doneAt} aria-hidden="true" className="tick-sweep pointer-events-none absolute inset-0" />
                      )}
                      <span
                        className={`relative flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 text-xs font-black transition-colors duration-500 ${
                          item.done
                            ? "border-white bg-white text-green-700"
                            : "border-neutral-500 group-hover:border-[#60A5FA]"
                        }`}
                      >
                        {item.done && <span className="check-pop">{item.moved ? "→" : "✓"}</span>}
                      </span>
                      <span className="relative min-w-0 flex-1 text-lg font-medium break-words">{item.text}</span>
                      {item.moved && (
                        <span className="relative shrink-0 rounded-full bg-black/20 px-2.5 py-0.5 text-xs font-semibold text-green-50">
                          Moved
                        </span>
                      )}
                    </button>
                    {!item.done && (
                      <button
                        type="button"
                        onClick={() => moveClassicItemsToPending([item.id], list.id)}
                        title="Can't get to it today? Move it to Pending for another day"
                        className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md border border-neutral-700 px-2.5 py-1 text-xs font-semibold text-neutral-400 opacity-60 transition hover:border-[#93C5FD] hover:text-[#93C5FD] hover:opacity-100 group-hover/row:opacity-100"
                      >
                        For tmmr
                      </button>
                    )}
                  </li>
                ))}
              </ul>
              {open.length > 0 && done.length > 0 && (
                <button
                  type="button"
                  onClick={() => moveRestToPending(list.id)}
                  className="mt-3 w-full rounded-lg border border-dashed border-neutral-700 py-2.5 text-sm font-semibold text-neutral-400 transition-colors hover:border-[#93C5FD] hover:text-[#93C5FD]"
                >
                  Done for today? Move the {open.length} left to tmmr →
                </button>
              )}
              {striking && (
                <form onSubmit={addExtra} className="mt-3 flex gap-2">
                  <input
                    value={extra}
                    onChange={(e) => setExtra(e.target.value)}
                    placeholder="Something came up? Type it, Enter ↵"
                    aria-label="Add a task to this list"
                    className="min-w-0 flex-1 rounded-lg border border-neutral-800 bg-neutral-950 px-4 py-2.5 text-sm placeholder:text-neutral-600 focus:border-neutral-500 focus:outline-none"
                  />
                </form>
              )}
            </section>
          )}

          {list.items.length === 0 && (
            <div className="rounded-xl border border-dashed border-neutral-700 px-5 py-10 text-center text-neutral-400">
              <p>This list is empty.</p>
              <TransitionLink kind="slide" href="/classic" className="mt-3 inline-block font-semibold text-white underline underline-offset-4">
                List some tasks first
              </TransitionLink>
            </div>
          )}

          <div className="flex items-center justify-center gap-5 text-sm">
            <TransitionLink kind="slide" href="/classic" className="text-neutral-500 transition-colors hover:text-neutral-300">
              ← Back to Jot
            </TransitionLink>
            {striking && (
              <ConfirmButton
                label="End sweep"
                confirmLabel="Tap again to stop the clock"
                onConfirm={() => stopClassic(list.id)}
                className="text-neutral-500 transition-colors hover:text-red-300"
                armedClassName="!text-red-300 font-semibold"
              />
            )}
          </div>
        </main>
      </div>

      <aside className="hidden lg:block w-60 xl:w-64 shrink-0">
        <div className="sticky top-0 h-screen pl-2 pr-5 pt-10 pb-10">
          <ClassicTabs lists={state.classics} activeId={list.id} theme="black" layout="column" />
        </div>
      </aside>

      {choosingBreak && (
        <BreakPicker
          onPick={(m) => {
            pauseClassic(m, list.id);
            setAskBreak(null);
          }}
          onCancel={() => setAskBreak(null)}
          note="The list's clock freezes. When the break runs out, you're back on."
        />
      )}
      {pause && <BreakTimer pause={pause} now={now} thenPick={false} onResume={() => resumeClassic(list.id)} />}
    </div>
  );
}
