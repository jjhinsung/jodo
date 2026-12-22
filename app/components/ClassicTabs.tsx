"use client";

import { useState } from "react";
import { classicStatus, deleteClassic, setActiveClassic, type ClassicList } from "../lib/jodo";
import ConfirmButton from "./ConfirmButton";
import { BookmarkIcon } from "./PlanTabs";

/** Drag-and-drop type for a saved Classic list being dragged onto a list. */
export const SAVED_CLASSIC_DRAG_TYPE = "application/x-jodo-saved-classic";

const THEMES = {
  brown: {
    on: "bg-[#F2E9DC] text-[#2a1c14] border-[#F2E9DC]",
    off: "bg-[#3a281c]/80 text-[#d9c4aa] border-[#5a4030] hover:border-[#C9A27E]",
    countOn: "bg-[#2a1c14] text-[#F2E9DC]",
    countOff: "bg-[#5a4030] text-[#F2E9DC]",
    add: "border-[#6b4d38] text-[#a88b72] hover:text-[#F2E9DC] hover:border-[#C9A27E]",
    heading: "text-[#a88b72]",
    colOn: "bg-[#F2E9DC]/10 border-[#C9A27E]/50 text-[#F2E9DC]",
    colOff: "bg-transparent border-transparent text-[#d9c4aa] hover:bg-[#3a281c]/50 hover:text-[#F2E9DC]",
    colCount: "text-[#a88b72]",
    colSub: "text-[#8a6e57]",
    drop: "!border-[#93C5FD] !bg-[#1E3A8A]/60 !text-white",
  },
  black: {
    on: "bg-[#F2E9DC] text-neutral-950 border-[#F2E9DC]",
    off: "bg-neutral-900 text-neutral-300 border-neutral-800 hover:border-neutral-600",
    countOn: "bg-neutral-950 text-[#F2E9DC]",
    countOff: "bg-neutral-700 text-neutral-100",
    add: "border-neutral-700 text-neutral-400 hover:text-white hover:border-neutral-500",
    heading: "text-neutral-500",
    colOn: "bg-white/[0.07] border-neutral-600 text-white",
    colOff: "bg-transparent border-transparent text-neutral-400 hover:bg-white/[0.04] hover:text-neutral-200",
    colCount: "text-neutral-500",
    colSub: "text-neutral-600",
    drop: "!border-[#93C5FD] !bg-[#1E3A8A]/60 !text-white",
  },
};

type Props = {
  lists: ClassicList[];
  activeId: string;
  theme: keyof typeof THEMES;
  layout?: "row" | "column";
  onNew?: () => void;
  /** The "Saved lists" button. */
  saved?: { count: number; open: boolean; onToggle: () => void };
  /** A saved list was dropped: onto a list (listId) to add its tasks, or onto "+ New list". */
  onDropSaved?: (savedId: string, listId?: string) => void;
};

