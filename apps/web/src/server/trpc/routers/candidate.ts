import { candidateIdInputSchema, sessionIdInputSchema } from "@sr/core";
import { createTRPCRouter, recruiterProcedure } from "../init";
import { authorizeShowcasedRep, listVisibleReps } from "../../access/rep-access";
import { loadRepPayload } from "../../rep-payload";

/**
 * Recruiter/manager surface over practitioners' reps (PRD §5.7). Thin wrappers only:
 * every read goes through the rep-access chokepoint, which returns SHOWCASED reps only
 * (FR-34). This file may not use Prisma directly (ESLint enforces it).
 */
export const candidateRouter = createTRPCRouter({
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
