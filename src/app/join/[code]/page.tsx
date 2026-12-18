import type { Metadata } from "next";
import Link from "next/link";
import { JoinButton } from "@/components/join-forms";
import { Wordmark } from "@/components/ui";
import { createClient, hasSupabaseEnv } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Join a log" };

const CODE_PATTERN = /^[a-z0-9]{16,32}$/;

export default async function JoinInvitePage({ params }: { params: Promise<{ code: string }> }) {
  const { code: rawCode } = await params;
  const code = rawCode.trim().toLowerCase();
  const valid = CODE_PATTERN.test(code);
  const next = `/join/${code}`;

  let email: string | null = null;
  if (valid && hasSupabaseEnv()) {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    email = user?.email ?? null;
  }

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
          <span aria-hidden="true" className="tape -top-3 left-1/2 z-10 -translate-x-1/2 -rotate-2" />
          <div className="border-[1.5px] border-ink bg-cream p-6 shadow-card-lg sm:p-8">
            {!valid ? (
              <>
                <p className="eyebrow">Invite</p>
                <h1 className="mt-2 font-display text-[2.3rem] leading-[0.98] font-medium tracking-[-0.02em]">
                  This link looks clipped.
                </h1>
                <p className="mt-3 text-[15px] leading-relaxed text-ink-soft">
                  The invite code in it isn&apos;t the right shape. Check that the whole link came through, or paste the
                  code by hand.
                </p>
                <div className="mt-6 flex flex-wrap gap-3">
                  <Link href="/join" className="btn btn-ink">
                    Enter a code
                  </Link>
                  <Link href="/" className="btn btn-ghost">
                    Back home
                  </Link>
                </div>
              </>
            ) : email ? (
              <>
                <p className="eyebrow">Invite · You&apos;re signed in</p>
                <h1 className="mt-2 font-display text-[2.3rem] leading-[0.98] font-medium tracking-[-0.02em]">
                  One tap and you&apos;re in.
                </h1>
                <p className="mt-3 text-[15px] leading-relaxed text-ink-soft">
                  Signed in as <span className="font-semibold text-ink">{email}</span>. Joining adds you to their shared
                  log: the stops, Up next, and the notes you each keep until you&apos;ve added your own.
                </p>
                <div className="mt-6">
                  <JoinButton code={code} />
                </div>
                <p className="mt-5 border-t border-dashed border-ink/25 pt-4 text-[13px] leading-relaxed text-ink-soft">
                  Waypoint keeps one log per person, so if you already share one with someone else, you&apos;ll stay in
                  that log instead.
                </p>
              </>
            ) : (
              <>
                <p className="eyebrow">Invite · One person</p>
                <h1 className="mt-2 font-display text-[2.3rem] leading-[0.98] font-medium tracking-[-0.02em]">
                  You&apos;ve been invited to share a place log.
                </h1>
                <p className="mt-3 text-[15px] leading-relaxed text-ink-soft">
                  Someone wants you in their Waypoint: the places they&apos;ve been, what they&apos;d go back to, and
                  the list of what to try next. Sign in or make an account, then you&apos;ll join in one tap.
                </p>
                <div className="mt-6 flex flex-col gap-3">
                  <Link href={`/signup?next=${encodeURIComponent(next)}`} className="btn btn-ink w-full">
                    Create an account to join
                  </Link>
                  <Link href={`/login?next=${encodeURIComponent(next)}`} className="btn btn-paper w-full">
                    I already have an account
                  </Link>
                </div>
                <p className="mt-5 border-t border-dashed border-ink/25 pt-4 text-[13px] leading-relaxed text-ink-soft">
                  Invites are good for one person and expire after 14 days. If this one has gone stale, ask your person
                  to send a fresh link.
                </p>
              </>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
