import { describe, expect, it } from "vitest";
import {
  canonicalCategory,
  categoryLabel,
  chooseSeeds,
  cleanHikeDetails,
  formatDay,
  formatMonth,
  groupVisitsByMonth,
  initials,
  isHikeCategory,
  isValidVisitDate,
  normalizeTag,
  parseHikeDetails,
  placeToCandidate,
  seedReason,
  seedSearch,
  verdictFor,
  wouldReturnLabel,
} from "@/lib/space";
import type { Member, Place, SpaceData, Tag, Visit, VisitRating, VisitTag } from "@/lib/types";

const member = (user_id: string): Member => ({
  space_id: "s1",
  user_id,
  display_name: user_id,
  hide_partner_until_rated: true,
  joined_at: "2026-01-01T00:00:00Z",
});

const place = (id: string, overrides: Partial<Place> = {}): Place => ({
  id,
  space_id: "s1",
  google_place_id: `g-${id}`,
  name: `Place ${id}`,
  address: "",
  category: "",
  country_code: null,
  lat: null,
  lng: null,
  google_maps_url: null,
  created_by: "a",
  created_at: "2026-01-01T00:00:00Z",
  ...overrides,
});

const visit = (id: string, place_id: string, visited_on: string): Visit => ({
  id,
  space_id: "s1",
  place_id,
  visited_on,
  added_by: "a",
  created_at: `${visited_on}T12:00:00Z`,
  hike_details: null,
});

const rating = (
  visit_id: string,
  user_id: string,
  value: number,
  would_return: VisitRating["would_return"],
): VisitRating => ({
  visit_id,
  user_id,
  space_id: "s1",
  rating: value,
  note: null,
  would_return,
  created_at: "2026-01-01T00:00:00Z",
  updated_at: "2026-01-01T00:00:00Z",
});

describe("verdictFor", () => {
  const two = ["a", "b"];

  it("is worth returning when both said yes", () => {
    expect(verdictFor([rating("v", "a", 4, "yes"), rating("v", "b", 5, "yes")], two)).toBe("worth");
  });

  it("is mixed whenever the answers differ and neither is both-yes or both-no", () => {
    expect(verdictFor([rating("v", "a", 5, "yes"), rating("v", "b", 2, "no")], two)).toBe("mixed");
    expect(verdictFor([rating("v", "a", 4, "yes"), rating("v", "b", 4, "maybe")], two)).toBe("mixed");
    expect(verdictFor([rating("v", "a", 3, "maybe"), rating("v", "b", 3, "maybe")], two)).toBe("mixed");
    expect(verdictFor([rating("v", "a", 1, "no"), rating("v", "b", 2, "maybe")], two)).toBe("mixed");
  });

  it("is no when both would not go back", () => {
    expect(verdictFor([rating("v", "a", 5, "no"), rating("v", "b", 1, "no")], two)).toBe("no");
  });

  it("stays pending until both members have rated", () => {
    expect(verdictFor([rating("v", "a", 5, "yes")], two)).toBe("pending");
    expect(verdictFor([], two)).toBe("pending");
    expect(verdictFor([rating("v", "a", 5, "yes"), rating("v", "b", 5, "yes")], ["a"])).toBe("pending");
  });

  it("ignores ratings from people outside the space", () => {
    const ratings = [rating("v", "a", 5, "yes"), rating("v", "stranger", 1, "no")];
    expect(verdictFor(ratings, two)).toBe("pending");
  });
});

