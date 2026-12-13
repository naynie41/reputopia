import { sessionIdInputSchema } from "@sr/core";
import { createTRPCRouter, publicProcedure } from "../init";
import { authorizeRepRead, resolveRepViewer } from "../../access/rep-access";
import { loadRepPayload } from "../../rep-payload";

/**
 * Read surface for the scoring pipeline: backs the rep detail view (FR-26), including the
 * public /share page. Authorization goes through the rep-access chokepoint: the owner
 * always; anyone else only if the rep is PUBLIC, or SHOWCASE for viewers with recruiter
 * access (FR-5, FR-34). Public procedure only so PUBLIC share links work signed out.
 */
export const scoreRouter = createTRPCRouter({
  /**
   * The seller's score + transcript + recording for a session. `status: "NONE"` means
   * scoring hasn't started; otherwise the Score status drives the UI ("analysis in
   * progress" / ready / "scoring failed, retry", FR-23).
   */
  getBySession: publicProcedure.input(sessionIdInputSchema).query(async ({ ctx, input }) => {
    const viewer = await resolveRepViewer(ctx.prisma, ctx.clerkAuth);
    const access = await authorizeRepRead(ctx.prisma, viewer, input.sessionId);
    return loadRepPayload(ctx.prisma, input.sessionId, access);
  }),
});
