"use client";

import { useRouter } from "next/navigation";
import { useMutation } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { useApp } from "@/components/app-context";
import { BookmarkIcon, PinIcon } from "@/components/icons";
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
} from "@/components/ui";
import { postJson } from "@/lib/client-api";
import { addPlan } from "@/lib/mutations";
import { useInvalidateSpace, useSpaceData } from "@/lib/queries";
import { errorText } from "@/lib/space";
import type { LatLng, PlaceCandidate } from "@/lib/types";

export function UpNextNew() {
  const { spaceId, spaceKind, spaceName } = useApp();
  const router = useRouter();
  const invalidate = useInvalidateSpace(spaceId);
  const query = useSpaceData(spaceId);
  const [picked, setPicked] = useState<PlaceCandidate | null>(null);
  const [note, setNote] = useState("");
  const [pinning, setPinning] = useState(false);

  const search = useMutation({
    mutationFn: (keyword: string) =>
      postJson<{ results: PlaceCandidate[] }>("/api/places/search", {
        spaceId,
        query: keyword,
        includeLogged: false,
      }).then((payload) => payload.results),
  });

  const pinCenter: LatLng | null = (() => {
    const mapped = (query.data?.places ?? []).find((place) => place.lat !== null && place.lng !== null);
    return mapped && mapped.lat !== null && mapped.lng !== null ? { lat: mapped.lat, lng: mapped.lng } : null;
  })();

  const save = useMutation({
    mutationFn: (input: { candidate: PlaceCandidate; note: string }) =>
      addPlan({ spaceId, candidate: input.candidate, note: input.note }),
    onSuccess: async () => {
      await invalidate();
      router.push("/app/up-next");
    },
  });

  function choose(place: PlaceCandidate) {
    setPicked(place);
    setNote("");
    setPinning(false);
    save.reset();
  }

  function clearSelection() {
    setPicked(null);
    setNote("");
    setPinning(false);
    search.reset();
    save.reset();
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!picked || save.isPending) return;
    save.mutate({ candidate: picked, note });
  }

  return (
    <div>
      <BackLink href="/app/up-next">Up next</BackLink>

      <div className="mt-4">
        <PageHeader
          eyebrow={`New idea · ${spaceKind === "personal" ? "Me" : spaceName || "Us"}`}
          title={
            <>
              Add to <span className="text-stamp italic">Up next.</span>
            </>
          }
          sub={`Somewhere you've heard good things about but haven't tried, saved in ${spaceKind === "personal" ? "your personal space" : `the shared space “${spaceName}”`}. Places already in this space stay out of the results.`}
        />
      </div>

      {!picked ? (
        <section aria-labelledby="find-somewhere-heading">
          <h2 id="find-somewhere-heading" className="font-display text-[1.6rem] leading-none font-medium">
            Somewhere new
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
              <div className="mt-4">
                <KeywordSearch
                  placeholder="e.g. a bakery someone mentioned, or ramen near the station"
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
                    doodle="bookmark"
                    title="Nothing new around that search."
                    body="Either OpenStreetMap came up empty or everywhere it found is already in your log. Try a broader word, a different neighbourhood, or drop a pin."
                  />
                ) : null}

                {search.isSuccess && search.data.length > 0 ? (
                  <ul className="space-y-3" aria-label="Search results">
                    {search.data.map((place) => (
                      <li key={place.sourceId}>
                        <button
                          type="button"
                          onClick={() => choose(place)}
                          className="group flex w-full cursor-pointer items-center justify-between gap-4 border-[1.5px] border-ink bg-cream p-4 text-left shadow-card-sm transition-[transform,box-shadow,background-color] duration-150 hover:-translate-x-0.5 hover:-translate-y-0.5 hover:bg-[#fffdf8] hover:shadow-card"
                        >
                          <span className="min-w-0">
                            <span className="block font-display text-[1.35rem] leading-tight font-medium">{place.name}</span>
                            <span className="mt-1 block text-sm leading-snug text-ink-soft">
                              {[place.category, place.address].filter(Boolean).join(" · ") || "No address listed"}
                            </span>
                          </span>
                          <span className="flex shrink-0 items-center gap-1.5 font-mono text-[10px] font-medium tracking-[0.14em] text-ink uppercase">
                            Pick
                            <PinIcon className="h-4 w-4 text-stamp" />
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                ) : null}

                {search.isIdle ? (
                  <div className="dotted-panel px-5 py-6 text-[15px] leading-relaxed text-ink-soft">
                    Nothing saved yet. Search OpenStreetMap above, pick the right one, and jot down why it caught your
                    eye.
                  </div>
                ) : null}
              </div>
              <OsmCredit className="mt-4" />
            </>
          )}
        </section>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-6" noValidate>
          <div className="relative border-[1.5px] border-ink bg-cream p-5 shadow-card-sm">
            <span aria-hidden="true" className="tape -top-3 left-6 -rotate-2" />
            <div className="flex items-start justify-between gap-4">
              <div className="min-w-0">
                <p className="eyebrow flex items-center gap-1.5">
                  <BookmarkIcon className="h-3.5 w-3.5" /> Up next
                </p>
                <p className="mt-1.5 font-display text-[1.8rem] leading-[1.02] font-medium">{picked.name}</p>
                <p className="mt-1.5 text-sm leading-snug text-ink-soft">
                  {[picked.category, picked.address].filter(Boolean).join(" · ") || "No address listed"}
                </p>
              </div>
              <button type="button" className="btn btn-ghost btn-sm shrink-0" onClick={clearSelection}>
                Change
              </button>
            </div>
          </div>

          <div className="max-w-lg">
            <label htmlFor="plan-note" className="label">
              Why it caught your eye <span className="normal-case tracking-normal">(optional)</span>
            </label>
            <textarea
              id="plan-note"
              value={note}
              onChange={(event) => setNote(event.target.value)}
              rows={3}
              maxLength={500}
              placeholder="Someone swears by the cardamom buns. Go before eleven."
              className="field resize-y leading-relaxed"
            />
          </div>

          {save.isError ? <InlineAlert>{errorText(save.error, "Couldn't save that to Up next. Try again.")}</InlineAlert> : null}

          <div className="flex flex-col gap-3 border-t border-dashed border-ink/25 pt-6 sm:flex-row sm:items-center">
            <button type="submit" className="btn btn-ink" disabled={save.isPending}>
              <BookmarkIcon className="h-4 w-4" />
              {save.isPending ? "Saving to Up next…" : "Save to Up next"}
            </button>
            <p className="text-[13px] leading-snug text-ink-soft">
              It starts as an idea. Move it to planned when you&apos;ve picked a day.
            </p>
          </div>
        </form>
      )}
    </div>
  );
}
