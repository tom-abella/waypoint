"use client";

import Link from "next/link";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useId, useState, type FormEvent } from "react";
import { useApp } from "@/components/app-context";
import {
  ArrowUpRightIcon,
  BookmarkIcon,
  CheckIcon,
  CompassIcon,
  RouteIcon,
  SearchIcon,
} from "@/components/icons";
import {
  EmptyState,
  ErrorState,
  InlineAlert,
  LoadingList,
  OsmCredit,
  PageHeader,
} from "@/components/ui";
import { postJson } from "@/lib/client-api";
import { addPlan } from "@/lib/mutations";
import { useInvalidateSpace, useSpaceData } from "@/lib/queries";
import { cleanCategory, errorText } from "@/lib/space";
import type { PlaceCandidate, SuggestionsResponse } from "@/lib/types";

type Tab = "similar" | "search";
type NearMode = "anywhere" | "me" | "stop";

type NearPayload = { lat: number; lng: number; radius?: number; label?: string };

const QUICK_SEARCHES = ["coffee", "cafe", "park", "bakery"];

function SuggestionCard({
  place,
  reason,
  inUpNext,
  adding,
  error,
  onAdd,
}: {
  place: PlaceCandidate;
  reason?: string;
  inUpNext: boolean;
  adding: boolean;
  error?: string;
  onAdd: () => void;
}) {
  const category = cleanCategory(place.category);
  return (
    <article className="flex h-full flex-col border-[1.5px] border-ink bg-cream p-5 shadow-card-sm transition-[transform,box-shadow] duration-150 hover:-translate-x-0.5 hover:-translate-y-0.5 hover:shadow-card">
      <div>
        <div className="flex flex-wrap items-center gap-2">
          {category ? <span className="chip">{category}</span> : null}
          {inUpNext ? (
            <span className="inline-flex items-center gap-1 font-mono text-[10px] tracking-[0.12em] text-moss uppercase">
              <CheckIcon className="h-3.5 w-3.5" /> In Up next
            </span>
          ) : null}
        </div>
        <h3 className="mt-2.5 font-display text-[1.6rem] leading-[1.03] font-medium tracking-[-0.015em]">
          {place.name}
        </h3>
        {place.address ? <p className="mt-1.5 text-sm leading-snug text-ink-soft">{place.address}</p> : null}
        {reason ? (
          <p className="mt-3.5 flex items-start gap-2 border-t border-dashed border-ink/25 pt-3 text-[13.5px] leading-snug text-ink-soft">
            <RouteIcon className="mt-0.5 h-4 w-4 shrink-0 text-stamp" />
            <span>{reason}</span>
          </p>
        ) : null}
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-2 pt-1">
        <button
          type="button"
          className={`btn btn-sm ${inUpNext ? "btn-paper" : "btn-ink"}`}
          onClick={onAdd}
          disabled={inUpNext || adding}
        >
          {inUpNext ? (
            <>
              <CheckIcon className="h-3.5 w-3.5" /> In Up next
            </>
          ) : adding ? (
            "Adding to Up next…"
          ) : (
            <>
              <BookmarkIcon className="h-3.5 w-3.5" /> Add to Up next
            </>
          )}
        </button>
        {place.mapsUrl ? (
          <a href={place.mapsUrl} target="_blank" rel="noreferrer" className="btn btn-ghost btn-sm">
            Maps
            <ArrowUpRightIcon className="h-3.5 w-3.5" />
          </a>
        ) : null}
      </div>
      {error ? (
        <div className="mt-3">
          <InlineAlert>{error}</InlineAlert>
        </div>
      ) : null}
    </article>
  );
}

