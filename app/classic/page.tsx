"use client";

import { useRef, useState } from "react";
import { Inter } from "next/font/google";
import ClassicTabs from "../components/ClassicTabs";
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
  classicStatus,
  deleteClassic,
  deleteClassicItem,
  editClassicItem,
  formatMinutes,
  moveClassicItemsToPending,
  removePending,
  renameClassic,
  resetClassic,
  setClassicMinutes,
  setClassicNoTimer,
  startClassic,
  toggleClassicItem,
  useJodo,
  type ClassicItem,
  type ClassicList,
  type PendingItem,
} from "../lib/jodo";

const inter = Inter({ subsets: ["latin"], weight: ["400", "500", "600", "700", "800"] });

const noSpin =
  "[appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none";
const smallBtn = "rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors";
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
  const [dropHere, setDropHere] = useState(false);
  const { go } = useJodoTransition();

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
      <SideTitle word="CLASSIC" />

      <div data-dirt className="relative z-10 flex-1 min-w-0 pt-10 pb-44">
        <main data-dirt className="px-5 sm:px-10 max-w-3xl mx-auto">
          <div className="lg:hidden">
            <ClassicTabs
              lists={state.classics}
              activeId={list.id}
              theme="brown"
              layout="row"
              onNew={() => setJustCreated(addClassic())}
            />
          </div>

          <div data-dirt className="mt-6 flex flex-wrap items-center gap-3">
            <ListName key={list.id} list={list} autoFocus={justCreated === list.id} />
            <div className="ml-auto flex items-center gap-2">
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
            No priorities, no task timers. Just list it, give it one time limit (or none), and strike.
          </p>

          {state.pending.length > 0 && <PendingPanel pending={state.pending} list={list} />}

          {/* drop a pending task anywhere on the list to add it */}
          <div
            onDragOver={(e) => {
              if (!e.dataTransfer.types.includes(PENDING_DRAG_TYPE)) return;
              e.preventDefault();
              e.dataTransfer.dropEffect = "copy";
              setDropHere(true);
            }}
            onDragLeave={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDropHere(false);
            }}
            onDrop={(e) => {
              const id = e.dataTransfer.getData(PENDING_DRAG_TYPE);
              setDropHere(false);
              if (!id) return;
              e.preventDefault();
              addPendingToClassic([id], list.id);
            }}
            className={`relative rounded-2xl transition-shadow ${dropHere ? "ring-2 ring-[#93C5FD] ring-offset-4 ring-offset-[#2a1c14]" : ""}`}
          >
            {dropHere && (
              <div className="pointer-events-none absolute inset-x-0 -top-3 z-10 mx-auto w-fit rounded-full bg-[#93C5FD] px-3 py-1 text-xs font-bold text-[#1E3A8A]">
                Drop to add it to {list.name}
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
          <ClassicTabs
            lists={state.classics}
            activeId={list.id}
            theme="brown"
            layout="column"
            onNew={() => setJustCreated(addClassic())}
          />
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
              Striking — back to it →
            </TransitionLink>
          ) : (
            <button
              type="button"
              onClick={strike}
              disabled={!canStrike}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#F2E9DC] py-3.5 font-bold tracking-wide text-[#2a1c14] transition-colors hover:bg-white disabled:pointer-events-none disabled:bg-[#4a3424] disabled:text-[#a88b72]"
            >
              {canStrike
                ? `Strike this list — ${open.length} ${open.length === 1 ? "task" : "tasks"}${
                    list.noTimer ? ", no timer" : ` in ${formatMinutes(list.minutes || 30)}`
                  } →`
                : "Add a task to strike this list"}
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
      className="min-w-0 flex-1 bg-transparent text-3xl font-extrabold tracking-tight placeholder:text-[#6b4d38] rounded-lg px-1 -mx-1 border border-transparent hover:border-[#5a4030] focus:border-[#C9A27E] focus:outline-none"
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
  const kbd = "rounded border border-[#6b4d38] bg-[#2a1c14] px-1.5 py-0.5 font-mono text-[10px] normal-case tracking-normal text-[#F2E9DC]";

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
              <kbd className={kbd}>Enter ↵</kbd> to start striking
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
      className={`group flex items-center gap-4 rounded-lg border px-4 py-3 transition-colors ${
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
                className="group flex cursor-grab items-center gap-3 rounded-lg border border-[#93C5FD]/25 bg-[#2a1c14] px-4 py-2.5 active:cursor-grabbing"
              >
                <span aria-hidden="true" className="select-none text-sm leading-none text-[#6b4d38]">⋮⋮</span>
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
