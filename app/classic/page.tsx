"use client";

import { useRef, useState } from "react";
import { Inter } from "next/font/google";
import ClassicSwitch from "../components/ClassicSwitch";
import ClassicTabs, { SAVED_CLASSIC_DRAG_TYPE } from "../components/ClassicTabs";
import { BookmarkIcon } from "../components/PlanTabs";
import ConfirmButton from "../components/ConfirmButton";
import PlanScenery from "../components/PlanScenery";
import SideTitle from "../components/SideTitle";
import TransitionLink from "../components/TransitionLink";
import { useJodoTransition } from "../components/TransitionProvider";
import {
  CLASSIC_PRESETS,
  activeClassic,
  addClassic,
  addClassicItem,
  addPendingToClassic,
  applySavedClassic,
  classicStatus,
  deleteClassic,
  deleteClassicItem,
  deleteSavedClassic,
  editClassicItem,
  formatMinutes,
  moveClassicItemsToPending,
  removePending,
  renameClassic,
  resetClassic,
  saveClassic,
  setClassicMinutes,
  setClassicNoTimer,
  startClassic,
  toggleClassicItem,
  useJodo,
  type ClassicItem,
  type ClassicList,
  type PendingItem,
  type SavedClassic,
} from "../lib/jodo";

const inter = Inter({ subsets: ["latin"], weight: ["400", "500", "600", "700", "800"] });

const noSpin =
  "[appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none";
const smallBtn = "whitespace-nowrap rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors";
const PENDING_DRAG_TYPE = "application/x-jodo-pending";

/**
 * Classic: a plain to-do list for low-effort stuff (laundry, dishes, errands).
 * No priorities, no per-task timers — type, Enter, type, Enter… then give the
 * whole list one time limit and strike it.
 */
