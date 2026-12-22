// The real cloud. Only ever loaded with import(), so guests never download Firebase.
import { getApps, initializeApp, type FirebaseOptions } from "firebase/app";
import {
  createUserWithEmailAndPassword,
  deleteUser,
  EmailAuthProvider,
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  reauthenticateWithCredential,
  reauthenticateWithPopup,
  reload,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  type User,
} from "firebase/auth";
import {
  doc,
  getDocFromServer,
  initializeFirestore,
  memoryLocalCache,
  onSnapshot,
  runTransaction,
  serverTimestamp,
  type DocumentSnapshot,
} from "firebase/firestore";
import { cloudError, type CloudBackend, type CloudDoc, type CloudUser } from "./backend";

const toUser = (u: User): CloudUser => ({
  uid: u.uid,
  email: u.email,
  provider: u.providerData.some((p) => p.providerId === "password") ? "password" : "google",
});

function toDoc(snap: DocumentSnapshot): CloudDoc | null {
  if (!snap.exists()) return null;
  const d = snap.data();
  return { v: Number(d.v), rev: Number(d.rev), json: String(d.json) };
}

function google() {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: "select_account" });
  return provider;
}

export function createFirebaseBackend(config: FirebaseOptions): CloudBackend {
  const app = getApps()[0] ?? initializeApp(config);
  const auth = getAuth(app);
  // memory cache: working offline is handled by our own localStorage copy
  const db = initializeFirestore(app, { localCache: memoryLocalCache() });
  const ref = (uid: string) => doc(db, "users", uid, "state", "main");
  const current = () => {
    if (!auth.currentUser) throw cloudError("auth/no-current-user");
    return auth.currentUser;
  };

  return {
    observeUser: (listener) => onAuthStateChanged(auth, (u) => listener(u ? toUser(u) : null)),
    signUp: async (email, password) => toUser((await createUserWithEmailAndPassword(auth, email, password)).user),
    signIn: async (email, password) => toUser((await signInWithEmailAndPassword(auth, email, password)).user),
    signInWithGoogle: async () => toUser((await signInWithPopup(auth, google())).user),
    sendReset: (email) => sendPasswordResetEmail(auth, email),
    signOut: () => signOut(auth),
    async reauthenticate(password) {
      const user = current();
      if (password) {
        await reauthenticateWithCredential(user, EmailAuthProvider.credential(user.email ?? "", password));
      } else if (toUser(user).provider === "password") {
        throw cloudError("auth/missing-password");
      } else {
        await reauthenticateWithPopup(user, google());
      }
    },
    deleteUser: async () => deleteUser(current()),
    async userExists() {
      if (!auth.currentUser) return false;
      try {
        await reload(auth.currentUser);
        return true;
      } catch (error) {
        const code = (error as { code?: string }).code;
        const gone = ["auth/user-token-expired", "auth/user-not-found", "auth/invalid-user-token"];
        if (code && gone.includes(code)) return false;
        throw error;
      }
    },

    subscribe: (uid, listener, onError) =>
      onSnapshot(
        ref(uid),
        { includeMetadataChanges: true },
        (snap) => {
          // offline, a missing cache entry would look like a deleted document
          if (!snap.metadata.fromCache && !snap.metadata.hasPendingWrites) listener(toDoc(snap));
        },
        onError,
      ),
    get: async (uid) => toDoc(await getDocFromServer(ref(uid))),
    transact: (uid, fn) =>
      runTransaction(db, async (tx) => {
        const found = toDoc(await tx.get(ref(uid)));
        const next = fn(found);
        if (!next) return found;
        tx.set(ref(uid), { v: next.v, rev: next.rev, json: next.json, updatedAt: serverTimestamp() });
        return next;
      }),
    // a transaction fails when offline; a plain delete would stay queued and happen later
    deleteDoc: (uid) => runTransaction(db, async (tx) => void tx.delete(ref(uid))),
  };
}
