import { z } from "zod";
import { availabilitySchema, experienceLevelSchema } from "./enums";

/**
 * Recruiter candidate search (PRD FR-29). One schema shared by the tRPC procedure, the
 * search UI and its URL query string, so a search is validated identically everywhere.
 */

/** Skill-profile tracks a recruiter can threshold or sort on (SkillProfile column names). */
export const SKILL_KEYS = ["discovery", "objection", "dmSetting", "closing"] as const;
export const skillKeySchema = z.enum(SKILL_KEYS);
export type SkillKey = z.infer<typeof skillKeySchema>;

/** "Active within" options, in days (recency of last scored rep). */
export const RECENCY_DAYS = [7, 30, 90] as const;

export const CANDIDATE_SORTS = [...SKILL_KEYS, "recent", "reps"] as const;
export const candidateSortSchema = z.enum(CANDIDATE_SORTS);
export type CandidateSort = z.infer<typeof candidateSortSchema>;

export const MAX_CANDIDATE_PAGE = 50;

const scoreSchema = z.number().int().min(0).max(100);

export const candidateSearchInputSchema = z.object({
  /** Minimum rolling score per track; absent or 0 = no threshold. Combined with AND. */
  minScores: z
    .object({
      discovery: scoreSchema.optional(),
      objection: scoreSchema.optional(),
      dmSetting: scoreSchema.optional(),
      closing: scoreSchema.optional(),
    })
    .default({}),
  /** Any of these levels (empty = any). */
  experienceLevels: z.array(experienceLevelSchema).max(5).default([]),
  /** Has any of these industries (exact stored values, from candidate.facets). */
  industries: z.array(z.string().trim().min(1).max(40)).max(30).default([]),
  /** Last scored rep within N days (null = any time). */
  activeWithinDays: z
    .number()
    .int()
    .refine((d) => (RECENCY_DAYS as readonly number[]).includes(d), "Unsupported recency window.")
    .nullable()
    .default(null),
  /** Any of these availabilities (empty = any). */
  availability: z.array(availabilitySchema).max(3).default([]),
  sort: candidateSortSchema.default("recent"),
  limit: z.number().int().min(1).max(MAX_CANDIDATE_PAGE).default(20),
  /** Keyset cursor: the last candidate's user id. */
  cursor: z.string().min(1).nullish(),
});
export type CandidateSearchInput = z.infer<typeof candidateSearchInputSchema>;
/** The caller-side shape (defaults optional). */
export type CandidateSearchFilters = z.input<typeof candidateSearchInputSchema>;
