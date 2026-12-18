"use client";

import Link from "next/link";
import { useApp } from "@/components/app-context";
import { LockIcon, PlusIcon } from "@/components/icons";
import { StatsHeader } from "@/components/stats-header";
import {
  EmptyState,
  ErrorState,
  LoadingList,
  PageHeader,
  Stamp,
  Stars,
} from "@/components/ui";
import { useSpaceData } from "@/lib/queries";
import {
  categoryLabel,
  formatDay,
  groupVisitsByMonth,
  verdictFor,
  wouldReturnShort,
} from "@/lib/space";
import type { Member, SpaceData, Tag, Visit, VisitRating } from "@/lib/types";

function tagsForVisit(data: SpaceData, visitId: string): Tag[] {
  const byId = new Map(data.tags.map((tag) => [tag.id, tag]));
  return data.visitTags
    .filter((link) => link.visit_id === visitId)
    .map((link) => byId.get(link.tag_id))
    .filter((tag): tag is Tag => Boolean(tag));
}

function Take({
  label,
  rating,
}: {
  label: string;
  rating: VisitRating;
}) {
  return (
    <span className="inline-flex items-center gap-1.5 text-sm whitespace-nowrap">
      <span className="font-semibold">{label}</span>
      <Stars value={rating.rating} size="text-[13px]" />
      {rating.would_return ? (
        <span className="font-mono text-[10px] tracking-[0.08em] text-ink-soft uppercase">
          {wouldReturnShort[rating.would_return]}
        </span>
      ) : null}
    </span>
  );
}

function StopCard({
  visit,
  index,
  data,
  members,
  userId,
  partner,
  hidePartner,
  personal,
}: {
  visit: Visit;
  index: number;
  data: SpaceData;
  members: Member[];
  userId: string;
  partner: Member | undefined;
  hidePartner: boolean;
  personal: boolean;
}) {
  const place = data.places.find((item) => item.id === visit.place_id);
  const ratings = data.ratings.filter((rating) => rating.visit_id === visit.id);
  const mine = ratings.find((rating) => rating.user_id === userId);
  const theirs = partner ? ratings.find((rating) => rating.user_id === partner.user_id) : undefined;
  const verdict = personal ? "pending" : verdictFor(ratings, members.map((member) => member.user_id));
  const tags = tagsForVisit(data, visit.id);
  const hiddenBySetting = Boolean(partner && hidePartner && !mine);

  return (
    <Link
      href={`/app/log/${visit.id}`}
      className="group block border-[1.5px] border-ink bg-cream p-5 shadow-card transition-[transform,box-shadow] duration-150 hover:-translate-x-0.5 hover:-translate-y-0.5 hover:shadow-card-lg sm:p-6"
    >
      <article>
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="eyebrow flex flex-wrap items-center gap-x-2.5 gap-y-1">
              <span>Stop {String(index).padStart(2, "0")}</span>
              <span aria-hidden="true" className="text-rule">
                /
              </span>
              <span>{formatDay(visit.visited_on)}</span>
            </p>
            <h3 className="mt-1.5 font-display text-[1.8rem] leading-[1.02] font-medium tracking-[-0.015em] group-hover:underline group-hover:decoration-stamp group-hover:decoration-2 group-hover:underline-offset-4 sm:text-[2.05rem]">
              {place?.name ?? "Unknown place"}
            </h3>
            <p className="mt-1.5 text-sm leading-snug text-ink-soft">
              {[place?.category ? categoryLabel(place.category) : "", place?.address].filter(Boolean).join(" · ") ||
                "No address saved"}
            </p>
          </div>
          {!personal ? <Stamp verdict={verdict} className="mt-0.5 hidden sm:inline-flex" /> : null}
        </div>

        {tags.length > 0 ? (
          <div className="mt-3.5 flex flex-wrap gap-2">
            {tags.map((tag) => (
              <span key={tag.id} className="chip">
                #{tag.name}
              </span>
            ))}
          </div>
        ) : null}

        <div className="mt-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-dashed border-ink/25 pt-3.5">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
            {personal ? (
              mine ? (
                <Take label="You" rating={mine} />
              ) : (
                <span className="inline-flex items-center gap-1.5 text-sm text-ink-soft">
                  <LockIcon className="h-4 w-4" /> Add your take
                </span>
              )
            ) : !partner ? (
              mine ? (
                <Take label="You" rating={mine} />
              ) : (
                <span className="inline-flex items-center gap-1.5 text-sm text-ink-soft">
                  <LockIcon className="h-4 w-4" /> Add your take
                </span>
              )
            ) : hiddenBySetting ? (
              <span className="inline-flex items-center gap-1.5 text-sm text-ink-soft">
                <LockIcon className="h-4 w-4" />
                Rate this stop to see what {partner!.display_name} thought
              </span>
            ) : (
              <>
                {mine ? <Take label="You" rating={mine} /> : null}
                {theirs ? <Take label={partner!.display_name} rating={theirs} /> : null}
                {!mine && !theirs ? <span className="text-sm text-ink-soft">No takes yet — be first.</span> : null}
                {mine && !theirs ? (
                  <span className="text-sm text-ink-soft">Waiting on {partner!.display_name}.</span>
                ) : null}
                {!mine && theirs ? <span className="text-sm text-ink-soft">Your turn.</span> : null}
              </>
            )}
          </div>
          <span className="font-mono text-[10px] tracking-[0.14em] text-ink-soft uppercase transition-colors group-hover:text-stamp-deep">
            Open stop →
          </span>
        </div>
        {!personal ? (
          <div className="mt-3 sm:hidden">
            <Stamp verdict={verdict} />
          </div>
        ) : null}
      </article>
    </Link>
  );
}

