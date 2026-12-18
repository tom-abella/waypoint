"use client";

import { useState, useSyncExternalStore } from "react";
import { useApp } from "@/components/app-context";
import { Skeleton } from "@/components/ui";
import { useSpaceStats } from "@/lib/queries";
import type { SpaceKind } from "@/lib/types";

type StatDef = { key: string; label: string; hint?: string };

const PERSONAL_STATS: StatDef[] = [
  { key: "countries", label: "Countries" },
  { key: "mountains", label: "Mountains", hint: "Summited hike places" },
  { key: "hikes", label: "Hikes", hint: "Visits to hike places" },
];

const SHARED_STATS: StatDef[] = [
  { key: "stops", label: "Stops together" },
  { key: "places", label: "Places" },
  { key: "countries", label: "Countries" },
  { key: "worth_returning", label: "Worth returning to" },
  { key: "up_next", label: "Up next" },
];

type StatsPrefs = { hidden: boolean; visible: string[] };

function statsFor(kind: SpaceKind): StatDef[] {
  return kind === "personal" ? PERSONAL_STATS : SHARED_STATS;
}

function defaultPrefs(kind: SpaceKind): StatsPrefs {
  return { hidden: false, visible: statsFor(kind).map((stat) => stat.key) };
}

const PREFS_EVENT = "wp-stats-prefs";
const memoryPrefs = new Map<string, string>();

function readPrefsRaw(storageKey: string): string | null {
  try {
    const stored = window.localStorage.getItem(storageKey);
    if (stored !== null) {
      memoryPrefs.set(storageKey, stored);
      return stored;
    }
  } catch {
    // storage blocked: fall back to the in-memory copy
  }
  return memoryPrefs.get(storageKey) ?? null;
}

function writePrefsRaw(storageKey: string, raw: string) {
  memoryPrefs.set(storageKey, raw);
  try {
    window.localStorage.setItem(storageKey, raw);
  } catch {
    // private browsing or blocked storage: keep the choice for this page load only
  }
  window.dispatchEvent(new Event(PREFS_EVENT));
}

function subscribePrefs(callback: () => void) {
  window.addEventListener("storage", callback);
  window.addEventListener(PREFS_EVENT, callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener(PREFS_EVENT, callback);
  };
}

function parsePrefs(raw: string | null, kind: SpaceKind): StatsPrefs {
  const fallback = defaultPrefs(kind);
  if (!raw) return fallback;
  try {
    const parsed = JSON.parse(raw) as Partial<StatsPrefs> | null;
    if (!parsed || typeof parsed !== "object") return fallback;
    const validKeys = new Set(statsFor(kind).map((stat) => stat.key));
    const visible = Array.isArray(parsed.visible)
      ? parsed.visible.filter((key): key is string => typeof key === "string" && validKeys.has(key))
      : fallback.visible;
    return { hidden: parsed.hidden === true, visible };
  } catch {
    return fallback;
  }
}

function Stat({ value, label, hint }: { value: number; label: string; hint?: string }) {
  return (
    <div className="min-w-0 border-l-[1.5px] border-ink/20 pl-3 first:border-l-0 first:pl-0">
      <p className="font-display text-[2rem] leading-none font-medium tracking-[-0.02em] text-ink">{value}</p>
      <p className="mt-1 font-mono text-[9.5px] font-medium tracking-[0.14em] text-ink-soft uppercase">{label}</p>
      {hint ? <p className="mt-0.5 text-[12px] leading-snug text-ink-soft">{hint}</p> : null}
    </div>
  );
}

