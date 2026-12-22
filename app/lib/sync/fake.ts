// A pretend cloud kept in localStorage, for testing accounts without Firebase. Never in production.
// Turn on with NEXT_PUBLIC_JODO_FAKE_CLOUD=1; drive it from the console with window.__jodoFakeCloud.
import { cloudError, type CloudBackend, type CloudDoc, type CloudUser } from "./backend";

const KEY = "jodo-fake-cloud";
const DELAY = 200;
const GOOGLE_EMAIL = "google-user@example.com";

type FakeUser = CloudUser & { password?: string };
// the session is a copy of the user, so it outlives a deleted account as Firebase's cached user does
type Cloud = { users: Record<string, FakeUser>; docs: Record<string, CloudDoc>; session: CloudUser | null };

const load = (): Cloud => {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return JSON.parse(raw);
  } catch {
    /* start over */
  }
  return { users: {}, docs: {}, session: null };
};

const wait = () => new Promise((resolve) => setTimeout(resolve, DELAY));
const publicUser = ({ uid, email, provider }: FakeUser): CloudUser => ({ uid, email, provider });

export function createFakeBackend(): CloudBackend {
  let offline = false; // per tab
  const watchers = new Set<() => void>();
  const notify = () => setTimeout(() => watchers.forEach((w) => w()), DELAY);
  window.addEventListener("storage", (e) => {
    if (e.key === KEY || e.key === null) notify();
  });

  function change<T>(fn: (cloud: Cloud) => T): T {
    const cloud = load();
    const result = fn(cloud);
    localStorage.setItem(KEY, JSON.stringify(cloud));
    notify();
    return result;
  }

  /** Every request: takes a moment, and fails while offline. */
  async function network() {
    await wait();
    if (offline) throw cloudError("auth/network-request-failed");
  }

  const me = (cloud: Cloud) => {
    const user = Object.values(cloud.users).find((u) => u.uid === cloud.session?.uid);
    if (!user) throw cloudError("auth/no-current-user");
    return user;
  };

  function enter(cloud: Cloud, user: FakeUser) {
    cloud.session = publicUser(user);
    return cloud.session;
  }

  function watch(send: () => void) {
    watchers.add(send);
    notify();
    return () => {
      watchers.delete(send);
    };
  }

  const backend: CloudBackend = {
    observeUser(listener) {
      let last: string | null | undefined;
      return watch(() => {
        const { session } = load();
        const uid = session?.uid ?? null;
        if (uid === last) return;
        last = uid;
        listener(session);
      });
    },
    async signUp(email, password) {
      await network();
      if (!email.includes("@")) throw cloudError("auth/invalid-email");
      if (password.length < 6) throw cloudError("auth/weak-password");
      return change((cloud) => {
        const key = email.toLowerCase();
        if (cloud.users[key]) throw cloudError("auth/email-already-in-use");
        const user: FakeUser = { uid: crypto.randomUUID(), email: key, provider: "password", password };
        cloud.users[key] = user;
        return enter(cloud, user);
      });
    },
    async signIn(email, password) {
      await network();
      return change((cloud) => {
        const user = cloud.users[email.toLowerCase()];
        if (!user || user.password !== password) throw cloudError("auth/invalid-credential");
        return enter(cloud, user);
      });
    },
    async signInWithGoogle() {
      await network();
      return change((cloud) => {
        const user = (cloud.users[GOOGLE_EMAIL] ??= { uid: crypto.randomUUID(), email: GOOGLE_EMAIL, provider: "google" });
        return enter(cloud, user);
      });
    },
    sendReset: network,
    async signOut() {
      change((cloud) => {
        cloud.session = null;
      });
    },
    async reauthenticate(password) {
      await network();
      const user = me(load());
      if (user.provider === "google") return;
      if (!password) throw cloudError("auth/missing-password");
      if (user.password !== password) throw cloudError("auth/invalid-credential");
    },
    async deleteUser() {
      await network();
      change((cloud) => {
        delete cloud.users[me(cloud).email!];
        cloud.session = null;
      });
    },
    async userExists() {
      await network();
      const cloud = load();
      return Object.values(cloud.users).some((u) => u.uid === cloud.session?.uid);
    },

    subscribe(uid, listener) {
      let last: string | undefined;
      return watch(() => {
        if (offline) return;
        const doc = load().docs[uid] ?? null;
        const text = JSON.stringify(doc);
        if (text === last) return;
        last = text;
        listener(doc);
      });
    },
    async get(uid) {
      await network();
      return load().docs[uid] ?? null;
    },
    async transact(uid, fn) {
      await network();
      return change((cloud) => {
        const next = fn(cloud.docs[uid] ?? null);
        if (next) cloud.docs[uid] = next;
        return cloud.docs[uid] ?? null;
      });
    },
    async deleteDoc(uid) {
      await network();
      change((cloud) => {
        delete cloud.docs[uid];
      });
    },
  };

  const here = (cloud: Cloud, uid?: string) => uid ?? me(cloud).uid;
  const tools = {
    setOffline(value: boolean) {
      offline = value;
      window.dispatchEvent(new Event(value ? "offline" : "online"));
      if (!value) notify();
    },
    /** Everything in the pretend cloud (passwords left out). */
    dump() {
      const cloud = load();
      return {
        session: cloud.session,
        users: Object.values(cloud.users).map(publicUser),
        docs: Object.fromEntries(
          Object.entries(cloud.docs).map(([uid, d]) => [uid, { v: d.v, rev: d.rev, state: JSON.parse(d.json) }]),
        ),
      };
    },
    reset() {
      change((cloud) => Object.assign(cloud, { users: {}, docs: {}, session: null }));
    },
    /** Act as another device: change the cloud copy, e.g. edit((s) => { s.plans[0].name = "Phone" }). */
    edit(fn: (state: Record<string, unknown>) => unknown, uid?: string) {
      change((cloud) => {
        const id = here(cloud, uid);
        const doc = cloud.docs[id];
        if (!doc) throw cloudError("not-found");
        const state = JSON.parse(doc.json);
        cloud.docs[id] = { ...doc, rev: doc.rev + 1, json: JSON.stringify(fn(state) ?? state) };
      });
    },
    /** Act as another device deleting the account. */
    deleteAccountElsewhere(uid?: string) {
      change((cloud) => {
        const id = here(cloud, uid);
        delete cloud.docs[id];
        for (const [email, user] of Object.entries(cloud.users)) if (user.uid === id) delete cloud.users[email];
      });
    },
    /** The session expires without anyone pressing "Sign out". */
    endSession() {
      change((cloud) => {
        cloud.session = null;
      });
    },
  };
  (window as unknown as { __jodoFakeCloud: typeof tools }).__jodoFakeCloud = tools;

  return backend;
}
