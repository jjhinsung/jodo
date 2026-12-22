// Run with: node --test
import assert from "node:assert/strict";
import { test } from "node:test";
import { hasRealData, importGuest, merge3, sameData } from "./merge.ts";

const task = (id, action = id) => ({ id, action, priority: 2, minutes: 15, status: "todo", createdAt: 1 });
const plan = (id, tasks = [], name = id) => ({ id, name, tasks, locked: false, createdAt: 1 });
const list = (id, items = [], name = id) => ({ id, name, items, minutes: 0, createdAt: 1 });
const item = (id, text = id) => ({ id, text, done: false });

const today = (tasks = []) => ({ ...plan("default", tasks, "Today"), createdAt: 0 });
const errands = (items = []) => ({ ...list("classic-default", items, "Errands"), createdAt: 0 });

const state = (patch = {}) => {
  const s = {
    plans: [today()],
    visibleCount: 3,
    multitask: false,
    saved: [],
    classics: [errands()],
    pending: [],
    savedClassics: [],
    ...patch,
  };
  return { activePlanId: s.plans[0].id, activeClassicId: s.classics[0].id, ...s };
};

const ids = (entries) => entries.map((x) => x.id);
const actions = (p) => p.tasks.map((t) => t.action);

test("edits to different plans on two devices both survive", () => {
  const base = state({ plans: [plan("a"), plan("b")] });
  const local = state({ plans: [plan("a", [task("1")]), plan("b")] });
  const remote = state({ plans: [plan("a"), plan("b", [task("2")])] });
  const out = merge3(base, local, remote);
  assert.deepEqual(out.plans.map(actions), [["1"], ["2"]]);
});

test("same plan edited on both: both tasks are kept, theirs first", () => {
  const base = state({ plans: [plan("a")] });
  const out = merge3(base, state({ plans: [plan("a", [task("mine")])] }), state({ plans: [plan("a", [task("theirs")])] }));
  assert.deepEqual(actions(out.plans[0]), ["theirs", "mine"]);
});

test("delete vs edit keeps the edited copy, either way round", () => {
  const base = state({ plans: [plan("a"), plan("b")] });
  const edited = state({ plans: [plan("a"), plan("b", [task("1")])] });
  const deleted = state({ plans: [plan("a")] });
  assert.deepEqual(ids(merge3(base, deleted, edited).plans), ["a", "b"]);
  assert.deepEqual(ids(merge3(base, edited, deleted).plans), ["a", "b"]);
});

test("delete vs unchanged stays deleted, either way round", () => {
  const base = state({ plans: [plan("a"), plan("b")], pending: [{ id: "p", text: "x", from: "", createdAt: 1 }] });
  const deleted = state({ plans: [plan("a")] });
  for (const out of [merge3(base, deleted, base), merge3(base, base, deleted)]) {
    assert.deepEqual(ids(out.plans), ["a"]);
    assert.deepEqual(out.pending, []);
  }
});

test("adds on both sides are kept: theirs in their order, then ours", () => {
  const base = state({ classics: [list("a")] });
  const local = state({ classics: [list("a"), list("mine")], visibleCount: 2 });
  const remote = state({ classics: [list("a"), list("theirs")], multitask: true });
  const out = merge3(base, local, remote);
  assert.deepEqual(ids(out.classics), ["a", "theirs", "mine"]);
  assert.equal(out.visibleCount, 2);
  assert.equal(out.multitask, true);
});

test("key order and undefined values don't count as changes", () => {
  const a = state({ plans: [{ id: "a", name: "A", tasks: [], locked: false, createdAt: 1, pause: undefined }] });
  const b = state({ plans: [{ createdAt: 1, locked: false, tasks: [], name: "A", id: "a" }] });
  assert.ok(sameData(a, b));
  assert.ok(sameData(a, { ...b, activePlanId: "elsewhere" }));
});

test("an active id removed remotely falls back to the first; a kept one stays ours", () => {
  const base = state({ plans: [plan("a"), plan("b")] });
  const local = { ...base, activePlanId: "b" };
  assert.equal(merge3(base, local, state({ plans: [plan("a")] })).activePlanId, "a");
  assert.equal(merge3(base, local, { ...base, activePlanId: "a" }).activePlanId, "b");
});

test("there is always a plan and a list", () => {
  const base = state({ plans: [plan("a"), plan("b")] });
  const out = merge3(base, state({ plans: [plan("a")] }), state({ plans: [plan("b")] }));
  assert.deepEqual(ids(out.plans), ["default"]);
  assert.equal(out.activePlanId, "default");
});

