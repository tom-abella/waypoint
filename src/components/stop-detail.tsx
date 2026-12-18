"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { useApp } from "@/components/app-context";
import {
  ArrowUpRightIcon,
  LockIcon,
  PeopleIcon,
  PlusIcon,
  RouteIcon,
  XIcon,
} from "@/components/icons";
import { RatingForm, type RatingDraft } from "@/components/rating-form";
import {
  BackLink,
  EmptyState,
  ErrorState,
  InlineAlert,
  Skeleton,
  Stamp,
  Stars,
} from "@/components/ui";
import {
  addTagToVisit,
  removeTagFromVisit,
  saveRating,
} from "@/lib/mutations";
import { useInvalidateSpace, useSpaceData } from "@/lib/queries";
import {
  categoryLabel,
  errorText,
  formatDay,
  memberName,
  normalizeTag,
  parseHikeDetails,
  verdictCopy,
  verdictFor,
  wouldReturnLabel,
} from "@/lib/space";
import type { Member, VisitRating } from "@/lib/types";

function TakeSummary({ rating, name }: { rating: VisitRating; name: string }) {
  return (
    <div className="mt-5">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <Stars value={rating.rating} size="text-2xl" />
        <span className="font-mono text-[11px] tracking-[0.12em] text-ink-soft uppercase">{rating.rating} / 5</span>
      </div>
      {rating.would_return ? (
        <p className="mt-3 flex flex-wrap items-center gap-2 text-[15px]">
          <span className="font-semibold">Would go back?</span>
          <span
            className={`border px-2.5 py-1 font-mono text-[10px] tracking-[0.1em] uppercase ${
              rating.would_return === "yes"
                ? "border-moss/50 bg-[#e7efe6] text-moss"
                : rating.would_return === "no"
                  ? "border-ink/30 bg-paper text-ink-soft"
                  : "border-ochre/40 bg-[#f5ead0] text-ochre"
            }`}
          >
            {wouldReturnLabel[rating.would_return]}
          </span>
        </p>
      ) : null}
      {rating.note ? (
        <blockquote className="mt-4 border-l-2 border-sun pl-3.5 font-display text-[1.15rem] leading-snug text-ink italic">
          &ldquo;{rating.note}&rdquo;
        </blockquote>
      ) : (
        <p className="mt-4 text-sm text-ink-soft">{name} didn&apos;t leave a note.</p>
      )}
    </div>
  );
}

