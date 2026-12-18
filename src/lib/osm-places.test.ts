import { afterEach, describe, expect, it, vi } from "vitest";
import { PlaceSearchError, distanceMeters, searchPlaces } from "@/lib/osm-places";

function feature(properties: Record<string, unknown>, lng: number, lat: number) {
  return { geometry: { coordinates: [lng, lat] }, properties };
}

const revival = feature(
  {
    name: "Cafe Revival",
    osm_type: "N",
    osm_id: 123,
    osm_key: "amenity",
    osm_value: "cafe",
    housenumber: "12",
    street: "Mill Lane",
    city: "Bristol",
    postcode: "BS1 4QA",
    country: "United Kingdom",
    countrycode: "gb",
  },
  -2.595,
  51.454,
);

function mockFetch(body: unknown, status = 200) {
  const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify(body), { status }));
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

describe("searchPlaces (OpenStreetMap via Photon)", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  function requestUrl(fetchMock: ReturnType<typeof vi.fn>): URL {
    const [url] = fetchMock.mock.calls[0] as [string];
    return new URL(url);
  }

  function requestInit(fetchMock: ReturnType<typeof vi.fn>): RequestInit {
    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    return init;
  }

  it("parses Photon features, biases by location and trims to the radius without any API key", async () => {
    const fetchMock = mockFetch({
      features: [
        revival,
        {
          ...revival,
          properties: { ...revival.properties, osm_type: "W", osm_id: 999 },
        },
        feature({ name: "Cafe Far", osm_type: "N", osm_id: 5, osm_key: "amenity", osm_value: "cafe" }, 14.43, 50.08),
        feature({ name: "", osm_type: "N", osm_id: 6, osm_key: "amenity", osm_value: "cafe" }, -2.595, 51.455),
        feature(
          { name: "Kettle & Co", osm_type: "W", osm_id: 44, osm_key: "amenity", osm_value: "cafe", city: "Bristol" },
          -2.596,
          51.455,
        ),
      ],
    });

    const results = await searchPlaces({
      query: "  coffee  ",
      near: { lat: 51.4545, lng: -2.5879, radius: 5000 },
      maxResults: 5,
    });

    expect(results).toEqual([
      {
        sourceId: "osm:n/123",
        name: "Cafe Revival",
        address: "12 Mill Lane, Bristol, BS1 4QA, United Kingdom",
        category: "Cafe",
        countryCode: "GB",
        lat: 51.454,
        lng: -2.595,
        mapsUrl: "https://www.openstreetmap.org/?mlat=51.45400&mlon=-2.59500#map=17/51.45400/-2.59500",
      },
      {
        sourceId: "osm:w/44",
        name: "Kettle & Co",
        address: "Bristol",
        category: "Cafe",
        countryCode: null,
        lat: 51.455,
        lng: -2.596,
        mapsUrl: "https://www.openstreetmap.org/?mlat=51.45500&mlon=-2.59600#map=17/51.45500/-2.59600",
      },
    ]);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const url = requestUrl(fetchMock);
    expect(`${url.origin}${url.pathname}`).toBe("https://photon.komoot.io/api/");
    expect(url.searchParams.get("q")).toBe("coffee");
    expect(url.searchParams.get("limit")).toBe("20");
    expect(url.searchParams.get("lang")).toBe("en");
    expect(url.searchParams.get("lat")).toBe("51.4545");
    expect(url.searchParams.get("lon")).toBe("-2.5879");
    expect(url.searchParams.get("zoom")).toBe("15");
    expect(url.searchParams.has("key")).toBe(false);

    const init = requestInit(fetchMock);
    const headers = init.headers as Record<string, string>;
    expect(headers["User-Agent"]).toContain("Waypoint");
    expect(init.cache).toBe("no-store");
  });

  it("asks only for the requested number when searching anywhere, and keeps OSM values readable", async () => {
    const fetchMock = mockFetch({
      features: [
        feature(
          {
            name: "Bristol South Swimming Pool",
            osm_type: "W",
            osm_id: 173587178,
            osm_key: "leisure",
            osm_value: "swimming_pool",
            street: "Dean Lane",
          },
          -2.601,
          51.442,
        ),
      ],
    });

    const results = await searchPlaces({ query: "swimming pool", maxResults: 6 });
    expect(results).toHaveLength(1);
    expect(results[0]).toMatchObject({
      sourceId: "osm:w/173587178",
      category: "Swimming Pool",
      address: "Dean Lane",
    });

    const url = requestUrl(fetchMock);
    expect(url.searchParams.get("limit")).toBe("6");
    expect(url.searchParams.has("lat")).toBe(false);
    expect(url.searchParams.has("zoom")).toBe(false);
  });

  it("passes category filters as osm_tag for suggestion searches and ignores malformed ones", async () => {
    const fetchMock = mockFetch({ features: [] });
    await searchPlaces({
      query: "swimming pool",
      near: { lat: 51.4545, lng: -2.5879, radius: 5000 },
      osmTags: ["leisure:swimming_pool", "leisure:sports_centre", "not a tag", "amenity:cafe"],
    });
    const url = requestUrl(fetchMock);
    expect(url.searchParams.getAll("osm_tag")).toEqual([
      "leisure:swimming_pool",
      "leisure:sports_centre",
      "amenity:cafe",
    ]);
  });

  it("returns nothing when every bias result is outside the radius, and falls back to coordinates for unnamed ids", async () => {
    mockFetch({
      features: [
        feature({ name: "Far Away Cafe", osm_type: "N", osm_id: 1, osm_key: "amenity", osm_value: "cafe" }, 2.35, 48.85),
      ],
    });
    const none = await searchPlaces({ query: "cafe", near: { lat: 51.4545, lng: -2.5879 } });
    expect(none).toEqual([]);

    vi.unstubAllGlobals();
    mockFetch({
      features: [feature({ name: "Mystery Spot", osm_key: "tourism", osm_value: "yes" }, -2.59, 51.45)],
    });
    const [fallback] = await searchPlaces({ query: "mystery" });
    expect(fallback).toMatchObject({
      sourceId: expect.stringMatching(/^osm:51\.45000,-2\.59000$/),
      category: "Tourism",
    });
  });

  it("ranks real places ahead of similarly named streets and buildings", async () => {
    mockFetch({
      features: [
        feature({ name: "Museum Street", osm_type: "W", osm_id: 1, osm_key: "highway", osm_value: "residential" }, -2.6, 51.45),
        feature({ name: "Bristol City Museum & Art Gallery", osm_type: "W", osm_id: 2, osm_key: "tourism", osm_value: "museum" }, -2.61, 51.46),
        feature({ name: "Museum", osm_type: "N", osm_id: 3, osm_key: "place", osm_value: "locality" }, -2.6, 51.45),
        feature({ name: "Museum Garden", osm_type: "W", osm_id: 4, osm_key: "leisure", osm_value: "garden" }, -2.61, 51.46),
      ],
    });
    const results = await searchPlaces({ query: "museum", near: { lat: 51.4545, lng: -2.5879 } });
    expect(results.map((place) => place.name)).toEqual([
      "Bristol City Museum & Art Gallery",
      "Museum Garden",
      "Museum",
      "Museum Street",
    ]);
  });

  it("rejects an empty query before calling Photon", async () => {
    const fetchMock = mockFetch({ features: [] });
    await expect(searchPlaces({ query: "   ", near: { lat: 51.4545, lng: -2.5879 } })).rejects.toBeInstanceOf(
      PlaceSearchError,
    );
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("turns rate limits, server errors, network failures and bad payloads into calm messages", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("slow down", { status: 429 })));
    await expect(searchPlaces({ query: "coffee" })).rejects.toThrow(/rate-limiting/);

    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("nope", { status: 500 })));
    await expect(searchPlaces({ query: "coffee" })).rejects.toThrow(/didn't answer properly/);

    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("fetch failed")));
    await expect(searchPlaces({ query: "coffee" })).rejects.toThrow(/didn't answer/);

    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("not json", { status: 200 })));
    await expect(searchPlaces({ query: "coffee" })).rejects.toThrow(/unreadable/);
  });

  it("measures distance in metres", () => {
    const metres = distanceMeters({ lat: 51.4545, lng: -2.5879 }, { lat: 51.4545, lng: -2.5879 });
    expect(metres).toBe(0);
    expect(distanceMeters({ lat: 51.4545, lng: -2.5879 }, { lat: 51.4645, lng: -2.5879 })).toBeGreaterThan(1000);
    expect(distanceMeters({ lat: 51.4545, lng: -2.5879 }, { lat: 51.4645, lng: -2.5879 })).toBeLessThan(1200);
  });
});