test("hasRealData ignores untouched defaults", () => {
  assert.equal(hasRealData(state()), false);
  assert.equal(hasRealData(state({ plans: [plan("x", [], "New plan")] })), false);
  assert.equal(hasRealData(state({ plans: [plan("x", [], "Homework")] })), true);
  assert.equal(hasRealData(state({ classics: [errands([item("1")])] })), true);
});

test("first sign-in: clashing default ids keep both, with pending refs remapped", () => {
  const account = state({ plans: [today([task("1")])], classics: [errands([item("a")])] });
  const guest = state({
    plans: [today([task("2")])],
    classics: [errands([item("b")])],
    pending: [{ id: "p", text: "b", from: "Errands", listId: "classic-default", itemId: "b", createdAt: 1 }],
  });
  const out = importGuest(account, guest);
  assert.equal(out.plans.length, 2);
  assert.equal(out.classics.length, 2);
  const [mine, theirs] = out.classics;
  assert.equal(mine.id, "classic-default");
  assert.notEqual(theirs.id, "classic-default");
  assert.equal(out.pending[0].listId, theirs.id);
  assert.equal(out.activeClassicId, theirs.id);
  assert.equal(out.activePlanId, out.plans[1].id);
  assert.deepEqual(importGuest(account, guest), out); // ids are deterministic
});

test("importing the same guest twice adds nothing", () => {
  const account = state({ plans: [today([task("1")])] });
  const guest = state({
    plans: [today([task("2")]), plan("u", [task("3")])],
    classics: [errands([item("b")])],
    saved: [{ id: "s", name: "Morning", tasks: [], createdAt: 1 }],
    pending: [{ id: "p", text: "b", from: "Errands", listId: "classic-default", createdAt: 1 }],
  });
  for (const start of [account, state()]) {
    const once = importGuest(start, guest);
    assert.ok(sameData(importGuest(once, guest), once));
  }
});

test("first sign-in: untouched defaults make way for real ones", () => {
  const guest = state({ plans: [today([task("1")])], multitask: true });
  const out = importGuest(state(), guest);
  assert.equal(out.plans.length, 1);
  assert.deepEqual(actions(out.plans[0]), ["1"]);
  assert.equal(out.activePlanId, out.plans[0].id);
  assert.equal(out.classics.length, 1);
  assert.equal(out.multitask, true);
});

test("an empty guest changes nothing", () => {
  const account = state({ plans: [plan("a", [task("1")])], classics: [list("c")], visibleCount: 1 });
  assert.deepEqual(importGuest(account, state()), account);
  assert.deepEqual(importGuest(state(), state()), state());
});

// ---------- inside one plan or list ----------

const running = (id, at, extra = {}) => ({ ...task(id), status: "active", startedAt: at, pausedMs: 0, ...extra });
const finished = (id, at) => ({ ...task(id), status: "done", startedAt: 1, completedAt: at, pausedMs: 0 });
const tick = (id, at) => ({ ...item(id), done: true, doneAt: at });
const onePlan = (patch, extra) => state({ plans: [{ ...plan("a"), ...patch }], ...extra });
const oneList = (patch, extra) => state({ classics: [{ ...list("l"), ...patch }], ...extra });

test("tasks merge per field, checklists by item", () => {
  const t = (patch) => onePlan({ tasks: [{ ...task("1"), checklist: [item("x"), item("y")], ...patch }] });
  const out = merge3(
    t({}),
    t({ action: "renamed", checklist: [tick("x", 5), item("y")] }),
    t({ minutes: 45, checklist: [item("x"), tick("y", 6), item("z")] }),
  ).plans[0].tasks[0];
  assert.equal(out.action, "renamed");
  assert.equal(out.minutes, 45);
  assert.deepEqual(out.checklist.map((i) => [i.id, i.done]), [["x", true], ["y", true], ["z", false]]);
});

test("delete vs edit, one level down", () => {
  const base = onePlan({ tasks: [task("1"), task("2"), task("3")] });
  const mine = onePlan({ tasks: [task("3")] });
  const theirs = onePlan({ tasks: [task("1"), task("2", "edited"), task("3", "new name")] });
  assert.deepEqual(ids(merge3(base, mine, theirs).plans[0].tasks), ["2", "3"]);
});