export default function ClassicPage() {
  const state = useJodo();
  const list = activeClassic(state);
  const [justCreated, setJustCreated] = useState<string | null>(null);
  const [dropHere, setDropHere] = useState<null | "pending" | "saved">(null);
  const [savedOpen, setSavedOpen] = useState(false);
  const [justSaved, setJustSaved] = useState<string | null>(null); // list id, for the "Saved ✓" flash
  const { go } = useJodoTransition();
  const alreadySaved = state.savedClassics.some((x) => x.name.trim().toLowerCase() === list.name.trim().toLowerCase());

  function handleSave() {
    saveClassic(list.id);
    setJustSaved(list.id);
    setTimeout(() => setJustSaved((id) => (id === list.id ? null : id)), 1800);
  }

  const tabProps = {
    lists: state.classics,
    activeId: list.id,
    theme: "brown" as const,
    onNew: () => setJustCreated(addClassic()),
    saved: { count: state.savedClassics.length, open: savedOpen, onToggle: () => setSavedOpen((o) => !o) },
    onDropSaved: (id: string, listId?: string) => applySavedClassic(id, listId),
  };

  const status = classicStatus(list);
  const open = list.items.filter((i) => !i.done);
  const done = list.items.filter((i) => i.done);
  const canStrike = open.length > 0;

  function strike() {
    if (!canStrike) return;
    startClassic(list.id);
    go("/classic/strike", "slash");
  }

  return (
    <div data-dirt className={`${inter.className} flex min-h-screen bg-[#2a1c14] text-[#F2E9DC]`}>
      <PlanScenery />
      <SideTitle word="JOT" />

      <div data-dirt className="relative z-10 flex-1 min-w-0 pt-10 pb-44">
        <main data-dirt className="px-5 sm:px-10 max-w-3xl mx-auto">
          <div data-dirt>
            <ClassicSwitch current="jot" theme="brown" />
          </div>

          <div className="mt-4 lg:hidden">
            <ClassicTabs {...tabProps} layout="row" />
          </div>

          {savedOpen && (
            <SavedListsPanel saved={state.savedClassics} list={list} onClose={() => setSavedOpen(false)} />
          )}

          <div data-dirt className="mt-6 flex flex-wrap items-center gap-3">
            <div className="min-w-[10rem] flex-1">
              <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#93C5FD]">Classic</p>
              <ListName key={list.id} list={list} autoFocus={justCreated === list.id} />
            </div>
            <div className="flex flex-wrap items-center gap-2 sm:ml-auto">
              <button
                type="button"
                onClick={handleSave}
                disabled={list.items.length === 0}
                title={alreadySaved ? "Update the saved copy of this list" : "Save this list to reuse it any day"}
                className={`${smallBtn} flex items-center gap-1.5 disabled:opacity-40 ${
                  justSaved === list.id
                    ? "border-[#93C5FD] bg-[#1E3A8A] text-white"
                    : "border-[#6b4d38] text-[#d9c4aa] hover:border-[#93C5FD] hover:text-white"
                }`}
              >
                <BookmarkIcon className="w-3 h-3" />
                {justSaved === list.id ? "Saved ✓" : alreadySaved ? "Update saved" : "Save list"}
              </button>
              {done.length > 0 && (
                <button
                  type="button"
                  onClick={() => resetClassic(list.id)}
                  title="Untick everything to run this list again"
                  className={`${smallBtn} border-[#6b4d38] text-[#d9c4aa] hover:border-[#C9A27E]`}
                >
                  Untick all
                </button>
              )}
              {state.classics.length > 1 && (
                <ConfirmButton
                  label="Delete"
                  confirmLabel="Tap again to delete"
                  onConfirm={() => deleteClassic(list.id)}
                  className={`${smallBtn} border-transparent text-[#a88b72] hover:text-red-300`}
                  armedClassName="!border-red-400 !text-red-300"
                />
              )}
            </div>
          </div>
          <p className="mt-1 text-sm text-[#a88b72]">
            No priorities, no task timers. Just list it, give it one time limit (or none), and sweep.
          </p>

          {state.pending.length > 0 && <PendingPanel pending={state.pending} list={list} />}

          {/* drop a pending task or a saved list anywhere on the list to add it */}
          <div
            onDragOver={(e) => {
              const kind = e.dataTransfer.types.includes(PENDING_DRAG_TYPE)
                ? "pending"
                : e.dataTransfer.types.includes(SAVED_CLASSIC_DRAG_TYPE) && status !== "striking"
                  ? "saved"
                  : null;
              if (!kind) return;
              e.preventDefault();
              e.dataTransfer.dropEffect = "copy";
              setDropHere(kind);
            }}
            onDragLeave={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDropHere(null);
            }}
            onDrop={(e) => {
              const pendingId = e.dataTransfer.getData(PENDING_DRAG_TYPE);
              const savedId = e.dataTransfer.getData(SAVED_CLASSIC_DRAG_TYPE);
              setDropHere(null);
              if (pendingId) {
                e.preventDefault();
                addPendingToClassic([pendingId], list.id);
              } else if (savedId && status !== "striking") {
                e.preventDefault();
                applySavedClassic(savedId, list.id);
              }
            }}
            className={`relative rounded-2xl transition-shadow ${dropHere ? "ring-2 ring-[#93C5FD] ring-offset-4 ring-offset-[#2a1c14]" : ""}`}
          >
            {dropHere && (
              <div className="pointer-events-none absolute inset-x-0 -top-3 z-10 mx-auto w-fit rounded-full bg-[#93C5FD] px-3 py-1 text-xs font-bold text-[#1E3A8A]">
                {dropHere === "saved" ? `Drop to add its tasks to ${list.name}` : `Drop to add it to ${list.name}`}
              </div>
            )}
            <ListEditor key={`edit-${list.id}`} list={list} onStrike={strike} autoFocus={justCreated !== list.id} />
          </div>

          <p className="mt-6 text-center text-xs text-[#8a6e57]">
            Want this list inside a plan? Open{" "}
            <TransitionLink kind="warp" href="/plan" className="font-semibold text-[#d9c4aa] underline underline-offset-2 hover:text-white">
              Plan
            </TransitionLink>{" "}
            → <span className="font-semibold text-[#d9c4aa]">Classic lists</span> and drag it in.
          </p>
        </main>
      </div>

      <aside data-dirt className="relative z-[16] hidden lg:block w-60 xl:w-64 shrink-0">
        <div data-dirt className="sticky top-0 h-screen pl-2 pr-5 pt-10 pb-36">
          <ClassicTabs {...tabProps} layout="column" />
        </div>
      </aside>

      <div className="pointer-events-none fixed bottom-0 right-0 lg:right-60 xl:right-64 left-24 sm:left-28 z-[12] h-48 bg-gradient-to-t from-[#2a1c14] via-[#2a1c14]/90 to-transparent" />

      <div className="fixed bottom-0 right-0 lg:right-60 xl:right-64 left-24 sm:left-28 z-20 pb-6 px-6 sm:px-10">
        <div className="max-w-3xl mx-auto">
          {status === "striking" ? (
            <TransitionLink
              kind="slash"
              href="/classic/strike"
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#3B82F6] py-3.5 font-bold tracking-wide text-white transition-colors hover:bg-[#2563EB]"
            >
              Sweeping — back to it →
            </TransitionLink>
          ) : (
            <button
              type="button"
              onClick={strike}
              disabled={!canStrike}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#F2E9DC] py-3.5 font-bold tracking-wide text-[#2a1c14] transition-colors hover:bg-white disabled:pointer-events-none disabled:bg-[#4a3424] disabled:text-[#a88b72]"
            >
              {canStrike
                ? `Sweep this list — ${open.length} ${open.length === 1 ? "task" : "tasks"}${
                    list.noTimer ? ", no timer" : ` in ${formatMinutes(list.minutes || 30)}`
                  } →`
                : "Add a task to sweep this list"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

function ListName({ list, autoFocus }: { list: ClassicList; autoFocus: boolean }) {
  const [draft, setDraft] = useState(list.name);
  return (
    <input
      value={draft}
      autoFocus={autoFocus}
      onFocus={(e) => autoFocus && e.target.select()}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={() => renameClassic(list.id, draft)}
      onKeyDown={(e) => {
        if (e.key !== "Enter") return;
        e.currentTarget.blur();
        // straight on to listing tasks
        document.getElementById("classic-item-input")?.focus();
      }}
      aria-label="List name"
      placeholder="Name this list"
      className="w-full min-w-0 bg-transparent text-3xl font-extrabold tracking-tight placeholder:text-[#6b4d38] rounded-lg px-1 -mx-1 border border-transparent hover:border-[#5a4030] focus:border-[#C9A27E] focus:outline-none"
    />
  );
}

/** Step 1: type, Enter, type, Enter… Step 2: one time limit for the whole list. */
function ListEditor({ list, onStrike, autoFocus }: { list: ClassicList; onStrike: () => void; autoFocus: boolean }) {
  const [text, setText] = useState("");
  const [step, setStep] = useState<"items" | "time" | null>(null);
  const [lastAdded, setLastAdded] = useState<string | null>(null);
  const itemRef = useRef<HTMLInputElement>(null);
  const timeRef = useRef<HTMLInputElement>(null);

  const open = list.items.filter((i) => !i.done);
  const done = list.items.filter((i) => i.done);

  function add() {
    const clean = text.trim();
    if (!clean) return;
    addClassicItem(clean, list.id);
    setLastAdded(clean);
    setText("");
    itemRef.current?.focus();
  }

  function onItemKey(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key !== "Enter" || e.nativeEvent.isComposing) return;
    e.preventDefault();
    if (text.trim()) add();
    else if (list.items.length > 0) {
      // empty line → done listing, on to the time (blank means 30)
      timeRef.current?.focus();
      timeRef.current?.select();
    }
  }

  function onTimeKey(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key !== "Enter") return;
    e.preventDefault();
    if (!list.minutes && !list.noTimer) setClassicMinutes(30, list.id);
    onStrike();
  }

  const label = (s: typeof step) =>
    `flex flex-wrap items-center gap-2 text-xs font-semibold uppercase tracking-wider mb-2 transition-colors ${
      step === s ? "text-[#F2E9DC]" : "text-[#a88b72]"
    }`;
  const kbd = "whitespace-nowrap rounded border border-[#6b4d38] bg-[#2a1c14] px-1.5 py-0.5 font-mono text-[10px] normal-case tracking-normal text-[#F2E9DC]";

  return (
    <div
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setStep(null);
      }}
      className="mt-5 rounded-2xl border border-[#5a4030] bg-[#3a281c] p-4 sm:p-5 space-y-6"
    >
      {/* Step 1 — list it */}
      <div>
        <span className={label("items")}>
          1 · List it
          <span className="ml-auto flex items-center gap-1.5 normal-case tracking-normal font-normal text-[11px] text-[#C9A27E]">
            <kbd className={kbd}>Enter ↵</kbd> adds it and you keep typing
          </span>
        </span>
        <div className="flex gap-2">
          <input
            id="classic-item-input"
            ref={itemRef}
            autoFocus={autoFocus && list.items.length === 0}
            type="text"
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={onItemKey}
            onFocus={() => setStep("items")}
            enterKeyHint="next"
            placeholder={list.items.length === 0 ? "Laundry, dishes, buy groceries… one at a time" : "Next task…"}
            aria-label="Add a task"
            className="flex-1 min-w-0 rounded-lg border border-[#6b4d38] bg-[#2a1c14] px-4 py-3 text-base placeholder:text-[#8a6e57] focus:border-[#C9A27E] focus:outline-none"
          />
          <button
            type="button"
            onClick={add}
            disabled={!text.trim()}
            className="rounded-lg bg-[#F2E9DC] px-5 text-sm font-semibold text-[#2a1c14] transition-colors hover:bg-white disabled:opacity-40"
          >
            Add
          </button>
        </div>

        {list.items.length > 0 && (
          <ul className="mt-4 space-y-[3px]">
            {open.map((item, i) => (
              <ItemRow key={item.id} item={item} listId={list.id} fresh={item.text === lastAdded && i === open.length - 1} />
            ))}
            {done.map((item) => (
              <ItemRow key={item.id} item={item} listId={list.id} fresh={false} />
            ))}
          </ul>
        )}

        <p className="mt-3 flex flex-wrap items-center gap-1.5 text-xs text-[#a88b72]">
          {list.items.length === 0 ? (
            <>Type a task and hit <kbd className={kbd}>Enter ↵</kbd>. Repeat as fast as you like.</>
          ) : (
            <>
              Done listing? Hit <kbd className={kbd}>Enter ↵</kbd> on an empty line to set the time.
            </>
          )}
        </p>
      </div>

      {/* Step 2 — one time limit for everything */}
      <div>
        <span className={label("time")}>
          2 · Time for the whole list
          {step === "time" && (
            <span className="ml-auto flex items-center gap-1.5 normal-case tracking-normal font-normal text-[11px] text-[#C9A27E]">
              <kbd className={kbd}>Enter ↵</kbd> to start sweeping
            </span>
          )}
        </span>
        <div className="flex flex-wrap items-center gap-4">
          <label
            className={`flex items-baseline gap-2 rounded-xl border border-[#6b4d38] bg-[#2a1c14] px-4 py-2 transition-opacity focus-within:border-[#F2E9DC] focus-within:ring-2 focus-within:ring-[#C9A27E]/50 ${
              list.noTimer ? "opacity-40" : ""
            }`}
          >
            <input
              ref={timeRef}
              type="number"
              inputMode="numeric"
              enterKeyHint="go"
              min={1}
              max={1440}
              value={list.noTimer ? "" : list.minutes || ""}
              placeholder={list.noTimer ? "—" : "30"}
              onChange={(e) => setClassicMinutes(Number(e.target.value), list.id)}
              onKeyDown={onTimeKey}
              onFocus={() => setStep("time")}
              aria-label="Minutes for the whole list"
              className={`w-24 bg-transparent text-4xl font-extrabold tabular-nums text-[#F2E9DC] placeholder:text-[#6b4d38] focus:outline-none ${noSpin}`}
            />
            <span className="text-lg font-semibold text-[#a88b72]">min</span>
          </label>
          <button
            type="button"
            tabIndex={-1}
            aria-pressed={!!list.noTimer}
            onClick={() => setClassicNoTimer(!list.noTimer, list.id)}
            title="No time limit — just get it done today"
            className={`h-[3.75rem] rounded-xl border-2 px-4 text-base font-bold transition-colors ${
              list.noTimer
                ? "border-[#93C5FD] bg-[#93C5FD] text-[#1E3A8A]"
                : "border-dashed border-[#93C5FD]/60 text-[#93C5FD] hover:border-[#93C5FD] hover:bg-[#93C5FD]/10"
            }`}
          >
            ∞ No timer
          </button>
          <div className="flex flex-wrap gap-2">
            {CLASSIC_PRESETS.map((m) => (
              <button
                key={m}
                type="button"
                tabIndex={-1}
                onClick={() => setClassicMinutes(m, list.id)}
                className={`h-10 min-w-11 rounded-lg border px-3 text-sm font-semibold transition-colors ${
                  list.minutes === m && !list.noTimer
                    ? "border-[#F2E9DC] bg-[#F2E9DC] text-[#2a1c14]"
                    : "border-[#6b4d38] bg-transparent text-[#d9c4aa] hover:border-[#C9A27E]"
                }`}
              >
                {formatMinutes(m)}
              </button>
            ))}
          </div>
        </div>
        {open.length > 0 && list.noTimer && (
          <p className="mt-2 text-xs text-[#a88b72]">
            No time limit. Finish it whenever (by the end of the day, say). The clock just counts up.
          </p>
        )}
        {open.length > 0 && list.minutes > 0 && !list.noTimer && (
          <p className="mt-2 text-xs text-[#a88b72]">
            {open.length} {open.length === 1 ? "task" : "tasks"} in {formatMinutes(list.minutes)} — about{" "}
            {Math.max(1, Math.round(list.minutes / open.length))} min each, in any order.
          </p>
        )}
      </div>
    </div>
  );
}

