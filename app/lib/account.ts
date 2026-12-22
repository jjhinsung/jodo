// Accounts, for the screens. Nothing here throws; errors come back as short sentences.
import { useSyncExternalStore } from "react";
import * as engine from "./sync/engine";
import { accountsEnabled } from "./sync/enabled";
import type { Account } from "./sync/engine";

export { accountsEnabled };
export type { Account };

type Result = { ok: true } | { ok: false; error: string };

export function useAccount(): Account {
  return useSyncExternalStore(engine.watchAccount, engine.getAccount, () => engine.GUEST);
}

/** Call when the sign-in dialog opens: a Google popup is blocked if the SDK is still loading. */
export function preloadAccounts(): Promise<void> {
  return engine.preload();
}

const WRONG = "Wrong email or password.";
const OFFLINE = "No connection. Check your internet and try again.";
const MESSAGES: Record<string, string> = {
  "auth/invalid-credential": WRONG,
  "auth/invalid-login-credentials": WRONG,
  "auth/wrong-password": WRONG,
  "auth/user-not-found": WRONG,
  "auth/user-disabled": "This account has been turned off.",
  "auth/email-already-in-use": "That email already has an account. Try signing in.",
  "auth/weak-password": "That password is too weak. Use at least 6 characters.",
  "auth/password-does-not-meet-requirements": "That password is too weak. Try a longer one.",
  "auth/missing-password": "Enter your password.",
  "auth/invalid-email": "That email address doesn't look right.",
  "auth/missing-email": "Enter your email address.",
  "auth/too-many-requests": "Too many tries. Wait a little and try again.",
  "auth/network-request-failed": OFFLINE,
  unavailable: OFFLINE,
  "deadline-exceeded": OFFLINE,
  "auth/popup-closed-by-user": "",
  "auth/cancelled-popup-request": "",
  "auth/user-cancelled": "",
  "auth/popup-blocked": "Your browser blocked the Google window. Allow pop-ups and try again.",
  "auth/unauthorized-domain": "Sign-in isn't set up for this web address yet.",
  "auth/operation-not-allowed": "That way of signing in isn't turned on yet.",
  "auth/user-mismatch": "That's a different account. Pick the one you're signed in with.",
  "auth/no-current-user": "Sign in again first.",
  "jodo/newer": "Jodo has been updated. Refresh the page and try again.",
  "jodo/unreadable": "Couldn't read the data saved in that account.",
  "jodo/storage": "This browser couldn't save your data. Free up some storage and try again.",
};

async function attempt(work: () => Promise<unknown>): Promise<Result> {
  if (!accountsEnabled) return { ok: false, error: "Accounts aren't set up yet." };
  try {
    await work();
    return { ok: true };
  } catch (error) {
    const code = (error as { code?: string })?.code ?? "";
    return { ok: false, error: MESSAGES[code] ?? "Something went wrong. Please try again." };
  }
}

export function signUp(email: string, password: string): Promise<Result> {
  return attempt(() => engine.authenticate((b) => b.signUp(email.trim(), password)));
}

export function signIn(email: string, password: string): Promise<Result> {
  return attempt(() => engine.authenticate((b) => b.signIn(email.trim(), password)));
}

export function signInWithGoogle(): Promise<Result> {
  return attempt(() => engine.authenticate((b) => b.signInWithGoogle()));
}

/** Succeeds whether or not the address has an account. */
export function sendReset(email: string): Promise<Result> {
  return attempt(() =>
    engine.request(async (b) => {
      try {
        await b.sendReset(email.trim());
      } catch (error) {
        if ((error as { code?: string }).code !== "auth/user-not-found") throw error;
      }
    }),
  );
}

export function deleteAccount(password?: string): Promise<Result> {
  return attempt(() => engine.deleteAccount(password));
}

/** "unsaved" = some changes haven't reached the account. Pass force to sign out and lose them. */
export async function signOut(options?: { force?: boolean }): Promise<{ ok: true } | { ok: false; reason: "unsaved" }> {
  try {
    return await engine.signOut(options?.force);
  } catch {
    return { ok: false, reason: "unsaved" };
  }
}
