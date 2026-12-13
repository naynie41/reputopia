import {
  candidateIdInputSchema,
  candidateSearchInputSchema,
  sessionIdInputSchema,
} from "@sr/core";
import { createTRPCRouter, recruiterProcedure } from "../init";
import { authorizeShowcasedRep, listVisibleReps } from "../../access/rep-access";
import {
  candidateFacets,
  getCandidateProfile,
  searchCandidates,
} from "../../access/candidate-search";
import { loadRepPayload } from "../../rep-payload";

/**
 * Recruiter/manager surface (PRD §5.7). Thin wrappers only: every read goes through the
 * access layer (src/server/access), which only ever surfaces SHOWCASED reps and
 * candidates who have one (FR-34). This file may not use Prisma directly (ESLint).
 */
export const candidateRouter = createTRPCRouter({
  /** Candidate search (FR-29): skill thresholds, experience, industries, recency, availability. */
  search: recruiterProcedure
    .input(candidateSearchInputSchema)
    .query(({ ctx, input }) => searchCandidates(ctx.prisma, input)),

  /** Filter options derived from the pool (industries actually in use). */
  facets: recruiterProcedure.query(({ ctx }) => candidateFacets(ctx.prisma)),

  /** One candidate's profile + showcased reps. NOT_FOUND unless they have a showcased rep. */
  getProfile: recruiterProcedure
    .input(candidateIdInputSchema)
    .query(({ ctx, input }) => getCandidateProfile(ctx.prisma, ctx.viewer, input.candidateId)),

  /** A candidate's showcased, scored reps, newest first. Never includes PRIVATE reps. */
  listShowcasedReps: recruiterProcedure
    .input(candidateIdInputSchema)
    .query(({ ctx, input }) => listVisibleReps(ctx.prisma, ctx.viewer, input.candidateId)),

  /** One showcased rep (playback + AI feedback). NOT_FOUND unless it's showcased. */
  getShowcasedRep: recruiterProcedure.input(sessionIdInputSchema).query(async ({ ctx, input }) => {
    const access = await authorizeShowcasedRep(ctx.prisma, ctx.viewer, input.sessionId);
    return loadRepPayload(ctx.prisma, input.sessionId, access);
  }),
});
