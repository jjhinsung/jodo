"use client";

import type { ComponentProps } from "react";
import { showSweepingClassic } from "../lib/jodo";
import TransitionLink from "./TransitionLink";

/** Link to Sweep that first switches to the list whose clock is running. */
export default function SweepLink(props: Omit<ComponentProps<typeof TransitionLink>, "href" | "kind" | "onClick">) {
  return <TransitionLink {...props} kind="slash" href="/classic/strike" onClick={showSweepingClassic} />;
}
