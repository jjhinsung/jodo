import { Inter, Unbounded } from "next/font/google";
import { accountsEnabled } from "./lib/sync/enabled";
import AccountButton from "./components/AccountButton";
import HomeSky from "./components/HomeSky";
import SwayText from "./components/SwayText";
import SweepLink from "./components/SweepLink";
import TransitionLink from "./components/TransitionLink";

const inter = Inter({ subsets: ["latin"], weight: ["400", "500", "600", "700", "800"] });

const unbounded = Unbounded({ subsets: ["latin"], weight: ["900"] });

const STEPS = [
  {
    title: "Plan",
    body: "Add your tasks. Type a name, Enter, a time limit, Enter, then pick a priority with the arrow keys and Enter. Navy is high, blue is medium, ice blue is low.",
  },
  {
    title: "Lock it in",
    body: "Hit “Lock it in — go Strike.” A locked plan can’t be edited, so there’s no tweaking the list instead of doing it.",
  },
  {
    title: "Strike",
    body: "Jodo deals you 1–3 tasks in a random order. Pick one and its timer starts. Hit Mark done when you finish. Go over time and it turns red.",
  },
  {
    title: "Keep the streak",
    body: "After each task you get one minute: continue to your next task or take a break. Choose nothing and a random task starts for you.",
  },
  {
    title: "Float the timer",
    body: "On Strike, click Float timer. A small window stays on top of every app with your countdown, Done, and Pause. Works best in Chrome or Edge.",
  },
  {
    title: "Classic",
    body: "For quick errands, with no priorities or task timers. Jot your list (type, Enter, repeat) and give it one time limit, or none. Then Sweep: tick things off. Drag a Classic list into a plan to strike it as one task.",
  },
];

const TIPS = [
  { label: "Finish:", body: "strike every task and the plan unlocks and turns green." },
  { label: "Pause:", body: "pick a break length. Your timers freeze until the break ends." },
  { label: "Save plan:", body: "reuse routines you do often. Drag a saved plan onto a tab, or open a new tab from it." },
  { label: "Plans list:", body: "every plan sits on the right side. Locked plans are at the top and finished ones are at the bottom." },
  {
    label: "Your data:",
    body: accountsEnabled
      ? "sign in to keep your plans on every device. Without an account, they're saved in this browser only."
      : "plans are saved in this browser, so use the same browser on the same device.",
  },
];