export default function LogPage() {
  const { spaceId, spaceKind, userId, initialMembers } = useApp();
  const personal = spaceKind === "personal";
  const query = useSpaceData(spaceId);
  const data = query.data;
  const members = data?.members.length ? data.members : initialMembers;
  const me = members.find((member) => member.user_id === userId);
  const partner = members.find((member) => member.user_id !== userId);
  const hidePartner = me?.hide_partner_until_rated ?? true;
  const visits = data?.visits ?? [];
  const groups = groupVisitsByMonth(visits);

  return (
    <div>
      <PageHeader
        eyebrow={data ? `${personal ? "My log" : "The log"} · ${visits.length} ${visits.length === 1 ? "stop" : "stops"}` : personal ? "My log" : "The log"}
        title={
          personal ? (
            <>
              Where I&apos;ve <span className="text-stamp italic">been.</span>
            </>
          ) : (
            <>
              Where we&apos;ve <span className="text-stamp italic">been.</span>
            </>
          )
        }
        sub={
          personal
            ? "Your personal log. Only you can see these stops, and suggestions use only your own ratings."
            : partner
              ? `Every stop you and ${partner.display_name} have logged. Tap one for the notes and the verdict.`
              : "Every stop you've logged so far. Invite your person when you're ready to compare notes."
        }
        action={
          <Link href="/app/log/new" className="btn btn-ink">
            <PlusIcon className="h-4 w-4" />
            Log a stop
          </Link>
        }
      />

      <StatsHeader key={spaceId} />

      {query.isPending ? <LoadingList label="Opening the log…" /> : null}

      {query.isError ? (
        <ErrorState
          message={query.error instanceof Error ? query.error.message : "We couldn't open your log just now."}
          action={
            <button type="button" className="btn btn-paper btn-sm" onClick={() => void query.refetch()}>
              Try again
            </button>
          }
        />
      ) : null}

      {data && visits.length === 0 ? (
        <EmptyState
          doodle="route"
          kicker={personal ? "A blank page, just for you" : "A blank page, for now"}
          title={
            personal
              ? "No stops yet. Where did you last have a good afternoon?"
              : "No stops yet. Where did you last have a good afternoon?"
          }
          body={
            personal
              ? "Log a place or a hike just for you. Personal stops never show up in shared spaces."
              : partner
                ? "Think of the last place you'd happily go back to. Log it, add your take, and see whether your person agrees."
                : "Log the last place you'd happily go back to. Once your person joins, they can add their own take."
          }
        >
          <Link href="/app/log/new" className="btn btn-ink">
            <PlusIcon className="h-4 w-4" />
            {personal ? "Log your first stop" : "Log your first stop"}
          </Link>
          {!personal && !partner ? (
            <Link href="/app/us" className="btn btn-ghost">
              Invite your person
            </Link>
          ) : null}
        </EmptyState>
      ) : null}

      {data && visits.length > 0 ? (
        <div className="space-y-10">
          {groups.map((group) => (
            <section key={group.month} aria-label={group.month}>
              <div className="mb-4 flex items-center gap-3">
                <h2 className="font-mono text-[10.5px] font-medium tracking-[0.18em] text-ink-soft uppercase">
                  {group.month}
                </h2>
                <span aria-hidden="true" className="h-px flex-1 bg-rule" />
                <span className="font-mono text-[10.5px] text-ink-soft">
                  {group.items.length} {group.items.length === 1 ? "stop" : "stops"}
                </span>
              </div>
              <div className="space-y-4">
                {group.items.map((visit) => (
                  <StopCard
                    key={visit.id}
                    visit={visit}
                    index={visits.findIndex((item) => item.id === visit.id) + 1}
                    data={data}
                    members={members}
                    userId={userId}
                    partner={partner}
                    hidePartner={hidePartner}
                    personal={personal}
                  />
                ))}
              </div>
            </section>
          ))}
        </div>
      ) : null}
    </div>
  );
}
