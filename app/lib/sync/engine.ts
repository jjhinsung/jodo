// Keeps the browser's copy and the account's copy of JodoState together.
// The browser comes first: jodo.ts saves to localStorage, and this copies it up afterwards.
import { firebaseConfig } from "../firebaseConfig";
import {
  ACCOUNT_KEY,
  emptyState,
  fellBehind,
  heardFromServer,
  keepBeat,
  onFellBehind,
  onLocalChange,
  parseState,
  readState,
  refresh,
  rememberedAccount,
  stateKey,
  writeState,
  type JodoState,
} from "../jodo";
import { cloudError, type CloudBackend, type CloudDoc, type CloudUser } from "./backend";
import { accountsEnabled } from "./enabled";
import { importGuest, merge3, sameData, stableStringify } from "./merge";

export type Account = {
  status: "guest" | "connecting" | "signed-in";
  email: string | null;
  provider: "password" | "google" | null;
  sync: "saved" | "saving" | "offline" | "error";
  message: string | null;
};

export const GUEST: Account = { status: "guest", email: null, provider: null, sync: "saved", message: null };

const VERSION = 1;
const MAX_BYTES = 1_000_000;
const DEBOUNCE = 1500;
const RETRY = [2, 5, 15, 30, 60, 120]; // seconds
const TIMEOUT = 15_000;
const BASE = "jodo-sync-base:";
const PENDING = "jodo-signin-pending"; // a sign-in that a reload may have interrupted

/** The last state both sides agreed on. json null = the account has nothing from us yet. */
type Base = { rev: number; state: JodoState | null };

type Session = {
  uid: string;
  unsubscribe: (() => void) | null;
  timer?: ReturnType<typeof setTimeout>;
  failures: number;
  blocked: boolean; // the cloud copy is from a newer Jodo: don't write
  missing: boolean; // the cloud copy vanished: was the account deleted?
};

let backend: CloudBackend | null = null;
let loading: Promise<CloudBackend> | null = null;
let lastUser: CloudUser | null | undefined; // undefined = the cloud hasn't said yet
let session: Session | null = null;
let busy = 0; // signing in, out or deleting from this tab: ignore auth events meanwhile
let joining: CloudUser | null = null; // signed in, still fetching their data
let sync: Account["sync"] = "saved";
let message: string | null = null;
let started = false;

// ---------- what the screens see ----------

let snapshot: Account | null = null;
const watchers = new Set<() => void>();

function view(): Account {
  if (joining) return { ...GUEST, status: "connecting", email: joining.email, provider: joining.provider };
  const r = rememberedAccount();
  if (!r) return { ...GUEST, message };
  const status = session?.uid === r.uid ? "signed-in" : "connecting";
  return { status, email: r.email, provider: r.provider, sync, message };
}

function publish() {
  const next = view();
  if (snapshot && stableStringify(snapshot) === stableStringify(next)) return;
  snapshot = next;
  watchers.forEach((w) => w());
}

export function getAccount(): Account {
  return (snapshot ??= view());
}

export function watchAccount(listener: () => void) {
  watchers.add(listener);
  publish();
  return () => {
    watchers.delete(listener);
  };
}

function setSync(next: Account["sync"], text: string | null = null) {
  sync = next;
  message = text;
  publish();
}

// ---------- storage ----------

function readBase(uid: string): Base | null {
  try {
    const b = JSON.parse(localStorage.getItem(BASE + uid) ?? "null");
    if (!b || typeof b.rev !== "number") return null;
    return { rev: b.rev, state: typeof b.json === "string" ? parseState(b.json) : null };
  } catch {
    return null;
  }
}

function writeBase(uid: string, rev: number, json: string | null) {
  localStorage.setItem(BASE + uid, JSON.stringify({ rev, json }));
}

/** Write only real differences, so tabs don't keep waking each other. */
function keep(uid: string, state: JodoState) {
  const now = readState(uid);
  if (!now || stableStringify(now) !== stableStringify(state)) writeState(uid, state);
}