/** A task on the list: tick it, click the text to edit, × to remove. */
function ItemRow({ item, listId, fresh }: { item: ClassicItem; listId: string; fresh: boolean }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(item.text);

  return (
    <li
      className={`group flex flex-wrap items-center gap-x-3 gap-y-1.5 rounded-lg border px-3 py-3 transition-colors sm:flex-nowrap sm:gap-4 sm:px-4 ${
        item.done ? "border-transparent bg-[#2f2017] text-[#8a6e57]" : "border-[#5a4030] bg-[#2a1c14] text-[#F2E9DC] hover:border-[#6b4d38]"
      } ${fresh ? "classic-pop" : ""}`}
    >
      <button
        type="button"
        role="checkbox"
        aria-checked={item.done}
        aria-label={`${item.done ? "Untick" : "Tick"} ${item.text}`}
        onClick={() => toggleClassicItem(item.id, listId)}
        className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 text-xs font-black transition-colors duration-500 ${
          item.done
            ? "border-green-600 bg-green-600 text-white"
            : "border-[#8a6e57] hover:border-[#60A5FA] hover:bg-[#3B82F6]/15"
        }`}
      >
        {item.done && <span className="check-pop">{item.moved ? "→" : "✓"}</span>}
      </button>
      {editing ? (
        <input
          autoFocus
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={() => {
            editClassicItem(item.id, draft, listId);
            setEditing(false);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") e.currentTarget.blur();
            if (e.key === "Escape") {
              setDraft(item.text);
              setEditing(false);
            }
          }}
          aria-label="Edit task"
          className="min-w-0 flex-1 rounded border border-[#C9A27E] bg-transparent px-1 text-lg focus:outline-none"
        />
      ) : (
        <button
          type="button"
          onClick={() => {
            setDraft(item.text);
            setEditing(true);
          }}
          title="Click to edit"
          className={`min-w-0 flex-1 text-left text-lg break-words ${item.done ? "line-through" : "font-medium"}`}
        >
          {item.text}
        </button>
      )}
      {/* phones: on its own line under the task, so the name keeps the full width */}
      {(item.moved || !item.done) && (
        <div className="order-last w-full pl-9 sm:order-none sm:w-auto sm:shrink-0 sm:pl-0">
          {item.moved && (
            <span className="shrink-0 rounded-full border border-[#93C5FD]/40 px-2 py-0.5 text-[11px] font-semibold text-[#93C5FD]">
              Moved
            </span>
          )}
          {!item.done && (
            <button
              type="button"
              onClick={() => moveClassicItemsToPending([item.id], listId)}
              title="Can't get to it today? Move it to Pending for another day"
              className="shrink-0 rounded-md border border-[#6b4d38] px-2 py-0.5 text-[11px] font-semibold text-[#a88b72] opacity-50 transition hover:border-[#93C5FD] hover:text-[#93C5FD] hover:opacity-100 group-hover:opacity-100"
            >
              For tmmr
            </button>
          )}
        </div>
      )}
      <button
        type="button"
        aria-label={`Remove ${item.text}`}
        onClick={() => deleteClassicItem(item.id, listId)}
        className="px-1 text-xl leading-none text-[#a88b72] opacity-40 transition hover:text-red-400 hover:opacity-100 group-hover:opacity-80"
      >
        ×
      </button>
    </li>
  );
}

function dayLabel(ts: number) {
  const d = new Date(ts);
  const today = new Date();
  const days = Math.round(
    (new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime() -
      new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()) /
      86_400_000,
  );
  if (days <= 0) return "today";
  if (days === 1) return "yesterday";
  return d.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });
}

/**
 * Tasks you didn't get to and moved to Pending. Add them to today's list (button or drag),
 * leave them waiting, or remove them.
 */
function PendingPanel({ pending, list }: { pending: PendingItem[]; list: ClassicList }) {
  const [open, setOpen] = useState(true);
  return (
    <section className="mt-5 rounded-2xl border border-[#93C5FD]/30 bg-[#1E3A8A]/15 p-4 sm:p-5">
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
          className="flex items-center gap-2 text-left"
        >
          <span className="text-xs font-bold uppercase tracking-wider text-[#93C5FD]">Pending · {pending.length}</span>
          <span className="text-[11px] text-[#93C5FD]/70">{open ? "▾" : "▸"}</span>
        </button>
        <span className="text-xs text-[#a88b72]">Not done on an earlier list. Do them today?</span>
        <button
          type="button"
          onClick={() => addPendingToClassic(pending.map((p) => p.id), list.id)}
          className="ml-auto rounded-lg bg-[#93C5FD] px-3 py-1.5 text-xs font-bold text-[#1E3A8A] transition-colors hover:bg-[#BFDBFE]"
        >
          Add all to {list.name}
        </button>
      </div>
      {open && (
        <>
          <ul className="mt-3 space-y-[3px]">
            {pending.map((p) => (
              <li
                key={p.id}
                draggable
                onDragStart={(e) => {
                  e.dataTransfer.setData(PENDING_DRAG_TYPE, p.id);
                  e.dataTransfer.effectAllowed = "copy";
                }}
                className="group flex cursor-grab items-center gap-2 rounded-lg border border-[#93C5FD]/25 bg-[#2a1c14] px-3 py-2.5 sm:gap-3 sm:px-4 active:cursor-grabbing"
              >
                <span aria-hidden="true" className="hidden select-none text-sm leading-none text-[#6b4d38] sm:block">⋮⋮</span>
                <div className="min-w-0 flex-1">
                  <p className="break-words font-medium">{p.text}</p>
                  <p className="text-[11px] text-[#8a6e57]">
                    from {p.from || "a list"} · {dayLabel(p.createdAt)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => addPendingToClassic([p.id], list.id)}
                  className="shrink-0 rounded-md border border-[#93C5FD]/50 px-2.5 py-1 text-xs font-semibold text-[#93C5FD] transition-colors hover:bg-[#93C5FD] hover:text-[#1E3A8A]"
                >
                  + Add
                </button>
                <button
                  type="button"
                  aria-label={`Remove ${p.text} from Pending`}
                  title="Remove from Pending"
                  onClick={() => removePending(p.id)}
                  className="shrink-0 px-1 text-xl leading-none text-[#a88b72] opacity-40 transition hover:text-red-400 hover:opacity-100 group-hover:opacity-80"
                >
                  ×
                </button>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-[11px] text-[#8a6e57]">
            Drag one onto the list below, tap + Add, or leave it here for later.
          </p>
        </>
      )}
    </section>
  );
}

/**
 * Reusable lists ("Weekly errands": laundry, dishes, groceries). Drag one onto a list to add
 * its tasks, onto "+ New list" for a fresh one, or tap a button.
 */
function SavedListsPanel({ saved, list, onClose }: { saved: SavedClassic[]; list: ClassicList; onClose: () => void }) {
  const canAdd = classicStatus(list) !== "striking";
  const [used, setUsed] = useState<{ id: string; how: "new" | "add" } | null>(null); // "Added ✓" flash
  function use(id: string, how: "new" | "add") {
    applySavedClassic(id, how === "add" ? list.id : undefined);
    setUsed({ id, how });
    setTimeout(() => setUsed((u) => (u?.id === id && u.how === how ? null : u)), 1600);
  }
  return (
    <section
      aria-label="Saved lists"
      className="mt-4 rounded-2xl border border-[#93C5FD]/30 bg-[#22170f]/95 p-4 sm:p-5 shadow-[0_20px_50px_rgba(0,0,0,0.35)]"
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 font-bold">
            <BookmarkIcon className="w-4 h-4 text-[#93C5FD]" /> Saved lists
          </h2>
          <p className="mt-0.5 text-sm text-[#a88b72]">
            Drag one onto a list to add its tasks, or onto “+ New list” for a fresh one. Using one never
            removes it — it stays here for every day you repeat it.
          </p>
        </div>
        <button type="button" onClick={onClose} aria-label="Close saved lists" className="text-xl leading-none text-[#8a6e57] hover:text-[#F2E9DC]">
          ×
        </button>
      </div>

      {saved.length === 0 ? (
        <p className="mt-4 rounded-xl border border-dashed border-[#5a4030] px-4 py-6 text-center text-sm text-[#a88b72]">
          Nothing saved yet. Build a list you repeat (like laundry, dishes, groceries), then hit{" "}
          <span className="font-semibold text-[#F2E9DC]">Save list</span>.
        </p>
      ) : (
        <ul className="mt-4 space-y-2">
          {saved.map((s) => (
            <li
              key={s.id}
              draggable
              onDragStart={(e) => {
                e.dataTransfer.setData(SAVED_CLASSIC_DRAG_TYPE, s.id);
                e.dataTransfer.setData("text/plain", s.name);
                e.dataTransfer.effectAllowed = "copy";
              }}
              className="group cursor-grab active:cursor-grabbing rounded-xl border border-[#5a4030] bg-[#3a281c] p-3 transition-colors hover:border-[#93C5FD]/60"
            >
              <div className="flex flex-wrap items-center gap-x-3 gap-y-2 sm:flex-nowrap">
                <span aria-hidden="true" className="hidden sm:block select-none text-[#6b4d38] group-hover:text-[#93C5FD]">
                  ⋮⋮
                </span>
                <div className="w-full min-w-0 sm:w-auto sm:flex-1">
                  <p className="truncate font-semibold">{s.name}</p>
                  <p className="text-xs text-[#a88b72]">
                    {s.items.length} {s.items.length === 1 ? "task" : "tasks"} ·{" "}
                    {s.noTimer ? "no timer" : s.minutes ? formatMinutes(s.minutes) : "no time set"}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => use(s.id, "new")}
                  className={`${smallBtn} ${
                    used?.id === s.id && used.how === "new"
                      ? "border-[#93C5FD] bg-[#1E3A8A] text-white"
                      : "border-[#F2E9DC] bg-[#F2E9DC] text-[#2a1c14] hover:bg-white"
                  }`}
                >
                  {used?.id === s.id && used.how === "new" ? "New list made ✓" : "Use as new list"}
                </button>
                {canAdd && (
                  <button
                    type="button"
                    onClick={() => use(s.id, "add")}
                    title={`Add these tasks to “${list.name}”`}
                    className={`${smallBtn} ${
                      used?.id === s.id && used.how === "add"
                        ? "border-[#93C5FD] bg-[#1E3A8A] text-white"
                        : "border-[#6b4d38] text-[#d9c4aa] hover:border-[#C9A27E]"
                    }`}
                  >
                    {used?.id === s.id && used.how === "add" ? "Added ✓" : "Add to this list"}
                  </button>
                )}
                <ConfirmButton
                  label="×"
                  confirmLabel="Delete?"
                  onConfirm={() => deleteSavedClassic(s.id)}
                  className="rounded-lg px-2 py-1 text-sm text-[#8a6e57] hover:text-red-300"
                  armedClassName="!text-red-300"
                />
              </div>
              <div className="mt-2 flex flex-wrap gap-1.5 sm:pl-7">
                {s.items.map((text, i) => (
                  <span key={i} className="rounded-md border border-[#5a4030] bg-[#2a1c14] px-2 py-0.5 text-[11px] font-semibold text-[#d9c4aa]">
                    {text}
                  </span>
                ))}
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
