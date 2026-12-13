import { describe, expect, it } from "vitest";
import { candidateSearchInputSchema } from "@sr/core";
import { EMPTY_FILTERS, filtersFromParams, filtersToParams, hasActiveFilters } from "./search-params";

describe("candidate search URL params", () => {
  it("round-trips a full search", () => {
    const filters = {
      minScores: { objection: 80, closing: 60 },
      experienceLevels: ["MID" as const, "SENIOR" as const],
      industries: ["SaaS", "saas"],
      activeWithinDays: 30,
      availability: ["OPEN" as const],
      sort: "objection" as const,
    };
    const qs = filtersToParams(filters).toString();
    expect(filtersFromParams(Object.fromEntries(new URLSearchParams(qs)))).toEqual(filters);
  });

  it("produces an empty query string for the default search", () => {
    expect(filtersToParams(EMPTY_FILTERS).toString()).toBe("");
    expect(hasActiveFilters(EMPTY_FILTERS)).toBe(false);
  });

  it("drops junk from hand-edited links instead of failing", () => {
    const f = filtersFromParams({
      objection: "250",
      closing: "abc",
      exp: "SENIOR,WIZARD",
      active: "12",
      avail: "OPEN,MAYBE",
      sort: "hacks",
    });
    expect(f).toEqual({ ...EMPTY_FILTERS, experienceLevels: ["SENIOR"], availability: ["OPEN"] });
    // Whatever comes out of a URL is always a valid search input.
    expect(candidateSearchInputSchema.safeParse(f).success).toBe(true);
  });
});