test("a finished status beats an unfinished one, whichever side; otherwise ours", () => {
  const base = onePlan({ tasks: [task("1")], locked: false });
  const started = onePlan({ tasks: [running("1", 10)], locked: true });
  const done = onePlan({ tasks: [finished("1", 20)] });
  for (const out of [merge3(base, started, done), merge3(base, done, started)]) {
    assert.equal(out.plans[0].tasks[0].status, "done");
    assert.equal(out.plans[0].tasks[0].completedAt, 20);
    assert.equal(out.plans[0].locked, false);
  }
  const other = onePlan({ tasks: [running("1", 30)], locked: true });
  assert.equal(merge3(base, started, other).plans[0].tasks[0].startedAt, 10);
  const lb = oneList({ items: [item("x")] });
  const moved = oneList({ items: [{ ...tick("x", 4), moved: true }] });
  assert.deepEqual(merge3(lb, moved, oneList({ items: [tick("x", 9)] })).classics[0].items[0], moved.classics[0].items[0]);
});

test("the running session is taken from one side only", () => {
  const base = onePlan({ tasks: [running("1", 1), task("2")], locked: true, shuffle: 1 });
  const mine = onePlan({ tasks: [running("1", 1), task("2")], locked: true, shuffle: 1, pause: { startedAt: 5, until: 9 } });
  const theirs = onePlan({ tasks: [running("1", 1), task("2")], locked: true, shuffle: 2, between: { at: 3 } });
  const a = merge3(base, mine, theirs).plans[0];
  assert.deepEqual([a.shuffle, a.pause, a.between], [1, { startedAt: 5, until: 9 }, undefined]);
  const renamed = onePlan({ tasks: base.plans[0].tasks, locked: true, shuffle: 1, name: "new" });
  const b = merge3(base, renamed, theirs).plans[0];
  assert.deepEqual([b.name, b.shuffle], ["new", 2]);
});

test("list: fields merge one by one, the clock comes from one side", () => {
  const base = oneList({ items: [item("x"), item("y")], minutes: 30 });
  const mine = oneList({ items: [item("x"), item("y")], minutes: 45, startedAt: 100, pausedMs: 0 });
  const theirs = oneList({ items: [item("x", "milk"), item("y")], minutes: 30, name: "Shop", startedAt: 90, pausedMs: 7 });
  const out = merge3(base, mine, theirs).classics[0];
  assert.deepEqual([out.name, out.minutes, out.startedAt, out.pausedMs], ["Shop", 45, 100, 0]);
  assert.equal(out.items[0].text, "milk");
});

test("list: the two sides tick the last items, so the clock stops at the last tick", () => {
  const sweeping = (items) => oneList({ items, startedAt: 100, pausedMs: 0 });
  const base = sweeping([item("a"), item("b")]);
  const phone = sweeping([tick("a", 500), item("b")]);
  const laptop = sweeping([item("a"), tick("b", 400)]);
  for (const out of [merge3(base, phone, laptop), merge3(base, laptop, phone)]) {
    assert.equal(out.classics[0].finishedAt, 500);
    assert.equal(out.classics[0].pause, undefined);
  }
});

test("list: an item added elsewhere puts a finished list back in play", () => {
  const base = oneList({ items: [item("a")], startedAt: 100 });
  const done = oneList({ items: [tick("a", 200)], startedAt: 100, finishedAt: 200 });
  const added = oneList({ items: [item("a"), item("b")], startedAt: 100 });
  for (const out of [merge3(base, done, added), merge3(base, added, done)]) {
    assert.equal(out.classics[0].finishedAt, undefined);
    assert.deepEqual(out.classics[0].items.map((i) => i.done), [true, false]);
  }
});

test("plan: each side finishes one of the last two tasks, so it unlocks", () => {
  const base = onePlan({ tasks: [running("1", 1), running("2", 2)], locked: true }, { multitask: true });
  const one = onePlan({ tasks: [finished("1", 9), running("2", 2)], locked: true }, { multitask: true });
  const two = onePlan({ tasks: [running("1", 1), finished("2", 8)], locked: true }, { multitask: true });
  const out = merge3(base, one, two).plans[0];
  assert.deepEqual(out.tasks.map((t) => t.status), ["done", "done"]);
  assert.equal(out.locked, false);
});

test("plan: each side ticks half a checklist, so the running task finishes", () => {
  const run = (checklist) => onePlan({ tasks: [running("1", 10, { checklist })], locked: true });
  const out = merge3(run([item("a"), item("b")]), run([tick("a", 50), item("b")]), run([item("a"), tick("b", 60)]));
  assert.equal(out.plans[0].tasks[0].status, "done");
  assert.equal(out.plans[0].tasks[0].completedAt, 60);
  assert.equal(out.plans[0].locked, false);
});

