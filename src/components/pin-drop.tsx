"use client";

import { useId, useState, type FormEvent } from "react";
import { PinIcon } from "@/components/icons";
import { PinMap } from "@/components/pin-map";
import { COUNTRIES } from "@/lib/countries";
import { canonicalCategory, PLACE_CATEGORIES } from "@/lib/space";
import type { LatLng, PlaceCandidate } from "@/lib/types";

function pinMapsUrl(lat: number, lng: number): string {
  const latText = lat.toFixed(5);
  const lngText = lng.toFixed(5);
  return `https://www.openstreetmap.org/?mlat=${latText}&mlon=${lngText}#map=17/${latText}/${lngText}`;
}

export function PinDrop({
  initialCenter,
  onConfirm,
  onCancel,
}: {
  initialCenter?: LatLng | null;
  onConfirm: (candidate: PlaceCandidate) => void;
  onCancel?: () => void;
}) {
  const id = useId();
  const [position, setPosition] = useState<LatLng | null>(null);
  const [name, setName] = useState("");
  const [category, setCategory] = useState("hike");
  const [countryCode, setCountryCode] = useState("");
  const [area, setArea] = useState("");
  const [error, setError] = useState<string | null>(null);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!position) {
      setError("Drop a pin on the map first.");
      return;
    }
    const cleanedName = name.trim().slice(0, 200);
    if (!cleanedName) {
      setError("Give the place a name.");
      return;
    }
    if (!/^[A-Z]{2}$/.test(countryCode)) {
      setError("Pick the country for this pin.");
      return;
    }
    setError(null);
    const lat = Number(position.lat.toFixed(6));
    const lng = Number(position.lng.toFixed(6));
    onConfirm({
      sourceId: `pin:${lat.toFixed(5)},${lng.toFixed(5)}`,
      name: cleanedName,
      address: area.trim().slice(0, 300),
      category: canonicalCategory(category) || "other",
      countryCode,
      lat,
      lng,
      mapsUrl: pinMapsUrl(lat, lng),
    });
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-5 border-[1.5px] border-ink bg-cream p-5 shadow-card-sm sm:p-6">
      <div>
        <p className="eyebrow flex items-center gap-1.5">
          <PinIcon className="h-3.5 w-3.5" /> Pin-drop a place
        </p>
        <h3 className="mt-1.5 font-display text-[1.7rem] leading-none font-medium">Not on the map search?</h3>
        <p className="mt-2 text-sm leading-snug text-ink-soft">
          Drag to pan, zoom if you need to, then tap the map to drop a pin. Name it and save it to your space.
        </p>
      </div>

      <PinMap value={position} onChange={setPosition} initialCenter={initialCenter} />

      <p className="font-mono text-[10.5px] tracking-[0.08em] text-ink-soft uppercase" role="status">
        {position
          ? `Pin at ${position.lat.toFixed(5)}, ${position.lng.toFixed(5)}`
          : "No pin yet — tap the map to place one."}
      </p>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor={`${id}-name`} className="label">
            Place name
          </label>
          <input
            id={`${id}-name`}
            value={name}
            onChange={(event) => setName(event.target.value)}
            maxLength={200}
            placeholder="e.g. Cabangan Hexa"
            className="field"
            autoComplete="off"
          />
        </div>
        <div>
          <label htmlFor={`${id}-category`} className="label">
            Category
          </label>
          <select
            id={`${id}-category`}
            value={category}
            onChange={(event) => setCategory(event.target.value)}
            className="field"
          >
            {PLACE_CATEGORIES.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor={`${id}-country`} className="label">
            Country
          </label>
          <select
            id={`${id}-country`}
            value={countryCode}
            onChange={(event) => setCountryCode(event.target.value)}
            className="field"
          >
            <option value="">Pick a country…</option>
            {COUNTRIES.map((country) => (
              <option key={country.code} value={country.code}>
                {country.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor={`${id}-area`} className="label">
            Nearest town or area <span className="normal-case tracking-normal">(optional)</span>
          </label>
          <input
            id={`${id}-area`}
            value={area}
            onChange={(event) => setArea(event.target.value)}
            maxLength={300}
            placeholder="e.g. near Zambales"
            className="field"
            autoComplete="off"
          />
        </div>
      </div>

      {error ? (
        <p role="alert" className="border border-stamp/60 bg-[#f8e5db] px-3.5 py-2.5 text-sm text-stamp-deep">
          {error}
        </p>
      ) : null}

      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" className="btn btn-ink">
          Use this pin
        </button>
        {onCancel ? (
          <button type="button" className="btn btn-ghost" onClick={onCancel}>
            Cancel
          </button>
        ) : null}
      </div>
    </form>
  );
}
