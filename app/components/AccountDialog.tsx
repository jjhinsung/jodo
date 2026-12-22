"use client";

import { Inter } from "next/font/google";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { preloadAccounts, useAccount, type Account } from "../lib/account";
import AccountGuest from "./AccountGuest";
import AccountSignedIn from "./AccountSignedIn";

const inter = Inter({ subsets: ["latin"] });

/** Mounted only while open. Portalled to <body> so no page's fonts, colours or handlers reach it. */
export default function AccountDialog({ onClose }: { onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const pressedOutside = useRef(false);
  const live = useAccount();
  // Held while something is in progress, so the view doesn't switch (and lose its error) midway.
  const [held, setHeld] = useState<Account | null>(null);
  const account = held && (held.status === "guest" || live.status === "guest") ? held : live;

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    preloadAccounts();
    dialog.showModal();
    dialog.focus();
    const root = document.documentElement;
    const overflow = root.style.overflow;
    root.style.overflow = "hidden";
    return () => {
      root.style.overflow = overflow;
      dialog.close();
    };
  }, []);

  const close = () => ref.current?.close();
  const onBusy = (busy: boolean) => setHeld(busy ? live : null);

  return createPortal(
    <dialog
      ref={ref}
      tabIndex={-1}
      aria-labelledby="account-title"
      // a stale close event can arrive after the dialog has been reopened (dev double effects)
      onClose={() => !ref.current?.open && onClose()}
      onPointerDown={(e) => (pressedOutside.current = e.target === e.currentTarget)}
      onClick={(e) => {
        e.stopPropagation();
        // a drag that starts inside and ends outside isn't a click outside
        if (pressedOutside.current && e.target === e.currentTarget) close();
      }}
      // keep the page's keyboard shortcuts from firing underneath
      onKeyDown={(e) => e.stopPropagation()}
      className={`${inter.className} m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-sm overflow-y-auto overscroll-contain rounded-2xl border border-neutral-800 bg-neutral-950 p-0 text-left text-base font-normal normal-case leading-normal tracking-normal text-[#F2E9DC] shadow-[0_30px_80px_rgba(0,0,0,0.6)] outline-none [color-scheme:dark] backdrop:bg-black/70`}
    >
      <div className="relative p-6">
        <button
          type="button"
          onClick={close}
          aria-label="Close"
          className="absolute right-4 top-4 flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg text-2xl leading-none text-[#F2E9DC]/60 hover:bg-neutral-900 hover:text-[#F2E9DC] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#93C5FD]"
        >
          ×
        </button>
        {account.status === "guest" ? (
          <AccountGuest message={live.message} onBusy={onBusy} onDone={close} />
        ) : (
          <AccountSignedIn account={account} onBusy={onBusy} onDone={close} />
        )}
      </div>
    </dialog>,
    document.body,
  );
}