/** Is there anything here the account doesn't have yet? */
function unsaved(uid: string) {
  const local = readState(uid);
  if (!local) return false;
  const base = readBase(uid);
  return !base?.state || !sameData(local, base.state);
}

function removeData(uid: string) {
  localStorage.removeItem(stateKey(uid));
  localStorage.removeItem(BASE + uid);
}

/** Forget this account in the browser and go back to the guest's data. */
function wipe(uid: string) {
  if (rememberedAccount()?.uid === uid) localStorage.removeItem(ACCOUNT_KEY);
  removeData(uid);
  refresh();
}

// ---------- plumbing ----------

/** One read-merge-write at a time, across tabs where the browser can. */
let queue: Promise<unknown> = Promise.resolve();
function locked<T>(fn: () => Promise<T> | T): Promise<T> {
  if (typeof navigator !== "undefined" && navigator.locks) {
    return navigator.locks.request("jodo-sync", async () => fn()) as Promise<T>;
  }
  const run = queue.then(fn);
  queue = run.catch(() => {});
  return run;
}

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** Offline requests can hang; give up so nothing waits forever. */
function within<T>(promise: Promise<T>, ms = TIMEOUT): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(cloudError("deadline-exceeded")), ms);
    promise.then(resolve, reject).finally(() => clearTimeout(timer));
  });
}

async function create(): Promise<CloudBackend> {
  // written out in full so production builds drop the fake altogether
  if (process.env.NODE_ENV !== "production" && process.env.NEXT_PUBLIC_JODO_FAKE_CLOUD === "1") {
    return (await import("./fake")).createFakeBackend();
  }
  return (await import("./firebase")).createFirebaseBackend(firebaseConfig!);
}

function load(): Promise<CloudBackend> {
  loading ??= create().then(
    (b) => {
      backend = b;
      b.observeUser(onUser);
      return b;
    },
    () => {
      loading = null;
      throw cloudError("auth/network-request-failed");
    },
  );
  return loading;
}

function connectBackend() {
  load().catch(() => {
    setSync("offline");
    setTimeout(() => rememberedAccount() && !backend && connectBackend(), 30_000);
  });
}

// ---------- the sync loop ----------

const current = (s: Session) => session === s && rememberedAccount()?.uid === s.uid;

function startSession(user: CloudUser) {
  if (session?.uid === user.uid) return;
  stopSession();
  const s: Session = { uid: user.uid, unsubscribe: null, failures: 0, blocked: false, missing: false };
  session = s;
  setSync(unsaved(s.uid) ? "saving" : "saved");
  cycle(s);
}

function stopSession() {
  if (!session) return;
  clearTimeout(session.timer);
  session.unsubscribe?.();
  session = null;
  publish();
}

function listen(s: Session) {
  if (s.unsubscribe || !backend) return;
  s.unsubscribe = backend.subscribe(
    s.uid,
    (doc) => void locked(() => pull(s, doc)).catch((e) => fail(s, e)),
    (error) => {
      s.unsubscribe = null; // a failed listener is dead; the retry makes a new one
      fail(s, error);
    },
  );
}

function schedule(s: Session, delay = DEBOUNCE) {
  clearTimeout(s.timer);
  s.timer = setTimeout(() => cycle(s), delay);
}

async function cycle(s: Session) {
  if (!current(s)) return;
  clearTimeout(s.timer);
  try {
    listen(s);
    await locked(() => (s.missing ? checkMissing(s) : push(s)));
  } catch (error) {
    fail(s, error);
  }
}

function settled(s: Session) {
  s.failures = 0;
  if (s.blocked) return;
  if (unsaved(s.uid)) {
    setSync("saving");
    schedule(s);
  } else setSync("saved");
}