export default function Home() {
  return (
    <div className={`${inter.className} relative min-h-screen bg-neutral-950`}>
      <HomeSky />
      {/* ===== Hero section — warm beige ===== */}
      <section className="relative z-10 min-h-[70vh] text-[#F2E9DC] flex flex-col justify-start px-6 sm:px-12 pt-40 py-24">
        {/* Home button — top left (same spot on every page) */}
        <div className="absolute top-6 left-6 flex items-center justify-center w-14 h-14 rounded-xl bg-[#F2E9DC] shadow-sm">
          <span className="text-sm font-bold tracking-tight text-neutral-950">Home</span>
        </div>

        {accountsEnabled && (
          <div className="absolute top-6 right-6">
            <AccountButton />
          </div>
        )}

        <div className="max-w-6xl mx-auto text-left">
          <h1 className="text-4xl sm:text-6xl font-extrabold tracking-tight leading-[1.1] text-balance">
            <SwayText text="Meet " />
            <span className="whitespace-nowrap">
              <SwayText
                text="Jodo"
                slashTarget
                className={`${unbounded.className} font-black italic tracking-normal text-[1.3em] leading-none`}
              />
              <SwayText text="." />
            </span>
            <SwayText text=" An ADHD-friendly productivity todo list." />
            <br />
          </h1>

          <h1 className = "mt-4 text-lg sm:text-2xl tracking-tight leading-snug text-[#F2E9DC]/80">
            <SwayText text="Beats task paralysis, creates time pressure, boosts natural dopamine." />
          </h1>

          {/* Focus: Plan and Strike */}
          <div className="mt-32 text-center">
            <p className="text-sm font-bold uppercase tracking-[0.25em] text-[#F2E9DC]">Focus</p>
            <p className="mt-1 text-sm text-[#F2E9DC]/60">Studying and deep work</p>
          </div>
          <p className="mt-6 text-xl text-center text-[#F2E9DC]/70 font-medium">
            <SwayText text="Plan first, then strike." />
          </p>

          <div className="mt-6 flex flex-wrap items-center justify-center gap-5">
            <TransitionLink
                kind="warp"
                href="/plan"
                className="group relative inline-block w-48 text-center px-14 py-5 rounded-xl bg-[#F2E9DC] text-neutral-950 font-bold text-xl tracking-wide transition-all duration-200 hover:-translate-y-1 hover:bg-white hover:shadow-[0_10px_30px_-5px_rgba(242,233,220,0.45)] active:translate-y-0 active:scale-95 active:shadow-none focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#F2E9DC]/50"
            >
                Plan
                <span
                  aria-hidden="true"
                  className="absolute right-5 top-1/2 -translate-y-1/2 -translate-x-2 opacity-0 transition-all duration-200 group-hover:translate-x-0 group-hover:opacity-100"
                >
                  →
                </span>
            </TransitionLink>
            {/*<button
              type="button"
              className="px-8 py-3 rounded-lg bg-neutral-950 text-[#F2E9DC] font-semibold text-sm tracking-wide hover:bg-neutral-700 transition-colors"
            >
              Plan
            </button> */}

            <TransitionLink
              kind="slash"
              href="/strike"
              className="group relative inline-block w-48 text-center px-14 py-5 rounded-xl bg-transparent text-[#F2E9DC] font-bold text-xl tracking-wide border-2 border-[#F2E9DC]/40 transition-all duration-200 hover:-translate-y-1 hover:bg-red-600 hover:border-red-600 hover:text-white hover:shadow-[0_10px_30px_-5px_rgba(239,68,68,0.6)] active:translate-y-0 active:scale-95 active:shadow-none focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-red-500/50"
            >
              Strike
              <span
                aria-hidden="true"
                className="absolute right-5 top-1/2 -translate-y-1/2 -translate-x-2 opacity-0 transition-all duration-200 group-hover:translate-x-0 group-hover:opacity-100"
              >
                →
              </span>
            </TransitionLink>
          </div>

          {/* Classic: plain lists for errands — its own colour, royal blue */}
          <div className="mx-auto mt-14 max-w-md border-t border-[#F2E9DC]/15 pt-10 text-center">
            <p className="text-sm font-bold uppercase tracking-[0.25em] text-[#93C5FD]">Classic</p>
            <p className="mt-1 text-sm text-[#F2E9DC]/60">Just errands? A plain list with one timer.</p>
          </div>

          <div className="mt-6 flex flex-wrap items-center justify-center gap-5">
            <TransitionLink
              kind="slide"
              href="/classic"
              className="group relative inline-block w-48 text-center px-14 py-5 rounded-xl bg-[#3B82F6] text-white font-bold text-xl tracking-wide transition-all duration-200 hover:-translate-y-1 hover:bg-[#60A5FA] hover:shadow-[0_10px_30px_-5px_rgba(59,130,246,0.6)] active:translate-y-0 active:scale-95 active:shadow-none focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#3B82F6]/50"
            >
              Jot
              <span
                aria-hidden="true"
                className="absolute right-5 top-1/2 -translate-y-1/2 -translate-x-2 opacity-0 transition-all duration-200 group-hover:translate-x-0 group-hover:opacity-100"
              >
                →
              </span>
            </TransitionLink>

            <SweepLink className="group relative inline-block w-48 text-center px-14 py-5 rounded-xl bg-transparent text-[#93C5FD] font-bold text-xl tracking-wide border-2 border-[#3B82F6]/70 transition-all duration-200 hover:-translate-y-1 hover:bg-[#3B82F6] hover:border-[#3B82F6] hover:text-white hover:shadow-[0_10px_30px_-5px_rgba(59,130,246,0.6)] active:translate-y-0 active:scale-95 active:shadow-none focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#3B82F6]/50">
              Sweep
              <span
                aria-hidden="true"
                className="absolute right-5 top-1/2 -translate-y-1/2 -translate-x-2 opacity-0 transition-all duration-200 group-hover:translate-x-0 group-hover:opacity-100"
              >
                →
              </span>
            </SweepLink>
          </div>
        </div>
      </section>

      {/* ===== Bottom section — black gradient ===== */}
      <section className="relative z-10 min-h-[50vh] bg-gradient-to-b from-transparent to-black text-white flex flex-col items-center px-6 py-24">
        <div className="inline-flex items-center gap-2 px-6 py-2.5 rounded-full border border-white/20 text-base font-semibold tracking-widest uppercase text-white/70">
          How to Use
        </div>

        <ol className="mt-12 grid w-full max-w-5xl gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {STEPS.map((s, i) => (
            <li key={s.title} className="rounded-2xl border border-white/10 bg-white/[0.03] p-6">
              <p className="text-sm font-bold tracking-widest text-[#93C5FD]">{String(i + 1).padStart(2, "0")}</p>
              <h3 className="mt-2 text-xl font-extrabold tracking-tight text-[#F2E9DC]">{s.title}</h3>
              <p className="mt-2 leading-relaxed text-white/70">{s.body}</p>
            </li>
          ))}
        </ol>

        <ul className="mt-10 w-full max-w-5xl space-y-2 text-sm text-white/55">
          {TIPS.map((t) => (
            <li key={t.label}>
              <span className="font-semibold text-white/80">{t.label}</span> {t.body}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}