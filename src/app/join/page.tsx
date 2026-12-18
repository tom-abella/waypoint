import type { Metadata } from "next";
import Link from "next/link";
import { JoinCodeEntry } from "@/components/join-forms";
import { Wordmark } from "@/components/ui";

export const metadata: Metadata = { title: "Join a log" };

export default function JoinPage() {
  return (
    <div className="relative flex min-h-dvh flex-col overflow-hidden">
      <div aria-hidden="true" className="dot-grid pointer-events-none absolute inset-0 opacity-30" />
      <header className="relative z-10 mx-auto flex h-20 w-full max-w-5xl items-center justify-between px-5 sm:px-8">
        <Wordmark />
        <Link href="/login" className="eyebrow no-underline hover:text-ink">
          Sign in
        </Link>
      </header>

      <main className="relative z-10 flex flex-1 items-center justify-center px-5 py-10 sm:px-8">
        <div className="relative w-full max-w-[460px]">
          <span aria-hidden="true" className="tape -top-3 right-10 z-10 rotate-2" />
          <div className="border-[1.5px] border-ink bg-cream p-6 shadow-card-lg sm:p-8">
            <p className="eyebrow">Joining someone</p>
            <h1 className="mt-2 font-display text-[2.3rem] leading-[0.98] font-medium tracking-[-0.02em]">
              Have an invite code?
            </h1>
            <p className="mt-3 text-[15px] leading-relaxed text-ink-soft">
              Paste it below. If you were sent a link, opening that link works too — no typing needed.
            </p>
            <div className="mt-6">
              <JoinCodeEntry />
            </div>
            <p className="mt-5 border-t border-dashed border-ink/25 pt-4 text-center text-sm text-ink-soft">
              Starting fresh instead?{" "}
              <Link href="/signup" className="link text-ink">
                Start your own log
              </Link>
            </p>
          </div>
        </div>
      </main>
    </div>
  );
}