export function StopDetail({ visitId }: { visitId: string }) {
  const { spaceId, spaceKind, userId, initialMembers } = useApp();
  const personal = spaceKind === "personal";
  const query = useSpaceData(spaceId);
  const invalidate = useInvalidateSpace(spaceId);
  const [editing, setEditing] = useState(false);

  const [tagInput, setTagInput] = useState("");
  const [tagPending, setTagPending] = useState(false);
  const [tagError, setTagError] = useState<string | null>(null);
  const [removingTagId, setRemovingTagId] = useState<string | null>(null);

  const data = query.data;

  if (query.isPending) {
    return (
      <div>
        <BackLink href="/app">All stops</BackLink>
        <div className="mt-5 space-y-3">
          <Skeleton className="h-3 w-32" />
          <Skeleton className="h-12 w-3/4" />
          <Skeleton className="h-4 w-1/2" />
        </div>
        <Skeleton className="mt-7 h-20 w-full" />
        <div className="mt-5 grid gap-5 md:grid-cols-2">
          <Skeleton className="h-72 w-full" />
          <Skeleton className="h-72 w-full" />
        </div>
      </div>
    );
  }

  if (query.isError) {
    return (
      <div>
        <BackLink href="/app">All stops</BackLink>
        <div className="mt-5">
          <ErrorState
            title="Couldn't open this stop."
            message={query.error instanceof Error ? query.error.message : "Check your connection and try again."}
            action={
              <button type="button" className="btn btn-paper btn-sm" onClick={() => void query.refetch()}>
                Try again
              </button>
            }
          />
        </div>
      </div>
    );
  }

  if (!data) return null;

  const members: Member[] = data.members.length ? data.members : initialMembers;
  const visit = data.visits.find((item) => item.id === visitId);
  if (!visit) {
    return (
      <div>
        <BackLink href="/app">All stops</BackLink>
        <div className="mt-6">
          <EmptyState
            doodle="notebook"
            title="This stop isn't in your log."
            body="It may have been removed, or it belongs to a different log. Head back and pick another stop."
          >
            <Link href="/app" className="btn btn-ink">
              Back to the log
            </Link>
          </EmptyState>
        </div>
      </div>
    );
  }

  const place = data.places.find((item) => item.id === visit.place_id);
  const ratings = data.ratings.filter((rating) => rating.visit_id === visit.id);
  const mine = ratings.find((rating) => rating.user_id === userId);
  const me = members.find((member) => member.user_id === userId);
  const partner = members.find((member) => member.user_id !== userId);
  const theirs = partner ? ratings.find((rating) => rating.user_id === partner.user_id) : undefined;
  const hidePartner = me?.hide_partner_until_rated ?? true;
  const hiddenBySetting = Boolean(partner && hidePartner && !mine);
  const verdict = verdictFor(ratings, members.map((member) => member.user_id));
  const addedBy = memberName(members, visit.added_by);
  const hike = parseHikeDetails(visit.hike_details);
  const hikeFields: { label: string; value: string }[] = [];
  if (hike?.trail_name) hikeFields.push({ label: "Trail", value: hike.trail_name });
  if (hike?.difficulty) hikeFields.push({ label: "Difficulty", value: hike.difficulty });
  if (hike?.distance) hikeFields.push({ label: "Distance", value: hike.distance });
  if (hike?.elevation) hikeFields.push({ label: "Elevation", value: hike.elevation });
  if (hike?.duration) hikeFields.push({ label: "Duration", value: hike.duration });

  const tagById = new Map(data.tags.map((tag) => [tag.id, tag]));
  const visitTags = data.visitTags
    .filter((link) => link.visit_id === visit.id)
    .map((link) => tagById.get(link.tag_id))
    .filter((tag): tag is NonNullable<typeof tag> => Boolean(tag));
  const tagIdsOnVisit = new Set(visitTags.map((tag) => tag.id));
  const suggestions = data.tags.filter((tag) => !tagIdsOnVisit.has(tag.id));

  async function handleSaveRating(draft: RatingDraft) {
    await saveRating({
      visitId,
      spaceId,
      userId,
      rating: draft.rating,
      note: draft.note,
      wouldReturn: draft.wouldReturn,
    });
    await invalidate();
    setEditing(false);
  }

  async function handleAddTag(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (tagPending) return;
    const cleaned = normalizeTag(tagInput);
    if (!cleaned) {
      setTagError("Type a word or two for the tag.");
      return;
    }
    setTagPending(true);
    setTagError(null);
    try {
      await addTagToVisit({ visitId, spaceId, rawName: cleaned });
      setTagInput("");
      await invalidate();
    } catch (caught) {
      setTagError(errorText(caught, "Couldn't add that tag. Try again."));
    } finally {
      setTagPending(false);
    }
  }

  async function handleRemoveTag(tagId: string) {
    if (removingTagId) return;
    setRemovingTagId(tagId);
    setTagError(null);
    try {
      await removeTagFromVisit({ visitId, tagId });
      await invalidate();
    } catch (caught) {
      setTagError(errorText(caught, "Couldn't remove that tag. Try again."));
    } finally {
      setRemovingTagId(null);
    }
  }

  const showForm = !mine || editing;

  return (
    <div>
      <BackLink href="/app">All stops</BackLink>

      <article className="mt-4">
        <header className="border-b-[1.5px] border-ink pb-7">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="eyebrow">{formatDay(visit.visited_on)}</span>
            {place?.category ? <span className="chip">{categoryLabel(place.category)}</span> : null}
          </div>
          <h1 className="mt-3 font-display text-[clamp(2.5rem,8vw,4.1rem)] leading-[0.93] font-medium tracking-[-0.03em]">
            {place?.name ?? "Unknown place"}
          </h1>
          {place?.address ? <p className="mt-2.5 text-[15px] text-ink-soft">{place.address}</p> : null}
          <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-ink-soft">
            <span>
              Logged by <span className="font-semibold text-ink">{addedBy}</span>
            </span>
            {place?.google_maps_url ? (
              <a
                href={place.google_maps_url}
                target="_blank"
                rel="noreferrer"
                className="link inline-flex items-center gap-1 text-ink"
              >
                Open in OpenStreetMap
                <ArrowUpRightIcon className="h-3.5 w-3.5" />
              </a>
            ) : null}
          </div>
        </header>

        {!personal ? (
          <div className="mt-6 flex flex-col gap-3 border-[1.5px] border-ink bg-cream p-5 shadow-card-sm sm:flex-row sm:items-center sm:justify-between sm:gap-6">
            {verdict === "pending" ? (
              <>
                <p className="eyebrow flex items-center gap-2">
                  <RouteIcon className="h-4 w-4 text-stamp" />
                  Verdict pending
                </p>
                <p className="text-[15px] leading-snug text-ink-soft sm:text-right">
                  {verdictCopy.pending.line}
                </p>
              </>
            ) : (
              <>
                <Stamp verdict={verdict} className="self-start text-[10.5px] sm:self-center" />
                <p className="font-display text-[1.15rem] leading-snug text-ink italic sm:text-right">
                  {verdictCopy[verdict].line}
                </p>
              </>
            )}
          </div>
        ) : null}

        {((hike && hikeFields.length > 0) || hike?.summited === false) ? (
          <section
            aria-label="Hike details"
            className="mt-6 border-[1.5px] border-ink bg-paper p-5 shadow-card-sm sm:p-6"
          >
            <p className="eyebrow flex items-center gap-2">
              <RouteIcon className="h-4 w-4 text-stamp" />
              Hike details
            </p>
            <dl className="mt-4 grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-3">
              {hikeFields.map((field) => (
                <div key={field.label} className="min-w-0">
                  <dt className="font-mono text-[9.5px] tracking-[0.14em] text-ink-soft uppercase">{field.label}</dt>
                  <dd className="mt-0.5 truncate text-[15px] font-semibold text-ink">{field.value}</dd>
                </div>
              ))}
              {hike?.summited === false ? (
                <div className="min-w-0">
                  <dt className="font-mono text-[9.5px] tracking-[0.14em] text-ink-soft uppercase">Summit</dt>
                  <dd className="mt-0.5 text-[15px] font-semibold text-ink">Turned back before the top</dd>
                </div>
              ) : null}
            </dl>
          </section>
        ) : null}

        <section className="mt-8" aria-labelledby="tags-heading">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 id="tags-heading" className="eyebrow">
              What it was like
            </h2>
            <span className="text-[13px] text-ink-soft">
              {personal ? "Tags for your stop — add as many as fit." : "Shared tags — add as many as fit."}
            </span>
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-2">
            {visitTags.length === 0 ? (
              <span className="text-sm text-ink-soft italic">No tags yet.</span>
            ) : (
              visitTags.map((tag) => (
                <span key={tag.id} className="chip pr-0.5">
                  #{tag.name}
                  <button
                    type="button"
                    aria-label={`Remove the ${tag.name} tag from this stop`}
                    disabled={removingTagId === tag.id}
                    onClick={() => void handleRemoveTag(tag.id)}
                    className="ml-0.5 flex h-7 w-7 cursor-pointer items-center justify-center border-l border-ink/25 text-ink-soft transition-colors hover:bg-stamp hover:text-cream disabled:opacity-50"
                  >
                    <XIcon className="h-3 w-3" />
                  </button>
                </span>
              ))
            )}
          </div>

          <form onSubmit={handleAddTag} className="mt-3 flex max-w-md items-stretch gap-2">
            <label htmlFor="tag-input" className="sr-only">
              Add a tag
            </label>
            <input
              id="tag-input"
              value={tagInput}
              onChange={(event) => setTagInput(event.target.value)}
              list="tag-suggestions"
              maxLength={40}
              placeholder="quiet, cheap, good coffee…"
              className="field min-w-0 flex-1 py-2.5 text-[15px]"
              disabled={tagPending}
            />
            <datalist id="tag-suggestions">
              {suggestions.map((tag) => (
                <option key={tag.id} value={tag.name} />
              ))}
            </datalist>
            <button type="submit" className="btn btn-paper btn-sm shrink-0" disabled={tagPending}>
              <PlusIcon className="h-3.5 w-3.5" />
              {tagPending ? "Adding…" : "Add tag"}
            </button>
          </form>
          {tagError ? (
            <div className="mt-2.5 max-w-md">
              <InlineAlert>{tagError}</InlineAlert>
            </div>
          ) : null}
        </section>

        <div className={personal ? "mt-8 max-w-xl" : "mt-8 grid gap-5 md:grid-cols-2 md:items-start"}>
          <section
            aria-labelledby="your-take-heading"
            className="border-[1.5px] border-ink bg-cream p-5 shadow-card sm:p-6"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="eyebrow">Your take</p>
                <h2 id="your-take-heading" className="mt-1 font-display text-[1.75rem] leading-none font-medium">
                  {mine && !editing ? "What you thought" : "What did you think?"}
                </h2>
              </div>
              {mine && !editing ? (
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => setEditing(true)}>
                  Edit
                </button>
              ) : null}
            </div>

            {showForm ? (
              <RatingForm
                initial={mine}
                onSave={handleSaveRating}
                onCancel={mine ? () => setEditing(false) : undefined}
                askWouldReturn={!personal}
              />
            ) : mine ? (
              <>
                <TakeSummary rating={mine} name="You" />
                <p className="mt-4 text-[13px] text-ink-soft">
                  {personal
                    ? "Only you can see and edit this."
                    : `Only you can edit this.${
                        hidePartner && partner && !theirs
                          ? ` When ${partner.display_name} adds theirs, it appears beside this.`
                          : ""
                      }`}
                </p>
              </>
            ) : null}
          </section>

          {!personal ? (
          <section
            aria-labelledby="their-take-heading"
            className={
              partner && theirs && !hiddenBySetting
                ? "border-[1.5px] border-ink bg-cream p-5 shadow-card sm:p-6"
                : "dotted-panel p-5 sm:p-6"
            }
          >
            {!partner ? (
              <>
                <div className="flex h-10 w-10 -rotate-3 items-center justify-center border-[1.5px] border-ink bg-sun shadow-card-sm">
                  <PeopleIcon className="h-5 w-5" />
                </div>
                <h2 id="their-take-heading" className="mt-4 font-display text-[1.75rem] leading-none font-medium">
                  No one to compare with yet
                </h2>
                <p className="mt-2.5 text-[15px] leading-relaxed text-ink-soft">
                  Invite your person from Us. Once they join, their take sits here — hidden until you&apos;ve added
                  yours.
                </p>
                <Link href="/app/us" className="btn btn-paper btn-sm mt-5">
                  Invite your person
                </Link>
              </>
            ) : hiddenBySetting ? (
              <>
                <div className="flex h-10 w-10 -rotate-3 items-center justify-center border-[1.5px] border-ink bg-paper shadow-card-sm">
                  <LockIcon className="h-5 w-5" />
                </div>
                <p className="eyebrow mt-4">Their take</p>
                <h2 id="their-take-heading" className="mt-1 font-display text-[1.75rem] leading-none font-medium">
                  Kept under wraps for now
                </h2>
                <p className="mt-2.5 text-[15px] leading-relaxed text-ink-soft">
                  Add your take first, then {partner.display_name}&apos;s rating, note and answer appear here. You can
                  turn this off in Us whenever you like.
                </p>
                <Link href="/app/us" className="btn btn-ghost btn-sm mt-4 -ml-1.5">
                  Change this in Us
                </Link>
              </>
            ) : theirs ? (
              <>
                <p className="eyebrow">Their take</p>
                <h2 id="their-take-heading" className="mt-1 font-display text-[1.75rem] leading-none font-medium">
                  {partner.display_name}&apos;s take
                </h2>
                <TakeSummary rating={theirs} name={partner.display_name} />
                <p className="mt-4 text-[13px] text-ink-soft">
                  Only {partner.display_name} can edit this.
                </p>
              </>
            ) : (
              <>
                <p className="eyebrow">Their take</p>
                <h2 id="their-take-heading" className="mt-1 font-display text-[1.75rem] leading-none font-medium">
                  Waiting on {partner.display_name}
                </h2>
                <p className="mt-2.5 text-[15px] leading-relaxed text-ink-soft">
                  {partner.display_name} hasn&apos;t rated this stop yet. This page will update when they do — no need
                  to refresh.
                </p>
              </>
            )}
          </section>
          ) : null}
        </div>

        <p className="mt-8 border-t border-dashed border-ink/25 pt-4 text-[13px] leading-relaxed text-ink-soft">
          {personal
            ? "Stops, tags and your rating stay in your personal space. Nothing here appears in shared spaces."
            : "Stops and tags are shared between the two of you. Ratings, notes and “would you go back” answers belong to whoever wrote them."}
        </p>
      </article>
    </div>
  );
}
