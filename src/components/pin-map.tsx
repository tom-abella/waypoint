"use client";

import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { TILE_SIZE, clampLatLng, latToY, lngToX, xToLng, yToLat } from "@/lib/map";
import type { LatLng } from "@/lib/types";

export function PinMap({
  value,
  onChange,
  initialCenter,
}: {
  value: LatLng | null;
  onChange: (value: LatLng) => void;
  initialCenter?: LatLng | null;
}) {
  const mapRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    centerX: number;
    centerY: number;
    moved: boolean;
  } | null>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [center, setCenter] = useState<LatLng>(() => value ?? initialCenter ?? { lat: 20, lng: 0 });
  const [zoom, setZoom] = useState(() => (value || initialCenter ? 12 : 2));
  const [geoError, setGeoError] = useState<string | null>(null);

  useEffect(() => {
    const element = mapRef.current;
    if (!element) return;
    const measure = () => setSize({ width: element.clientWidth, height: element.clientHeight });
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const centerX = lngToX(center.lng, zoom);
  const centerY = latToY(center.lat, zoom);
  const maxTile = 2 ** zoom;
  const tiles: { key: string; url: string; left: number; top: number }[] = [];
  if (size.width > 0 && size.height > 0) {
    const minX = Math.floor((centerX - size.width / 2) / TILE_SIZE);
    const maxX = Math.floor((centerX + size.width / 2) / TILE_SIZE);
    const minY = Math.max(0, Math.floor((centerY - size.height / 2) / TILE_SIZE));
    const maxY = Math.min(maxTile - 1, Math.floor((centerY + size.height / 2) / TILE_SIZE));
    for (let ty = minY; ty <= maxY; ty += 1) {
      for (let tx = minX; tx <= maxX; tx += 1) {
        const wrapped = ((tx % maxTile) + maxTile) % maxTile;
        tiles.push({
          key: `${zoom}-${tx}-${ty}`,
          url: `https://tile.openstreetmap.org/${zoom}/${wrapped}/${ty}.png`,
          left: tx * TILE_SIZE - (centerX - size.width / 2),
          top: ty * TILE_SIZE - (centerY - size.height / 2),
        });
      }
    }
  }

  const pinX = value ? size.width / 2 + (lngToX(value.lng, zoom) - centerX) : 0;
  const pinY = value ? size.height / 2 + (latToY(value.lat, zoom) - centerY) : 0;
  const pinVisible =
    Boolean(value) && pinX >= -30 && pinX <= size.width + 30 && pinY >= -30 && pinY <= size.height + 30;

  function handlePointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    if (event.button !== 0) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    dragRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      centerX,
      centerY,
      moved: false,
    };
  }

  function handlePointerMove(event: ReactPointerEvent<HTMLDivElement>) {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const dx = event.clientX - drag.startX;
    const dy = event.clientY - drag.startY;
    if (!drag.moved && Math.hypot(dx, dy) > 4) drag.moved = true;
    if (!drag.moved) return;
    setCenter(clampLatLng(yToLat(drag.centerY - dy, zoom), xToLng(drag.centerX - dx, zoom)));
  }

  function handlePointerUp(event: ReactPointerEvent<HTMLDivElement>) {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    dragRef.current = null;
    try {
      event.currentTarget.releasePointerCapture(event.pointerId);
    } catch {
      // pointer capture may already be gone
    }
    if (drag.moved) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const worldX = drag.centerX + (event.clientX - rect.left - rect.width / 2);
    const worldY = drag.centerY + (event.clientY - rect.top - rect.height / 2);
    onChange(clampLatLng(yToLat(worldY, zoom), xToLng(worldX, zoom)));
  }

  function useMyLocation() {
    setGeoError(null);
    if (!("geolocation" in navigator)) {
      setGeoError("This browser can't share your location. Drag the map to find the spot.");
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setCenter(clampLatLng(position.coords.latitude, position.coords.longitude));
        setZoom((current) => Math.max(current, 13));
      },
      (error) => {
        setGeoError(
          error.code === error.PERMISSION_DENIED
            ? "Location permission was declined. Drag the map to find the spot."
            : "Couldn't pin down where you are. Drag the map to find the spot.",
        );
      },
      { enableHighAccuracy: false, timeout: 8000, maximumAge: 5 * 60_000 },
    );
  }

  return (
    <div className="relative overflow-hidden border-[1.5px] border-ink bg-paper-deep">
      <div
        ref={mapRef}
        role="application"
        aria-label="Map. Click to drop a pin, drag to pan."
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={() => {
          dragRef.current = null;
        }}
        className="relative h-72 w-full cursor-crosshair touch-none overflow-hidden select-none"
      >
        {tiles.map((tile) => (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            key={tile.key}
            src={tile.url}
            alt=""
            draggable={false}
            className="pointer-events-none absolute max-w-none select-none"
            style={{ left: tile.left, top: tile.top, width: TILE_SIZE, height: TILE_SIZE }}
          />
        ))}
        {pinVisible ? (
          <svg
            viewBox="0 0 24 24"
            aria-hidden="true"
            className="pointer-events-none absolute z-10 h-9 w-9 -translate-x-1/2 -translate-y-full text-stamp drop-shadow-[2px_2px_0_rgba(29,27,23,0.45)]"
            style={{ left: pinX, top: pinY }}
          >
            <path
              d="M12 22s7-6.2 7-12a7 7 0 1 0-14 0c0 5.8 7 12 7 12z"
              fill="currentColor"
              stroke="var(--color-ink)"
              strokeWidth="1.7"
              strokeLinejoin="round"
            />
            <circle cx="12" cy="10" r="2.5" fill="var(--color-cream)" />
          </svg>
        ) : null}
      </div>

      <div className="absolute top-2 right-2 z-20 flex flex-col gap-1">
        <button
          type="button"
          aria-label="Zoom in"
          onClick={() => setZoom((current) => Math.min(17, current + 1))}
          disabled={zoom >= 17}
          className="flex h-9 w-9 cursor-pointer items-center justify-center border-[1.5px] border-ink bg-cream font-mono text-base font-semibold text-ink shadow-card-sm disabled:cursor-not-allowed disabled:opacity-50"
        >
          +
        </button>
        <button
          type="button"
          aria-label="Zoom out"
          onClick={() => setZoom((current) => Math.max(2, current - 1))}
          disabled={zoom <= 2}
          className="flex h-9 w-9 cursor-pointer items-center justify-center border-[1.5px] border-ink bg-cream font-mono text-base font-semibold text-ink shadow-card-sm disabled:cursor-not-allowed disabled:opacity-50"
        >
          −
        </button>
      </div>

      <div className="absolute bottom-2 left-2 z-20 flex flex-wrap items-center gap-2">
        <button type="button" className="btn btn-paper btn-sm" onClick={useMyLocation}>
          Use my location
        </button>
      </div>

      {geoError ? (
        <p role="status" className="absolute bottom-12 left-2 z-20 max-w-[260px] border border-ink bg-cream px-2 py-1 text-xs text-ink">
          {geoError}
        </p>
      ) : null}

      <a
        href="https://www.openstreetmap.org/copyright"
        target="_blank"
        rel="noreferrer"
        className="absolute right-1 bottom-0.5 z-20 bg-cream/85 px-1 font-mono text-[9px] text-ink-soft no-underline"
      >
        © OpenStreetMap
      </a>
    </div>
  );
}