describe("chooseSeeds", () => {
  const members = [member("a"), member("b")];

  function buildData(): Pick<SpaceData, "places" | "visits" | "ratings" | "tags" | "visitTags" | "members"> {
    const places = [
      place("p1", { name: "Kettle & Co", category: "Coffee shop" }),
      place("p2", { name: "The Slog", category: "Cafe" }),
      place("p3", { name: "Meh Bar" }),
      place("p4", { name: "The Lido", category: "Swimming pool" }),
      place("p5", { name: "Only Ada's" }),
      place("p6", { name: "Both Loved", category: "Place" }),
    ];
    const visits = [
      visit("v1", "p1", "2026-11-02"),
      visit("v2", "p2", "2026-11-10"),
      visit("v3", "p3", "2026-11-11"),
      visit("v4", "p4", "2026-11-05"),
      visit("v5", "p5", "2026-11-06"),
      visit("v6", "p1", "2026-11-20"),
      visit("v7", "p6", "2026-11-08"),
    ];
    const ratings = [
      // p1: two visits where both rated 4+ / both yes
      rating("v1", "a", 5, "yes"),
      rating("v1", "b", 4, "yes"),
      rating("v6", "a", 5, "yes"),
      rating("v6", "b", 5, "yes"),
      // p2: both rated high but both said no -> left out
      rating("v2", "a", 5, "no"),
      rating("v2", "b", 4, "no"),
      // p3: mixed, not a favourite
      rating("v3", "a", 3, "no"),
      rating("v3", "b", 4, "yes"),
      // p4: low scores but both said yes -> seed
      rating("v4", "a", 3, "yes"),
      rating("v4", "b", 2, "yes"),
      // p5: only Ada rated -> not yet
      rating("v5", "a", 5, "yes"),
      // p6: both rated 4+, includes a stranger's no (ignored)
      rating("v7", "a", 4, "maybe"),
      rating("v7", "b", 4, "maybe"),
      rating("v7", "stranger", 1, "no"),
    ];
    const tags: Tag[] = [
      { id: "t1", space_id: "s1", name: "quiet", created_by: "a", created_at: "2026-01-01T00:00:00Z" },
      { id: "t2", space_id: "s1", name: "cheap", created_by: "a", created_at: "2026-01-01T00:00:00Z" },
      { id: "t3", space_id: "s1", name: "sunny", created_by: "a", created_at: "2026-01-01T00:00:00Z" },
    ];
    const visitTags: VisitTag[] = [
      { visit_id: "v1", tag_id: "t1", space_id: "s1" },
      { visit_id: "v1", tag_id: "t2", space_id: "s1" },
      { visit_id: "v6", tag_id: "t1", space_id: "s1" },
      { visit_id: "v7", tag_id: "t3", space_id: "s1" },
    ];
    return { places, visits, ratings, tags, visitTags, members };
  }

  it("picks only shared favourites, ranked by number of qualifying visits", () => {
    const seeds = chooseSeeds(buildData());
    expect(seeds.map((seed) => seed.place.id)).toEqual(["p1", "p6", "p4"]);
    expect(seeds[0]).toMatchObject({ qualifyingVisits: 2, tags: ["quiet", "cheap"], latestVisit: "2026-11-20" });
    expect(seeds[1].tags).toEqual(["sunny"]);
  });

  it("excludes both-no stops even when the scores are high", () => {
    const ids = chooseSeeds(buildData(), 10).map((seed) => seed.place.id);
    expect(ids).not.toContain("p2");
    expect(ids).not.toContain("p3");
    expect(ids).not.toContain("p5");
  });

  it("returns nothing until two people share the space", () => {
    const data = buildData();
    expect(chooseSeeds({ ...data, members: [member("a")] })).toEqual([]);
    expect(chooseSeeds({ ...data, ratings: data.ratings.filter((row) => row.user_id === "a") })).toEqual([]);
  });

  it("respects the limit", () => {
    expect(chooseSeeds(buildData(), 1).map((seed) => seed.place.id)).toEqual(["p1"]);
  });

  it("turns category and tags into a keyword + OSM tag filter, and a readable reason", () => {
    const [first, second] = chooseSeeds(buildData());
    expect(first).toBeDefined();
    expect(seedSearch(first!)).toEqual({ query: "coffee shop", osmTags: ["amenity:cafe"] });
    // p6 has no useful category, so the top shared tag becomes the keyword.
    expect(seedSearch(second!)).toEqual({ query: "sunny" });
    expect(seedReason(first!)).toBe("Because you both liked Kettle & Co · quiet, cheap");
  });

  it("maps known categories to OSM tags, keeps unknown ones as keywords, and skips empty seeds", () => {
    expect(seedSearch({ place: place("x", { category: "Swimming Pool" }), tags: [] })).toEqual({
      query: "swimming pool",
      osmTags: ["leisure:swimming_pool", "leisure:sports_centre"],
    });
    expect(seedSearch({ place: place("x", { category: "Peak" }), tags: [] })).toEqual({ query: "peak" });
    expect(seedSearch({ place: place("x", { category: "Place" }), tags: [] })).toBeNull();
    expect(seedSearch({ place: place("x", { category: "" }), tags: ["quiet"] })).toEqual({ query: "quiet" });
  });

  it("uses only my own ratings in a personal space, including hike history", () => {
    const data = {
      members: [member("a")],
      places: [
        place("p1", { name: "Mountain Loop", category: "hike" }),
        place("p2", { name: "Low Score" }),
        place("p3", { name: "Would Return", category: "Cafe" }),
        place("p4", { name: "Hard No" }),
      ],
      visits: [
        visit("v1", "p1", "2026-11-01"),
        visit("v2", "p2", "2026-11-02"),
        visit("v3", "p3", "2026-11-03"),
        visit("v4", "p4", "2026-11-04"),
      ],
      ratings: [
        rating("v1", "a", 5, null),
        rating("v2", "a", 3, null),
        rating("v1", "b", 5, "yes"),
        rating("v3", "a", 2, "yes"),
        rating("v4", "a", 5, "no"),
      ],
      tags: [] as Tag[],
      visitTags: [] as VisitTag[],
    };
    const seeds = chooseSeeds(data, 10, "personal");
    expect(seeds.map((seed) => seed.place.id)).toEqual(["p3", "p1"]);
    const mountain = seeds.find((seed) => seed.place.id === "p1")!;
    expect(seedReason(mountain, "personal")).toBe("Because you liked Mountain Loop");
    expect(seedSearch(mountain)).toEqual({ query: "hiking", osmTags: ["route:hiking"] });
  });

  it("keeps hike history out of shared suggestions", () => {
    const data = buildData();
    data.places = [
      ...data.places,
      place("p-hike", { name: "Summit Trail", category: "hike" }),
    ];
    data.visits = [
      ...data.visits,
      visit("v-hike", "p-hike", "2026-11-21"),
      visit("v-hike-2", "p-hike", "2026-11-22"),
    ];
    data.ratings = [
      ...data.ratings,
      rating("v-hike", "a", 5, "yes"),
      rating("v-hike", "b", 5, "yes"),
      rating("v-hike-2", "a", 5, "yes"),
      rating("v-hike-2", "b", 5, "yes"),
    ];
    expect(chooseSeeds(data, 10).map((seed) => seed.place.id)).not.toContain("p-hike");
    expect(chooseSeeds(data, 10, "personal").map((seed) => seed.place.id)).toContain("p-hike");
  });
});

