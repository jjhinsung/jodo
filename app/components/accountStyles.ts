// Shared classes for the account dialog. Fixed colours, so it looks the same over every page.

const ring = "cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#93C5FD]";
const off = "disabled:cursor-default disabled:opacity-60";

export const field =
  "h-12 w-full min-w-0 rounded-xl border border-neutral-800 bg-neutral-900 px-3 text-base text-[#F2E9DC] outline-none focus:border-[#3B82F6] focus:ring-2 focus:ring-[#3B82F6]/50";
export const label = "mb-1.5 block text-sm font-semibold text-[#F2E9DC]/80";
export const primary = `min-h-12 w-full rounded-xl bg-[#F2E9DC] px-4 font-bold text-neutral-950 hover:bg-white ${ring} ${off}`;
export const secondary = `flex min-h-12 w-full items-center justify-center gap-3 rounded-xl border border-neutral-700 px-4 font-semibold text-[#F2E9DC] hover:bg-neutral-900 ${ring} ${off}`;
export const danger = `min-h-12 w-full rounded-xl bg-red-600 px-4 font-bold text-white hover:bg-red-500 ${ring} ${off}`;
export const link = `rounded py-1 text-sm font-semibold text-[#93C5FD] underline-offset-4 hover:underline ${ring} ${off}`;
export const quiet = `rounded py-1 text-sm text-[#F2E9DC]/55 underline underline-offset-4 ${ring} ${off}`;
export const heading = "pr-10 text-2xl font-extrabold leading-tight tracking-tight";
export const note = "text-sm leading-relaxed text-[#F2E9DC]/60";
export const alert = "text-sm leading-relaxed text-red-400";
