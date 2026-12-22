// Pure merging of two copies of JodoState. No DOM, no Firebase, type-only imports: Node runs it as is.
import type { ClassicItem, ClassicList, JodoState, PendingItem, Plan, Task } from "../jodo";

type Entity = { id: string };

/** JSON with sorted keys and no undefined values, so equal data always gives equal text. */
export function stableStringify(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map((v) => (v === undefined ? "null" : stableStringify(v))).join(",")}]`;
  if (value && typeof value === "object") {
    const o = value as Record<string, unknown>;
    const body = Object.keys(o)
      .filter((k) => o[k] !== undefined)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${stableStringify(o[k])}`);
    return `{${body.join(",")}}`;
  }
  return JSON.stringify(value) ?? "null";
}

const same = (a: unknown, b: unknown) => stableStringify(a) === stableStringify(b);

/** Same synced data? The active plan and list are per device, so they don't count. */
export function sameData(a: JodoState, b: JodoState): boolean {
  const shared = (s: JodoState) => ({ ...s, activePlanId: undefined, activeClassicId: undefined });
  return same(shared(a), shared(b));
}

// Copies of jodo.ts's built-ins (this file can't import values from it).
const emptyPlan = (): Plan => ({ id: "default", name: "Today", tasks: [], locked: false, createdAt: 0 });
const emptyClassic = (): ClassicList => ({ id: "classic-default", name: "Errands", items: [], minutes: 0, createdAt: 0 });

/** The app assumes there is always a plan and a list, and that the active ids exist. */
function settle(s: JodoState): JodoState {
  const plans = s.plans.length ? s.plans : [emptyPlan()];
  const classics = s.classics.length ? s.classics : [emptyClassic()];
  return {
    ...s,
    plans,
    classics,
    activePlanId: plans.some((p) => p.id === s.activePlanId) ? s.activePlanId : plans[0].id,
    activeClassicId: classics.some((c) => c.id === s.activeClassicId) ? s.activeClassicId : classics[0].id,
  };
}

/** `both` merges an entry that each side changed differently; without it, ours wins whole. */
function mergeById<T extends Entity>(
  base: T[],
  local: T[],
  remote: T[],
  both: (was: T | undefined, mine: T, theirs: T) => T = (_, mine) => mine,
): T[] {
  const byId = (list: T[]) => new Map(list.map((x) => [x.id, x]));
  const b = byId(base);
  const l = byId(local);
  const r = byId(remote);
  const out: T[] = [];
  for (const theirs of remote) {
    const mine = l.get(theirs.id);
    const was = b.get(theirs.id);
    if (!mine) {
      // deleted here: stays deleted unless the other side changed it
      if (!was || !same(theirs, was)) out.push(theirs);
    } else if (same(mine, theirs) || (was && same(mine, was))) out.push(theirs);
    else if (was && same(theirs, was)) out.push(mine);
    else out.push(both(was, mine, theirs));
  }
  for (const mine of local) {
    if (r.has(mine.id)) continue;
    const was = b.get(mine.id);
    if (!was || !same(mine, was)) out.push(mine);
  }
  return out;
}

/** Each field on its own: ours if we changed it, otherwise theirs. */
function fields<T extends object>(was: T | undefined, mine: T, theirs: T): T {
  const keys = new Set([...Object.keys(mine), ...Object.keys(theirs)]) as Set<keyof T>;
  return Object.fromEntries(
    [...keys].map((k) => [k, same(mine[k], was?.[k]) ? theirs[k] : mine[k]]),
  ) as T;
}

/**
 * Fields that only make sense together, all taken from one side: ours if we changed any of them.
 * If both did and `finished` is given, a finished one beats an unfinished one.
 */
function together<T, K extends keyof T>(
  keys: readonly K[],
  was: T | undefined,
  mine: T,
  theirs: T,
  finished?: (x: T) => boolean,
): { from: T; values: Pick<T, K> } {
  const changed = (x: T) => keys.some((k) => !same(x[k], was?.[k]));
  let from = changed(mine) ? mine : theirs;
  if (finished && changed(mine) && changed(theirs) && finished(theirs) && !finished(mine)) from = theirs;
  return { from, values: Object.fromEntries(keys.map((k) => [k, from[k]])) as Pick<T, K> };
}

const allDone = (items: ClassicItem[] | undefined) => !!items?.length && items.every((i) => i.done);
const latestTick = (items: ClassicItem[], from: number) => Math.max(from, ...items.map((i) => i.doneAt ?? 0));

