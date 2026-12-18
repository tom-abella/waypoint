"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useActionState, useState, type FormEvent } from "react";
import { InlineAlert } from "@/components/ui";
import { redeemInvite, type JoinState } from "@/app/join/actions";

export function JoinButton({ code }: { code: string }) {
  const [state, formAction, pending] = useActionState<JoinState, FormData>(redeemInvite, null);

  return (
    <div>
      <form action={formAction} className="space-y-4">
        <input type="hidden" name="code" value={code} />
        {state?.error ? <InlineAlert>{state.error}</InlineAlert> : null}
        <button type="submit" className="btn btn-ink w-full" disabled={pending}>
          {pending ? "Joining the log…" : "Join the log"}
        </button>
      </form>
      <p className="mt-4 text-center text-[13px] text-ink-soft">
        Changed your mind?{" "}
        <Link href="/app" className="link text-ink">
          Back to your side
        </Link>
      </p>
    </div>
  );
}

export function JoinCodeEntry() {
  const router = useRouter();
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const cleaned = code.trim().toLowerCase().replace(/^.*\/join\//, "").replace(/\/+$/, "");
    if (!/^[a-z0-9]{16,32}$/.test(cleaned)) {
      setError("That doesn't look like an invite code. It's the string of letters and numbers after /join/ in the link.");
      return;
    }
    setError(null);
    router.push(`/join/${cleaned}`);
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4" noValidate>
      <div>
        <label htmlFor="invite-code" className="label">
          Invite code
        </label>
        <input
          id="invite-code"
          name="code"
          value={code}
          onChange={(event) => setCode(event.target.value)}
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          placeholder="e.g. 8f3c1a9b7d2e4f60a1b2"
          className="field font-mono text-[15px] tracking-wide"
        />
        <p className="mt-2 text-[13px] leading-snug text-ink-soft">
          You can paste the whole invite link — we&apos;ll pull the code out of it.
        </p>
      </div>
      {error ? <InlineAlert>{error}</InlineAlert> : null}
      <button type="submit" className="btn btn-ink w-full">
        Continue
      </button>
    </form>
  );
}
