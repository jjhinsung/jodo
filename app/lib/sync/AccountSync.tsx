"use client";

import { useEffect } from "react";
import { start } from "./engine";

/** Renders nothing: starts account sync on whichever page is open. */
export default function AccountSync() {
  useEffect(start, []);
  return null;
}
