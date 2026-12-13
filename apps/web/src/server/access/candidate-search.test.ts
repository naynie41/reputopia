// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import { candidateSearchInputSchema, type CandidateSearchFilters } from "@sr/core";

vi.mock("server-only", () => ({}));
vi.mock("@sr/db", () => ({ prisma: {} }));
vi.mock("../r2", () => ({ getSignedPlaybackUrl: async () => "" }));

const { buildCandidateSearchArgs } = await import("./candidate-search");

const NOW = new Date("2026-12-13T12:00:00Z");
const build = (filters: CandidateSearchFilters = {}) =>
  buildCandidateSearchArgs(candidateSearchInputSchema.parse(filters), NOW);

const POOL = {
  role: "PRACTITIONER",
  showcases: { some: { visibility: { in: ["SHOWCASE", "PUBLIC"] } } },
};

describe("buildCandidateSearchArgs", () => {
  it("always restricts to practitioners with a showcased rep, even with no filters", () => {
    expect(build().where).toEqual({ user: { is: POOL } });
  });

  it("keeps the pool rule when other user filters are added", () => {
    const { where } = build({ experienceLevels: ["SENIOR"], availability: ["OPEN"], industries: ["SaaS"] });
    expect(where.user).toEqual({
      is: {
        ...POOL,
        experienceLevel: { in: ["SENIOR"] },
        availability: { in: ["OPEN"] },
        industries: { hasSome: ["SaaS"] },
      },
    });
  });

  it("turns skill thresholds into indexed >= filters, combined with AND", () => {
    const { where } = build({ minScores: { objection: 80, closing: 65, discovery: 0 } });
    expect(where).toMatchObject({ objection: { gte: 80 }, closing: { gte: 65 } });
    expect(where).not.toHaveProperty("discovery"); // 0 = no threshold
    expect(where).not.toHaveProperty("dmSetting");
  });

  it("filters recency on lastRepAt from an injected clock", () => {
    expect(build({ activeWithinDays: 30 }).where.lastRepAt).toEqual({
      gte: new Date("2026-11-13T12:00:00Z"),
    });
    expect(build().where).not.toHaveProperty("lastRepAt");
  });

  it("sorts by the chosen skill with a stable tie-breaker", () => {
    expect(build({ sort: "objection" }).orderBy).toEqual([{ objection: "desc" }, { userId: "asc" }]);
    expect(build({ sort: "reps" }).orderBy).toEqual([{ repsCount: "desc" }, { userId: "asc" }]);
    expect(build().orderBy).toEqual([
      { lastRepAt: { sort: "desc", nulls: "last" } },
      { userId: "asc" },
    ]);
  });

  it("pages with a keyset cursor and one look-ahead row", () => {
    expect(build({ limit: 10 })).toMatchObject({ take: 11 });
    expect(build({ limit: 10 })).not.toHaveProperty("cursor");
    expect(build({ limit: 10, cursor: "u_42" })).toMatchObject({
      take: 11,
      cursor: { userId: "u_42" },
      skip: 1,
    });
  });
});

describe("candidateSearchInputSchema", () => {
  it("rejects out-of-range thresholds and unsupported recency windows", () => {
    expect(candidateSearchInputSchema.safeParse({ minScores: { objection: 101 } }).success).toBe(false);
    expect(candidateSearchInputSchema.safeParse({ activeWithinDays: 12 }).success).toBe(false);
    expect(candidateSearchInputSchema.safeParse({ limit: 500 }).success).toBe(false);
  });
});
