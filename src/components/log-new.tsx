"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMutation } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { useApp } from "@/components/app-context";
import { PinIcon, PlusIcon } from "@/components/icons";
import { KeywordSearch } from "@/components/keyword-search";
import {
  BackLink,
  EmptyState,
  ErrorState,
  InlineAlert,
  LoadingList,
  OsmCredit,
  PageHeader,
  Skeleton,
} from "@/components/ui";
import { postJson } from "@/lib/client-api";
import { logVisit } from "@/lib/mutations";
import { useInvalidateSpace, useSpaceData } from "@/lib/queries";
import { errorText, isValidVisitDate, placeToCandidate, todayISO } from "@/lib/space";
import type { PlaceCandidate } from "@/lib/types";

export function LogNew({ presetPlaceId }: { presetPlaceId?: string }) {
  const { spaceId } = useApp();
  const router = useRouter();
  const query = useSpaceData(spaceId);
  const invalidate = useInvalidateSpace(spaceId);

  const [picked, setPicked] = useState<PlaceCandidate | null>(null);
  const [clearedPreset, setClearedPreset] = useState(false);
  const [visitedOn, setVisitedOn] = useState(todayISO());
  const [dateError, setDateError] = useState<string | null>(null);

  const search = useMutation({
    mutationFn: (keyword: string) =>
      postJson<{ results: PlaceCandidate[] }>("/api/places/search", { query: keyword, includeLogged: true }).then(
        (payload) => payload.results,
      ),
  });

  const save = useMutation({
    mutationFn: (input: { candidate: PlaceCandidate; visitedOn: string }) =>
      logVisit({ spaceId, candidate: input.candidate, visitedOn: input.visitedOn }),
    onSuccess: async (visitId) => {
      await invalidate();
      router.push(`/app/log/${visitId}`);
    },
  });

  const presetPlace = presetPlaceId ? query.data?.places.find((place) => place.id === presetPlaceId) : undefined;
  const presetCandidate = presetPlace ? placeToCandidate(presetPlace) : null;
  const presetStillLoading = Boolean(presetPlaceId) && !clearedPreset && !presetCandidate && query.isPending;
  const presetMissing = Boolean(presetPlaceId) && !clearedPreset && !presetCandidate && query.isSuccess;
  const selected = picked ?? (clearedPreset ? null : (presetCandidate ?? null));
  const fromUpNext = Boolean(selected && !picked && presetCandidate);

  const knownSourceIds = new Set((query.data?.places ?? []).map((place) => place.google_place_id));
  const today = todayISO();

  function choose(place: PlaceCandidate) {
    setPicked(place);
    setDateError(null);
    save.reset();
  }

  function clearSelection() {
    setPicked(null);
    setClearedPreset(true);
    search.reset();
    setDateError(null);
    save.reset();
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected || save.isPending) return;
    if (!isValidVisitDate(visitedOn, today)) {
      setDateError("Pick a real date that isn't in the future.");
      return;
    }
    setDateError(null);
    save.mutate({ candidate: selected, visitedOn });
  }

  return (
    <div>
      <BackLink href="/app">All stops</BackLink>

      <div className="mt-4">
        <PageHeader
          eyebrow="New stop"
          title={
            <>
              Add a stop to <span className="text-stamp italic">the log.</span>
            </>
          }
          sub="Find the place, pick the day, and it's in. You'll add your take on the next screen."
        />
      </div>

      {presetStillLoading ? (
        <div className="space-y-4">
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-11 w-48" />
          <p className="eyebrow">Pulling that place off Up next…</p>
        </div>
      ) : (
        <div className="space-y-6">
          {presetMissing ? (
            <InlineAlert tone="info">
              That place isn&apos;t in your log anymore. Search for it below and we&apos;ll add it fresh.
            </InlineAlert>
          ) : null}

          {!selected ? (
            <section aria-labelledby="find-place-heading">
              <h2 id="find-place-heading" className="font-display text-[1.6rem] leading-none font-medium">
                1. Which place was it?
              </h2>
              <p className="mt-1.5 text-sm text-ink-soft">
                Search OpenStreetMap by name, street or neighbourhood. Revisits are welcome — we&apos;ll reuse the
                place already in your log.
              </p>
              <div className="mt-4">
                <KeywordSearch
                  placeholder="e.g. Kettle & Co, or coffee shops on Mill Lane"
                  pending={search.isPending}
                  onSearch={(keyword) => search.mutate(keyword)}
                  buttonLabel="Find it"
                />
              </div>

              <div className="mt-5">
                {search.isPending ? <LoadingList label="Looking that up…" count={2} /> : null}

                {search.isError ? (
                  <ErrorState
                    title="That search didn't go through."
                    message={errorText(search.error, "Check your connection and try again.")}
                    action={
                      <button
                        type="button"
                        className="btn btn-paper btn-sm"
                        onClick={() => search.variables && search.mutate(search.variables)}
                      >
                        Try again
                      </button>
                    }
                  />
                ) : null}

                {search.isSuccess && search.data.length === 0 ? (
                  <EmptyState
                    doodle="pin"
                    title="No places matched."
                    body="Try the street name, the neighbourhood, or a shorter search. If it's still hiding, add the street number."
                  />
                ) : null}

                {search.isSuccess && search.data.length > 0 ? (
                  <ul className="space-y-3" aria-label="Search results">
                    {search.data.map((place) => {
                      const alreadyLogged = knownSourceIds.has(place.sourceId);
                      return (
                        <li key={place.sourceId}>
                          <button
                            type="button"
                            onClick={() => choose(place)}
                            className="group flex w-full cursor-pointer items-center justify-between gap-4 border-[1.5px] border-ink bg-cream p-4 text-left shadow-card-sm transition-[transform,box-shadow,background-color] duration-150 hover:-translate-x-0.5 hover:-translate-y-0.5 hover:bg-[#fffdf8] hover:shadow-card"
                          >
                            <span className="min-w-0">
                              <span className="flex flex-wrap items-center gap-2">
                                <span className="font-display text-[1.35rem] leading-tight font-medium">{place.name}</span>
                                {alreadyLogged ? <span className="chip">Already in your log</span> : null}
                              </span>
                              <span className="mt-1 block text-sm leading-snug text-ink-soft">
                                {[place.category, place.address].filter(Boolean).join(" · ") || "No address listed"}
                              </span>
                            </span>
                            <span className="flex shrink-0 items-center gap-1.5 font-mono text-[10px] font-medium tracking-[0.14em] text-ink uppercase">
                              Choose
                              <PinIcon className="h-4 w-4 text-stamp" />
                            </span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                ) : null}

                {search.isIdle ? (
                  <div className="dotted-panel px-5 py-6 text-[15px] leading-relaxed text-ink-soft">
                    Nothing saved yet. Pick a result and we&apos;ll take it from there. Search runs on
                    OpenStreetMap&apos;s free place data, so what you type here stays between you and the map.
                  </div>
                ) : null}
              </div>
              <OsmCredit className="mt-4" />
            </section>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-7" noValidate>
              <section>
                <h2 className="font-display text-[1.6rem] leading-none font-medium">1. The place</h2>
                <div className="relative mt-4 border-[1.5px] border-ink bg-cream p-5 shadow-card-sm">
                  <span aria-hidden="true" className="tape -top-3 left-6 -rotate-2" />
                  <div className="flex items-start justify-between gap-4">
                    <div className="min-w-0">
                      <p className="eyebrow flex items-center gap-1.5">
                        {fromUpNext ? "From Up next" : "Selected place"}
                      </p>
                      <p className="mt-1.5 font-display text-[1.8rem] leading-[1.02] font-medium">{selected.name}</p>
                      <p className="mt-1.5 text-sm leading-snug text-ink-soft">
                        {[selected.category, selected.address].filter(Boolean).join(" · ") || "No address listed"}
                      </p>
                    </div>
                    <button type="button" className="btn btn-ghost btn-sm shrink-0" onClick={clearSelection}>
                      Change
                    </button>
                  </div>
                  {fromUpNext ? (
                    <p className="mt-4 border-t border-dashed border-ink/25 pt-3 text-[13px] leading-snug text-ink-soft">
                      Logging this stop crosses it off Up next automatically.
                    </p>
                  ) : null}
                </div>
              </section>

              <section>
                <h2 className="font-display text-[1.6rem] leading-none font-medium">2. When did you go?</h2>
                <div className="mt-4 max-w-xs">
                  <label htmlFor="visited-on" className="label">
                    Date of the stop
                  </label>
                  <input
                    id="visited-on"
                    type="date"
                    value={visitedOn}
                    max={today}
                    min="2000-01-01"
                    onChange={(event) => setVisitedOn(event.target.value)}
                    className="field"
                    required
                  />
                  <p className="mt-2 text-[13px] leading-snug text-ink-soft">Today counts. So does last Tuesday.</p>
                </div>
              </section>

              {dateError ? <InlineAlert>{dateError}</InlineAlert> : null}
              {save.isError ? <InlineAlert>{errorText(save.error, "Couldn't add that stop. Try again.")}</InlineAlert> : null}

              <div className="flex flex-col gap-3 border-t border-dashed border-ink/25 pt-6 sm:flex-row sm:items-center">
                <button type="submit" className="btn btn-ink" disabled={save.isPending}>
                  <PlusIcon className="h-4 w-4" />
                  {save.isPending ? "Adding the stop…" : "Add to the log"}
                </button>
                <p className="text-[13px] leading-snug text-ink-soft">
                  Next you&apos;ll add your take. Your person&apos;s rating stays hidden until you&apos;ve saved yours.
                </p>
              </div>
            </form>
          )}

          <p className="border-t border-dashed border-ink/25 pt-4 text-[13px] text-ink-soft">
            Looking for somewhere new instead?{" "}
            <Link href="/app/suggest" className="link text-ink">
              See suggested waypoints
            </Link>
          </p>
        </div>
      )}
    </div>
  );
}