function fail(s: Session, error: unknown) {
  if (!current(s)) return;
  const code = (error as { code?: unknown })?.code;
  const offline =
    !navigator.onLine || ["auth/network-request-failed", "unavailable", "deadline-exceeded"].includes(String(code));
  if (code === "jodo/newer") {
    s.blocked = true;
    return setSync("error", "Jodo has been updated. Refresh the page to keep syncing.");
  }
  if (offline) setSync("offline");
  else if (code === "jodo/too-large") {
    return setSync("error", "There's too much to save to your account. It's still saved in this browser.");
  } else if (code === "jodo/missing") {
    setSync("error", "Your saved data is missing from this account. It's still saved in this browser.");
  } else if (typeof code !== "string") {
    setSync("error", "This browser couldn't save. Free up some storage and try again.");
  } else setSync("error", "Couldn't sync. Your changes are saved in this browser.");
  schedule(s, RETRY[Math.min(s.failures++, RETRY.length - 1)] * 1000);
}

/** The document's state, refusing anything we'd only damage by writing over it. */
function open(doc: CloudDoc): JodoState {
  if (doc.v > VERSION) throw cloudError("jodo/newer");
  const state = parseState(doc.json);
  if (!state) throw cloudError("jodo/unreadable");
  return state;
}

/** Our changes → the account. Call under the lock. */
async function push(s: Session) {
  if (!current(s) || s.blocked || !backend) return;
  const base = readBase(s.uid);
  const local = readState(s.uid);
  if (!local) {
    if (base?.state) writeState(s.uid, base.state);
    return;
  }
  if (base?.state && sameData(local, base.state)) return settled(s);
  if (sync !== "offline") setSync("saving");

  let problem: unknown = null;
  const doc = await within(
    backend.transact(s.uid, (remoteDoc) => {
      problem = null;
      try {
        // we had synced before and it's gone: don't bring a deleted account back
        if (!remoteDoc && base?.state && base.rev >= 1) throw cloudError("jodo/missing");
        const remote = remoteDoc ? open(remoteDoc) : null;
        const merged = remote ? merge3(base?.state ?? null, local, remote) : local;
        if (remote && sameData(merged, remote)) return null;
        const json = JSON.stringify(merged);
        if (new TextEncoder().encode(json).length > MAX_BYTES) throw cloudError("jodo/too-large");
        return { v: VERSION, rev: Math.max(remoteDoc?.rev ?? 0, base?.rev ?? 0) + 1, json };
      } catch (error) {
        problem = error;
        return null;
      }
    }),
  );
  if (problem) {
    if ((problem as { code?: string }).code === "jodo/missing") s.missing = true;
    throw problem;
  }
  if (!current(s) || !doc) return;
  // the user may have kept going while that was in flight
  const committed = open(doc);
  keep(s.uid, merge3(local, readState(s.uid) ?? local, committed));
  writeBase(s.uid, doc.rev, doc.json); // after the local copy: a base ahead of it would undo changes
  heardFromServer();
  settled(s);
}

/** Ask outright: after a long sleep the listener stays quiet if nothing changed. */
async function reread(s: Session) {
  if (!backend) return;
  try {
    const doc = await within(backend.get(s.uid));
    await locked(() => pull(s, doc));
  } catch (error) {
    fail(s, error);
  }
}

/** The account's changes → here. Call under the lock. */
async function pull(s: Session, doc: CloudDoc | null) {
  if (!current(s)) return;
  try {
    await apply(s, doc);
  } finally {
    heardFromServer(); // after the local copy is updated, even if nothing was new
  }
}

async function apply(s: Session, doc: CloudDoc | null): Promise<void> {
  const base = readBase(s.uid);
  if (!doc) {
    if (base?.state && base.rev >= 1) {
      s.missing = true;
      return checkMissing(s);
    }
    return schedule(s);
  }
  s.missing = false;
  if (doc.v <= VERSION) s.blocked = false;
  if (base && doc.rev <= base.rev && doc.v <= VERSION) return;
  const remote = open(doc);
  const local = readState(s.uid) ?? base?.state ?? remote;
  const merged = merge3(base?.state ?? null, local, remote);
  keep(s.uid, merged);
  writeBase(s.uid, doc.rev, doc.json);
  settled(s); // schedules a push if we still have something to add
}

