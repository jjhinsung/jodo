import { useSyncExternalStore, type CSSProperties } from "react";
import { accountsEnabled } from "./sync/enabled";

export type Status = "todo" | "active" | "done";

export type Task = {
  id: string;
  action: string;
  priority: number; // 1 (high) – 3 (low)
  minutes: number; // the timer: Strike counts down from this
  status: Status;
  createdAt: number;
  startedAt?: number;
  completedAt?: number;
  pausedMs?: number; // time spent on breaks while this task was running
  /** A Classic list dropped into a plan: tick these off; ticking the last one finishes the task. */
  checklist?: ClassicItem[];
};

/** One line on a Classic list ("Laundry"). */
export type ClassicItem = {
  id: string;
  text: string;
  done: boolean;
  doneAt?: number;
  moved?: boolean; // not done today — sent to Pending (shows as handled on this list)
};

/** A Classic task you didn't get to and moved to Pending, waiting to go on another day's list. */
export type PendingItem = {
  id: string;
  text: string;
  from: string; // the list it came from ("Errands")
  listId?: string;
  itemId?: string; // the item it came from, so unticking it there takes it back out of Pending
  createdAt: number;
};

/**
 * A Classic list: a plain to-do list for errands. No priorities, no per-task timers —
 * just items and one time limit for the whole list.
 */
export type ClassicList = {
  id: string;
  name: string;
  items: ClassicItem[];
  minutes: number; // time for the whole list (0 = not set yet)
  noTimer?: boolean; // no time limit: the clock just counts up
  startedAt?: number; // striking since
  pausedMs?: number; // time spent on breaks while striking
  pause?: { startedAt: number; until: number };
  finishedAt?: number; // every item ticked off while striking
  createdAt: number;
};

/**
 * A break: every running timer in the plan is frozen until `until`.
 * `thenNext` = a between-tasks break: when it ends you're back to picking your next task
 * (with the one-minute clock running again).
 */
export type Pause = { startedAt: number; until: number; thenNext?: boolean };

/** A separate list, e.g. "Clean the house" or "Homework". */
export type Plan = {
  id: string;
  name: string;
  tasks: Task[];
  /** Once you go Strike, the plan is locked in — no edits until every task is done. */
  locked: boolean;
  pause?: Pause;
  /**
   * Just finished a task (or a break ended): a short countdown to pick a task or take a break.
   * Pick neither and a random task starts for you.
   * `picking` = they chose Continue and are now picking their next task — the same clock keeps running.
   */
  between?: { at: number; picking?: boolean };
  /** Seed for the random order Strike shows tasks in (new shuffle each time you lock in). */
  shuffle?: number;
  createdAt: number;
};

/** A reusable plan ("Morning routine") you can drop back in any day. */
export type SavedTask = { action: string; priority: number; minutes: number; checklist?: string[] };
export type SavedPlan = { id: string; name: string; tasks: SavedTask[]; createdAt: number };
/** A reusable Classic list ("Weekly errands") you can bring back any day. */
export type SavedClassic = { id: string; name: string; items: string[]; minutes: number; noTimer?: boolean; createdAt: number };

export type JodoState = {
  plans: Plan[];
  activePlanId: string;
  visibleCount: number; // how many "next" tasks Strike shows (default 3)
  multitask: boolean; // allow several tasks in progress at once
  saved: SavedPlan[];
  classics: ClassicList[];
  activeClassicId: string;
  pending: PendingItem[];
  savedClassics: SavedClassic[];
};

/** After finishing a task (or a break) you get this long to pick — otherwise a random task starts. */
export const DECIDE_SECONDS = 60;

export const PRIORITIES = [1, 2, 3];
export const PRIORITY_LABELS: Record<number, string> = { 1: "High", 2: "Medium", 3: "Low" };

// priority colours: 1 High = deep navy, 2 Medium = royal blue, 3 Low = pale ice blue
// bg = block colour, fg = main text on it, sub = softer secondary text on it
export const PRIORITY_COLORS: Record<number, { bg: string; fg: string; sub: string }> = {
  1: { bg: "#1E3A8A", fg: "#EFF6FF", sub: "#BFDBFE" },
  2: { bg: "#3B82F6", fg: "#FFFFFF", sub: "#DBEAFE" },
  3: { bg: "#93C5FD", fg: "#0B1E44", sub: "#1E3A8A" },
};

export function priorityStyle(p: number): CSSProperties {
  const c = PRIORITY_COLORS[p] ?? PRIORITY_COLORS[2];
  return { backgroundColor: c.bg, borderColor: c.bg, color: c.fg };
}
export const DEFAULT_TIMER = 15; // minutes
export const TIMER_PRESETS = [5, 10, 15, 25, 45, 60];
/** Time for a whole Classic list */
export const CLASSIC_PRESETS = [15, 30, 45, 60, 90, 120];
export const DEFAULT_CLASSIC_MINUTES = 30;

// Older saves sized tasks by class (A/B/C…) instead of minutes.
const OLD_CLASS_MINUTES: Record<string, number> = { A: 10, B: 20, C: 60, D: 60, E: 60 };

/** Seconds past the deadline after which a CRITICAL task starts flashing. */
export const FLASH_AFTER_SECONDS = 30 * 60;

const KEY = "jodo-state-v2";
const OLD_KEYS = ["jodo-state", "jodo-tasks"]; // single-list versions
/** Who this browser is signed in as. Their data lives under its own key; the guest keeps KEY. */
export const ACCOUNT_KEY = "jodo-account";

const DEFAULT_PLAN: Plan = { id: "default", name: "Today", tasks: [], locked: false, createdAt: 0 };
const DEFAULT_CLASSIC: ClassicList = { id: "classic-default", name: "Errands", items: [], minutes: 0, createdAt: 0 };
const EMPTY: JodoState = {
  plans: [DEFAULT_PLAN],
  activePlanId: "default",
  visibleCount: 3,
  multitask: false,
  saved: [],
  classics: [DEFAULT_CLASSIC],
  activeClassicId: DEFAULT_CLASSIC.id,
  pending: [],
  savedClassics: [],
};