const mergeItem = (was: ClassicItem | undefined, mine: ClassicItem, theirs: ClassicItem): ClassicItem => ({
  ...fields(was, mine, theirs),
  ...together(["done", "doneAt", "moved"], was, mine, theirs, (i) => i.done).values,
});

function mergeTask(was: Task | undefined, mine: Task, theirs: Task): Task {
  const task: Task = {
    ...fields(was, mine, theirs),
    ...together(["status", "startedAt", "completedAt", "pausedMs"], was, mine, theirs, (t) => t.status === "done")
      .values,
    checklist:
      mine.checklist || theirs.checklist
        ? mergeById(was?.checklist ?? [], mine.checklist ?? [], theirs.checklist ?? [], mergeItem)
        : undefined,
  };
  // each side ticked part of the checklist: ticking the last one finishes a running task
  if (task.status === "active" && allDone(task.checklist) && !allDone(mine.checklist) && !allDone(theirs.checklist)) {
    return { ...task, status: "done", completedAt: latestTick(task.checklist!, task.startedAt ?? 0) };
  }
  return task;
}

const running = (tasks: Task[]) => tasks.filter((t) => t.status === "active");

function mergePlan(was: Plan | undefined, mine: Plan, theirs: Plan, multitask: boolean): Plan {
  let tasks = mergeById(was?.tasks ?? [], mine.tasks, theirs.tasks, mergeTask);
  // One at a time: if each side started a different task, the earlier start keeps running and
  // the others go back to the to-do pile.
  if (!multitask && running(tasks).length > 1 && running(mine.tasks).length <= 1 && running(theirs.tasks).length <= 1) {
    const [first] = running(tasks).sort((a, b) => (a.startedAt ?? 0) - (b.startedAt ?? 0) || a.id.localeCompare(b.id));
    tasks = tasks.map((t) =>
      t.status === "active" && t.id !== first.id
        ? { ...t, status: "todo", startedAt: undefined, completedAt: undefined, pausedMs: undefined }
        : t,
    );
  }
  const plan: Plan = {
    ...fields(was, mine, theirs),
    ...together(["locked", "pause", "between", "shuffle"], was, mine, theirs).values,
    tasks,
  };
  // nothing left to do: the lock and any break are over
  if (tasks.every((t) => t.status === "done")) {
    return { ...plan, locked: false, pause: undefined, between: undefined };
  }
  if (running(tasks).length) return { ...plan, locked: true, between: undefined };
  return tasks.some((t) => t.status === "todo") ? plan : { ...plan, between: undefined };
}

function mergeClassic(was: ClassicList | undefined, mine: ClassicList, theirs: ClassicList): ClassicList {
  const clock = together(["startedAt", "pausedMs", "pause", "finishedAt"], was, mine, theirs);
  const list: ClassicList = {
    ...fields(was, mine, theirs),
    ...clock.values,
    items: mergeById(was?.items ?? [], mine.items, theirs.items, mergeItem),
  };
  const { startedAt, pause, finishedAt } = list;
  // every item got ticked between the two sides: stop the clock at the last tick
  if (startedAt !== undefined && finishedAt === undefined && allDone(list.items)) {
    const at = latestTick(list.items, startedAt);
    const onBreak = pause ? Math.max(0, Math.min(at, pause.until) - pause.startedAt) : 0;
    return { ...list, finishedAt: at, pausedMs: (list.pausedMs ?? 0) + onBreak, pause: undefined };
  }
  // the other side added or reopened something: back in play, as adding an item does
  if (finishedAt !== undefined && list.items.some((i) => !i.done) && clock.from.items.every((i) => i.done)) {
    return { ...list, finishedAt: undefined };
  }
  return list;
}

/** An item sits in Pending once, and not at all if it got ticked after all. */
function tidyPending(pending: PendingItem[], classics: ClassicList[]): PendingItem[] {
  const items = new Map<string, ClassicItem>(classics.flatMap((c) => c.items.map((i) => [`${c.id}/${i.id}`, i])));
  const seen = new Set<string>();
  return pending.filter((p) => {
    if (!p.itemId) return true;
    const key = `${p.listId}/${p.itemId}`;
    const item = items.get(key);
    if (seen.has(key) || (item?.done && !item.moved)) return false;
    seen.add(key);
    return true;
  });
}

/**
 * Three-way merge: what changed here since `base` wins, everything else follows `remote`. A plan or
 * list changed on both sides is merged task by task and item by item.
 */