/** Every Classic list — the same sidebar as Plans: striking lists on top (blue), finished ones last (green). */
export default function ClassicTabs({ lists, activeId, theme, layout = "row", onNew, saved, onDropSaved }: Props) {
  const t = THEMES[theme];
  const col = layout === "column";
  const [over, setOver] = useState<string | null>(null); // list id, "new", or null

  const dropProps = (target: string, listId?: string) =>
    onDropSaved
      ? {
          onDragOver: (e: React.DragEvent) => {
            if (!e.dataTransfer.types.includes(SAVED_CLASSIC_DRAG_TYPE)) return;
            e.preventDefault();
            e.stopPropagation();
            e.dataTransfer.dropEffect = "copy";
            setOver(target);
          },
          onDragLeave: () => setOver((o) => (o === target ? null : o)),
          onDrop: (e: React.DragEvent) => {
            if (!e.dataTransfer.types.includes(SAVED_CLASSIC_DRAG_TYPE)) return;
            e.preventDefault();
            e.stopPropagation();
            setOver(null);
            onDropSaved(e.dataTransfer.getData(SAVED_CLASSIC_DRAG_TYPE), listId);
          },
        }
      : {};

  const rank = (c: ClassicList) => {
    const st = classicStatus(c);
    return st === "striking" ? 0 : st === "done" ? 2 : 1;
  };
  const ordered = col ? [...lists].sort((a, b) => rank(a) - rank(b)) : lists;

  const newButton = onNew && (
    <button
      type="button"
      onClick={onNew}
      {...dropProps("new")}
      className={`shrink-0 font-semibold transition-all ${
        col
          ? `w-full rounded-lg border border-transparent px-3 py-2 text-left text-sm ${t.colOff}`
          : `rounded-full border border-dashed px-4 py-2 text-sm ${t.add}`
      } ${over === "new" ? t.drop : ""}`}
    >
      {over === "new" ? "Drop for a new list" : "+ New list"}
    </button>
  );

  const savedButton = saved && (
    <button
      type="button"
      onClick={saved.onToggle}
      aria-expanded={saved.open}
      className={`shrink-0 flex items-center gap-1.5 border font-semibold transition-colors ${
        col
          ? `w-full rounded-lg px-3 py-2 text-sm ${saved.open ? t.colOn : t.colOff}`
          : `rounded-full px-4 py-2 text-sm ${saved.open ? t.on : t.off}`
      }`}
    >
      <BookmarkIcon className="w-3.5 h-3.5" />
      <span className={col ? "flex-1 text-left" : ""}>Saved lists</span>
      {saved.count > 0 &&
        (col ? (
          <span className={`text-[11px] font-normal ${t.colCount}`}>{saved.count}</span>
        ) : (
          <span className={`rounded-full px-1.5 text-[11px] leading-5 ${saved.open ? t.countOn : t.countOff}`}>
            {saved.count}
          </span>
        ))}
    </button>
  );

  const items = ordered.map((c) => {
    const on = c.id === activeId;
    const st = classicStatus(c);
    const left = c.items.filter((i) => !i.done).length;
    const dropOk = st !== "striking";
    const dropLook = dropOk && over === c.id ? t.drop : "";

    if (col) {
      const look =
        st === "striking"
          ? on
            ? "bg-[#3B82F6]/30 border-transparent text-white"
            : "bg-[#3B82F6]/15 border-transparent text-blue-100 hover:bg-[#3B82F6]/25"
          : st === "done"
            ? on
              ? "bg-green-500/20 border-transparent text-green-50"
              : "bg-green-500/10 border-transparent text-green-100/90 hover:bg-green-500/15"
            : on
              ? t.colOn
              : t.colOff;
      return (
        <div
          key={c.id}
          {...(dropOk ? dropProps(c.id, c.id) : {})}
          className={`group flex items-stretch rounded-lg border transition-all ${look} ${dropLook}`}
        >
          <button
            type="button"
            role="tab"
            aria-selected={on}
            onClick={() => setActiveClassic(c.id)}
            className="min-w-0 flex-1 py-2 pl-3 pr-1 text-left"
          >
            <span className="flex items-center gap-2">
              <span className="min-w-0 flex-1 truncate text-[15px] font-semibold">{c.name}</span>
              {left > 0 && (
                <span className={`shrink-0 text-xs tabular-nums ${st === "striking" ? "text-[#93C5FD]" : t.colCount}`}>
                  {left}
                </span>
              )}
              {st === "done" && <span className="shrink-0 text-xs text-green-400">✓</span>}
            </span>
            <span
              className={`mt-0.5 block truncate text-xs leading-4 ${
                st === "striking" ? "text-[#93C5FD]/80" : st === "done" ? "text-green-400/80" : t.colSub
              }`}
            >
              {c.items.length === 0
                ? "Empty"
                : st === "done"
                  ? "All done"
                  : `${left} left${c.noTimer ? " · no timer" : c.minutes ? ` · ${c.minutes} min` : ""}${st === "striking" ? " · sweeping" : ""}`}
            </span>
          </button>
          {lists.length > 1 && (
            <ConfirmButton
              label="×"
              confirmLabel="Delete?"
              ariaLabel={`Delete list ${c.name}`}
              onConfirm={() => deleteClassic(c.id)}
              className="shrink-0 self-center mr-1 rounded-md px-1.5 py-0.5 text-base leading-none opacity-40 transition hover:opacity-100 hover:text-red-400 group-hover:opacity-70 focus-visible:opacity-100"
              armedClassName="!opacity-100 !text-xs !font-bold bg-red-500/20 !text-red-300 px-2 py-1"
            />
          )}
        </div>
      );
    }

    return (
      <button
        key={c.id}
        type="button"
        role="tab"
        aria-selected={on}
        onClick={() => setActiveClassic(c.id)}
        {...(dropOk ? dropProps(c.id, c.id) : {})}
        className={`shrink-0 flex items-center gap-2 rounded-full border px-4 py-2 text-sm font-semibold transition-all ${
          on ? t.on : t.off
        } ${dropLook}`}
      >
        <span className="max-w-[10rem] truncate">{c.name}</span>
        {left > 0 && (
          <span className={`rounded-full px-1.5 text-[11px] leading-5 ${on ? t.countOn : t.countOff}`}>{left}</span>
        )}
      </button>
    );
  });

  if (col) {
    return (
      <nav aria-label="Classic lists" className="flex h-full min-h-0 flex-col gap-1">
        <div className="flex items-baseline justify-between px-3 pb-1">
          <h2 className={`text-xs font-bold uppercase tracking-[0.2em] ${t.heading}`}>Lists</h2>
          <span className={`text-xs ${t.heading}`}>{lists.length}</span>
        </div>
        {newButton}
        <div
          role="tablist"
          aria-orientation="vertical"
          aria-label="Classic lists"
          className="-mx-1 min-h-0 flex-1 space-y-1 overflow-y-auto rounded-lg px-1 py-1 [scrollbar-width:thin]"
        >
          {items}
        </div>
        {savedButton}
      </nav>
    );
  }

  return (
    <div className="flex flex-wrap items-start gap-2 sm:flex-nowrap">
      <div role="tablist" aria-label="Classic lists" className="flex w-full min-w-0 items-center sm:w-auto sm:flex-1 gap-2 overflow-x-auto pb-1">
        {items}
        {newButton}
      </div>
      {savedButton}
    </div>
  );
}