export function SuggestClient() {
  const { spaceId, spaceKind } = useApp();
  const personal = spaceKind === "personal";
  const query = useSpaceData(spaceId);
  const invalidate = useInvalidateSpace(spaceId);
  const fieldId = useId();

  const [tab, setTab] = useState<Tab>("similar");
  const [addedIds, setAddedIds] = useState<Set<string>>(new Set());
  const [addingId, setAddingId] = useState<string | null>(null);
  const [addErrors, setAddErrors] = useState<Record<string, string>>({});

  // Search tab state
  const [keyword, setKeyword] = useState("");
  const [nearMode, setNearMode] = useState<NearMode>("anywhere");
  const [stopId, setStopId] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const [searchSummary, setSearchSummary] = useState<string | null>(null);
  const [geoBusy, setGeoBusy] = useState(false);

  const places = query.data?.places ?? [];
  const openPlanPlaceIds = new Set(
    (query.data?.plans ?? []).filter((plan) => plan.status === "idea" || plan.status === "planned").map((plan) => plan.place_id),
  );
  const openPlanSourceIds = new Set(
    places.filter((place) => openPlanPlaceIds.has(place.id)).map((place) => place.google_place_id),
  );
  const mappedPlaces = places
    .filter((place) => place.lat !== null && place.lng !== null)
    .sort((a, b) => a.name.localeCompare(b.name));

  const inUpNext = (place: PlaceCandidate) => addedIds.has(place.sourceId) || openPlanSourceIds.has(place.sourceId);

  async function addSuggestion(place: PlaceCandidate) {
    if (addingId || inUpNext(place)) return;
    setAddingId(place.sourceId);
    setAddErrors((current) => {
      const next = { ...current };
      delete next[place.sourceId];
      return next;
    });
    try {
      await addPlan({ spaceId, candidate: place });
      setAddedIds((current) => new Set(current).add(place.sourceId));
      await invalidate();
    } catch (caught) {
      setAddErrors((current) => ({
        ...current,
        [place.sourceId]: errorText(caught, "Couldn't add that to Up next. Try again."),
      }));
    } finally {
      setAddingId(null);
    }
  }

  const similar = useQuery({
    queryKey: ["similar-suggestions", spaceId],
    queryFn: () => postJson<SuggestionsResponse>("/api/suggestions", { spaceId }),
    enabled: tab === "similar",
    retry: false,
    staleTime: 2 * 60_000,
  });

  const search = useMutation({
    mutationFn: (body: { query: string; near?: NearPayload; includeLogged: false }) =>
      postJson<{ results: PlaceCandidate[] }>("/api/places/search", { ...body, spaceId }).then(
        (payload) => payload.results,
      ),
  });

  function getBrowserLocation(): Promise<NearPayload> {
    return new Promise((resolve, reject) => {
      if (!("geolocation" in navigator)) {
        reject(new Error("This browser can't share your location. Try Near a stop instead."));
        return;
      }
      navigator.geolocation.getCurrentPosition(
        (position) =>
          resolve({
            lat: position.coords.latitude,
            lng: position.coords.longitude,
            radius: 5000,
            label: "me",
          }),
        (geoError) => {
          if (geoError.code === geoError.PERMISSION_DENIED) {
            reject(new Error("Location permission was declined. Allow it in your browser, or search Anywhere / Near a stop."));
          } else {
            reject(new Error("We couldn't pin down where you are. Try again, or search Anywhere / Near a stop."));
          }
        },
        { enableHighAccuracy: false, timeout: 8000, maximumAge: 5 * 60_000 },
      );
    });
  }

  async function runSearch(queryText: string) {
    if (search.isPending || geoBusy) return;
    setFormError(null);
    setSearchSummary(null);

    const trimmed = queryText.trim();
    if (!trimmed) {
      setFormError("Type what you're looking for first — then pick Anywhere, Near me or Near a stop.");
      return;
    }

    let near: NearPayload | undefined;
    let summary = "";
    try {
      if (nearMode === "me") {
        setGeoBusy(true);
        near = await getBrowserLocation();
        summary = `“${trimmed}” near you`;
      } else if (nearMode === "stop") {
        const stop = places.find((place) => place.id === stopId);
        if (!stop || stop.lat === null || stop.lng === null) {
          setFormError("Pick a stop to search near, or switch back to Anywhere.");
          return;
        }
        near = { lat: stop.lat, lng: stop.lng, radius: 5000, label: stop.name };
        summary = `“${trimmed}” near ${stop.name}`;
      } else {
        summary = `Matches for “${trimmed}”`;
      }
    } catch (caught) {
      setFormError(errorText(caught, "Couldn't get your location."));
      return;
    } finally {
      setGeoBusy(false);
    }

    setSearchSummary(summary);
    search.mutate({ query: trimmed, near, includeLogged: false });
  }

  function handleSearchSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void runSearch(keyword);
  }

  function chooseQuickSearch(term: string) {
    setKeyword(term);
    void runSearch(term);
  }

  const searchPending = search.isPending || geoBusy;

  return (
    <div>
      <PageHeader
        eyebrow="Suggested waypoints"
        title={
          <>
            Where to <span className="text-stamp italic">next.</span>
          </>
        }
        sub={`Places come from free OpenStreetMap data and get checked against ${personal ? "this personal space" : "this shared space"} first. Nothing is saved until you add it to Up next.`}
      />

      <div role="tablist" aria-label="Ways to find places" className="mb-6 flex flex-wrap gap-2">
        <button
          type="button"
          role="tab"
          id="tab-similar"
          aria-selected={tab === "similar"}
          aria-controls="panel-similar"
          onClick={() => setTab("similar")}
          className={`btn btn-sm ${tab === "similar" ? "btn-ink" : "btn-paper"}`}
        >
          <RouteIcon className="h-4 w-4" />
          From your favourites
        </button>
        <button
          type="button"
          role="tab"
          id="tab-search"
          aria-selected={tab === "search"}
          aria-controls="panel-search"
          onClick={() => setTab("search")}
          className={`btn btn-sm ${tab === "search" ? "btn-ink" : "btn-paper"}`}
        >
          <SearchIcon className="h-4 w-4" />
          Search by keyword
        </button>
      </div>

      {tab === "similar" ? (
        <section id="panel-similar" role="tabpanel" aria-labelledby="tab-similar">
          <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
            <div className="max-w-xl">
              <h2 className="font-display text-[1.75rem] leading-none font-medium">From your favourites</h2>
              <p className="mt-2 text-[15px] leading-relaxed text-ink-soft">
                {personal
                  ? "We look at stops you rated 4 or more (or said you'd go back to), take the category and tags you gave them, then search OpenStreetMap within about 5 km for similar places you haven't logged."
                  : "We look at stops you both rated 4 or more (or both said you'd go back to), take the category and tags you gave them, then search OpenStreetMap within about 5 km for similar places you haven't logged. Hike history never feeds shared suggestions."}
              </p>
            </div>
            {similar.data && similar.data.seeds.length > 0 ? (
              <button
                type="button"
                className="btn btn-ghost btn-sm shrink-0"
                onClick={() => void similar.refetch()}
                disabled={similar.isFetching}
              >
                {similar.isFetching ? "Looking again…" : "Look again"}
              </button>
            ) : null}
          </div>

          {similar.isPending ? <LoadingList label="Searching OpenStreetMap for places like your favourites…" count={2} /> : null}

          {similar.isError ? (
            <ErrorState
              title="Couldn't fetch suggestions."
              message={errorText(similar.error, "Check your connection and try again.")}
              action={
                <button type="button" className="btn btn-paper btn-sm" onClick={() => void similar.refetch()}>
                  Try again
                </button>
              }
            />
          ) : null}

          {similar.data && similar.data.seeds.length === 0 ? (
            <EmptyState
              doodle="compass"
              kicker={personal ? "Not enough favourites yet" : "Not enough shared favourites yet"}
              title={personal ? "Rate a stop 4 or 5 first." : "We need a place you both liked first."}
              body={
                personal
                  ? "Once you've rated a stop 4 or 5 — or said you'd go back — we'll read its category and tags and look for similar places nearby. Stops you said no to won't be used."
                  : "Once you've both rated a stop 4 or 5 — or both said you'd go back — we'll read its tags and category and look for similar places nearby. A stop you both said no to won't be used, and hikes only feed Me."
              }
            >
              <Link href="/app" className="btn btn-ink">
                Back to the log
              </Link>
              <button type="button" className="btn btn-paper" onClick={() => setTab("search")}>
                Search by keyword
              </button>
            </EmptyState>
          ) : null}

          {similar.data && similar.data.seeds.length > 0 ? (
            <>
              <p className="mb-4 flex flex-wrap items-center gap-x-2 gap-y-1 border-y border-dashed border-ink/25 py-3 font-mono text-[10px] tracking-[0.1em] text-ink-soft uppercase">
                <span className="text-ink">Based on</span>
                {similar.data.seeds.map((seed, index) => (
                  <span key={seed.id} className="inline-flex items-center gap-2">
                    {index > 0 ? <span className="text-rule">/</span> : null}
                    {seed.name}
                  </span>
                ))}
              </p>

              {similar.data.suggestions.length === 0 ? (
                <EmptyState
                  doodle="compass"
                  title="Nothing new nearby — yet."
                  body="We looked around your favourites, but everywhere similar is already in this space. Try a keyword search for a different mood."
                >
                  <button type="button" className="btn btn-ink" onClick={() => setTab("search")}>
                    Search by keyword
                  </button>
                </EmptyState>
              ) : (
                <div className="grid gap-4 md:grid-cols-2">
                  {similar.data.suggestions.map((place) => (
                    <SuggestionCard
                      key={place.sourceId}
                      place={place}
                      reason={place.reason}
                      inUpNext={inUpNext(place)}
                      adding={addingId === place.sourceId}
                      error={addErrors[place.sourceId]}
                      onAdd={() => void addSuggestion(place)}
                    />
                  ))}
                </div>
              )}
            </>
          ) : null}
        </section>
      ) : (
        <section id="panel-search" role="tabpanel" aria-labelledby="tab-search">
          <div className="max-w-2xl">
            <h2 className="font-display text-[1.75rem] leading-none font-medium">Search by keyword or near a spot</h2>
            <p className="mt-2 text-[15px] leading-relaxed text-ink-soft">
              For a specific craving. We&apos;ll skip anywhere already in this space or its Up next.
            </p>
          </div>

          <form onSubmit={handleSearchSubmit} className="mt-5 border-[1.5px] border-ink bg-cream p-5 shadow-card-sm sm:p-6" role="search">
            <div>
              <label htmlFor={`${fieldId}-keyword`} className="label">
                What are you in the mood for?
              </label>
              <div className="relative">
                <SearchIcon className="pointer-events-none absolute top-1/2 left-3.5 h-4.5 w-4.5 -translate-y-1/2 text-ink-soft" />
                <input
                  id={`${fieldId}-keyword`}
                  type="search"
                  value={keyword}
                  onChange={(event) => setKeyword(event.target.value)}
                  placeholder="coffee, park, museum, bakery…"
                  className="field pl-10"
                  autoComplete="off"
                  enterKeyHint="search"
                  disabled={searchPending}
                />
              </div>
              <div className="mt-2.5 flex flex-wrap items-center gap-2">
                <span className="text-[13px] text-ink-soft">Try:</span>
                {QUICK_SEARCHES.map((term) => (
                  <button
                    key={term}
                    type="button"
                    className="chip cursor-pointer transition-colors hover:bg-sun"
                    onClick={() => chooseQuickSearch(term)}
                    disabled={searchPending}
                  >
                    {term}
                  </button>
                ))}
              </div>
            </div>

            <fieldset className="mt-5">
              <legend className="label">Where?</legend>
              <div className="flex flex-wrap gap-2" role="group" aria-label="Where to search">
                {(
                  [
                    { value: "anywhere", label: "Anywhere" },
                    { value: "me", label: "Near me" },
                    { value: "stop", label: "Near a stop" },
                  ] as { value: NearMode; label: string }[]
                ).map((option) => {
                  const active = nearMode === option.value;
                  return (
                    <button
                      key={option.value}
                      type="button"
                      aria-pressed={active}
                      onClick={() => {
                        setNearMode(option.value);
                        setFormError(null);
                      }}
                      className={`btn btn-sm ${active ? "btn-ink" : "btn-paper"}`}
                      disabled={searchPending}
                    >
                      {option.label}
                    </button>
                  );
                })}
              </div>

              {nearMode === "stop" ? (
                <div className="mt-3 max-w-sm">
                  <label htmlFor={`${fieldId}-stop`} className="label">
                    Which stop?
                  </label>
                  <select
                    id={`${fieldId}-stop`}
                    value={stopId}
                    onChange={(event) => setStopId(event.target.value)}
                    className="field"
                    disabled={searchPending || mappedPlaces.length === 0}
                  >
                    <option value="">{mappedPlaces.length === 0 ? "No places with a location yet" : "Pick a stop…"}</option>
                    {mappedPlaces.map((place) => (
                      <option key={place.id} value={place.id}>
                        {place.name}
                        {place.address ? ` — ${place.address}` : ""}
                      </option>
                    ))}
                  </select>
                  <p className="mt-2 text-[13px] leading-snug text-ink-soft">
                    We&apos;ll look for that keyword within about 5 km of the stop.
                  </p>
                </div>
              ) : null}

              {nearMode === "me" ? (
                <p className="mt-3 text-[13px] leading-snug text-ink-soft">
                  Your browser will ask to share your location for this search only. We don&apos;t store it.
                </p>
              ) : null}
            </fieldset>

            {formError ? (
              <div className="mt-4">
                <InlineAlert>{formError}</InlineAlert>
              </div>
            ) : null}

            <div className="mt-5 flex flex-wrap items-center gap-3">
              <button type="submit" className="btn btn-ink" disabled={searchPending}>
                <CompassIcon className="h-4 w-4" />
                {searchPending ? "Searching…" : "Find places"}
              </button>
              <p className="text-[13px] leading-snug text-ink-soft">
                We&apos;ll look within about 5 km when searching near you or a stop.
              </p>
            </div>
          </form>

          <div className="mt-6">
            {searchPending ? <LoadingList label="Asking OpenStreetMap for places nearby…" count={2} /> : null}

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

            {search.isSuccess ? (
              <>
                <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2 border-y border-dashed border-ink/25 py-3">
                  <h3 className="font-mono text-[10.5px] font-medium tracking-[0.12em] text-ink uppercase">
                    {searchSummary ?? "Search results"}
                  </h3>
                  <span className="font-mono text-[10.5px] text-ink-soft">
                    {search.data.length} {search.data.length === 1 ? "place" : "places"} not in your log
                  </span>
                </div>

                {search.data.length === 0 ? (
                  <EmptyState
                    doodle="compass"
                    title="No new places around that."
                    body="Either OpenStreetMap came up empty or everything it found is already in this space. Try a different word, pick another area, or check your favourites instead."
                  />
                ) : (
                  <div className="grid gap-4 md:grid-cols-2">
                    {search.data.map((place) => (
                      <SuggestionCard
                        key={place.sourceId}
                        place={place}
                        inUpNext={inUpNext(place)}
                        adding={addingId === place.sourceId}
                        error={addErrors[place.sourceId]}
                        onAdd={() => void addSuggestion(place)}
                      />
                    ))}
                  </div>
                )}
              </>
            ) : null}

            {search.isIdle && !searchPending ? (
              <div className="dotted-panel flex flex-col items-start gap-4 px-5 py-6 sm:flex-row sm:items-center">
                <span className="flex h-11 w-11 shrink-0 -rotate-3 items-center justify-center border-[1.5px] border-ink bg-sun shadow-card-sm">
                  <CompassIcon className="h-5 w-5" />
                </span>
                <p className="text-[15px] leading-relaxed text-ink-soft">
                  Not sure where to start? <span className="font-semibold text-ink">“coffee”</span>,{" "}
                  <span className="font-semibold text-ink">“park”</span> or{" "}
                  <span className="font-semibold text-ink">“museum”</span> all work. Pick a stop to search around it,
                  or let us use where you are — results stay within about 5 km.
                </p>
              </div>
            ) : null}
          </div>
        </section>
      )}

      <OsmCredit className="mt-8 border-t border-dashed border-ink/25 pt-4" />
    </div>
  );
}
