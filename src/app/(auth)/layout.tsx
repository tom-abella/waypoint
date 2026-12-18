import Link from "next/link";
import type { ReactNode } from "react";
import { WaypointMark } from "@/components/icons";
import { Wordmark } from "@/components/ui";

export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-[0.9fr_1.1fr]">
      <aside className="relative hidden flex-col justify-between overflow-hidden bg-ink p-10 text-paper lg:flex xl:p-14">
        <div aria-hidden="true" className="dot-grid absolute inset-0 opacity-[0.14]" />
        <div
          aria-hidden="true"
          className="absolute -right-28 -bottom-28 h-[420px] w-[420px] rounded-full border border-paper/15"
        />
        <div className="relative flex items-center gap-2.5">
          <WaypointMark className="h-9 w-9 text-paper" />
          <span className="font-display text-[1.9rem] leading-none font-medium tracking-[-0.03em] italic">waypoint</span>
        </div>

        <div className="relative">
          <p className="font-mono text-[10.5px] tracking-[0.2em] text-sun uppercase">A shared place log, for two</p>
          <blockquote className="mt-5 max-w-md font-display text-[2.7rem] leading-[0.98] font-medium tracking-[-0.025em] xl:text-[3.2rem]">
            The best places are the ones you&apos;d <span className="text-sun italic">both</span> go back to.
          </blockquote>
          <p className="mt-6 max-w-sm text-[15px] leading-relaxed text-paper/65">
            Keep the stops, the notes and the verdicts in one place. No reviews for strangers, no scores for the
            algorithm.
          </p>
        </div>

        <div className="relative flex items-center justify-between gap-4 border-t border-paper/20 pt-6">
          <p className="font-mono text-[10px] tracking-[0.16em] text-paper/55 uppercase">
            Log stops · Rate on your own · Compare notes
          </p>
          <span className="stamp -rotate-3 border-sun bg-ink text-sun shadow-none">Worth returning to</span>
        </div>
      </aside>

      <div className="flex min-h-dvh flex-col lg:min-h-0">
        <header className="flex items-center justify-between px-5 py-5 sm:px-8 lg:hidden">
          <Wordmark />
          <Link href="/" className="eyebrow no-underline hover:text-ink">
            ← Home
          </Link>
        </header>
        <main className="flex flex-1 items-center justify-center px-5 py-8 sm:px-8 lg:py-14">{children}</main>
      </div>
    </div>
  );
}