export function merge3(base: JodoState | null, local: JodoState, remote: JodoState): JodoState {
  const pick = <T>(was: T | undefined, mine: T, theirs: T) => (was !== undefined && mine !== was ? mine : theirs);
  const multitask = pick(base?.multitask, local.multitask, remote.multitask);
  const classics = mergeById(base?.classics ?? [], local.classics, remote.classics, mergeClassic);
  return settle({
    plans: mergeById(base?.plans ?? [], local.plans, remote.plans, (was, mine, theirs) =>
      mergePlan(was, mine, theirs, multitask),
    ),
    classics,
    saved: mergeById(base?.saved ?? [], local.saved, remote.saved),
    savedClassics: mergeById(base?.savedClassics ?? [], local.savedClassics, remote.savedClassics),
    pending: tidyPending(mergeById(base?.pending ?? [], local.pending, remote.pending), classics),
    visibleCount: pick(base?.visibleCount, local.visibleCount, remote.visibleCount),
    multitask,
    activePlanId: local.activePlanId,
    activeClassicId: local.activeClassicId,
  });
}

// ---------- first sign-in ----------

const untouchedPlan = (p: Plan) => p.tasks.length === 0 && (p.name === "Today" || p.name === "New plan");
const untouchedClassic = (c: ClassicList) => c.items.length === 0 && (c.name === "Errands" || c.name === "New list");

/** Anything in here that someone would miss? */
export function hasRealData(s: JodoState): boolean {
  return (
    s.plans.some((p) => !untouchedPlan(p)) ||
    s.classics.some((c) => !untouchedClassic(c)) ||
    s.saved.length > 0 ||
    s.savedClassics.length > 0 ||
    s.pending.length > 0
  );
}

function fingerprint(text: string): string {
  let a = 2166136261;
  let b = 5381;
  for (let i = 0; i < text.length; i++) {
    a = Math.imul(a ^ text.charCodeAt(i), 16777619);
    b = Math.imul(b, 33) ^ text.charCodeAt(i);
  }
  return (a >>> 0).toString(36) + (b >>> 0).toString(36);
}

const BUILT_IN = new Set(["default", "classic-default"]);

/**
 * Add the guest's entries to the account's. A clashing id with different content gets a new id made
 * from that content, so importing the same data again finds it and adds nothing. The built-in ids are
 * always renamed (unless identical): every browser has them, so they would clash later anyway.
 */
function union<T extends Entity>(account: T[], guest: T[], keep: T[]) {
  const taken = new Map(account.map((x) => [x.id, x]));
  const added: T[] = [];
  const ids = new Map<string, string>(); // guest id → id in the result
  for (const item of guest) {
    const content = stableStringify({ ...item, id: undefined });
    const matches = (x: T) => stableStringify({ ...x, id: undefined }) === content;
    let id = item.id;
    let found = taken.get(id);
    if (BUILT_IN.has(id) ? !(found && matches(found)) : found && !matches(found)) {
      const stem = `${item.id}-${fingerprint(content)}`;
      id = stem;
      for (let n = 2; (found = taken.get(id)) && !matches(found); n++) id = `${stem}-${n}`;
    }
    ids.set(item.id, id);
    if (found) continue;
    const copy = { ...item, id };
    taken.set(id, copy);
    added.push(copy);
  }
  return { list: [...keep, ...added], ids };
}

/** First sign-in on a browser: the account keeps everything it has and gains the guest's real data. */
export function importGuest(account: JodoState, guest: JodoState): JodoState {
  const plans = guest.plans.filter((p) => !untouchedPlan(p));
  const classics = guest.classics.filter((c) => !untouchedClassic(c));
  // untouched built-ins on the account make way for real ones
  const keptPlans = plans.length && account.plans.every(untouchedPlan) ? [] : account.plans;
  const keptClassics = classics.length && account.classics.every(untouchedClassic) ? [] : account.classics;

  const p = union(account.plans, plans, keptPlans);
  const c = union(account.classics, classics, keptClassics);
  const refs = guest.pending.map((x) => (x.listId ? { ...x, listId: c.ids.get(x.listId) ?? x.listId } : x));

  const real = hasRealData(guest);
  const fromGuest = real && !hasRealData(account); // nothing to overwrite → keep the guest's settings
  return settle({
    plans: p.list,
    classics: c.list,
    saved: union(account.saved, guest.saved, account.saved).list,
    savedClassics: union(account.savedClassics, guest.savedClassics, account.savedClassics).list,
    pending: union(account.pending, refs, account.pending).list,
    visibleCount: fromGuest ? guest.visibleCount : account.visibleCount,
    multitask: fromGuest ? guest.multitask : account.multitask,
    activePlanId: (real && p.ids.get(guest.activePlanId)) || account.activePlanId,
    activeClassicId: (real && c.ids.get(guest.activeClassicId)) || account.activeClassicId,
  });
}
