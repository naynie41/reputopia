import {
  AVAILABILITIES,
  CANDIDATE_SORTS,
  EXPERIENCE_LEVELS,
  RECENCY_DAYS,
  SKILL_KEYS,
  type CandidateSearchInput,
} from "@sr/core";

/** The filter part of a search (paging is the query's business). */
export type CandidateFilters = Omit<CandidateSearchInput, "limit" | "cursor">;

export const EMPTY_FILTERS: CandidateFilters = {
  minScores: {},
  experienceLevels: [],
  industries: [],
  activeWithinDays: null,
  availability: [],
  sort: "recent",
};

type Params = Record<string, string | string[] | undefined>;

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
const list = (v: string | string[] | undefined) =>
  (first(v) ?? "").split(",").map((s) => s.trim()).filter(Boolean);
const oneOf = <T extends string>(allowed: readonly T[], values: string[]) =>
  values.filter((v): v is T => (allowed as readonly string[]).includes(v));

/**
 * URL query → filters. Lenient: anything unknown or out of range is dropped rather than
 * failing the page, because these links get shared and hand-edited.
 */
export function filtersFromParams(params: Params): CandidateFilters {
  const minScores: CandidateFilters["minScores"] = {};
  for (const key of SKILL_KEYS) {
    const n = Number(first(params[key]));
    if (Number.isInteger(n) && n > 0 && n <= 100) minScores[key] = n;
  }
  const days = Number(first(params.active));
  const sort = first(params.sort);
  return {
    minScores,
    experienceLevels: oneOf(EXPERIENCE_LEVELS, list(params.exp)),
    industries: list(params.ind).slice(0, 30),
    activeWithinDays: (RECENCY_DAYS as readonly number[]).includes(days) ? days : null,
    availability: oneOf(AVAILABILITIES, list(params.avail)),
    sort: sort && (CANDIDATE_SORTS as readonly string[]).includes(sort) ? (sort as CandidateFilters["sort"]) : "recent",
  };
}

/** Filters → URL query (only non-default values, so links stay short). */
export function filtersToParams(f: CandidateFilters): URLSearchParams {
  const p = new URLSearchParams();
  for (const key of SKILL_KEYS) {
    const min = f.minScores[key];
    if (min) p.set(key, String(min));
  }
  if (f.experienceLevels.length) p.set("exp", f.experienceLevels.join(","));
  if (f.industries.length) p.set("ind", f.industries.join(","));
  if (f.activeWithinDays) p.set("active", String(f.activeWithinDays));
  if (f.availability.length) p.set("avail", f.availability.join(","));
  if (f.sort !== "recent") p.set("sort", f.sort);
  return p;
}

export function hasActiveFilters(f: CandidateFilters): boolean {
  return (
    Object.values(f.minScores).some((v) => (v ?? 0) > 0) ||
    f.experienceLevels.length > 0 ||
    f.industries.length > 0 ||
    f.activeWithinDays !== null ||
    f.availability.length > 0
  );
}
