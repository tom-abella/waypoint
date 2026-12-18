"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMutation } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { useApp } from "@/components/app-context";
import { PinIcon, PlusIcon } from "@/components/icons";
import { KeywordSearch } from "@/components/keyword-search";
import { PinDrop } from "@/components/pin-drop";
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
import {
  canonicalCategory,
  categoryLabel,
  cleanHikeDetails,
  errorText,
  isHikeCategory,
  isValidVisitDate,
  placeToCandidate,
  PLACE_CATEGORIES,
  todayISO,
} from "@/lib/space";
import type { HikeDetails, LatLng, PlaceCandidate } from "@/lib/types";

type HikeDraft = {
  difficulty: string;
  distance: string;
  elevation: string;
  duration: string;
  trailName: string;
  summited: boolean;
};

const EMPTY_HIKE: HikeDraft = {
  difficulty: "",
  distance: "",
  elevation: "",
  duration: "",
  trailName: "",
  summited: true,
};

const DIFFICULTIES = ["", "Easy", "Moderate", "Hard", "Expert"];

export function LogNew({ presetPlaceId }: { presetPlaceId?: string }) {
  const { spaceId, spaceKind, spaceName } = useApp();
  const personal = spaceKind === "personal";
  const router = useRouter();
  const query = useSpaceData(spaceId);
  const invalidate = useInvalidateSpace(spaceId);

  const [picked, setPicked] = useState<PlaceCandidate | null>(null);
  const [clearedPreset, setClearedPreset] = useState(false);
  const [categoryOverride, setCategoryOverride] = useState<string | null>(null);
  const [hike, setHike] = useState<HikeDraft>(EMPTY_HIKE);
  const [pinning, setPinning] = useState(false);
  const [visitedOn, setVisitedOn] = useState(todayISO());
  const [dateError, setDateError] = useState<string | null>(null);

  const search = useMutation({
    mutationFn: (keyword: string) =>
      postJson<{ results: PlaceCandidate[] }>("/api/places/search", {
        spaceId,
        query: keyword,
        includeLogged: true,
      }).then((payload) => payload.results),
  });

  const save = useMutation({
    mutationFn: (input: { candidate: PlaceCandidate; visitedOn: string; hikeDetails: HikeDetails | null }) =>
      logVisit({
        spaceId,
        candidate: input.candidate,
        visitedOn: input.visitedOn,
        hikeDetails: input.hikeDetails,
      }),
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

  const initialCategory = selected ? canonicalCategory(selected.category) : "";
  const selectedCategory = (categoryOverride ?? initialCategory).trim();
  const showHike = isHikeCategory(selectedCategory);
  const categoryOptions: { value: string; label: string }[] = [...PLACE_CATEGORIES];
  if (
    selectedCategory &&
    !categoryOptions.some(
      (option) => option.value === selectedCategory.toLowerCase() || option.label.toLowerCase() === selectedCategory.toLowerCase(),
    )
  ) {
    categoryOptions.push({ value: selectedCategory, label: categoryLabel(selectedCategory) });
  }

  const pinCenter: LatLng | null = (() => {
    const mapped = (query.data?.places ?? []).find((place) => place.lat !== null && place.lng !== null);
    return mapped && mapped.lat !== null && mapped.lng !== null ? { lat: mapped.lat, lng: mapped.lng } : null;
  })();

  function choose(place: PlaceCandidate) {
    setPicked(place);
    setCategoryOverride(null);
    setHike(EMPTY_HIKE);
    setPinning(false);
    setDateError(null);
    save.reset();
  }

  function clearSelection() {
    setPicked(null);
    setClearedPreset(true);
    setCategoryOverride(null);
    setHike(EMPTY_HIKE);
    setPinning(false);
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
    const finalCategory = canonicalCategory(selectedCategory) || selected.category;
    const hikeDetails = showHike
      ? cleanHikeDetails({
          difficulty: hike.difficulty,
          distance: hike.distance,
          elevation: hike.elevation,
          duration: hike.duration,
          trail_name: hike.trailName,
          summited: hike.summited,
        })
      : null;
    setDateError(null);
    save.mutate({
      candidate: {
        ...selected,
        category: finalCategory,
        countryCode: selected.countryCode?.trim().toUpperCase() || null,
      },
      visitedOn,
      hikeDetails,
    });
  }

  return (
    <div>
      <BackLink href="/app">{personal ? "My log" : "All stops"}</BackLink>

      <div className="mt-4">
        <PageHeader
          eyebrow={`New stop · ${personal ? "Me" : spaceName || "Us"}`}
          title={
            <>
              Add a stop to <span className="text-stamp italic">{personal ? "your log." : "the shared log."}</span>
            </>
          }
          sub={`This stop will be saved in ${personal ? "your personal space" : `the shared space “${spaceName}”`}. Switch spaces up top if you meant the other one.`}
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
              {pinning ? (
                <div className="mt-4">
                  <PinDrop
                    initialCenter={pinCenter}
                    onConfirm={(place) => choose(place)}
                    onCancel={() => setPinning(false)}
                  />
                </div>
              ) : (
                <>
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

                  <div className="mt-3 flex flex-wrap items-center gap-3">
                    <button type="button" className="btn btn-paper btn-sm" onClick={() => setPinning(true)}>
                      <PinIcon className="h-4 w-4" />
                      Can&apos;t find it? Drop a pin
                    </button>
                    <span className="text-[13px] leading-snug text-ink-soft">
                      Good for trails, mountains and small spots OpenStreetMap misses.
                    </span>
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
                        body="Try the street name, the neighbourhood, or a shorter search. If it's still hiding, drop a pin on the map and name it yourself."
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
                                    <span className="font-display text-[1.35rem] leading-tight font-medium">
                                      {place.name}
                                    </span>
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
                </>
              )}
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
                        {fromUpNext ? "From Up next" : selected.sourceId.startsWith("pin:") ? "Dropped pin" : "Selected place"}
                      </p>
                      <p className="mt-1.5 font-display text-[1.8rem] leading-[1.02] font-medium">{selected.name}</p>
                      <p className="mt-1.5 text-sm leading-snug text-ink-soft">
                        {[selectedCategory ? categoryLabel(selectedCategory) : "", selected.address]
                          .filter(Boolean)
                          .join(" · ") || "No address listed"}
                      </p>
                    </div>
                    <button type="button" className="btn btn-ghost btn-sm shrink-0" onClick={clearSelection}>
                      Change
                    </button>
                  </div>

                  <div className="mt-4 border-t border-dashed border-ink/25 pt-4">
                    <label htmlFor="place-category" className="label">
                      Category
                    </label>
                    <select
                      id="place-category"
                      value={categoryOptions.some((option) => option.value === selectedCategory) ? selectedCategory : initialCategory}
                      onChange={(event) => setCategoryOverride(event.target.value)}
                      className="field max-w-xs"
                    >
                      {!selectedCategory ? <option value="">Choose a category…</option> : null}
                      {categoryOptions.map((option) => (
                        <option key={option.value} value={option.value}>
                          {option.label}
                        </option>
                      ))}
                    </select>
                    {showHike ? (
                      <p className="mt-2 text-[13px] leading-snug text-ink-soft">
                        Hike places count toward your mountains and hikes in Me.
                      </p>
                    ) : null}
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

              {showHike ? (
                <section aria-labelledby="hike-details-heading">
                  <h2 id="hike-details-heading" className="font-display text-[1.6rem] leading-none font-medium">
                    3. Hike details <span className="font-sans text-base text-ink-soft normal-case">(optional)</span>
                  </h2>
                  <p className="mt-1.5 text-sm text-ink-soft">
                    Only for hike places. Normal stops ignore these fields.
                  </p>
                  <div className="mt-4 grid gap-4 border-[1.5px] border-ink bg-cream p-5 shadow-card-sm sm:grid-cols-2">
                    <div className="sm:col-span-2">
                      <label htmlFor="hike-trail" className="label">
                        Trail name
                      </label>
                      <input
                        id="hike-trail"
                        value={hike.trailName}
                        onChange={(event) => setHike((current) => ({ ...current, trailName: event.target.value }))}
                        maxLength={120}
                        placeholder="e.g. Main Peak Trail"
                        className="field"
                      />
                    </div>
                    <div>
                      <label htmlFor="hike-difficulty" className="label">
                        Difficulty
                      </label>
                      <select
                        id="hike-difficulty"
                        value={hike.difficulty}
                        onChange={(event) => setHike((current) => ({ ...current, difficulty: event.target.value }))}
                        className="field"
                      >
                        {DIFFICULTIES.map((level) => (
                          <option key={level} value={level}>
                            {level || "Not set"}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label htmlFor="hike-distance" className="label">
                        Distance
                      </label>
                      <input
                        id="hike-distance"
                        value={hike.distance}
                        onChange={(event) => setHike((current) => ({ ...current, distance: event.target.value }))}
                        maxLength={120}
                        placeholder="e.g. 8.5 km"
                        className="field"
                      />
                    </div>
                    <div>
                      <label htmlFor="hike-elevation" className="label">
                        Elevation gain
                      </label>
                      <input
                        id="hike-elevation"
                        value={hike.elevation}
                        onChange={(event) => setHike((current) => ({ ...current, elevation: event.target.value }))}
                        maxLength={120}
                        placeholder="e.g. 620 m"
                        className="field"
                      />
                    </div>
                    <div>
                      <label htmlFor="hike-duration" className="label">
                        Duration
                      </label>
                      <input
                        id="hike-duration"
                        value={hike.duration}
                        onChange={(event) => setHike((current) => ({ ...current, duration: event.target.value }))}
                        maxLength={120}
                        placeholder="e.g. 3h 20m"
                        className="field"
                      />
                    </div>
                    <label className="flex cursor-pointer items-center gap-2.5 text-[15px] text-ink sm:col-span-2">
                      <input
                        type="checkbox"
                        checked={hike.summited}
                        onChange={(event) => setHike((current) => ({ ...current, summited: event.target.checked }))}
                        className="h-4 w-4 accent-stamp"
                      />
                      Reached the summit
                    </label>
                    {!hike.summited ? (
                      <p className="text-[13px] leading-snug text-ink-soft sm:col-span-2">
                        Still counts as a hike, but not as a mountain you summited.
                      </p>
                    ) : null}
                  </div>
                </section>
              ) : null}

              {dateError ? <InlineAlert>{dateError}</InlineAlert> : null}
              {save.isError ? <InlineAlert>{errorText(save.error, "Couldn't add that stop. Try again.")}</InlineAlert> : null}

              <div className="flex flex-col gap-3 border-t border-dashed border-ink/25 pt-6 sm:flex-row sm:items-center">
                <button type="submit" className="btn btn-ink" disabled={save.isPending}>
                  <PlusIcon className="h-4 w-4" />
                  {save.isPending ? "Adding the stop…" : "Add to the log"}
                </button>
                <p className="text-[13px] leading-snug text-ink-soft">
                  {personal
                    ? "Next you'll add your own rating. Only you can see this stop."
                    : "Next you'll add your take. Your person's rating stays hidden until you've saved yours."}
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