test("two tasks started with multitask off: the earlier keeps running, none is lost", () => {
  const base = onePlan({ tasks: [task("1"), task("2")] });
  const one = onePlan({ tasks: [running("1", 20), task("2")], locked: true });
  const two = onePlan({ tasks: [task("1"), running("2", 10)], locked: true });
  for (const out of [merge3(base, one, two), merge3(base, two, one)]) {
    assert.deepEqual(out.plans[0].tasks.map((t) => [t.id, t.status]).sort(), [["1", "todo"], ["2", "active"]]);
    assert.equal(out.plans[0].locked, true);
  }
  const multi = merge3(base, { ...one, multitask: true }, two).plans[0];
  assert.deepEqual(multi.tasks.map((t) => t.status), ["active", "active"]);
});

test("Pending holds an item once, and not one that got ticked", () => {
  const moved = (id) =>
    oneList(
      { items: [{ ...tick("x", 4), moved: true }] },
      { pending: [{ id, text: "x", from: "l", listId: "l", itemId: "x", createdAt: 1 }] },
    );
  const base = oneList({ items: [item("x")] });
  assert.deepEqual(ids(merge3(base, moved("p1"), moved("p2")).pending), ["p2"]);
  assert.deepEqual(merge3(base, oneList({ items: [tick("x", 9)] }), moved("p2")).pending, []);
});

// ---------- random devices ----------

function random(seed) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** One edit the app allows, made in place. Records what was added and deleted. */
function edit(s, rand, log, clock, device) {
  const any = (list) => list[Math.floor(rand() * list.length)];
  const fresh = () => {
    const id = `${device}-${log.n++}`;
    log.added.add(id);
    return id;
  };
  const drop = (owner, key, victim) => {
    // whatever was inside goes with it
    const gone = [victim, ...(victim.tasks ?? []), ...(victim.items ?? [])];
    for (const x of gone.flatMap((g) => [g, ...(g.checklist ?? [])])) log.deleted.add(x.id);
    owner[key] = owner[key].filter((x) => x !== victim);
  };
  const p = any(s.plans);
  const c = any(s.classics);
  const t = any(p.tasks);
  const i = any(c.items);
  const actions = [
    () => s.plans.push(plan(fresh())),
    () => s.classics.push(list(fresh())),
    () => s.plans.length > 1 && drop(s, "plans", p),
    () => s.classics.length > 1 && drop(s, "classics", c),
    () => (p.name = `n${clock}`),
    () => (c.name = `n${clock}`),
    () => !p.locked && p.tasks.push(task(fresh())),
    () => !p.locked && p.tasks.push({ ...task(fresh()), checklist: [item(fresh()), item(fresh())] }),
    () => !p.locked && t && drop(p, "tasks", t),
    () => !p.locked && t && (t.minutes = 1 + Math.floor(rand() * 90)),
    () => {
      if (!t || t.status !== "todo" || p.pause || (!s.multitask && p.tasks.some((x) => x.status === "active"))) return;
      Object.assign(t, { status: "active", startedAt: clock, pausedMs: 0 });
      Object.assign(p, { locked: true, between: undefined });
    },
    () => {
      if (!t || t.status !== "active") return;
      Object.assign(t, { status: "done", completedAt: clock });
      const all = p.tasks.every((x) => x.status === "done");
      const more = !all && !p.tasks.some((x) => x.status === "active");
      Object.assign(p, { between: more ? { at: clock } : undefined, locked: all ? false : p.locked });
      if (all) p.pause = undefined;
    },
    () => {
      const entry = t?.checklist && any(t.checklist);
      if (entry) Object.assign(entry, { done: !entry.done, doneAt: entry.done ? undefined : clock });
    },
    () => (p.pause = p.pause ? undefined : { startedAt: clock, until: clock + 50 }),
    () => c.items.push(item(fresh())) && (c.finishedAt = undefined),
    () => i && drop(c, "items", i),
    () => i && (i.text = `t${clock}`),
    () => {
      if (!i || i.moved) return;
      Object.assign(i, { done: !i.done, doneAt: i.done ? undefined : clock });
      if (c.startedAt !== undefined && c.finishedAt === undefined && c.items.every((x) => x.done)) c.finishedAt = clock;
    },
    () => {
      if (!i || i.done) return;
      Object.assign(i, { done: true, doneAt: clock, moved: true });
      s.pending.push({ id: `${device}-p${log.n++}`, text: i.text, from: c.name, listId: c.id, itemId: i.id, createdAt: clock });
    },
    () => c.items.some((x) => !x.done) && Object.assign(c, { startedAt: clock, pausedMs: 0, finishedAt: undefined }),
    () => Object.assign(c, { startedAt: undefined, pausedMs: undefined, pause: undefined, finishedAt: undefined }),
    () => (s.multitask = !s.multitask),
    () => (s.visibleCount = 1 + Math.floor(rand() * 3)),
  ];
  // lean towards building things up, so there is something to fight over
  any([...actions, actions[6], actions[7], actions[10], actions[14], actions[14], actions[17]])();
  s.activePlanId = any(s.plans).id;
}

