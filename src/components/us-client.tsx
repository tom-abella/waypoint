"use client";

import { useQuery } from "@tanstack/react-query";
import { useState, useSyncExternalStore, type FormEvent } from "react";
import { useApp } from "@/components/app-context";
import { DoorIcon, PeopleIcon } from "@/components/icons";
import {
  ErrorState,
  InlineAlert,
  PageHeader,
  Skeleton,
} from "@/components/ui";
import { signOut } from "@/lib/auth-actions";
import {
  createInvite,
  setHidePartnerSetting,
  updateDisplayName,
} from "@/lib/mutations";
import { useInvalidateSpace, useSpaceData } from "@/lib/queries";
import { errorText, formatDay, initials } from "@/lib/space";

const subscribeNoop = () => () => {};

export function UsClient() {
  const { spaceId, userId, email, spaceName, initialMembers } = useApp();
  const query = useSpaceData(spaceId);
  const invalidate = useInvalidateSpace(spaceId);
  const origin = useSyncExternalStore(
    subscribeNoop,
    () => window.location.origin,
    () => "",
  );

  const members = query.data?.members.length ? query.data.members : initialMembers;
  const me = members.find((member) => member.user_id === userId) ?? initialMembers.find((member) => member.user_id === userId);
  const partner = members.find((member) => member.user_id !== userId);
  const isFull = members.length >= 2;
  const hide = me?.hide_partner_until_rated ?? true;

  const [settingBusy, setSettingBusy] = useState(false);
  const [settingError, setSettingError] = useState<string | null>(null);
  const [nameDraft, setNameDraft] = useState(me?.display_name ?? "");
  const [nameBusy, setNameBusy] = useState(false);
  const [nameError, setNameError] = useState<string | null>(null);
  const [nameSaved, setNameSaved] = useState(false);

  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState<string | null>(null);

  const invite = useQuery({
    queryKey: ["invite", spaceId],
    queryFn: createInvite,
    enabled: !isFull,
    staleTime: 5 * 60_000,
    retry: false,
  });

  const inviteCode = invite.data ?? "";
  const inviteLink = origin && inviteCode ? `${origin}/join/${inviteCode}` : inviteCode ? `/join/${inviteCode}` : "";

  async function toggleHide() {
    if (settingBusy || !me) return;
    setSettingBusy(true);
    setSettingError(null);
    try {
      await setHidePartnerSetting(spaceId, userId, !hide);
      await invalidate();
    } catch (caught) {
      setSettingError(errorText(caught, "Couldn't save that setting. Try again."));
    } finally {
      setSettingBusy(false);
    }
  }

  async function saveName(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (nameBusy) return;
    const cleaned = nameDraft.trim();
    if (!cleaned) {
      setNameError("Add a name your person would recognise.");
      return;
    }
    if (cleaned === me?.display_name) return;
    setNameBusy(true);
    setNameError(null);
    setNameSaved(false);
    try {
      await updateDisplayName(spaceId, userId, cleaned);
      setNameDraft(cleaned);
      setNameSaved(true);
      await invalidate();
    } catch (caught) {
      setNameError(errorText(caught, "Couldn't save your name. Try again."));
    } finally {
      setNameBusy(false);
    }
  }

  async function copyLink() {
    if (!inviteLink || copied) return;
    setCopyError(null);
    try {
      await navigator.clipboard.writeText(inviteLink);
      setCopied(true);
    } catch {
      setCopyError("Your browser wouldn't let us copy automatically. Select the link and copy it by hand.");
    }
  }

  return (
    <div>
      <PageHeader
        eyebrow="Us"
        title={spaceName}
        sub="Two people, one log. Stops, tags and Up next are shared between you — your takes belong to whoever wrote them."
      />

      {query.isError ? (
        <div className="mb-6">
          <ErrorState
            title="Couldn't refresh your space."
            message={query.error instanceof Error ? query.error.message : "Check your connection and try again."}
            action={
              <button type="button" className="btn btn-paper btn-sm" onClick={() => void query.refetch()}>
                Try again
              </button>
            }
          />
        </div>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-[1.05fr_0.95fr] lg:items-start">
        <section aria-labelledby="people-heading" className="border-[1.5px] border-ink bg-cream p-5 shadow-card sm:p-6">
          <p className="eyebrow">In this log</p>
          <h2 id="people-heading" className="mt-1.5 font-display text-[2rem] leading-none font-medium tracking-[-0.015em]">
            {partner ? "The two of you" : "So far, just you"}
          </h2>

          <ul className="mt-5 space-y-3.5">
            {members.map((member, index) => {
              const isMe = member.user_id === userId;
              return (
                <li key={member.user_id} className="flex items-center gap-3">
                  <span
                    className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full border-[1.5px] border-ink font-mono text-[11px] font-medium ${
                      index === 0 ? "bg-paper" : "bg-sun"
                    }`}
                  >
                    {initials(member.display_name)}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="flex flex-wrap items-center gap-2 text-[15px] leading-tight font-semibold">
                      <span className="truncate">{member.display_name}</span>
                      {isMe ? (
                        <span className="border border-ink/30 bg-paper px-1.5 py-0.5 font-mono text-[8.5px] font-medium tracking-[0.12em] text-ink-soft uppercase">
                          You
                        </span>
                      ) : null}
                    </p>
                    <p className="mt-0.5 font-mono text-[10px] tracking-[0.08em] text-ink-soft uppercase">
                      Joined {formatDay(member.joined_at.slice(0, 10))}
                    </p>
                  </div>
                </li>
              );
            })}
            {!partner ? (
              <li className="flex items-center gap-3 text-ink-soft">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border-[1.5px] border-dashed border-ink/40">
                  <PeopleIcon className="h-4.5 w-4.5" />
                </span>
                <p className="text-sm italic">One empty chair, waiting for your person.</p>
              </li>
            ) : null}
          </ul>

          <div className="mt-6 border-t border-dashed border-ink/30 pt-5">
            {partner ? (
              <p className="text-[15px] leading-relaxed text-ink-soft">
                You&apos;re both here, so there&apos;s nothing left to send. Ratings stay hidden until each of you has
                added a take — unless one of you turns that off in Settings.
              </p>
            ) : (
              <>
                <h3 className="font-display text-[1.65rem] leading-none font-medium">Bring your person in.</h3>
                <p className="mt-2 text-[15px] leading-relaxed text-ink-soft">
                  Send them this link. They&apos;ll make an account and land straight in this log. It works once, for
                  one person, and lasts 14 days.
                </p>

                {invite.isPending ? (
                  <div role="status" className="mt-4 space-y-2.5">
                    <Skeleton className="h-11 w-full" />
                    <p className="eyebrow">Minting a fresh invite link…</p>
                  </div>
                ) : null}

                {invite.isError ? (
                  <div className="mt-4 space-y-3">
                    <InlineAlert>{errorText(invite.error, "Couldn't make an invite link just now.")}</InlineAlert>
                    <button type="button" className="btn btn-paper btn-sm" onClick={() => void invite.refetch()}>
                      Try again
                    </button>
                  </div>
                ) : null}

                {invite.data ? (
                  <div className="mt-4">
                    <label htmlFor="invite-link" className="label">
                      Your invite link
                    </label>
                    <div className="flex flex-col gap-2 sm:flex-row">
                      <input
                        id="invite-link"
                        readOnly
                        value={inviteLink}
                        onFocus={(event) => event.currentTarget.select()}
                        className="field min-w-0 flex-1 font-mono text-[12.5px]"
                      />
                      <button
                        type="button"
                        className="btn btn-ink shrink-0"
                        onClick={() => void copyLink()}
                        disabled={!origin || copied}
                      >
                        {copied ? "Copied" : "Copy link"}
                      </button>
                    </div>
                    {copyError ? (
                      <div className="mt-3">
                        <InlineAlert>{copyError}</InlineAlert>
                      </div>
                    ) : null}
                    {copied ? (
                      <p className="mt-2 text-[13px] text-moss" role="status">
                        Copied. Paste it somewhere private and send it their way.
                      </p>
                    ) : null}
                    <p className="mt-3 text-[13px] leading-snug text-ink-soft">
                      Prefer to share a code? It&apos;s{" "}
                      <span className="font-mono text-[12px] font-medium tracking-wide text-ink">{invite.data}</span> —
                      they can enter it at <span className="font-mono text-[12px] text-ink">/join</span>.
                    </p>
                  </div>
                ) : null}
              </>
            )}
          </div>
        </section>

        <div className="space-y-6">
          <section aria-labelledby="settings-heading" className="border-[1.5px] border-ink bg-paper p-5 sm:p-6">
            <p className="eyebrow">Settings</p>
            <h2 id="settings-heading" className="mt-1.5 font-display text-[2rem] leading-none font-medium tracking-[-0.015em]">
              Keeping it honest
            </h2>

            <div className="mt-5 flex items-start justify-between gap-4">
              <div className="min-w-0">
                <p id="hide-setting-label" className="text-[15px] leading-snug font-semibold">
                  {partner
                    ? `Hide ${partner.display_name}'s rating until I've added mine`
                    : "Hide the other rating until I've added mine"}
                </p>
                <p className="mt-1.5 text-sm leading-relaxed text-ink-soft">
                  {hide
                    ? partner
                      ? `You'll add your take before seeing ${partner.display_name}'s rating, note and “would go back” answer. They get the same deal.`
                      : "You'll add your take before seeing theirs. It's on by default, and you can turn it off whenever."
                    : "Their rating appears as soon as it's in, even before you've rated. You can switch this back on anytime."}
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={hide}
                aria-labelledby="hide-setting-label"
                onClick={() => void toggleHide()}
                disabled={settingBusy || !me}
                className={`relative mt-0.5 h-8 w-14 shrink-0 cursor-pointer border-[1.5px] border-ink transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-55 ${
                  hide ? "bg-stamp" : "bg-cream"
                }`}
              >
                <span
                  aria-hidden="true"
                  className={`absolute top-1/2 h-5 w-5 -translate-y-1/2 border-[1.5px] border-ink bg-cream transition-[left] duration-150 ${
                    hide ? "left-[30px]" : "left-[4px]"
                  }`}
                />
              </button>
            </div>
            <p className="mt-2 font-mono text-[9.5px] tracking-[0.14em] text-ink-soft uppercase">
              {settingBusy ? "Saving…" : hide ? "On · the default" : "Off · your call"}
            </p>
            {settingError ? (
              <div className="mt-3">
                <InlineAlert>{settingError}</InlineAlert>
              </div>
            ) : null}

            <form onSubmit={saveName} className="mt-6 border-t border-dashed border-ink/30 pt-5" noValidate>
              <label htmlFor="display-name" className="label">
                Your name in this log
              </label>
              <div className="flex flex-col gap-2 sm:flex-row">
                <input
                  id="display-name"
                  value={nameDraft}
                  onChange={(event) => {
                    setNameDraft(event.target.value);
                    setNameSaved(false);
                    setNameError(null);
                  }}
                  maxLength={40}
                  autoComplete="given-name"
                  className="field min-w-0 flex-1 py-2.5 text-[15px]"
                  disabled={nameBusy}
                />
                <button
                  type="submit"
                  className="btn btn-paper shrink-0"
                  disabled={nameBusy || !nameDraft.trim() || nameDraft.trim() === me?.display_name}
                >
                  {nameBusy ? "Saving…" : "Save name"}
                </button>
              </div>
              {nameError ? (
                <div className="mt-3">
                  <InlineAlert>{nameError}</InlineAlert>
                </div>
              ) : null}
              {nameSaved ? (
                <p className="mt-2 text-[13px] text-moss" role="status">
                  Saved. That&apos;s what {partner ? partner.display_name : "your person"} will see next to your takes.
                </p>
              ) : null}
            </form>
          </section>

          <section aria-labelledby="account-heading" className="border-[1.5px] border-ink bg-cream p-5 sm:p-6">
            <p className="eyebrow">Account</p>
            <h2 id="account-heading" className="mt-1.5 font-display text-[1.6rem] leading-none font-medium">
              Signed in as
            </h2>
            <p className="mt-2 truncate text-[15px] font-semibold">{email}</p>
            <form action={signOut} className="mt-4">
              <button type="submit" className="btn btn-paper btn-sm">
                <DoorIcon className="h-4 w-4" />
                Sign out
              </button>
            </form>
            <p className="mt-3 text-[13px] leading-snug text-ink-soft">
              Signs you out on this device only. Your log stays right here.
            </p>
          </section>
        </div>
      </div>
    </div>
  );
}
