"use client";

import Link from "next/link";
import { useState } from "react";
import { useApp } from "@/components/app-context";
import { ArrowUpRightIcon, BookmarkIcon, PlusIcon } from "@/components/icons";
import {
  EmptyState,
  ErrorState,
  InlineAlert,
  LoadingList,
  PageHeader,
} from "@/components/ui";
import { removePlan, setPlanStatus } from "@/lib/mutations";
import { useInvalidateSpace, useSpaceData } from "@/lib/queries";
import { categoryLabel, errorText, memberName } from "@/lib/space";
import type { Member, Plan, Place } from "@/lib/types";

function PlanCard({
  plan,
  place,
  members,
  onChanged,
}: {
  plan: Plan;
  place: Place | undefined;
  members: Member[];
  onChanged: () => Promise<void>;
}) {
  const [busy, setBusy] = useState<"toggle" | "remove" | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isPlanned = plan.status === "planned";
  const addedBy = memberName(members, plan.created_by);

  async function toggle() {
    if (busy) return;
    setBusy("toggle");
    setError(null);
    try {
      await setPlanStatus(plan.id, isPlanned ? "idea" : "planned");
      await onChanged();
    } catch (caught) {
      setError(errorText(caught, "Couldn't update that plan. Try again."));
    } finally {
      setBusy(null);
    }
  }

  async function remove() {
    if (busy) return;
    setBusy("remove");
    setError(null);
    try {
      await removePlan(plan.id);
      await onChanged();
    } catch (caught) {
      setError(errorText(caught, "Couldn't remove that plan. Try again."));
      setBusy(null);
    }
  }

  return (
    <article className="relative border-[1.5px] border-ink bg-cream shadow-card">
      <div className="flex flex-col gap-5 p-5 sm:flex-row sm:items-start sm:justify-between sm:gap-6 sm:p-6">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
            <span
              className={`inline-flex items-center gap-1.5 border px-2 py-1 font-mono text-[9.5px] font-medium tracking-[0.13em] uppercase ${
                isPlanned
                  ? "border-ink bg-ink text-paper"
                  : "border-ink/35 bg-paper text-ink-soft"
              }`}
            >
              <BookmarkIcon className="h-3 w-3" />
              {isPlanned ? "Planned" : "Idea"}
            </span>
            <span className="text-[13px] text-ink-soft">{addedBy} added this</span>
          </div>

          <h3 className="mt-2.5 font-display text-[1.85rem] leading-[1.02] font-medium tracking-[-0.015em] sm:text-[2.05rem]">
            {place?.name ?? "Unknown place"}
          </h3>
          <p className="mt-1.5 text-sm leading-snug text-ink-soft">
            {[place?.category ? categoryLabel(place.category) : "", place?.address].filter(Boolean).join(" · ") ||
              "No address saved"}
          </p>

          {plan.note ? (
            <p className="mt-3.5 border-l-2 border-sun pl-3.5 font-display text-[1.15rem] leading-snug text-ink italic">
              &ldquo;{plan.note}&rdquo;
            </p>
          ) : null}

          {place?.google_maps_url ? (
            <a
              href={place.google_maps_url}
              target="_blank"
              rel="noreferrer"
              className="link mt-3.5 inline-flex items-center gap-1 text-sm text-ink"
            >
              Open in OpenStreetMap
              <ArrowUpRightIcon className="h-3.5 w-3.5" />
            </a>
          ) : null}
        </div>

        <div className="flex shrink-0 flex-col gap-2 sm:w-[150px]">
          <Link href={`/app/log/new?placeId=${plan.place_id}`} className="btn btn-ink btn-sm w-full">
            Log a stop
          </Link>
          <button type="button" className="btn btn-paper btn-sm w-full" onClick={() => void toggle()} disabled={busy !== null}>
            {busy === "toggle" ? "Saving…" : isPlanned ? "Back to idea" : "Mark planned"}
          </button>

          {confirming ? (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                className="btn btn-danger btn-sm min-w-0 flex-1 px-2"
                onClick={() => void remove()}
                disabled={busy !== null}
              >
                {busy === "remove" ? "Removing…" : "Really?"}
              </button>
              <button
                type="button"
                className="btn btn-ghost btn-sm shrink-0 px-2"
                onClick={() => setConfirming(false)}
                disabled={busy !== null}
              >
                Keep
              </button>
            </div>
          ) : (
            <button
              type="button"
              className="btn btn-ghost btn-sm w-full"
              onClick={() => setConfirming(true)}
              disabled={busy !== null}
            >
              Remove
            </button>
          )}
        </div>
      </div>
      {error ? (
        <div className="px-5 pb-5 sm:px-6 sm:pb-6">
          <InlineAlert>{error}</InlineAlert>
        </div>
      ) : null}
    </article>
  );
}

