import { describe, expect, it } from "vitest";
import { TILE_SIZE, clampLatLng, latToY, lngToX, xToLng, yToLat, worldSize } from "@/lib/map";

describe("map projection helpers", () => {
  it("puts null island at the centre of the world at every zoom", () => {
    for (const zoom of [2, 8, 14]) {
      expect(lngToX(0, zoom)).toBeCloseTo(worldSize(zoom) / 2);
      expect(latToY(0, zoom)).toBeCloseTo(worldSize(zoom) / 2);
      expect(worldSize(zoom)).toBe(TILE_SIZE * 2 ** zoom);
    }
  });

  it("round-trips coordinates through world pixels", () => {
    const samples = [
      { lat: 51.4545, lng: -2.5879 },
      { lat: -33.8688, lng: 151.2093 },
      { lat: 64.1466, lng: -21.9426 },
    ];
    for (const zoom of [3, 9, 15]) {
      for (const sample of samples) {
        const lng = xToLng(lngToX(sample.lng, zoom), zoom);
        const lat = yToLat(latToY(sample.lat, zoom), zoom);
        expect(lat).toBeCloseTo(sample.lat, 5);
        expect(lng).toBeCloseTo(sample.lng, 5);
      }
    }
  });

  it("clamps latitude to the Web Mercator limit and longitude to the world", () => {
    expect(clampLatLng(90, 200)).toEqual({ lat: 85.05112878, lng: 180 });
    expect(clampLatLng(-90, -200)).toEqual({ lat: -85.05112878, lng: -180 });
  });
});