// ---------- parsing / migration ----------

function normalizeTask(raw: unknown): Task | null {
  if (!raw || typeof raw !== "object") return null;
  const t = raw as Record<string, unknown>;
  if (typeof t.id !== "string" || typeof t.action !== "string") return null;

  const minutesNum = Number(t.minutes ?? t.allotment);
  const minutes =
    minutesNum > 0 ? Math.round(minutesNum) : (OLD_CLASS_MINUTES[String(t.time)] ?? DEFAULT_TIMER);
  const status: Status = t.status === "active" || t.status === "done" ? t.status : "todo";

  return {
    id: t.id,
    action: t.action,
    priority: Math.min(3, Math.max(1, Number(t.priority) || 2)), // old 4s and 5s become 3 (low)
    minutes,
    status,
    createdAt: Number(t.createdAt) || 0,
    startedAt: typeof t.startedAt === "number" ? t.startedAt : undefined,
    completedAt: typeof t.completedAt === "number" ? t.completedAt : undefined,
    pausedMs: typeof t.pausedMs === "number" ? t.pausedMs : undefined,
    checklist: Array.isArray(t.checklist) ? normalizeItems(t.checklist) : undefined,
  };
}

function normalizeItems(list: unknown): ClassicItem[] {
  if (!Array.isArray(list)) return [];
  return list
    .filter((i): i is Record<string, unknown> => Boolean(i) && typeof i === "object")
    .filter((i) => typeof i.id === "string" && typeof i.text === "string")
    .map((i) => ({
      id: String(i.id),
      text: String(i.text),
      done: Boolean(i.done),
      doneAt: typeof i.doneAt === "number" ? i.doneAt : undefined,
      moved: i.moved === true ? true : undefined,
    }));
}

function normalizePending(list: unknown): PendingItem[] {
  if (!Array.isArray(list)) return [];
  return list
    .filter((i): i is Record<string, unknown> => Boolean(i) && typeof i === "object")
    .filter((i) => typeof i.id === "string" && typeof i.text === "string")
    .map((i) => ({
      id: String(i.id),
      text: String(i.text),
      from: typeof i.from === "string" ? i.from : "",
      listId: typeof i.listId === "string" ? i.listId : undefined,
      itemId: typeof i.itemId === "string" ? i.itemId : undefined,
      createdAt: Number(i.createdAt) || 0,
    }));
}

function normalizeClassic(raw: unknown): ClassicList | null {
  if (!raw || typeof raw !== "object") return null;
  const c = raw as Record<string, unknown>;
  if (typeof c.id !== "string") return null;
  const pause = c.pause as { startedAt?: unknown; until?: unknown } | undefined;
  return {
    id: c.id,
    name: typeof c.name === "string" && c.name.trim() ? c.name : "Untitled",
    items: normalizeItems(c.items),
    minutes: Math.max(0, Math.round(Number(c.minutes)) || 0),
    noTimer: c.noTimer === true ? true : undefined,
    startedAt: typeof c.startedAt === "number" ? c.startedAt : undefined,
    pausedMs: typeof c.pausedMs === "number" ? c.pausedMs : undefined,
    pause:
      pause && typeof pause.startedAt === "number" && typeof pause.until === "number"
        ? { startedAt: pause.startedAt, until: pause.until }
        : undefined,
    finishedAt: typeof c.finishedAt === "number" ? c.finishedAt : undefined,
    createdAt: Number(c.createdAt) || 0,
  };
}

function normalizeTasks(list: unknown): Task[] {
  return Array.isArray(list) ? list.map(normalizeTask).filter((t): t is Task => t !== null) : [];
}

function normalizePlan(raw: unknown): Plan | null {
  if (!raw || typeof raw !== "object") return null;
  const p = raw as Record<string, unknown>;
  if (typeof p.id !== "string") return null;
  const pause = p.pause as Pause | undefined;
  const between = p.between as { at?: unknown; picking?: unknown } | undefined;
  return {
    id: p.id,
    name: typeof p.name === "string" && p.name.trim() ? p.name : "Untitled",
    tasks: normalizeTasks(p.tasks),
    locked: Boolean(p.locked),
    pause:
      pause && typeof pause.startedAt === "number" && typeof pause.until === "number"
        ? { startedAt: pause.startedAt, until: pause.until, thenNext: Boolean(pause.thenNext) || undefined }
        : undefined,
    between:
      between && typeof between.at === "number"
        ? { at: between.at, picking: Boolean(between.picking) || undefined }
        : undefined,
    shuffle: typeof p.shuffle === "number" ? p.shuffle : undefined,
    createdAt: Number(p.createdAt) || 0,
  };
}

function normalizeSaved(raw: unknown): SavedPlan | null {
  if (!raw || typeof raw !== "object") return null;
  const s = raw as Record<string, unknown>;
  if (typeof s.id !== "string") return null;
  const tasks = (Array.isArray(s.tasks) ? s.tasks : [])
    .filter((t): t is Record<string, unknown> => Boolean(t) && typeof (t as SavedTask).action === "string")
    .map((t) => ({
      action: String(t.action),
      priority: Math.min(3, Math.max(1, Number(t.priority) || 2)),
      minutes: Math.max(1, Math.round(Number(t.minutes)) || DEFAULT_TIMER),
      checklist: Array.isArray(t.checklist) ? t.checklist.map(String) : undefined,
    }));
  return {
    id: s.id,
    name: typeof s.name === "string" && s.name.trim() ? s.name : "Untitled",
    tasks,
    createdAt: Number(s.createdAt) || 0,
  };
}

function normalizeSavedClassic(raw: unknown): SavedClassic | null {
  if (!raw || typeof raw !== "object") return null;
  const s = raw as Record<string, unknown>;
  if (typeof s.id !== "string") return null;
  return {
    id: s.id,
    name: typeof s.name === "string" && s.name.trim() ? s.name : "Untitled",
    items: (Array.isArray(s.items) ? s.items : []).filter((t): t is string => typeof t === "string" && t.trim() !== ""),
    minutes: Math.max(0, Math.round(Number(s.minutes)) || 0),
    noTimer: s.noTimer ? true : undefined,
    createdAt: Number(s.createdAt) || 0,
  };
}

