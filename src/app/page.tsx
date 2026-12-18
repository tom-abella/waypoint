import Link from "next/link";
import { ArrowRightIcon, BookmarkIcon, CompassIcon, RouteIcon, StarIcon } from "@/components/icons";
import { Stars, Wordmark } from "@/components/ui";

const TICKER = [
  "quiet",
  "cheap",
  "window seat",
  "long walk",
  "worth returning to",
  "mixed",
  "not for us",
  "up next",
  "go before noon",
];

function SampleStopCard() {
  return (
    <div className="relative z-10 mx-auto max-w-[430px] -rotate-[1.2deg] border-[1.5px] border-ink bg-cream p-5 pb-14 shadow-card-lg sm:p-6 sm:pb-16">
      <span aria-hidden="true" className="tape -top-3 left-1/2 -translate-x-1/2 -rotate-2" />
      <div className="flex items-center justify-between gap-3">
        <span className="eyebrow">Stop no. 14 · 2 Nov 2026</span>
        <span className="chip">Coffee shop</span>
      </div>
      <h2 className="mt-3 font-display text-[2.15rem] leading-none font-medium tracking-[-0.02em]">Kettle &amp; Co.</h2>
      <p className="mt-1.5 text-sm text-ink-soft">18 Mill Lane, Bristol</p>

      <div className="my-5 border-t border-dashed border-ink/35" />

      <div className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border-[1.5px] border-ink bg-paper font-mono text-[10px] font-medium">
              AD
            </span>
            <div className="min-w-0">
              <p className="text-sm leading-tight font-semibold">Ada</p>
              <Stars value={5} size="text-[13px]" className="mt-0.5" />
            </div>
          </div>
          <span className="shrink-0 border border-moss/50 bg-[#e7efe6] px-2 py-1 font-mono text-[9.5px] tracking-[0.1em] text-moss uppercase">
            Yes, I&apos;d go back
          </span>
        </div>
        <div className="flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border-[1.5px] border-ink bg-sun font-mono text-[10px] font-medium">
              BO
            </span>
            <div className="min-w-0">
              <p className="text-sm leading-tight font-semibold">Bo</p>
              <Stars value={4} size="text-[13px]" className="mt-0.5" />
            </div>
          </div>
          <span className="shrink-0 border border-moss/50 bg-[#e7efe6] px-2 py-1 font-mono text-[9.5px] tracking-[0.1em] text-moss uppercase">
            Yes, I&apos;d go back
          </span>
        </div>
      </div>

      <p className="mt-4 border-l-2 border-sun pl-3 font-display text-[15px] leading-snug text-ink-soft italic">
        &ldquo;Flat white was excellent. Get the window seat at nine, before the prams arrive.&rdquo;
      </p>

      <div className="mt-5 flex flex-wrap items-center gap-2">
        <span className="chip">#quiet</span>
        <span className="chip">#cheap</span>
      </div>

      <span className="stamp absolute bottom-3 left-5 z-20 rotate-[-4deg] bg-cream text-[10.5px] shadow-[2px_2px_0_var(--color-ink)] sm:bottom-4 sm:left-6">
        Worth returning to
      </span>
    </div>
  );
}

