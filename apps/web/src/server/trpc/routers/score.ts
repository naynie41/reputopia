import { TRPCError } from "@trpc/server";
import {
  canViewRep,
  sessionIdInputSchema,
  type DeterministicMetrics,
  type DiarizedTranscript,
  type Moment,
  type ScoredDimension,
} from "@sr/core";
import { createTRPCRouter, publicProcedure } from "../init";
import { getViewer } from "../../users";
import { getSignedPlaybackUrl } from "../../r2";

/**
 * Read surface for the scoring pipeline: backs the rep detail view (FR-26). Exposes the
 * scored rep (status, score, diarized transcript, signed recording URL).
 *
 * Authorization (CLAUDE.md "authorize every read"): enforced here by @sr/core
 * `canViewRep`. The owner (the seller, the scored subject) always sees their rep; anyone
 * else only if the owner made it PUBLIC, or SHOWCASE for recruiter-side viewers (FR-5,
 * FR-34). It is a public procedure only so PUBLIC share links work signed out; every
 * other case is decided by the same rule.
 */
export const scoreRouter = createTRPCRouter({
  /**
   * The seller's score + transcript + recording for a session. `status: "NONE"` means
   * scoring hasn't started; otherwise the Score status drives the UI ("analysis in
   * progress" / ready / "scoring failed, retry", FR-23).
   */
  getBySession: publicProcedure.input(sessionIdInputSchema).query(async ({ ctx, input }) => {
    const viewer = await getViewer(ctx.clerkAuth.userId);

    const session = await ctx.prisma.session.findUnique({
      where: { id: input.sessionId },
      select: {
        id: true,
        sellerId: true,
        videoEnabled: true,
        recordingKey: true,
        recordingStatus: true,
        createdAt: true,
        showcase: { select: { visibility: true } },
        seller: {
          select: { id: true, name: true, avatarUrl: true, publicProfileEnabled: true },
        },
      },
    });
    if (!session) throw new TRPCError({ code: "NOT_FOUND", message: "Session not found." });

    const visibility = session.showcase?.visibility ?? "PRIVATE";
    if (!canViewRep({ viewer, ownerId: session.sellerId, visibility })) {
      throw new TRPCError({ code: "FORBIDDEN", message: "This rep isn't available to you." });
    }
    const isOwner = viewer?.id === session.sellerId;

    const [score, transcript] = await Promise.all([
      ctx.prisma.score.findUnique({
        where: {
          sessionId_subjectUserId: { sessionId: session.id, subjectUserId: session.sellerId },
        },
      }),
      ctx.prisma.transcript.findUnique({ where: { sessionId: session.id } }),
    ]);

    // Short-lived signed URL for the private recording (never served directly). 1h so the
    // player keeps working while the user reviews; the URL never leaves this response.
    const recordingUrl = session.recordingKey
      ? await getSignedPlaybackUrl(session.recordingKey, 3600)
      : null;

    return {
      isOwner,
      visibility,
      createdAt: session.createdAt,
      owner: {
        id: session.seller.id,
        name: session.seller.name,
        avatarUrl: session.seller.avatarUrl,
        publicProfileEnabled: session.seller.publicProfileEnabled,
      },
      status: score?.status ?? "NONE",
      transcriptStatus: transcript?.status ?? "NONE",
      recording: {
        url: recordingUrl,
        status: session.recordingStatus,
        videoEnabled: session.videoEnabled,
      },
      // The JSON columns were written via the @sr/core scoring contract, so casting back
      // to those types is sound and gives the client typed access.
      score: score
        ? {
            overall: score.overall,
            dimensions: (score.dimensionsJson ?? []) as ScoredDimension[],
            deterministic: score.deterministicJson as DeterministicMetrics | null,
            strengths: score.strengths,
            growthAreas: score.growthAreas,
            moments: (score.momentsJson ?? []) as Moment[],
            model: score.model,
            rubricVersion: score.rubricVersion,
            // Internal pipeline errors are for the owner only.
            error: isOwner ? score.error : null,
          }
        : null,
      transcript: (transcript?.diarizedJson ?? null) as DiarizedTranscript | null,
      durationS: transcript?.durationS ?? null,
    };
  }),
});
