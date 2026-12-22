import TransitionLink from "./TransitionLink";

const THEMES = {
  brown: { track: "border-[#5a4030] bg-[#3a281c]", off: "text-[#d9c4aa] hover:text-[#F2E9DC]" },
  black: { track: "border-neutral-800 bg-neutral-900", off: "text-neutral-400 hover:text-white" },
};

const PARTS = [
  { id: "jot", label: "Jot", href: "/classic" },
  { id: "sweep", label: "Sweep", href: "/classic/strike" },
] as const;

type Props = {
  current: (typeof PARTS)[number]["id"];
  theme: keyof typeof THEMES;
};

/** Classic's two halves: Jot (write the list) and Sweep (tick it off). Only moves between the pages. */
export default function ClassicSwitch({ current, theme }: Props) {
  const t = THEMES[theme];
  return (
    <nav aria-label="Classic pages" className={`inline-flex gap-1 rounded-xl border p-1 ${t.track}`}>
      {PARTS.map((p) => {
        const on = p.id === current;
        return (
          <TransitionLink
            key={p.id}
            kind="slide"
            href={p.href}
            aria-current={on ? "page" : undefined}
            className={`min-w-24 rounded-lg px-4 py-1.5 text-center text-sm font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#93C5FD] ${
              on ? "bg-[#3B82F6] text-white" : t.off
            }`}
          >
            {p.label}
          </TransitionLink>
        );
      })}
    </nav>
  );
}
