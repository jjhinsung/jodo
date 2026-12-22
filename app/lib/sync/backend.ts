// What sync needs from a cloud. Implemented by ./firebase (real) and ./fake (local testing).
// Failures throw errors carrying Firebase-style `code`s.

export type CloudUser = { uid: string; email: string | null; provider: "password" | "google" };

/** users/{uid}/state/main (the real one also carries updatedAt). */
export type CloudDoc = { v: number; rev: number; json: string };

export interface CloudBackend {
  // auth
  observeUser(listener: (user: CloudUser | null) => void): () => void;
  signUp(email: string, password: string): Promise<CloudUser>;
  signIn(email: string, password: string): Promise<CloudUser>;
  signInWithGoogle(): Promise<CloudUser>;
  sendReset(email: string): Promise<void>;
  signOut(): Promise<void>;
  /** Password accounts pass their password; Google accounts get the popup again. */
  reauthenticate(password?: string): Promise<void>;
  deleteUser(): Promise<void>;
  /** Asks the server whether the signed-in user still exists. */
  userExists(): Promise<boolean>;

  // the document
  /** Server-confirmed contents only (never a guess from a cache); null = no document. */
  subscribe(uid: string, listener: (doc: CloudDoc | null) => void, onError: (error: unknown) => void): () => void;
  get(uid: string): Promise<CloudDoc | null>;
  /** `fn` returns the document to write, or null to leave it. It may run more than once. */
  transact(uid: string, fn: (current: CloudDoc | null) => CloudDoc | null): Promise<CloudDoc | null>;
  deleteDoc(uid: string): Promise<void>;
}

export function cloudError(code: string): Error & { code: string } {
  return Object.assign(new Error(code), { code });
}