export function StatsHeader() {
  const { spaceId, spaceKind, userId } = useApp();
  const [includeShared, setIncludeShared] = useState(false);
  const [customizing, setCustomizing] = useState(false);
  const storageKey = `wp_stats_v1:${userId}:${spaceId}`;
  const rawPrefs = useSyncExternalStore(
    subscribePrefs,
    () => readPrefsRaw(storageKey),
    () => null,
  );
  const prefs = parsePrefs(rawPrefs, spaceKind);

  function updatePrefs(next: StatsPrefs) {
    writePrefsRaw(storageKey, JSON.stringify(next));
  }

  const query = useSpaceStats(spaceId, spaceKind, spaceKind === "personal" && includeShared);
  const available = statsFor(spaceKind);
  const visibleStats = available.filter((stat) => prefs.visible.includes(stat.key));
  const values: Record<string, number> = query.data
    ? query.data.kind === "personal"
      ? {
          countries: query.data.countries,
          mountains: query.data.mountains,
          hikes: query.data.hikes,
        }
      : {
          stops: query.data.stops,
          places: query.data.places,
          countries: query.data.countries,
          worth_returning: query.data.worthReturning,
          up_next: query.data.upNext,
        }
    : {};

  function toggleStat(key: string) {
    const nextVisible = prefs.visible.includes(key)
      ? prefs.visible.filter((item) => item !== key)
      : [...prefs.visible, key];
    updatePrefs({ ...prefs, visible: nextVisible });
  }

  if (prefs.hidden) {
    return (
      <div className="mb-7 flex justify-end">
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          onClick={() => updatePrefs({ ...prefs, hidden: false })}
        >
          Show stats
        </button>
      </div>
    );
  }

  return (
    <section
      aria-label={spaceKind === "personal" ? "Your stats" : "Space stats"}
      className="mb-7 border-[1.5px] border-ink bg-cream p-4 shadow-card-sm sm:p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <p className="eyebrow">{spaceKind === "personal" ? "Me in numbers" : "Us in numbers"}</p>
          <button
            type="button"
            className="btn btn-ghost btn-sm min-h-0 px-1.5 py-1 text-[10px]"
            aria-expanded={customizing}
            onClick={() => setCustomizing((current) => !current)}
          >
            {customizing ? "Done" : "Choose stats"}
          </button>
        </div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          {spaceKind === "personal" ? (
            <label className="inline-flex cursor-pointer items-center gap-2 text-[13px] leading-snug text-ink-soft">
              <input
                type="checkbox"
                checked={includeShared}
                onChange={(event) => setIncludeShared(event.target.checked)}
                className="h-4 w-4 accent-stamp"
              />
              Include trips I logged in shared spaces
            </label>
          ) : null}
          {!customizing ? (
            <button
              type="button"
              className="btn btn-ghost btn-sm min-h-0 px-1.5 py-1 text-[10px]"
              onClick={() => updatePrefs({ ...prefs, hidden: true })}
            >
              Hide stats
            </button>
          ) : null}
        </div>
      </div>

      {customizing ? (
        <div className="mt-4 border-t border-dashed border-ink/25 pt-4">
          <p className="text-[13px] leading-snug text-ink-soft">
            Pick which counts show{spaceKind === "personal" ? " in Me" : " in Us"}. Saved on this device.
          </p>
          <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="Choose stats to show">
            {available.map((stat) => {
              const active = prefs.visible.includes(stat.key);
              return (
                <label
                  key={stat.key}
                  className={`inline-flex cursor-pointer items-center gap-2 border-[1.5px] border-ink px-2.5 py-1.5 font-mono text-[10px] tracking-[0.08em] uppercase transition-colors ${
                    active ? "bg-ink text-paper" : "bg-paper text-ink-soft hover:bg-sun hover:text-ink"
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={active}
                    onChange={() => toggleStat(stat.key)}
                    className="h-3.5 w-3.5 accent-stamp"
                  />
                  {stat.label}
                </label>
              );
            })}
          </div>
          <button
            type="button"
            className="btn btn-ghost btn-sm mt-3 min-h-0 px-1.5 py-1 text-[10px]"
            onClick={() => updatePrefs({ ...prefs, hidden: true })}
          >
            Hide stats entirely
          </button>
        </div>
      ) : null}

      {query.isPending ? (
        <div className="mt-4 flex flex-wrap gap-6" role="status" aria-label="Counting this space">
          {Array.from({ length: Math.max(visibleStats.length, 1) }).map((_, index) => (
            <div key={index} className="min-w-[76px] space-y-2">
              <Skeleton className="h-7 w-12" />
              <Skeleton className="h-3 w-20" />
            </div>
          ))}
        </div>
      ) : null}

      {query.isError ? (
        <p className="mt-3 text-sm text-ink-soft">
          Couldn&apos;t count this space right now.{" "}
          <button type="button" className="link cursor-pointer text-ink" onClick={() => void query.refetch()}>
            Try again
          </button>
        </p>
      ) : null}

      {query.data && visibleStats.length === 0 ? (
        <p className="mt-4 text-sm text-ink-soft">
          No stats selected.{" "}
          <button type="button" className="link cursor-pointer text-ink" onClick={() => setCustomizing(true)}>
            Choose stats
          </button>
        </p>
      ) : null}

      {query.data && visibleStats.length > 0 ? (
        <div
          className={`mt-4 grid gap-x-3 gap-y-4 ${
            spaceKind === "personal"
              ? visibleStats.length >= 3
                ? "grid-cols-3"
                : "grid-cols-2 sm:grid-cols-3"
              : "grid-cols-2 sm:grid-cols-5"
          }`}
        >
          {visibleStats.map((stat) => (
            <Stat key={stat.key} value={values[stat.key] ?? 0} label={stat.label} hint={stat.hint} />
          ))}
        </div>
      ) : null}
    </section>
  );
}
