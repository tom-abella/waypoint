"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { InlineAlert } from "@/components/ui";
import { signIn, signUp, type AuthState } from "@/lib/auth-actions";

export function AuthForm({
  mode,
  next,
  initialError,
}: {
  mode: "login" | "signup";
  next: string;
  initialError?: string;
}) {
  const action = mode === "login" ? signIn : signUp;
  const [state, formAction, pending] = useActionState<AuthState, FormData>(
    action,
    initialError ? { error: initialError } : null,
  );
  const isLogin = mode === "login";
  const otherHref = `${isLogin ? "/signup" : "/login"}${next !== "/app" ? `?next=${encodeURIComponent(next)}` : ""}`;

  // Controlled so a failed attempt doesn't wipe what was typed (React resets forms after actions).
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  return (
    <div className="relative w-full max-w-[430px]">
      <div className="relative border-[1.5px] border-ink bg-cream p-6 shadow-card-lg sm:p-8">
        <span aria-hidden="true" className="tape -top-3 right-8 rotate-2" />

        <p className="eyebrow">{isLogin ? "Sign in" : "Create an account"}</p>
        <h1 className="mt-2 font-display text-[2.4rem] leading-[0.96] font-medium tracking-[-0.025em]">
          {isLogin ? "Welcome back." : "Start your log."}
        </h1>
        <p className="mt-3 text-[15px] leading-relaxed text-ink-soft">
          {isLogin
            ? "Pick up where you left off. Your log is waiting."
            : "One account each. You'll share the log itself once your person joins with an invite."}
        </p>

        <form action={formAction} className="mt-7 space-y-5" noValidate>
          <input type="hidden" name="next" value={next} />

          {!isLogin ? (
            <div>
              <label htmlFor="name" className="label">
                Your name
              </label>
              <input
                id="name"
                name="name"
                type="text"
                required
                maxLength={40}
                autoComplete="given-name"
                placeholder="What your person calls you"
                value={name}
                onChange={(event) => setName(event.target.value)}
                className="field"
              />
            </div>
          ) : null}

          <div>
            <label htmlFor="email" className="label">
              Email
            </label>
            <input
              id="email"
              name="email"
              type="email"
              required
              autoComplete="email"
              inputMode="email"
              placeholder="you@example.com"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              className="field"
            />
          </div>

          <div>
            <label htmlFor="password" className="label">
              Password
            </label>
            <input
              id="password"
              name="password"
              type="password"
              required
              minLength={isLogin ? undefined : 8}
              autoComplete={isLogin ? "current-password" : "new-password"}
              placeholder={isLogin ? "Your password" : "At least 8 characters"}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              className="field"
            />
          </div>

          {state?.error ? <InlineAlert>{state.error}</InlineAlert> : null}
          {state?.message ? <InlineAlert tone="info">{state.message}</InlineAlert> : null}

          <button type="submit" className="btn btn-ink w-full" disabled={pending}>
            {pending ? (isLogin ? "Signing in…" : "Making your account…") : isLogin ? "Sign in" : "Create account"}
          </button>
        </form>

        <p className="mt-6 border-t border-dashed border-ink/25 pt-5 text-center text-sm text-ink-soft">
          {isLogin ? "New around here?" : "Already have an account?"}{" "}
          <Link href={otherHref} className="link text-ink">
            {isLogin ? "Start a log" : "Sign in"}
          </Link>
        </p>
      </div>

      <p className="mt-5 text-center text-[13px] leading-relaxed text-ink-soft">
        {isLogin ? (
          <>
            Got an invite link from someone? <Link href="/join" className="link text-ink">Open it</Link> and you&apos;ll
            join their log after signing in.
          </>
        ) : (
          <>
            By making an account you&apos;re agreeing to be a decent person about the places you share. That&apos;s the
            whole terms.
          </>
        )}
      </p>
    </div>
  );
}
