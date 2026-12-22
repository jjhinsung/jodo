"use client";

import { Inter } from "next/font/google";
import { useRef, useState } from "react";
import { accountsEnabled, useAccount } from "../lib/account";
import AccountDialog from "./AccountDialog";

const inter = Inter({ subsets: ["latin"] });

const DOTS = { saved: "bg-green-500", saving: "bg-[#3B82F6]", offline: "bg-amber-400", error: "bg-red-500" };

const base = `${inter.className} relative flex cursor-pointer items-center justify-center whitespace-nowrap rounded-full border border-[#F2E9DC]/30 bg-neutral-950 font-bold leading-none tracking-normal text-[#F2E9DC] transition-colors hover:border-[#F2E9DC]/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#93C5FD]`;

/** "home" sits top right of the homepage; "compact" goes under Home in the narrow left column. */
export default function AccountButton({ variant = "home" }: { variant?: "home" | "compact" }) {
  const account = useAccount();
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  if (!accountsEnabled) return null;

  const compact = variant === "compact";
  const guest = account.status === "guest";
  // until connected, "saved" would be a promise we can't make yet
  const state = account.status === "connecting" && account.sync === "saved" ? "saving" : account.sync;
  const size = compact ? "h-8" : "h-11";
  const shape = guest ? `${size} ${compact ? "w-14 text-xs" : "px-5 text-sm"}` : `${size} ${compact ? "w-8 text-sm" : "w-11 text-base"}`;

  return (
    <>
      <div className={compact ? "flex justify-center" : "flex h-14 items-center justify-end"}>
        <button
          ref={button}
          type="button"
          onClick={() => setOpen(true)}
          aria-haspopup="dialog"
          aria-label={guest ? undefined : `Account: ${state}`}
          title={guest ? (account.message ?? undefined) : `Account: ${state}`}
          className={`${base} ${shape}`}
        >
          {guest ? "Sign in" : (account.email?.[0]?.toUpperCase() ?? "?")}
          {(!guest || account.message) && (
            <span
              aria-hidden="true"
              className={`absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-neutral-950 ${guest ? DOTS.offline : DOTS[state]}`}
            />
          )}
        </button>
      </div>
      {guest && account.message && (
        <p
          role="status"
          className={compact ? "sr-only" : `${inter.className} ml-auto max-w-48 text-right text-xs leading-snug text-[#F2E9DC]/75`}
        >
          {account.message}
        </p>
      )}
      {open && (
        <AccountDialog
          onClose={() => {
            setOpen(false);
            button.current?.focus({ preventScroll: true }); // Safari doesn't do this itself
          }}
        />
      )}
    </>
  );
}
