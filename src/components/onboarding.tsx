"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { InlineAlert, Wordmark } from "@/components/ui";
import { createSpace } from "@/lib/mutations";
import { errorText } from "@/lib/space";

export function Onboarding({ email, defaultName }: { email: string; defaultName: string }) {
  const router = useRouter();
  const [logName, setLogName] = useState("");
  const [myName, setMyName] = useState(defaultName);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const trimmedLog = logName.trim();
    const trimmedName = myName.trim();
    if (!trimmedLog) {
      setError("Give your log a name — even “Our places” works.");
      return;
    }
    if (!trimmedName) {
      setError("Add the name your person would recognise you by.");
      return;
    }
    setPending(true);
    setError(null);
    try {
      await createSpace(trimmedLog, trimmedName);
      router.refresh();
    } catch (caught) {
      const message = errorText(caught);
      if (/already in a space/i.test(message)) {
        router.refresh();
        return;
      }
      setError(message);
      setPending(false);
    }
  }

  return (
    <div className="relative flex min-h-dvh flex-col overflow-hidden">
      <div aria-hidden="true" className="dot-grid pointer-events-none absolute inset-0 opacity-30" />
      <header className="relative z-10 mx-auto flex h-20 w-full max-w-5xl items-center justify-between px-5 sm:px-8">
        <Wordmark />
        <span className="eyebrow hidden sm:block">Signed in as {email}</span>
      </header>

      <main className="relative z-10 mx-auto grid w-full max-w-5xl flex-1 items-center gap-10 px-5 py-8 sm:px-8 lg:grid-cols-[0.9fr_1.1fr] lg:gap-16">
        <div>
          <p className="eyebrow flex items-center gap-2.5">
            <span aria-hidden="true" className="h-px w-8 bg-stamp" />
            Step one of one
          </p>
          <h1 className="mt-4 font-display text-[clamp(2.5rem,8vw,4.1rem)] leading-[0.93] font-medium tracking-[-0.03em]">
            First, name
            <br />
            the <span className="text-stamp italic">log.</span>
          </h1>
          <p className="mt-5 max-w-md text-[16px] leading-relaxed text-ink-soft">
            This is the notebook you&apos;ll both add to. Call it after your street, your running joke, or the whole
            city — it&apos;s yours. You&apos;ll invite your person once you&apos;re in.
          </p>

          <div className="relative mt-9 hidden max-w-[340px] rotate-[-2deg] border-[1.5px] border-ink bg-cream p-4 shadow-card sm:block">
            <span aria-hidden="true" className="tape -top-3 left-8 -rotate-3" />
            <p className="font-mono text-[9.5px] tracking-[0.16em] text-ink-soft uppercase">Inside you&apos;ll keep</p>
            <ul className="mt-2.5 space-y-1.5 font-display text-[17px] leading-snug">
              <li>The stops you&apos;ve made.</li>
              <li>One rating each, kept apart.</li>
              <li>An Up next list for trying somewhere new.</li>
            </ul>
          </div>
        </div>

        <div className="relative">
          <span aria-hidden="true" className="tape -top-3 right-10 z-10 rotate-2" />
          <form
            onSubmit={handleSubmit}
            className="relative border-[1.5px] border-ink bg-cream p-6 shadow-card-lg sm:p-8"
            noValidate
          >
            <p className="eyebrow">The details</p>
            <h2 className="mt-1.5 font-display text-[1.9rem] leading-none font-medium tracking-[-0.02em]">
              Open your log.
            </h2>

            <div className="mt-6 space-y-5">
              <div>
                <label htmlFor="log-name" className="label">
                  What should we call it?
                </label>
                <input
                  id="log-name"
                  name="log_name"
                  value={logName}
                  onChange={(event) => setLogName(event.target.value)}
                  maxLength={60}
                  placeholder="e.g. Our places"
                  autoComplete="off"
                  className="field"
                />
              </div>
              <div>
                <label htmlFor="my-name" className="label">
                  And what should we call you?
                </label>
                <input
                  id="my-name"
                  name="display_name"
                  value={myName}
                  onChange={(event) => setMyName(event.target.value)}
                  maxLength={40}
                  placeholder="Your name or nickname"
                  autoComplete="given-name"
                  className="field"
                />
                <p className="mt-2 text-[13px] leading-snug text-ink-soft">
                  This is what your person sees next to your ratings. You can change it later.
                </p>
              </div>

              {error ? <InlineAlert>{error}</InlineAlert> : null}

              <button type="submit" className="btn btn-ink w-full" disabled={pending}>
                {pending ? "Setting things up…" : "Open our log"}
              </button>
            </div>

            <p className="mt-5 border-t border-dashed border-ink/25 pt-4 text-center text-sm text-ink-soft">
              Have an invite from someone?{" "}
              <Link href="/join" className="link text-ink">
                Join their log instead
              </Link>
            </p>
          </form>
        </div>
      </main>
    </div>
  );
}