describe("small helpers", () => {
  it("normalises tags to the shape the database accepts", () => {
    expect(normalizeTag("  #Quiet  ")).toBe("quiet");
    expect(normalizeTag("Good   Coffee")).toBe("good coffee");
    expect(normalizeTag("   ")).toBeNull();
    expect(normalizeTag("###")).toBeNull();
    expect(normalizeTag("a".repeat(40))).toHaveLength(24);
  });

  it("validates visit dates", () => {
    expect(isValidVisitDate("2026-12-17", "2026-12-17")).toBe(true);
    expect(isValidVisitDate("2026-02-29", "2026-12-17")).toBe(false);
    expect(isValidVisitDate("2024-02-29", "2026-12-17")).toBe(true);
    expect(isValidVisitDate("2026-12-18", "2026-12-17")).toBe(false);
    expect(isValidVisitDate("17/12/2026", "2026-12-17")).toBe(false);
    expect(isValidVisitDate("1999-12-31", "2026-12-17")).toBe(false);
  });

  it("formats dates without timezone drift", () => {
    expect(formatDay("2026-11-02")).toBe("2 Nov 2026");
    expect(formatMonth("2026-11-02")).toBe("November 2026");
  });

  it("groups visits into consecutive months", () => {
    const groups = groupVisitsByMonth([
      { visited_on: "2026-12-01" },
      { visited_on: "2026-11-30" },
      { visited_on: "2026-11-02" },
    ]);
    expect(groups.map((group) => [group.month, group.items.length])).toEqual([
      ["December 2026", 1],
      ["November 2026", 2],
    ]);
  });

  it("maps logged places back into search-result shape", () => {
    const candidate = placeToCandidate(
      place("p1", {
        google_place_id: "gp1",
        name: "Kettle",
        address: "1 Mill Lane",
        category: "Coffee shop",
        country_code: "GB",
        lat: 51.4,
        lng: -2.5,
        google_maps_url: "https://maps.example/1",
      }),
    );
    expect(candidate).toEqual({
      sourceId: "gp1",
      name: "Kettle",
      address: "1 Mill Lane",
      category: "Coffee shop",
      countryCode: "GB",
      lat: 51.4,
      lng: -2.5,
      mapsUrl: "https://maps.example/1",
    });
  });

  it("normalises categories and cleans hike details", () => {
    expect(canonicalCategory("Cafe")).toBe("cafe");
    expect(canonicalCategory("Hike")).toBe("hike");
    expect(canonicalCategory("Swimming Pool")).toBe("Swimming Pool");
    expect(categoryLabel("hike")).toBe("Hike");
    expect(isHikeCategory("Hike")).toBe(true);
    expect(isHikeCategory("Peak")).toBe(false);
    expect(cleanHikeDetails({ distance: " 8 km ", difficulty: " ", summited: false })).toEqual({
      distance: "8 km",
      summited: false,
    });
    expect(cleanHikeDetails({ difficulty: "  " })).toBeNull();
    expect(parseHikeDetails({ trail_name: "Ridge", summited: false, junk: 1 })).toEqual({
      trail_name: "Ridge",
      summited: false,
    });
    expect(parseHikeDetails(["not", "an", "object"])).toBeNull();
  });

  it("builds initials and would-return wording", () => {
    expect(initials("Ada Lovelace")).toBe("AL");
    expect(initials("  bo ")).toBe("B");
    expect(initials("")).toBe("?");
    expect(wouldReturnLabel.yes).toBe("Yes, I'd go back");
  });
});
