"use client";

import { useState } from "react";
import { deleteAccount, signOut, type Account } from "../lib/account";
import { alert, danger, field, heading, label, note, primary, quiet, secondary } from "./accountStyles";

type Props = {
  account: Account;
  onBusy: (busy: boolean) => void;
  onDone: () => void;
};

export function syncText({ status, sync, message }: Account) {
  if (sync === "error") return message ?? "Couldn't sync. Your changes are saved in this browser.";
  if (sync === "offline") return "Offline. Changes are saved here and will sync later.";
  if (status === "connecting") return "Connecting…";
  return sync === "saving" ? "Saving…" : "All changes saved";
}

export default function AccountSignedIn({ account, onBusy, onDone }: Props) {
  const [view, setView] = useState<"main" | "unsaved" | "delete">("main");
  const [returned, setReturned] = useState(false); // came back from a confirmation
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const needsPassword = account.provider === "password";

  function start() {
    setBusy(true);
    setError("");
    onBusy(true);
  }

  function stop() {
    setBusy(false);
    onBusy(false);
  }

  function back() {
    setView("main");
    setReturned(true);
    setPassword("");
    setError("");
  }

  async function leave(force?: boolean) {
    start();
    const result = await signOut({ force });
    if (result.ok) return onDone();
    stop();
    setView("unsaved");
  }

  async function remove(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    start();
    const result = await deleteAccount(needsPassword ? password : undefined);
    if (result.ok) return onDone();
    stop();
    setError(result.error); // "" = they closed the Google window
  }

  if (view === "unsaved") {
    return (
      <div className="space-y-4">
        <h2 id="account-title" className={heading}>
          Not everything is saved yet
        </h2>
        <p className="leading-relaxed">
          Some changes haven&apos;t reached your account. If you sign out now, those changes will be lost.
        </p>
        <button type="button" autoFocus disabled={busy} onClick={back} className={primary}>
          Stay signed in
        </button>
        <div className="text-center">
          <button type="button" disabled={busy} onClick={() => leave(true)} className={quiet}>
            {busy ? "Signing out…" : "Sign out anyway"}
          </button>
        </div>
      </div>
    );
  }

  if (view === "delete") {
    return (
      <form onSubmit={remove} className="space-y-4">
        <h2 id="account-title" className={heading}>
          Delete your account?
        </h2>
        <p className="leading-relaxed">
          This permanently deletes your account and all its plans and lists. It can&apos;t be undone.
        </p>
        {needsPassword ? (
          <div>
            {/* tells password managers whose password this is */}
            <input type="email" autoComplete="username" value={account.email ?? ""} readOnly hidden />
            <label htmlFor="account-delete-password" className={label}>
              Password
            </label>
            <input
              id="account-delete-password"
              type="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className={field}
            />
          </div>
        ) : (
          <p className={note}>A Google window will ask you to confirm it&apos;s you.</p>
        )}
        {error && (
          <p role="alert" className={alert}>
            {error}
          </p>
        )}
        <button type="button" autoFocus disabled={busy} onClick={back} className={secondary}>
          Cancel
        </button>
        <button type="submit" disabled={busy} className={danger}>
          {busy ? "Deleting…" : "Delete my account"}
        </button>
      </form>
    );
  }

  return (
    <div className="space-y-4">
      <h2 id="account-title" className={heading}>
        Your account
      </h2>
      <div>
        <p className="break-all font-semibold">{account.email}</p>
        <p className={note}>
          {account.provider === "google" ? "Signed in with Google" : "Signed in with email and password"}
        </p>
      </div>
      <p
        role="status"
        className={`rounded-xl border border-neutral-800 bg-neutral-900 px-3 py-2 text-sm ${account.sync === "error" ? "text-red-400" : ""}`}
      >
        {syncText(account)}
      </p>
      <button type="button" autoFocus={returned} disabled={busy} onClick={() => leave()} className={primary}>
        {busy ? "Signing out…" : "Sign out"}
      </button>
      <p className={note}>This removes your plans from this browser. They stay in your account.</p>
      <div className="border-t border-neutral-800 pt-4 text-center">
        <button type="button" disabled={busy} onClick={() => setView("delete")} className={`${quiet} hover:text-red-400`}>
          Delete account
        </button>
      </div>
    </div>
  );
}