export default function Home() {
  return (
    <div className="relative min-h-dvh overflow-x-clip">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 -right-28 h-[420px] w-[420px] rounded-full border border-ink/10 sm:h-[560px] sm:w-[560px]"
      />
      <div
        aria-hidden="true"
        className="dot-grid pointer-events-none absolute top-0 right-0 h-[440px] w-[55%] opacity-40 [mask-image:linear-gradient(to_left,black,transparent)]"
      />

      <header className="relative z-20 mx-auto flex h-20 max-w-6xl items-center justify-between px-5 sm:px-8">
        <Wordmark />
        <nav className="flex items-center gap-1 sm:gap-3" aria-label="Account">
          <Link href="/login" className="btn btn-ghost btn-sm">
            Sign in
          </Link>
          <Link href="/signup" className="btn btn-ink btn-sm">
            Start a log
          </Link>
        </nav>
      </header>

      <main className="relative z-10">
        <section className="mx-auto grid max-w-6xl items-center gap-14 px-5 pt-8 pb-20 sm:px-8 lg:grid-cols-[1.04fr_0.96fr] lg:gap-10 lg:pt-14 lg:pb-28">
          <div>
            <p className="eyebrow flex items-center gap-2.5">
              <span aria-hidden="true" className="h-px w-8 bg-stamp" />
              A shared place log, for two
            </p>
            <h1 className="mt-5 font-display text-[clamp(2.35rem,7.4vw,4.3rem)] leading-[0.92] font-medium tracking-[-0.035em] text-ink">
              Two people.
              <br />
              One list of places
              <br />
              <span className="relative inline-block pr-1.5 text-stamp italic">
                worth going back to.
                <svg
                  aria-hidden="true"
                  viewBox="0 0 420 14"
                  preserveAspectRatio="none"
                  className="absolute -bottom-1 left-0 h-3 w-full text-stamp/70 sm:-bottom-2"
                >
                  <path
                    d="M3 9.5C64 3.5 132 11 205 6.5 282 1.5 352 10.5 417 5"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.6"
                    strokeLinecap="round"
                  />
                </svg>
              </span>
            </h1>

            <p className="mt-6 max-w-md text-[17px] leading-relaxed text-ink-soft">
              Log the stops. Rate each one on your own. Then find out where you agree — and where to try next.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-x-5 gap-y-4">
              <Link href="/signup" className="btn btn-ink">
                Start a log
                <ArrowRightIcon className="h-4 w-4" />
              </Link>
              <Link href="/join" className="btn btn-ghost">
                I have an invite code
              </Link>
            </div>

            <p className="mt-7 flex items-start gap-2 text-[13.5px] leading-snug text-ink-soft">
              <StarIcon filled className="mt-0.5 h-3.5 w-3.5 shrink-0 text-stamp" />
              No feed, no followers, no public profile. Just the two of you and a running list of good afternoons.
            </p>
          </div>

          <div className="relative mx-auto w-full max-w-[480px] pb-10 sm:pb-14 lg:pr-4">
            <svg
              aria-hidden="true"
              viewBox="0 0 460 520"
              className="pointer-events-none absolute -top-8 -left-10 hidden h-[112%] w-[118%] text-ink/25 sm:block"
            >
              <path
                d="M22 440C80 380 50 300 130 260S240 240 270 150 380 60 446 34"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.6"
                strokeDasharray="3 8"
                strokeLinecap="round"
              />
              <circle cx="446" cy="34" r="5" fill="var(--color-stamp)" />
            </svg>

            <SampleStopCard />

            <div className="relative z-20 mx-auto mt-2 ml-auto w-[82%] max-w-[300px] rotate-[2.2deg] border-[1.5px] border-ink bg-sun p-4 shadow-card sm:absolute sm:right-[-14px] sm:-bottom-2 sm:mt-0 sm:w-[240px]">
              <span aria-hidden="true" className="tape -top-3 right-5 rotate-3" />
              <div className="flex items-center gap-2">
                <BookmarkIcon className="h-4 w-4" />
                <span className="font-mono text-[10px] font-medium tracking-[0.16em] uppercase">Up next</span>
              </div>
              <p className="mt-2 font-display text-2xl leading-none font-medium">The Lido</p>
              <p className="mt-1.5 text-[13px] leading-snug text-ink/75">Bring a towel. Go before noon.</p>
              <p className="mt-3 font-mono text-[9.5px] tracking-[0.1em] text-ink/60 uppercase">Saved by Bo · 2 days ago</p>
            </div>
          </div>
        </section>

        <div className="relative -mx-2 rotate-[-1.1deg] overflow-hidden border-y-[1.5px] border-ink bg-ink py-3 text-paper">
          <div aria-hidden="true" className="flex w-max animate-marquee gap-8 whitespace-nowrap">
            {[0, 1].map((copy) => (
              <div key={copy} className="flex shrink-0 gap-8">
                {TICKER.map((word) => (
                  <span key={word} className="flex items-center gap-8 font-mono text-[11px] tracking-[0.2em] uppercase">
                    {word}
                    <span className="text-sun">✦</span>
                  </span>
                ))}
              </div>
            ))}
          </div>
        </div>

        <section className="mx-auto max-w-6xl px-5 py-20 sm:px-8 lg:py-28">
          <div className="max-w-2xl">
            <p className="eyebrow">How it works</p>
            <h2 className="mt-3 font-display text-[2.2rem] leading-[1.02] font-medium tracking-[-0.02em] sm:text-[2.8rem]">
              A small ritual after a good afternoon.
            </h2>
          </div>

          <div className="mt-10 grid gap-10 border-t-[1.5px] border-ink pt-8 md:grid-cols-3 md:gap-8">
            {[
              {
                n: "01",
                title: "Log the stop.",
                body: "Search for somewhere you went, pick the day, and it's in. No public reviews, no stars for the internet to argue about.",
              },
              {
                n: "02",
                title: "Rate it on your own.",
                body: "A score out of five, a line for later, and the question that matters: would you go back? You add yours before you see theirs — that's the default, and you can switch it off.",
              },
              {
                n: "03",
                title: "Compare notes.",
                body: "Two yeses earn a “Worth returning to” stamp. Different answers show as mixed. Two nos stay in the log but sit out suggestions.",
              },
            ].map((step) => (
              <article key={step.n} className="relative">
                <span className="font-display text-[2.6rem] leading-none font-medium text-stamp italic">{step.n}</span>
                <h3 className="mt-4 font-display text-[1.55rem] leading-tight font-medium">{step.title}</h3>
                <p className="mt-2.5 text-[15px] leading-relaxed text-ink-soft">{step.body}</p>
              </article>
            ))}
          </div>

          <div className="relative mt-16 overflow-hidden border-[1.5px] border-ink bg-cream p-6 shadow-card sm:p-9">
            <div aria-hidden="true" className="dot-grid absolute inset-y-0 right-0 hidden w-1/3 opacity-40 md:block" />
            <div className="relative grid gap-7 md:grid-cols-[1fr_auto] md:items-center">
              <div className="max-w-2xl">
                <div className="flex items-center gap-2.5">
                  <span className="flex h-9 w-9 -rotate-3 items-center justify-center border-[1.5px] border-ink bg-paper shadow-card-sm">
                    <CompassIcon className="h-5 w-5" />
                  </span>
                  <p className="eyebrow">When you want somewhere new</p>
                </div>
                <h2 className="mt-4 font-display text-[2rem] leading-[1.02] font-medium tracking-[-0.02em] sm:text-[2.35rem]">
                  Suggested waypoints, minus the guesswork.
                </h2>
                <p className="mt-3 max-w-xl text-[15px] leading-relaxed text-ink-soft">
                  We look at the places you <em>both</em> liked — four or more, or a shared yes to going back — read their
                  tags and category, and search nearby for similar spots you haven&apos;t logged yet. Search by keyword or
                  around a stop whenever the mood is less specific.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-4 md:flex-col md:items-stretch">
                <Link href="/signup" className="btn btn-ink">
                  Start your log
                  <RouteIcon className="h-4 w-4" />
                </Link>
                <Link href="/login" className="btn btn-ghost justify-center">
                  Already have one? Sign in
                </Link>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="relative z-10 border-t-[1.5px] border-ink">
        <div className="mx-auto flex max-w-6xl flex-col gap-4 px-5 py-8 sm:flex-row sm:items-center sm:justify-between sm:px-8">
          <Wordmark />
          <p className="max-w-md text-[13px] leading-relaxed text-ink-soft">
            Made for two. Your log is private to your space — no public spaces, no follower counts, no algorithm deciding
            where you went.
          </p>
        </div>
      </footer>
    </div>
  );
}
