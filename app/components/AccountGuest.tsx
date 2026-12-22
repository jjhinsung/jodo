"use client";

import { useState } from "react";
import { sendReset, signIn, signInWithGoogle, signUp } from "../lib/account";
import { alert, field, heading, label, link, note, primary, secondary } from "./accountStyles";

type Mode = "in" | "up" | "reset";

type Props = {
  message: string | null; // e.g. "You were signed out…"
  onBusy: (busy: boolean) => void;
  onDone: () => void;
};

export default function AccountGuest({ message, onBusy, onDone }: Props) {
  const [mode, setMode] = useState<Mode>("in");
  const [switched, setSwitched] = useState(false); // don't pop the phone keyboard on first open
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState<"google" | "form" | null>(null);
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);

  function go(next: Mode) {
    setMode(next);
    setSwitched(true);
    setPassword("");
    setShow(false);
    setError("");
    setSent(false);
  }

  async function run(kind: "google" | "form", action: () => ReturnType<typeof signIn>, done: () => void) {
    setBusy(kind);
    setError("");
    onBusy(true);
    const result = await action(); // `action` runs before anything is awaited, so popups aren't blocked
    if (result.ok) return done();
    setError(result.error); // "" = they closed the Google window
    setBusy(null);
    onBusy(false);
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    if (mode === "reset") {
      run("form", () => sendReset(email), () => {
        setSent(true);
        setBusy(null);
        onBusy(false);
      });
    } else run("form", () => (mode === "up" ? signUp : signIn)(email, password), onDone);
  }

  const emailField = (
    <div>
      <label htmlFor="account-email" className={label}>
        Email
      </label>
      <input
        key={mode === "reset" ? "reset" : "sign"}
        id="account-email"
        name="email"
        type="email"
        autoComplete="email"
        autoCapitalize="none"
        spellCheck={false}
        required
        autoFocus={switched}
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        className={field}
      />
    </div>
  );

  const errorLine = error && (
    <p role="alert" className={alert}>
      {error}
    </p>
  );

  if (mode === "reset") {
    return (
      <div className="space-y-4">
        <h2 id="account-title" className={heading}>
          Reset your password
        </h2>
        {sent ? (
          <p role="status" className="leading-relaxed">
            If that email has an account, a reset link is on its way. Check spam too.
          </p>
        ) : (
          <form onSubmit={submit} className="space-y-4">
            {emailField}
            {errorLine}
            <button type="submit" disabled={busy !== null} className={primary}>
              {busy ? "Sending…" : "Send reset link"}
            </button>
          </form>
        )}
        <div className="text-center">
          <button type="button" disabled={busy !== null} onClick={() => go("in")} className={link}>
            Back to sign in
          </button>
        </div>
      </div>
    );
  }

  const up = mode === "up";
  return (
    <div className="space-y-4">
      <h2 id="account-title" className={heading}>
        {up ? "Create your account" : "Sign in to Jodo"}
      </h2>
      {message && (
        <p role="status" className="rounded-xl border border-neutral-800 bg-neutral-900 px-3 py-2 text-sm">
          {message}
        </p>
      )}
      <p className={note}>
        {up
          ? "Your plans and lists on this browser move into your account."
          : "Plans and lists on this browser get added to your account."}
      </p>

      <button
        type="button"
        disabled={busy !== null}
        onClick={() => run("google", signInWithGoogle, onDone)}
        className={secondary}
      >
        <GoogleG />
        {busy === "google" ? "Waiting for Google…" : "Continue with Google"}
      </button>

      <div className="flex items-center gap-3 text-sm text-[#F2E9DC]/50">
        <span className="h-px flex-1 bg-neutral-800" />
        or
        <span className="h-px flex-1 bg-neutral-800" />
      </div>

      <form onSubmit={submit} className="space-y-3">
        {emailField}
        <div>
          <label htmlFor="account-password" className={label}>
            Password
          </label>
          <div className="relative">
            <input
              key={mode} // a fresh field, so password managers see the new autocomplete value
              id="account-password"
              name="password"
              type={show ? "text" : "password"}
              autoComplete={up ? "new-password" : "current-password"}
              autoCapitalize="none"
              spellCheck={false}
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className={`${field} pr-16`}
            />
            <button
              type="button"
              onClick={() => setShow(!show)}
              aria-label={show ? "Hide password" : "Show password"}
              className={`${link} absolute right-3 top-1/2 -translate-y-1/2`}
            >
              {show ? "Hide" : "Show"}
            </button>
          </div>
        </div>
        {!up && (
          <div className="text-right">
            <button type="button" disabled={busy !== null} onClick={() => go("reset")} className={link}>
              Forgot password?
            </button>
          </div>
        )}
        {errorLine}
        <button type="submit" disabled={busy !== null} className={primary}>
          {busy === "form" ? (up ? "Creating account…" : "Signing in…") : up ? "Create account" : "Sign in"}
        </button>
      </form>

      <p className="text-center text-sm text-[#F2E9DC]/60">
        {up ? "Already have an account? " : "New here? "}
        <button type="button" disabled={busy !== null} onClick={() => go(up ? "in" : "up")} className={link}>
          {up ? "Sign in" : "Create an account"}
        </button>
      </p>
      <p className="border-t border-neutral-800 pt-4 text-center text-sm text-[#F2E9DC]/60">
        No account needed. Jodo works without one.
      </p>
    </div>
  );
}

function GoogleG() {
  return (
    <svg aria-hidden="true" viewBox="0 0 18 18" className="h-[18px] w-[18px] shrink-0">
      <path fill="#4285F4" d="M17.64 9.2c0-.64-.06-1.25-.16-1.84H9v3.48h4.84a4.14 4.14 0 0 1-1.8 2.72v2.26h2.92c1.7-1.57 2.68-3.88 2.68-6.62z" />
      <path fill="#34A853" d="M9 18c2.43 0 4.47-.8 5.96-2.18l-2.92-2.26c-.8.54-1.84.86-3.04.86-2.34 0-4.33-1.58-5.04-3.71H.96v2.33A9 9 0 0 0 9 18z" />
      <path fill="#FBBC05" d="M3.96 10.71a5.4 5.4 0 0 1 0-3.42V4.96H.96a9 9 0 0 0 0 8.08l3-2.33z" />
      <path fill="#EA4335" d="M9 3.58c1.32 0 2.51.45 3.44 1.35l2.58-2.59C13.46.89 11.43 0 9 0A9 9 0 0 0 .96 4.96l3 2.33C4.67 5.16 6.66 3.58 9 3.58z" />
    </svg>
  );
}
