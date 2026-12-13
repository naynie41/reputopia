import "server-only";
import { TRPCError } from "@trpc/server";
import {
  SHOWCASED_VISIBILITIES,
  SKILL_KEYS,
  type CandidateSearchInput,
  type RepViewer,
} from "@sr/core";
import type { Prisma, PrismaClient } from "@sr/db";
import { candidatePoolUserWhere, listVisibleReps } from "./rep-access";

/**
 * Recruiter candidate search (FR-29) over the candidate pool. Lives beside rep-access
 * because the pool rule (at least one showcased rep) IS the access boundary for search.
 *
 * Efficiency: one indexed query on SkillProfile (each track column, repsCount and
 * lastRepAt are indexed; experience/availability/industries are indexed on User).
 * Showcased-rep counts come from a filtered relation count, so no reps are loaded.
 * Keyset pagination on (sort column, userId) keeps deep pages cheap.
 */

type Db = Pick<PrismaClient, "user" | "session" | "showcase" | "scenario" | "skillProfile">;

const DAY_MS = 24 * 60 * 60 * 1000;

/** Pure: input → Prisma findMany args. Unit-tested; `now` is injected for determinism. */
export function buildCandidateSearchArgs(input: CandidateSearchInput, now: Date) {
  const userWhere: Prisma.UserWhereInput = {
    ...candidatePoolUserWhere(),
    ...(input.experienceLevels.length > 0 ? { experienceLevel: { in: input.experienceLevels } } : {}),
    ...(input.availability.length > 0 ? { availability: { in: input.availability } } : {}),
    ...(input.industries.length > 0 ? { industries: { hasSome: input.industries } } : {}),
  };

  const where: Prisma.SkillProfileWhereInput = { user: { is: userWhere } };
  for (const key of SKILL_KEYS) {
    const min = input.minScores[key];
    if (min !== undefined && min > 0) Object.assign(where, { [key]: { gte: min } });
  }
  if (input.activeWithinDays !== null) {
    where.lastRepAt = { gte: new Date(now.getTime() - input.activeWithinDays * DAY_MS) };
  }

  // userId breaks ties so the order (and the keyset cursor) is total and stable.
  const orderBy: Prisma.SkillProfileOrderByWithRelationInput[] =
    input.sort === "recent"
      ? [{ lastRepAt: { sort: "desc", nulls: "last" } }, { userId: "asc" }]
      : input.sort === "reps"
        ? [{ repsCount: "desc" }, { userId: "asc" }]
        : [{ [input.sort]: "desc" }, { userId: "asc" }];

  return {
    where,
    orderBy,
    // One extra row tells us whether there's a next page.
    take: input.limit + 1,
    ...(input.cursor ? { cursor: { userId: input.cursor }, skip: 1 } : {}),
  } satisfies Prisma.SkillProfileFindManyArgs;
}

export async function searchCandidates(db: Db, input: CandidateSearchInput) {
  const args = buildCandidateSearchArgs(input, new Date());
  // Total matches only on the first page (same indexed filter, COUNT only).
  const totalPromise = input.cursor ? Promise.resolve(null) : db.skillProfile.count({ where: args.where });
  const rows = await db.skillProfile.findMany({
    ...args,
    select: {
      userId: true,
      discovery: true,
      objection: true,
      dmSetting: true,
      closing: true,
      repsCount: true,
      lastRepAt: true,
      user: {
        select: {
          name: true,
          headline: true,
          avatarUrl: true,
          targetRole: true,
          experienceLevel: true,
          industries: true,
          availability: true,
          // Never email: contacting candidates is out of scope for v1.
          _count: {
            select: { showcases: { where: { visibility: { in: [...SHOWCASED_VISIBILITIES] } } } },
          },
        },
      },
    },
  });

  const hasMore = rows.length > input.limit;
  const page = hasMore ? rows.slice(0, input.limit) : rows;
  return {
    total: await totalPromise,
    items: page.map((r) => ({
      userId: r.userId,
      name: r.user.name,
      headline: r.user.headline,
      avatarUrl: r.user.avatarUrl,
      targetRole: r.user.targetRole,
      experienceLevel: r.user.experienceLevel,
      industries: r.user.industries,
      availability: r.user.availability,
      skills: { discovery: r.discovery, objection: r.objection, dmSetting: r.dmSetting, closing: r.closing },
      repsCount: r.repsCount,
      lastRepAt: r.lastRepAt,
      showcasedReps: r.user._count.showcases,
    })),
    nextCursor: hasMore ? page[page.length - 1]!.userId : null,
  };
}

/**
 * Industry filter options: the values candidates in the pool actually use, grouped
 * case-insensitively (profiles store free text, so "SaaS" and "saas" are one option whose
 * `values` are both sent to the search).
 */
export async function candidateFacets(db: Db) {
  // One small array per pool member. Fine at beta scale; move to SELECT DISTINCT unnest()
  // if the pool reaches tens of thousands.
  const rows = await db.user.findMany({
    where: candidatePoolUserWhere(),
    select: { industries: true },
  });

  const groups = new Map<string, { label: string; values: Set<string> }>();
  for (const value of rows.flatMap((r) => r.industries)) {
    const key = value.trim().toLowerCase();
    if (!key) continue;
    const group = groups.get(key) ?? { label: value.trim(), values: new Set<string>() };
    group.values.add(value);
    groups.set(key, group);
  }
  return {
    industries: [...groups.values()]
      .map((g) => ({ label: g.label, values: [...g.values] }))
      .sort((a, b) => a.label.localeCompare(b.label)),
  };
}

/**
 * One candidate's recruiter-facing profile: public profile fields, skill summary and
 * showcased reps only. NOT_FOUND unless they're in the pool (have a showcased rep).
 */
export async function getCandidateProfile(db: Db, viewer: RepViewer, candidateId: string) {
  const user = await db.user.findUnique({
    where: { id: candidateId },
    select: {
      id: true,
      role: true,
      name: true,
      headline: true,
      avatarUrl: true,
      targetRole: true,
      experienceLevel: true,
      industries: true,
      availability: true,
      skillProfile: {
        select: {
          discovery: true,
          objection: true,
          dmSetting: true,
          closing: true,
          repsCount: true,
          lastRepAt: true,
        },
      },
    },
  });
  if (!user || user.role !== "PRACTITIONER") {
    throw new TRPCError({ code: "NOT_FOUND", message: "Candidate not found." });
  }

  const reps = await listVisibleReps(db, viewer, user.id);
  if (reps.length === 0) {
    throw new TRPCError({ code: "NOT_FOUND", message: "Candidate not found." });
  }

  return {
    profile: {
      id: user.id,
      name: user.name,
      headline: user.headline,
      avatarUrl: user.avatarUrl,
      targetRole: user.targetRole,
      experienceLevel: user.experienceLevel,
      industries: user.industries,
      availability: user.availability,
      skillProfile: user.skillProfile,
    },
    reps,
  };
}