async function checkMissing(s: Session): Promise<void> {
  if (!backend) return;
  // a snapshot from just before our first save can arrive after it, so ask before believing it
  const doc = await within(backend.get(s.uid));
  if (!current(s)) return;
  if (doc) {
    await apply(s, doc);
    return settled(s);
  }
  const exists = await within(backend.userExists());
  if (!current(s)) return;
  if (exists) throw cloudError("jodo/missing");
  stopSession();
  wipe(s.uid);
  setSync("saved", "This account was deleted.");
  await backend.signOut();
}

// ---------- who is signed in ----------

function pendingSignIn() {
  return Date.now() - Number(localStorage.getItem(PENDING) ?? 0) < 5 * 60_000;
}

function onUser(user: CloudUser | null) {
  const first = lastUser === undefined;
  lastUser = user;
  if (busy) return;
  const r = rememberedAccount();
  if (r) {
    if (user?.uid === r.uid) startSession(user);
    else if (!user || first) signedOutElsewhere(r.uid);
  } else if (user && first) {
    // only on page load: finish an interrupted sign-in, or drop a leftover session
    if (pendingSignIn()) authenticate(async () => user).catch(() => {});
    else void backend?.signOut().catch(() => {});
  }
  publish();
}

/** The session ended without "Sign out" here: keep anything that never reached the account. */
function signedOutElsewhere(uid: string) {
  stopSession();
  if (!unsaved(uid)) removeData(uid);
  localStorage.removeItem(ACCOUNT_KEY);
  refresh();
  setSync("saved", "You were signed out. Sign in again to keep syncing.");
}

/** Another tab signed in or out. */
function follow() {
  const r = rememberedAccount();
  if (session && session.uid !== r?.uid) stopSession();
  if (r) {
    message = null;
    connectBackend();
    if (lastUser?.uid === r.uid) startSession(lastUser);
  }
  publish();
}

/**
 * The one moment the guest's data moves into an account. Everything after the read is synchronous,
 * so nothing typed in between can be lost. Call under the lock.
 */
async function adopt(user: CloudUser) {
  const { uid, email, provider } = user;
  if (rememberedAccount()?.uid === uid) return; // another tab got there first
  const doc = await within(backend!.get(uid));
  const remote = doc ? open(doc) : null;

  const kept = readState(uid); // unsaved work from a session that ended on its own
  const account = remote && kept ? merge3(readBase(uid)?.state ?? null, kept, remote) : (remote ?? kept ?? emptyState());
  const merged = importGuest(account, readState(null));

  const keys = [stateKey(uid), BASE + uid, ACCOUNT_KEY, stateKey(null)];
  const before = keys.map((k) => localStorage.getItem(k));
  try {
    writeState(uid, merged);
    writeBase(uid, doc?.rev ?? 0, doc?.json ?? null);
    localStorage.setItem(ACCOUNT_KEY, JSON.stringify({ uid, email, provider }));
    writeState(null, emptyState()); // not removed: that would bring back very old saves
    heardFromServer();
  } catch {
    keys.forEach((k, i) => {
      try {
        const value = before[i];
        if (value === null) localStorage.removeItem(k);
        else localStorage.setItem(k, value);
      } catch {
        /* the guest key is written last, so it is still as it was */
      }
    });
    refresh();
    throw cloudError("jodo/storage");
  }
}

