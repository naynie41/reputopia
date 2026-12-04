import {
  listRepsInputSchema,
  trackScoresFromDimensions,
  type ScoredDimension,
} from "@sr/core";
import type { PrismaClient } from "@sr/db";
import { createTRPCRouter, protectedProcedure } from "../init";
import { ensureDbUser } from "../../users";

/** Most recent scored reps plotted on the dashboard trend (FR-27). */
const TREND_POINTS = 30;

/** Scenario titles for a set of sessions (Session.scenarioId is a plain id, no relation). */
export async function scenariosById(prisma: PrismaClient, ids: (string | null)[]) {
  const unique = [...new Set(ids.filter((id): id is string => id !== null))];
  if (unique.length === 0) return new Map<string, ScenarioSummary>();
  const rows = await prisma.scenario.findMany({
    where: { id: { in: unique } },
    select: { id: true, title: true, track: true, difficulty: true },
  });
  return new Map(rows.map((r) => [r.id, r]));
}
type ScenarioSummary = { id: string; title: string; track: string; difficulty: number };

/**
 * The practitioner's own reps (PRD §5.6). Every read is scoped to the authenticated
 * caller; there is no user-id input, so a user can only ever list their OWN reps.
 */
export const repRouter = createTRPCRouter({
  /**
   * "My Reps" (FR-25): every call the caller took part in, newest first, cursor-paginated.
   * Seller rows carry the score + visibility. Counterpart rows are listed for the
   * history, but they aren't scored in v1 and the rep belongs to the seller.
   */
  list: protectedProcedure.input(listRepsInputSchema).query(async ({ ctx, input }) => {
    const user = await ensureDbUser(ctx.clerkAuth.userId);

    const sessions = await ctx.prisma.session.findMany({
      where: {
        OR: [{ sellerId: user.id }, { counterpartId: user.id }],
        // Only calls that actually happened. PENDING = still in the lobby; CANCELED =
        // no-show/abandon, which never produced a rep.
        status: { in: ["LIVE", "ENDED"] },
      },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: input.limit + 1,
      ...(input.cursor ? { cursor: { id: input.cursor }, skip: 1 } : {}),
      select: {
        id: true,
        sellerId: true,
        status: true,
        createdAt: true,
        startedAt: true,
        endedAt: true,
        scenarioId: true,
        showcase: { select: { visibility: true } },
        scores: {
          where: { subjectUserId: user.id },
          select: { status: true, overall: true },
        },
      },
    });

    const hasMore = sessions.length > input.limit;
    const page = hasMore ? sessions.slice(0, input.limit) : sessions;
    const scenarios = await scenariosById(
      ctx.prisma,
      page.map((s) => s.scenarioId),
    );

    return {
      items: page.map((s) => {
        const isSeller = s.sellerId === user.id;
        const score = s.scores[0];
        const durationS =
          s.startedAt && s.endedAt
            ? Math.round((s.endedAt.getTime() - s.startedAt.getTime()) / 1000)
            : null;
        return {
          sessionId: s.id,
          role: isSeller ? ("seller" as const) : ("counterpart" as const),
          createdAt: s.createdAt,
          durationS,
          sessionStatus: s.status,
          scenario: s.scenarioId ? (scenarios.get(s.scenarioId) ?? null) : null,
          scoreStatus: isSeller ? (score?.status ?? "NONE") : null,
          overall: isSeller ? (score?.overall ?? null) : null,
          visibility: isSeller ? (s.showcase?.visibility ?? "PRIVATE") : null,
        };
      }),
      nextCursor: hasMore ? page[page.length - 1]!.id : null,
    };
  }),

  /**
   * Per-rep score history for the trend view (FR-27). Track scores are rebuilt from each
   * Score's persisted dimensions with the same helper the scoring fold uses.
   */
  skillTrend: protectedProcedure.query(async ({ ctx }) => {
    const user = await ensureDbUser(ctx.clerkAuth.userId);

    const scores = await ctx.prisma.score.findMany({
      where: { subjectUserId: user.id, status: "COMPLETE" },
      orderBy: { createdAt: "desc" },
      take: TREND_POINTS,
      select: { sessionId: true, createdAt: true, overall: true, dimensionsJson: true },
    });

    // Fetched newest-first to cap at the latest N; plot oldest → newest.
    return scores.reverse().map((s) => {
      const tracks = trackScoresFromDimensions((s.dimensionsJson ?? []) as ScoredDimension[]);
      return {
        sessionId: s.sessionId,
        date: s.createdAt,
        overall: s.overall,
        discovery: tracks.discovery,
        objection: tracks.objection,
        dmSetting: tracks.dm_setting,
        closing: tracks.closing,
      };
    });
  }),
});