function settings(data: Record<string, unknown> | null) {
  const count = Number(data?.visibleCount);
  const parsed = Array.isArray(data?.classics)
    ? data.classics.map(normalizeClassic).filter((c: ClassicList | null): c is ClassicList => c !== null)
    : [];
  const classics = parsed.length > 0 ? parsed : EMPTY.classics;
  const activeClassicId = classics.some((c: ClassicList) => c.id === data?.activeClassicId)
    ? String(data?.activeClassicId)
    : classics[0].id;
  return {
    classics,
    activeClassicId,
    pending: normalizePending(data?.pending),
    savedClassics: Array.isArray(data?.savedClassics)
      ? data.savedClassics.map(normalizeSavedClassic).filter((x: SavedClassic | null): x is SavedClassic => x !== null)
      : [],
    visibleCount: count >= 1 ? Math.min(3, Math.round(count)) : 3,
    multitask: Boolean(data?.multitask),
    saved: Array.isArray(data?.saved)
      ? data.saved.map(normalizeSaved).filter((s: SavedPlan | null): s is SavedPlan => s !== null)
      : [],
  };
}

function parseCurrent(raw: string): JodoState {
  try {
    const data = JSON.parse(raw);
    const plans = Array.isArray(data?.plans)
      ? data.plans.map(normalizePlan).filter((p: Plan | null): p is Plan => p !== null)
      : [];
    if (plans.length === 0) return { ...EMPTY, ...settings(data), plans: EMPTY.plans };
    const activePlanId = plans.some((p: Plan) => p.id === data.activePlanId) ? data.activePlanId : plans[0].id;
    return { plans, activePlanId, ...settings(data) };
  } catch {
    return EMPTY;
  }
}

/** Earlier versions had one flat list of tasks — it becomes the "Today" plan. */
function parseOld(raw: string): JodoState {
  try {
    const data = JSON.parse(raw);
    const tasks = normalizeTasks(Array.isArray(data) ? data : data?.tasks);
    const plan: Plan = { ...DEFAULT_PLAN, tasks, locked: tasks.some((t) => t.status === "active") };
    return { plans: [plan], activePlanId: plan.id, ...settings(Array.isArray(data) ? null : data) };
  } catch {
    return EMPTY;
  }
}