/** A real sign-in or sign-up. `run` must call the cloud straight away (popups need the click). */
export async function authenticate(run: (b: CloudBackend) => Promise<CloudUser>) {
  start();
  busy++;
  try {
    message = null;
    localStorage.setItem(PENDING, String(Date.now()));
    const b = backend ?? (await load());
    const user = await run(b);
    try {
      joining = user;
      publish();
      await locked(() => adopt(user));
    } catch (error) {
      await b.signOut().catch(() => {});
      throw error;
    }
    lastUser = user;
    startSession(user);
  } finally {
    busy--;
    if (!busy) localStorage.removeItem(PENDING);
    joining = null;
    publish();
  }
}

export async function preload() {
  if (!accountsEnabled) return;
  start();
  await load().catch(() => {});
}

export async function request<T>(run: (b: CloudBackend) => Promise<T>): Promise<T> {
  start();
  return run(backend ?? (await load()));
}

/** Push whatever is waiting; gives up quietly. */
async function flush(uid: string) {
  await load();
  while (!session && rememberedAccount()?.uid === uid) await sleep(100);
  for (let i = 0; i < 3 && session && unsaved(uid); i++) await cycle(session);
}

export async function signOut(force = false): Promise<{ ok: true } | { ok: false; reason: "unsaved" }> {
  const r = rememberedAccount();
  if (!r) return { ok: true };
  start();
  if (!force && unsaved(r.uid)) {
    await Promise.race([flush(r.uid).catch(() => {}), sleep(5000)]);
    if (rememberedAccount()?.uid === r.uid && unsaved(r.uid)) return { ok: false, reason: "unsaved" };
  }
  busy++;
  try {
    stopSession();
    wipe(r.uid);
    setSync("saved");
    await within(
      (async () => (backend ?? (await load())).signOut())(),
      5000,
    ).catch(() => {}); // a leftover session is dropped on the next load
  } finally {
    busy--;
  }
  return { ok: true };
}

export async function deleteAccount(password?: string) {
  start();
  const r = rememberedAccount();
  if (!r) throw cloudError("auth/no-current-user");
  const b = backend ?? (await load());
  busy++;
  let removed = false;
  try {
    await b.reauthenticate(password);
    stopSession();
    await locked(async () => {
      await within(b.deleteDoc(r.uid));
      removed = true;
      await within(b.deleteUser());
      wipe(r.uid);
    });
    setSync("saved");
  } catch (error) {
    if (rememberedAccount()?.uid === r.uid && lastUser?.uid === r.uid) {
      // still have an account: an empty base tells the next push to write it all again
      if (removed) writeBase(r.uid, readBase(r.uid)?.rev ?? 0, null);
      startSession(lastUser);
    }
    throw error;
  } finally {
    busy--;
    publish();
  }
}

// ---------- start ----------

export function start() {
  if (started || !accountsEnabled || typeof window === "undefined") return;
  started = true;

  const changed = () => {
    const s = session;
    if (!s || !current(s) || s.blocked) return;
    if (!unsaved(s.uid)) return setSync("saved");
    if (sync === "saved") setSync(navigator.onLine ? "saving" : "offline");
    schedule(s);
  };
  onLocalChange(changed);

  window.addEventListener("storage", (e) => {
    if (e.key === null || e.key === ACCOUNT_KEY) follow();
    // another tab edited or synced
    else if (session && (e.key === stateKey(session.uid) || e.key === BASE + session.uid)) changed();
  });
  window.addEventListener("online", () => {
    if (session) {
      session.failures = 0;
      cycle(session);
    } else if (rememberedAccount()) connectBackend();
  });
  window.addEventListener("offline", () => {
    if (session && unsaved(session.uid)) setSync("offline");
  });
  let hiddenAt = 0;
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") {
      hiddenAt = Date.now();
      if (session && unsaved(session.uid)) cycle(session);
    } else if (hiddenAt && Date.now() - hiddenAt > 30_000) fellBehind();
  });
  onFellBehind(() => {
    if (session) void reread(session);
  });
  setInterval(keepBeat, 5000);

  if (rememberedAccount() || pendingSignIn()) connectBackend();
}