export default function UpNextPage() {
  const { spaceId, initialMembers } = useApp();
  const query = useSpaceData(spaceId);
  const invalidate = useInvalidateSpace(spaceId);
  const data = query.data;
  const members = data?.members.length ? data.members : initialMembers;
  const placesById = new Map((data?.places ?? []).map((place) => [place.id, place]));
  const open = (data?.plans ?? [])
    .filter((plan) => plan.status === "idea" || plan.status === "planned")
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
  const planned = open.filter((plan) => plan.status === "planned");
  const ideas = open.filter((plan) => plan.status === "idea");

  const renderCards = (plans: Plan[]) => (
    <div className="space-y-4">
      {plans.map((plan) => (
        <PlanCard
          key={plan.id}
          plan={plan}
          place={placesById.get(plan.place_id)}
          members={members}
          onChanged={invalidate}
        />
      ))}
    </div>
  );

  return (
    <div>
      <PageHeader
        eyebrow={data ? `Up next · ${open.length} ${open.length === 1 ? "place" : "places"}` : "Up next"}
        title={
          <>
            Places we want to <span className="text-stamp italic">try.</span>
          </>
        }
        sub="The shortlist for a free afternoon. When one of you logs a stop here, it crosses itself off."
        action={
          <Link href="/app/up-next/new" className="btn btn-ink">
            <PlusIcon className="h-4 w-4" />
            Add a place
          </Link>
        }
      />

      {query.isPending ? <LoadingList label="Checking the shortlist…" count={2} /> : null}

      {query.isError ? (
        <ErrorState
          title="Couldn't open Up next."
          message={query.error instanceof Error ? query.error.message : "Check your connection and try again."}
          action={
            <button type="button" className="btn btn-paper btn-sm" onClick={() => void query.refetch()}>
              Try again
            </button>
          }
        />
      ) : null}

      {data && open.length === 0 ? (
        <EmptyState
          doodle="bookmark"
          kicker="Nothing queued, for now"
          title="Up next is wide open."
          body="Found somewhere you've been meaning to try? Put it on the list and it'll be waiting when you're both free."
        >
          <Link href="/app/up-next/new" className="btn btn-ink">
            <PlusIcon className="h-4 w-4" />
            Add a place
          </Link>
          <Link href="/app/suggest" className="btn btn-paper">
            Get suggestions
          </Link>
        </EmptyState>
      ) : null}

      {data && open.length > 0 ? (
        <div className="space-y-10">
          {planned.length > 0 ? (
            <section aria-labelledby="planned-heading">
              <div className="mb-4 flex items-center gap-3">
                <h2 id="planned-heading" className="font-mono text-[10.5px] font-medium tracking-[0.18em] text-ink-soft uppercase">
                  Planned
                </h2>
                <span aria-hidden="true" className="h-px flex-1 bg-rule" />
                <span className="font-mono text-[10.5px] text-ink-soft">Decided</span>
              </div>
              {renderCards(planned)}
            </section>
          ) : null}

          {ideas.length > 0 ? (
            <section aria-labelledby="ideas-heading">
              <div className="mb-4 flex items-center gap-3">
                <h2 id="ideas-heading" className="font-mono text-[10.5px] font-medium tracking-[0.18em] text-ink-soft uppercase">
                  Ideas
                </h2>
                <span aria-hidden="true" className="h-px flex-1 bg-rule" />
                <span className="font-mono text-[10.5px] text-ink-soft">Worth a look</span>
              </div>
              {renderCards(ideas)}
            </section>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