function read(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

// ---------- the store ----------

// Snapshots must be referentially stable between changes, so cache by the raw string.
let cache: { key: string | undefined; state: JodoState } = { key: undefined, state: EMPTY };
const listeners = new Set<() => void>();
const changeListeners = new Set<() => void>(); // edits made in this tab, for sync

export type RememberedAccount = { uid: string; email: string | null; provider: "password" | "google" };

export function rememberedAccount(): RememberedAccount | null {
  if (!accountsEnabled) return null;
  try {
    const a = JSON.parse(read(ACCOUNT_KEY) ?? "null");
    return a && typeof a.uid === "string" ? a : null;
  } catch {
    return null;
  }
}

/** Where a user's state is saved (null = guest). */
export function stateKey(uid: string | null): string {
  return uid === null ? KEY : `${KEY}:u:${uid}`;
}

function currentKey() {
  return stateKey(rememberedAccount()?.uid ?? null);
}

function getSnapshot(): JodoState {
  const key = currentKey();
  const raw = read(key);
  if (raw !== null) {
    if (cache.key !== raw) cache = { key: raw, state: parseCurrent(raw) };
    return cache.state;
  }
  if (key !== KEY) return EMPTY; // old saves belong to the guest only
  const old = OLD_KEYS.map(read).find((r) => r !== null) ?? null;
  const oldKey = `old:${old ?? ""}`;
  if (cache.key !== oldKey) cache = { key: oldKey, state: old ? parseOld(old) : EMPTY };
  return cache.state;
}

function getServerSnapshot(): JodoState {
  return EMPTY;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  const onStorage = (e: StorageEvent) => {
    if (e.key === null || e.key === ACCOUNT_KEY || e.key === currentKey()) listener();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

function update(fn: (s: JodoState) => JodoState) {
  const prev = getSnapshot();
  const next = fn(prev);
  if (next === prev) return;
  const raw = JSON.stringify(next);
  try {
    localStorage.setItem(currentKey(), raw);
  } catch {
    /* storage unavailable — keep going in memory */
  }
  cache = { key: raw, state: next };
  listeners.forEach((l) => l());
  changeListeners.forEach((l) => l());
}

// ---------- holding automatic changes until the copy here is current ----------

const WAIT = 5000;
let waitingSince = Date.now(); // page load, or the last time this page may have fallen behind
let heard = false; // from the server, since then
let beat = Date.now();
const staleListeners = new Set<() => void>();

/** This page may be out of date (long hidden or asleep): wait for the server again. */
export function fellBehind() {
  waitingSince = beat = Date.now();
  heard = false;
  staleListeners.forEach((l) => l());
}

export function heardFromServer() {
  heard = true;
}

export function onFellBehind(listener: () => void) {
  staleListeners.add(listener);
  return () => {
    staleListeners.delete(listener);
  };
}

/** Call often: a long gap between calls means the computer slept. */
export function keepBeat() {
  const now = Date.now();
  const limit = document.visibilityState === "hidden" ? 90_000 : 30_000; // hidden tabs tick slowly
  const slept = now - beat > limit;
  beat = now;
  if (slept) fellBehind();
}

/**
 * May the app change things on its own (start a task, end a break)? Signed in, that waits for the
 * server so a stale copy can't override another device — never offline, never more than 5 seconds.
 */
export function mayAutoAct(): boolean {
  if (!rememberedAccount()) return true;
  keepBeat();
  return heard || !navigator.onLine || Date.now() - waitingSince >= WAIT;
}

// ---------- for account sync (app/lib/sync) ----------

export function emptyState(): JodoState {
  return EMPTY;
}

/** Read a saved state back; null if it isn't one (so sync never mistakes junk for "all deleted"). */
export function parseState(raw: string): JodoState | null {
  try {
    const data = JSON.parse(raw);
    return Array.isArray(data?.plans) && Array.isArray(data?.classics) ? parseCurrent(raw) : null;
  } catch {
    return null;
  }
}

/** The saved state of the guest (null) or of one account. */
export function readState(uid: null): JodoState;
export function readState(uid: string): JodoState | null;
export function readState(uid: string | null): JodoState | null {
  const raw = read(stateKey(uid));
  if (uid !== null) return raw === null ? null : parseState(raw);
  if (raw !== null) return parseCurrent(raw);
  const old = OLD_KEYS.map(read).find((r) => r !== null);
  return old ? parseOld(old) : EMPTY;
}

/** Replace a saved state. Throws if storage won't take it. */
export function writeState(uid: string | null, state: JodoState) {
  localStorage.setItem(stateKey(uid), JSON.stringify(state));
  refresh();
}

/** Re-render everything, e.g. after the signed-in account changed in this tab. */
export function refresh() {
  listeners.forEach((l) => l());
}

export function onLocalChange(listener: () => void) {
  changeListeners.add(listener);
  return () => {
    changeListeners.delete(listener);
  };
}

/** Change one plan (the active one unless an id is given). Return the same plan to skip. */
function updatePlan(fn: (p: Plan, s: JodoState) => Plan, planId?: string) {
  update((s) => {
    const id = planId ?? s.activePlanId;
    const plan = s.plans.find((p) => p.id === id);
    if (!plan) return s;
    const next = fn(plan, s);
    if (next === plan) return s;
    return { ...s, plans: s.plans.map((p) => (p.id === id ? next : p)) };
  });
}

/** Read everything; re-renders on any change (including other tabs). */
export function useJodo(): JodoState {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}

export function activePlan(s: JodoState): Plan {
  return s.plans.find((p) => p.id === s.activePlanId) ?? s.plans[0];
}

// ---------- plan actions ----------

export function addPlan(name = "New plan"): string {
  const plan: Plan = { id: crypto.randomUUID(), name, tasks: [], locked: false, createdAt: Date.now() };
  update((s) => ({ ...s, plans: [...s.plans, plan], activePlanId: plan.id }));
  return plan.id;
}

export function setActivePlan(id: string) {
  update((s) => (s.activePlanId === id ? s : { ...s, activePlanId: id }));
}

export function renamePlan(id: string, name: string) {
  const clean = name.trim() || "Untitled";
  updatePlan((p) => (p.name === clean ? p : { ...p, name: clean }), id);
}

export function deletePlan(id: string) {
  update((s) => {
    if (s.plans.length <= 1) return s;
    const plans = s.plans.filter((p) => p.id !== id);
    return { ...s, plans, activePlanId: s.activePlanId === id ? plans[0].id : s.activePlanId };
  });
}

/** Wipe a plan clean — the only way out of a locked plan before it's done. */
export function resetPlan(id: string) {
  updatePlan((p) => ({ ...p, tasks: [], locked: false, pause: undefined, between: undefined }), id);
}

/** Commit to a plan: from now on it can't be edited until every task is done. */
export function lockPlan(id: string) {
  updatePlan(
    (p) => (p.locked || !p.tasks.some((t) => t.status !== "done") ? p : { ...p, locked: true, shuffle: newSeed() }),
    id,
  );
}

/** Deal Strike's tasks out in a fresh random order. */
export function shuffleTasks(planId?: string) {
  updatePlan((p) => ({ ...p, shuffle: newSeed() }), planId);
}

// ---------- task actions (active plan) ----------

export function addTask(input: { action: string; priority: number; minutes: number }) {
  const action = input.action.trim();
  if (!action) return;
  updatePlan((p) => {
    if (p.locked) return p;
    const task: Task = {
      id: crypto.randomUUID(),
      action,
      priority: Math.min(3, Math.max(1, input.priority)),
      minutes: Math.max(1, Math.round(input.minutes) || DEFAULT_TIMER),
      status: "todo",
      createdAt: Date.now(),
    };
    return { ...p, tasks: [...p.tasks, task] };
  });
}

export function updateTask(id: string, patch: Partial<Pick<Task, "action" | "priority" | "minutes">>) {
  updatePlan((p) => (p.locked ? p : { ...p, tasks: p.tasks.map((t) => (t.id === id ? { ...t, ...patch } : t)) }));
}

export function deleteTask(id: string) {
  updatePlan((p) => (p.locked ? p : { ...p, tasks: p.tasks.filter((t) => t.id !== id) }));
}

/** Start a task's timer (locks the plan). Blocked during a break, and without multitask while another runs. */
function withStarted(p: Plan, id: string, at: number): Plan {
  return {
    ...p,
    locked: true,
    between: undefined,
    tasks: p.tasks.map((t) =>
      t.id === id && t.status === "todo" ? { ...t, status: "active", startedAt: at, pausedMs: 0 } : t,
    ),
  };
}

/** Start a task's timer (locks the plan). Blocked during a break, and without multitask while another runs. */
export function startTask(id: string) {
  updatePlan((p, s) => {
    if (p.pause) return p;
    if (!s.multitask && p.tasks.some((t) => t.status === "active")) return p;
    return withStarted(p, id, Date.now());
  });
}

export function completeTask(id: string) {
  updatePlan((p) => {
    const now = Date.now();
    const tasks = p.tasks.map((t) => (t.id === id ? { ...t, status: "done" as const, completedAt: now } : t));
    const allDone = tasks.every((t) => t.status === "done");
    // keep the momentum: if there's more to do and nothing else running, open the
    // "next task or break?" countdown
    const between =
      !allDone && !tasks.some((t) => t.status === "active") && tasks.some((t) => t.status === "todo")
        ? { at: now }
        : undefined;
    // finishing the last task releases the lock
    return {
      ...p,
      tasks,
      locked: allDone ? false : p.locked,
      pause: allDone ? undefined : p.pause,
      between,
    };
  });
}

/**
 * From the between-tasks pop-up: "Continue" → back to the next-task choices to pick one.
 * The decide clock keeps running, so picking nothing still ends in the automatic break.
 */
export function continueStrike() {
  updatePlan((p) => (p.between && !p.between.picking ? { ...p, between: { ...p.between, picking: true } } : p));
}

/** From the between-tasks countdown: take a break. When it ends you pick your next task again. */
export function breakThenNext(minutes: number, startedAt = Date.now()) {
  updatePlan((p) => ({
    ...p,
    between: undefined,
    pause: { startedAt, until: startedAt + Math.max(1, minutes) * 60_000, thenNext: true },
  }));
}

/**
 * Didn't pick a task or a break in time → a random one of the tasks on offer starts,
 * timed from the moment the countdown ran out.
 */
export function settleBetween(now = Date.now()) {
  updatePlan((p, s) => {
    if (!p.between || p.pause || !mayAutoAct()) return p;
    const deadline = p.between.at + DECIDE_SECONDS * 1000;
    if (now < deadline) return p;
    const offered = strikeQueue(p).slice(0, Math.max(1, s.visibleCount));
    if (offered.length === 0) return { ...p, between: undefined };
    const pick = offered[Math.floor(Math.random() * offered.length)];
    return withStarted(p, pick.id, deadline);
  });
}

/** Put a finished task back in the to-do pile. */
export function reopenTask(id: string) {
  updatePlan((p) => ({
    ...p,
    tasks: p.tasks.map((t) =>
      t.id === id
        ? {
            ...t,
            status: "todo",
            startedAt: undefined,
            completedAt: undefined,
            pausedMs: undefined,
            checklist: t.checklist?.map((i) => ({ ...i, done: false, doneAt: undefined })),
          }
        : t,
    ),
  }));
}

export function clearCompleted() {
  updatePlan((p) => ({ ...p, tasks: p.tasks.filter((t) => t.status !== "done") }));
}

// ---------- breaks ----------

export function pausePlan(minutes: number) {
  const now = Date.now();
  const ms = Math.max(1, minutes) * 60_000;
  updatePlan((p) => (p.pause ? p : { ...p, pause: { startedAt: now, until: now + ms } }));
}

/** End the break (early, or when its timer runs out): running timers pick up where they froze. */
export function resumePlan() {
  updatePlan((p) => {
    if (!p.pause || (Date.now() >= p.pause.until && !mayAutoAct())) return p; // run out = automatic
    const end = Math.min(Date.now(), p.pause.until);
    const pause = p.pause;
    const resumed: Plan = {
      ...p,
      pause: undefined,
      tasks: p.tasks.map((t) => {
        if (t.status !== "active" || t.startedAt === undefined) return t;
        const frozen = Math.max(0, end - Math.max(pause.startedAt, t.startedAt));
        return { ...t, pausedMs: (t.pausedMs ?? 0) + frozen };
      }),
    };
    // after a between-tasks break you choose again — the one-minute pick clock starts when the break ends
    if (pause.thenNext && !resumed.tasks.some((t) => t.status === "active") && strikeQueue(resumed).length > 0) {
      return { ...resumed, between: { at: end, picking: true } };
    }
    return resumed;
  });
}

// ---------- saved plans (reusable routines) ----------

/** Save a plan's tasks for reuse. Saving again under the same name replaces the old copy. */
export function savePlan(planId: string) {
  update((s) => {
    const plan = s.plans.find((p) => p.id === planId);
    if (!plan || plan.tasks.length === 0) return s;
    const tasks: SavedTask[] = [...plan.tasks]
      .sort(byImportance)
      .map(({ action, priority, minutes, checklist }) => ({
        action,
        priority,
        minutes,
        checklist: checklist?.map((i) => i.text),
      }));
    const same = s.saved.find((x) => x.name.trim().toLowerCase() === plan.name.trim().toLowerCase());
    if (same) {
      return { ...s, saved: s.saved.map((x) => (x.id === same.id ? { ...x, name: plan.name, tasks } : x)) };
    }
    const saved: SavedPlan = { id: crypto.randomUUID(), name: plan.name, tasks, createdAt: Date.now() };
    return { ...s, saved: [...s.saved, saved] };
  });
}

export function deleteSaved(id: string) {
  update((s) => ({ ...s, saved: s.saved.filter((x) => x.id !== id) }));
}

/**
 * Bring a saved plan back. With `intoPlanId` (an unlocked plan) its tasks are added there;
 * otherwise it opens as a fresh plan tab.
 */
export function applySaved(id: string, intoPlanId?: string) {
  update((s) => {
    const saved = s.saved.find((x) => x.id === id);
    if (!saved) return s;
    const now = Date.now();
    const fresh = saved.tasks.map(
      ({ checklist, ...t }, i): Task => ({
        id: crypto.randomUUID(),
        ...t,
        checklist: checklist?.map((text) => ({ id: crypto.randomUUID(), text, done: false })),
        status: "todo",
        createdAt: now + i,
      }),
    );
    const target = intoPlanId ? s.plans.find((p) => p.id === intoPlanId && !p.locked) : undefined;
    if (target) {
      return {
        ...s,
        activePlanId: target.id,
        plans: s.plans.map((p) => (p.id === target.id ? { ...p, tasks: [...p.tasks, ...fresh] } : p)),
      };
    }
    const plan: Plan = { id: crypto.randomUUID(), name: saved.name, tasks: fresh, locked: false, createdAt: now };
    return { ...s, plans: [...s.plans, plan], activePlanId: plan.id };
  });
}

// ---------- checklists (Classic lists inside a plan) ----------

/** Tick an item on a task's checklist. Ticking the last one finishes the task. */
export function toggleChecklistItem(taskId: string, itemId: string) {
  let finished = false;
  updatePlan((p) => {
    const task = p.tasks.find((t) => t.id === taskId);
    if (!task?.checklist) return p;
    const now = Date.now();
    const checklist = task.checklist.map((i) =>
      i.id === itemId ? { ...i, done: !i.done, doneAt: i.done ? undefined : now } : i,
    );
    finished = task.status === "active" && checklist.every((i) => i.done);
    return { ...p, tasks: p.tasks.map((t) => (t.id === taskId ? { ...t, checklist } : t)) };
  });
  if (finished) completeTask(taskId);
}

/** Tick the next unticked item (the floating timer's one-tap button). */
export function checkNextChecklistItem(taskId: string) {
  const plan = activePlan(getSnapshot());
  const next = plan.tasks.find((t) => t.id === taskId)?.checklist?.find((i) => !i.done);
  if (next) toggleChecklistItem(taskId, next.id);
}

/**
 * Drop a Classic list into a plan: it becomes one task (the list's name, its time limit,
 * medium priority) with the list's unticked items as a checklist. It's a copy — the
 * Classic list itself stays as it is.
 */
export function addClassicToPlan(classicId: string, intoPlanId?: string) {
  update((s) => {
    const list = s.classics.find((c) => c.id === classicId);
    const items = list?.items.filter((i) => !i.done) ?? [];
    if (!list || items.length === 0) return s;
    const now = Date.now();
    const task: Task = {
      id: crypto.randomUUID(),
      action: list.name,
      priority: 2,
      minutes: list.minutes || DEFAULT_CLASSIC_MINUTES,
      status: "todo",
      createdAt: now,
      checklist: items.map((i) => ({ id: crypto.randomUUID(), text: i.text, done: false })),
    };
    // no plan given (dropped on "+ New plan") → it opens as a new plan tab
    const target = intoPlanId ? s.plans.find((p) => p.id === intoPlanId && !p.locked) : undefined;
    if (target) {
      return {
        ...s,
        activePlanId: target.id,
        plans: s.plans.map((p) => (p.id === target.id ? { ...p, tasks: [...p.tasks, task] } : p)),
      };
    }
    const plan: Plan = { id: crypto.randomUUID(), name: list.name, tasks: [task], locked: false, createdAt: now };
    return { ...s, plans: [...s.plans, plan], activePlanId: plan.id };
  });
}

// ---------- Classic lists ----------

function updateClassic(fn: (c: ClassicList) => ClassicList, id?: string) {
  update((s) => {
    const cid = id ?? s.activeClassicId;
    const list = s.classics.find((c) => c.id === cid);
    if (!list) return s;
    const next = fn(list);
    if (next === list) return s;
    return { ...s, classics: s.classics.map((c) => (c.id === cid ? next : c)) };
  });
}

export function activeClassic(s: JodoState): ClassicList {
  return s.classics.find((c) => c.id === s.activeClassicId) ?? s.classics[0];
}

/** draft = still writing it · striking = clock running · done = every item ticked */
export function classicStatus(c: ClassicList): "draft" | "striking" | "done" {
  if (c.startedAt !== undefined && c.finishedAt === undefined) return "striking";
  if (c.items.length > 0 && c.items.every((i) => i.done)) return "done";
  return "draft";
}

/** If the list you're on has no clock running but another one does, switch to that one. */
export function showSweepingClassic() {
  update((s) => {
    if (classicStatus(activeClassic(s)) === "striking") return s;
    const running = s.classics.find((c) => classicStatus(c) === "striking");
    return running ? { ...s, activeClassicId: running.id } : s;
  });
}

export function addClassic(name = "New list"): string {
  const list: ClassicList = { id: crypto.randomUUID(), name, items: [], minutes: 0, createdAt: Date.now() };
  update((s) => ({ ...s, classics: [...s.classics, list], activeClassicId: list.id }));
  return list.id;
}

export function setActiveClassic(id: string) {
  update((s) => (s.activeClassicId === id ? s : { ...s, activeClassicId: id }));
}

export function renameClassic(id: string, name: string) {
  const clean = name.trim() || "Untitled";
  updateClassic((c) => (c.name === clean ? c : { ...c, name: clean }), id);
}

export function deleteClassic(id: string) {
  update((s) => {
    if (s.classics.length <= 1) return s;
    const classics = s.classics.filter((c) => c.id !== id);
    return { ...s, classics, activeClassicId: s.activeClassicId === id ? classics[0].id : s.activeClassicId };
  });
}

export function addClassicItem(text: string, listId?: string) {
  const clean = text.trim();
  if (!clean) return;
  updateClassic(
    (c) => ({
      ...c,
      // adding to a finished list puts it back in play
      finishedAt: undefined,
      items: [...c.items, { id: crypto.randomUUID(), text: clean, done: false }],
    }),
    listId,
  );
}

export function editClassicItem(itemId: string, text: string, listId?: string) {
  const clean = text.trim();
  if (!clean) return;
  updateClassic((c) => ({ ...c, items: c.items.map((i) => (i.id === itemId ? { ...i, text: clean } : i)) }), listId);
}

export function deleteClassicItem(itemId: string, listId?: string) {
  updateClassic((c) => ({ ...c, items: c.items.filter((i) => i.id !== itemId) }), listId);
}

/** Tick / untick. While striking, ticking the last item finishes the list. */
export function toggleClassicItem(itemId: string, listId?: string) {
  const s = getSnapshot();
  const list = s.classics.find((c) => c.id === (listId ?? s.activeClassicId));
  if (list?.items.find((i) => i.id === itemId)?.moved) return unmoveClassicItem(itemId, list.id);
  updateClassic((c) => {
    const now = Date.now();
    const items = c.items.map((i) => (i.id === itemId ? { ...i, done: !i.done, doneAt: i.done ? undefined : now } : i));
    const striking = classicStatus(c) === "striking";
    if (striking && items.every((i) => i.done)) {
      return { ...c, items, finishedAt: now, pausedMs: pausedTotal(c, now), pause: undefined };
    }
    return { ...c, items };
  }, listId);
}

// ---------- saved Classic lists (reusable errands) ----------

/** Save a Classic list's tasks and time for reuse. Saving again under the same name replaces the old copy. */
export function saveClassic(listId: string) {
  update((s) => {
    const list = s.classics.find((c) => c.id === listId);
    if (!list || list.items.length === 0) return s;
    const items = list.items.map((i) => i.text);
    const copy = { name: list.name, items, minutes: list.minutes, noTimer: list.noTimer || undefined };
    const key = list.name.trim().toLowerCase();
    const same = s.savedClassics.find((x) => x.name.trim().toLowerCase() === key);
    if (same) {
      return { ...s, savedClassics: s.savedClassics.map((x) => (x.id === same.id ? { ...x, ...copy } : x)) };
    }
    return { ...s, savedClassics: [...s.savedClassics, { id: crypto.randomUUID(), ...copy, createdAt: Date.now() }] };
  });
}

export function deleteSavedClassic(id: string) {
  update((s) => ({ ...s, savedClassics: s.savedClassics.filter((x) => x.id !== id) }));
}

/**
 * Bring a saved Classic list back. With `intoListId` (a list you aren't striking) its tasks are
 * added there; otherwise it opens as a fresh list with its time limit.
 */
export function applySavedClassic(id: string, intoListId?: string) {
  update((s) => {
    const saved = s.savedClassics.find((x) => x.id === id);
    if (!saved) return s;
    const fresh = saved.items.map((text): ClassicItem => ({ id: crypto.randomUUID(), text, done: false }));
    const target = intoListId ? s.classics.find((c) => c.id === intoListId) : undefined;
    if (target && classicStatus(target) !== "striking") {
      return {
        ...s,
        activeClassicId: target.id,
        classics: s.classics.map((c) =>
          c.id === target.id ? { ...c, items: [...c.items, ...fresh] } : c,
        ),
      };
    }
    const list: ClassicList = {
      id: crypto.randomUUID(),
      name: saved.name,
      items: fresh,
      minutes: saved.minutes,
      noTimer: saved.noTimer,
      createdAt: Date.now(),
    };
    return { ...s, classics: [...s.classics, list], activeClassicId: list.id };
  });
}

// ---------- Pending: Classic tasks carried over to another day ----------

/** Didn't get to these today: mark them handled on this list and put them in Pending. */
export function moveClassicItemsToPending(itemIds: string[], listId?: string) {
  update((s) => {
    const id = listId ?? s.activeClassicId;
    const list = s.classics.find((c) => c.id === id);
    if (!list) return s;
    const now = Date.now();
    const moving = list.items.filter((i) => itemIds.includes(i.id) && !i.done);
    if (moving.length === 0) return s;
    const items = list.items.map((i) => (moving.includes(i) ? { ...i, done: true, doneAt: now, moved: true } : i));
    const added: PendingItem[] = moving.map((i) => ({
      id: crypto.randomUUID(),
      text: i.text,
      from: list.name,
      listId: list.id,
      itemId: i.id,
      createdAt: now,
    }));
    // nothing left open while striking → the list is finished
    const finish = classicStatus(list) === "striking" && items.every((i) => i.done);
    const next: ClassicList = finish
      ? { ...list, items, finishedAt: now, pausedMs: pausedTotal(list, now), pause: undefined }
      : { ...list, items };
    return {
      ...s,
      pending: [...s.pending, ...added],
      classics: s.classics.map((c) => (c.id === id ? next : c)),
    };
  });
}

/** Everything still open on the list → Pending. */
export function moveRestToPending(listId?: string) {
  const s = getSnapshot();
  const list = s.classics.find((c) => c.id === (listId ?? s.activeClassicId));
  if (list) moveClassicItemsToPending(list.items.filter((i) => !i.done).map((i) => i.id), list.id);
}

/** Changed your mind: the item is back on its list (unticked) and out of Pending. */
function unmoveClassicItem(itemId: string, listId: string) {
  update((s) => ({
    ...s,
    pending: s.pending.filter((p) => p.itemId !== itemId),
    classics: s.classics.map((c) =>
      c.id === listId
        ? {
            ...c,
            finishedAt: undefined,
            items: c.items.map((i) => (i.id === itemId ? { ...i, done: false, doneAt: undefined, moved: undefined } : i)),
          }
        : c,
    ),
  }));
}

/** Put pending tasks on a list (today's), taking them out of Pending. */
export function addPendingToClassic(pendingIds: string[], listId?: string) {
  update((s) => {
    const id = listId ?? s.activeClassicId;
    const taking = s.pending.filter((p) => pendingIds.includes(p.id));
    if (taking.length === 0 || !s.classics.some((c) => c.id === id)) return s;
    const fresh = taking.map((p) => ({ id: crypto.randomUUID(), text: p.text, done: false }));
    return {
      ...s,
      pending: s.pending.filter((p) => !pendingIds.includes(p.id)),
      classics: s.classics.map((c) => (c.id === id ? { ...c, finishedAt: undefined, items: [...c.items, ...fresh] } : c)),
    };
  });
}

/** Drop a task from Pending for good (it stays as it was on its old list). */
export function removePending(pendingId: string) {
  update((s) => ({ ...s, pending: s.pending.filter((p) => p.id !== pendingId) }));
}

/** Tick the next unticked item (the floating timer's one-tap button). */
export function checkNextClassicItem(listId?: string) {
  const s = getSnapshot();
  const list = s.classics.find((c) => c.id === (listId ?? s.activeClassicId));
  const next = list?.items.find((i) => !i.done);
  if (list && next) toggleClassicItem(next.id, list.id);
}

export function setClassicMinutes(minutes: number, listId?: string) {
  const m = Math.max(0, Math.min(24 * 60, Math.round(minutes) || 0));
  // picking a time switches "No timer" off
  updateClassic((c) => (c.minutes === m && !c.noTimer ? c : { ...c, minutes: m, noTimer: undefined }), listId);
}

/** No time limit for the list (finish it whenever, e.g. by the end of the day). */
export function setClassicNoTimer(on: boolean, listId?: string) {
  updateClassic((c) => (!!c.noTimer === on ? c : { ...c, noTimer: on || undefined }), listId);
}

/** Start the clock on the whole list. */
export function startClassic(listId?: string) {
  updateClassic((c) => {
    if (classicStatus(c) === "striking" || !c.items.some((i) => !i.done)) return c;
    return {
      ...c,
      minutes: c.noTimer ? c.minutes : c.minutes || DEFAULT_CLASSIC_MINUTES,
      startedAt: Date.now(),
      pausedMs: 0,
      pause: undefined,
      finishedAt: undefined,
    };
  }, listId);
}

/** Stop striking without finishing (ticked items stay ticked). */
export function stopClassic(listId?: string) {
  updateClassic(
    (c) => ({ ...c, startedAt: undefined, pausedMs: undefined, pause: undefined, finishedAt: undefined }),
    listId,
  );
}

/** Untick everything so a routine list can be run again (moved tasks come back out of Pending). */
export function resetClassic(listId?: string) {
  update((s) => {
    const id = listId ?? s.activeClassicId;
    const list = s.classics.find((c) => c.id === id);
    if (!list) return s;
    const moved = new Set(list.items.filter((i) => i.moved).map((i) => i.id));
    return {
      ...s,
      pending: moved.size ? s.pending.filter((p) => !(p.itemId && moved.has(p.itemId))) : s.pending,
      classics: s.classics.map((c) =>
        c.id === id
          ? {
              ...c,
              items: c.items.map((i) => ({ ...i, done: false, doneAt: undefined, moved: undefined })),
              startedAt: undefined,
              pausedMs: undefined,
              pause: undefined,
              finishedAt: undefined,
            }
          : c,
      ),
    };
  });
}

export function pauseClassic(minutes: number, listId?: string) {
  const now = Date.now();
  updateClassic(
    (c) =>
      c.pause || classicStatus(c) !== "striking"
        ? c
        : { ...c, pause: { startedAt: now, until: now + Math.max(1, minutes) * 60_000 } },
    listId,
  );
}

export function resumeClassic(listId?: string) {
  updateClassic((c) => {
    if (!c.pause || (Date.now() >= c.pause.until && !mayAutoAct())) return c; // run out = automatic
    return { ...c, pausedMs: pausedTotal(c, Date.now()), pause: undefined };
  }, listId);
}

/** Break time so far, including a break still running. */
function pausedTotal(c: ClassicList, now: number) {
  let ms = c.pausedMs ?? 0;
  if (c.pause) ms += Math.max(0, Math.min(now, c.pause.until) - c.pause.startedAt);
  return ms;
}

/** Seconds left on the whole list (negative once over time). */
export function classicSecondsLeft(c: ClassicList, now: number) {
  if (c.startedAt === undefined) return c.minutes * 60;
  const end = c.finishedAt ?? now;
  const elapsed = Math.max(0, end - c.startedAt - pausedTotal(c, end));
  return Math.round(c.minutes * 60 - elapsed / 1000);
}

/** Seconds spent striking so far (breaks not counted). */
export function classicElapsedSeconds(c: ClassicList, now: number) {
  if (c.startedAt === undefined) return 0;
  const end = c.finishedAt ?? now;
  return Math.round(Math.max(0, end - c.startedAt - pausedTotal(c, end)) / 1000);
}

/** What the list's clock shows: time left, or time spent counting up when it has no timer. */
export function classicClock(c: ClassicList, now: number) {
  return c.noTimer ? classicElapsedSeconds(c, now) : classicSecondsLeft(c, now);
}

/** How long a finished list took, in whole minutes (breaks not counted). */
export function classicTookMinutes(c: ClassicList) {
  if (c.startedAt === undefined || c.finishedAt === undefined) return 0;
  return Math.max(1, Math.round((c.finishedAt - c.startedAt - (c.pausedMs ?? 0)) / 60000));
}

// ---------- settings ----------

export function setVisibleCount(n: number) {
  update((s) => ({ ...s, visibleCount: Math.min(3, Math.max(1, n)) }));
}

export function setMultitask(on: boolean) {
  update((s) => ({ ...s, multitask: on }));
}

// ---------- helpers ----------

function newSeed() {
  return Math.floor(Math.random() * 2 ** 31);
}

/** Small deterministic hash, so a shuffle stays put between re-renders and reloads. */
function hash(str: string) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** Put tasks in the random order given by `seed` (same seed → same order). */
export function shuffled<T extends { id: string }>(tasks: T[], seed: number): T[] {
  return [...tasks].sort((a, b) => hash(`${seed}:${a.id}`) - hash(`${seed}:${b.id}`) || a.id.localeCompare(b.id));
}

/** The plan's shuffle seed (plans locked before shuffling existed get a fixed one). */
export function planSeed(p: Plan) {
  return p.shuffle ?? hash(p.id);
}

/** The to-do tasks in the random order Strike deals them out. */
export function strikeQueue(p: Plan): Task[] {
  return shuffled(
    p.tasks.filter((t) => t.status === "todo"),
    planSeed(p),
  );
}

/** Most important first; ties go to the quicker task, then the older one. */
export function byImportance(a: Task, b: Task) {
  return a.priority - b.priority || a.minutes - b.minutes || a.createdAt - b.createdAt;
}

/** Seconds left on a running task (negative once overdue). Frozen while the plan is on a break. */
export function secondsLeft(task: Task, now: number, pause?: Pause) {
  const started = task.startedAt ?? now;
  let paused = task.pausedMs ?? 0;
  if (pause) {
    const from = Math.max(pause.startedAt, started);
    const to = Math.min(now, pause.until);
    if (to > from) paused += to - from;
  }
  const elapsed = Math.max(0, now - started - paused);
  return Math.round(task.minutes * 60 - elapsed / 1000);
}

/** 90 → "1h 30m", 45 → "45m" */
export function formatMinutes(m: number) {
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  const r = m % 60;
  return r ? `${h}h ${r}m` : `${h}h`;
}

export function formatClock(totalSeconds: number) {
  const sign = totalSeconds < 0 ? "-" : "";
  const abs = Math.abs(totalSeconds);
  const h = Math.floor(abs / 3600);
  const m = Math.floor((abs % 3600) / 60);
  const s = abs % 60;
  const mm = String(m).padStart(2, "0");
  const ss = String(s).padStart(2, "0");
  return h > 0 ? `${sign}${h}:${mm}:${ss}` : `${sign}${mm}:${ss}`;
}