const everyId = (s) =>
  new Set([
    ...ids(s.plans),
    ...ids(s.classics),
    ...s.plans.flatMap((p) => p.tasks.flatMap((t) => [t.id, ...ids(t.checklist ?? [])])),
    ...s.classics.flatMap((c) => ids(c.items)),
  ]);

/** The engine's two moves: push (transact, then adopt what was committed) and pull (a snapshot). */
function network() {
  const net = { cloud: null, rev: 0, writes: 0 };
  net.push = (d) => {
    if (d.base && sameData(d.local, d.base)) return;
    const merged = net.cloud ? merge3(d.base, d.local, net.cloud) : d.local;
    if (!net.cloud || !sameData(merged, net.cloud)) {
      net.cloud = structuredClone(merged);
      net.writes++;
      net.rev++;
    }
    d.local = structuredClone(merge3(d.local, d.local, net.cloud));
    d.base = structuredClone(net.cloud);
    d.rev = net.rev;
  };
  net.pull = (d) => {
    if (!net.cloud || d.rev === net.rev) return;
    d.local = structuredClone(merge3(d.base, d.local, net.cloud));
    d.base = structuredClone(net.cloud);
    d.rev = net.rev;
  };
  return net;
}

test("random devices settle on the same data, lose no additions and stop writing", () => {
  for (let seed = 1; seed <= 600; seed++) {
    const rand = random(seed);
    const net = network();
    const log = { n: 0, added: new Set(), deleted: new Set() };
    const devices = Array.from({ length: 2 + (seed % 2) }, () => ({ base: null, rev: 0, local: state() }));
    net.push(devices[0]);
    devices.forEach(net.pull);
    for (let step = 1; step <= 120; step++) {
      const at = Math.floor(rand() * devices.length);
      const d = devices[at];
      const move = rand();
      if (move < 0.7) edit(d.local, rand, log, step * 10, `d${at}`);
      else if (move < 0.85) net.push(d);
      else net.pull(d);
    }
    const everyone = () => devices.forEach((d) => (net.pull(d), net.push(d)));
    everyone();
    everyone();
    const writes = net.writes;
    everyone();
    everyone();
    assert.equal(net.writes, writes, `seed ${seed}: still writing`);
    for (const d of devices) assert.ok(sameData(d.local, net.cloud), `seed ${seed}: devices differ`);
    const have = everyId(net.cloud);
    // gone only if someone deleted it, or something it was inside
    for (const id of log.added) assert.ok(log.deleted.has(id) || have.has(id), `seed ${seed}: lost ${id}`);
    for (const p of net.cloud.plans) {
      if (p.tasks.some((t) => t.status === "active")) assert.ok(p.locked, `seed ${seed}: running but unlocked`);
    }
  }
});

test("random additions on several devices all survive", () => {
  for (let seed = 1; seed <= 300; seed++) {
    const rand = random(seed);
    const net = network();
    const added = [];
    const devices = [0, 1, 2].map(() => ({ base: null, rev: 0, local: state() }));
    net.push(devices[0]);
    devices.forEach(net.pull);
    for (let step = 0; step < 80; step++) {
      const at = Math.floor(rand() * 3);
      const d = devices[at];
      const move = rand();
      if (move < 0.6) {
        const id = `${at}-${step}`;
        const owner = rand() < 0.5 ? d.local.plans[0].tasks : d.local.classics[0].items;
        owner.push(owner === d.local.plans[0].tasks ? task(id) : item(id));
        added.push(id);
      } else if (move < 0.8) net.push(d);
      else net.pull(d);
    }
    for (let round = 0; round < 2; round++) devices.forEach((d) => (net.pull(d), net.push(d)));
    const have = everyId(net.cloud);
    for (const id of added) assert.ok(have.has(id), `seed ${seed}: lost ${id}`);
    for (const d of devices) assert.ok(sameData(d.local, net.cloud), `seed ${seed}: devices differ`);
  }
});
