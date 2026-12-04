import { TRPCError } from "@trpc/server";
import {
  publicProfileInputSchema,
  setPublicProfileInputSchema,
  setRepVisibilityInputSchema,
  visibleRepVisibilities,
  type RepVisibility,
} from "@sr/core";
import { createTRPCRouter, protectedProcedure, publicProcedure } from "../init";
import { ensureDbUser, getViewer } from "../../users";
import { scenariosById } from "./rep";

/**
 * Practitioner portfolio curation (PRD FR-5, FR-28). Writes are owner-only: the target
 * row is resolved from the authenticated caller, never from input. The public read
 * filters reps by the same visibility rule as the rep detail (@sr/core).
 */
export const showcaseRouter = createTRPCRouter({
  /**
   * Set who can see one of the caller's reps. Only the seller (the scored subject) owns a
   * rep, and only a finished, scored rep can leave PRIVATE: there's nothing to show yet
   * while analysis runs or after it failed.
   */
  setVisibility: protectedProcedure
    .input(setRepVisibilityInputSchema)
    .mutation(async ({ ctx, input }) => {
      const user = await ensureDbUser(ctx.clerkAuth.userId);

      const session = await ctx.prisma.session.findUnique({
        where: { id: input.sessionId },
        select: {
          id: true,
          sellerId: true,
          scores: { where: { subjectUserId: user.id }, select: { status: true } },
        },
      });
      if (!session || session.sellerId !== user.id) {
        throw new TRPCError({ code: "FORBIDDEN", message: "You can only share your own reps." });
      }
      if (input.visibility !== "PRIVATE" && session.scores[0]?.status !== "COMPLETE") {
        throw new TRPCError({
          code: "PRECONDITION_FAILED",
          message: "Only a scored rep can be shared.",
        });
      }

      const row = await ctx.prisma.showcase.upsert({
        where: { sessionId: session.id },
        create: { sessionId: session.id, userId: user.id, visibility: input.visibility },
        update: { visibility: input.visibility },
        select: { visibility: true },
      });
      return { sessionId: session.id, visibility: row.visibility };
    }),

  /** Turn the caller's shareable public profile on/off (FR-28). */
  setPublicProfile: protectedProcedure
    .input(setPublicProfileInputSchema)
    .mutation(async ({ ctx, input }) => {
      const user = await ensureDbUser(ctx.clerkAuth.userId);
      const updated = await ctx.prisma.user.update({
        where: { id: user.id },
        data: { publicProfileEnabled: input.enabled },
        select: { id: true, publicProfileEnabled: true },
      });
      return updated;
    }),

  /**
   * A practitioner's shareable profile (FR-28). Exists only if they turned it on (the
   * owner can always preview their own). Lists only the reps this viewer may see:
   * PUBLIC for everyone, plus SHOWCASE for recruiter-side viewers. Never returns email.
   */
  publicProfile: publicProcedure.input(publicProfileInputSchema).query(async ({ ctx, input }) => {
    const viewer = await getViewer(ctx.clerkAuth.userId);

    const user = await ctx.prisma.user.findUnique({
      where: { id: input.userId },
      select: {
        id: true,
        role: true,
        name: true,
        headline: true,
        targetRole: true,
        experienceLevel: true,
        industries: true,
        avatarUrl: true,
        publicProfileEnabled: true,
        skillProfile: {
          select: { discovery: true, objection: true, dmSetting: true, closing: true, repsCount: true },
        },
      },
    });

    const isOwner = viewer?.id === input.userId;
    // Same NOT_FOUND for "no such user" and "profile is off" so the link doesn't reveal
    // whether an account exists.
    if (!user || user.role !== "PRACTITIONER" || (!user.publicProfileEnabled && !isOwner)) {
      throw new TRPCError({ code: "NOT_FOUND", message: "This profile isn't available." });
    }

    // The owner previews exactly what the public sees, plus their recruiter-only reps
    // (labelled in the UI) so they can check what they've shared.
    const visibilities: RepVisibility[] = isOwner
      ? ["SHOWCASE", "PUBLIC"]
      : visibleRepVisibilities(viewer);

    const showcases = await ctx.prisma.showcase.findMany({
      where: { userId: user.id, visibility: { in: visibilities } },
      orderBy: { createdAt: "desc" },
      select: {
        visibility: true,
        session: {
          select: {
            id: true,
            createdAt: true,
            scenarioId: true,
            scores: { where: { subjectUserId: user.id }, select: { overall: true, status: true } },
          },
        },
      },
    });
    const scenarios = await scenariosById(
      ctx.prisma,
      showcases.map((s) => s.session.scenarioId),
    );

    return {
      isOwner,
      profile: {
        id: user.id,
        name: user.name,
        headline: user.headline,
        targetRole: user.targetRole,
        experienceLevel: user.experienceLevel,
        industries: user.industries,
        avatarUrl: user.avatarUrl,
        publicProfileEnabled: user.publicProfileEnabled,
        skillProfile: user.skillProfile,
      },
      reps: showcases
        .filter((s) => s.session.scores[0]?.status === "COMPLETE")
        .map((s) => ({
          sessionId: s.session.id,
          visibility: s.visibility,
          createdAt: s.session.createdAt,
          overall: s.session.scores[0]?.overall ?? null,
          scenario: s.session.scenarioId ? (scenarios.get(s.session.scenarioId) ?? null) : null,
        })),
    };
  }),
});
