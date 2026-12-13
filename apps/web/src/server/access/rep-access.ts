import "server-only";
import { TRPCError } from "@trpc/server";
import {
  canViewRep,
  hasRecruiterAccess,
  isShowcased,
  orgRoleFromClerk,
  repVisibilityScope,
  SHOWCASED_VISIBILITIES,
  type RepViewer,
  type RepVisibility,
} from "@sr/core";
import type { Prisma, PrismaClient } from "@sr/db";
import { scenariosById } from "../scenarios";

/**
 * THE rep-access chokepoint. Every read of a rep by anyone but its owner (recruiters,
 * managers, public share links, public profiles) goes through this module, which applies
 * the pure @sr/core rule (canViewRep / repVisibilityScope). Recruiter- and manager-facing
 * routers may not touch Prisma at all (enforced by ESLint) and only call these helpers.
 *
 * FR-34: recruiters/managers only ever see SHOWCASED reps. A rep they can't see is
 * reported as NOT_FOUND, never FORBIDDEN, so a private rep's existence isn't revealed.
 */

type Db = Pick<PrismaClient, "user" | "session" | "showcase" | "scenario">;

const notAvailable = () => new TRPCError({ code: "NOT_FOUND", message: "This rep isn't available." });

/**
 * The signed-in viewer as the rule sees them, or null when signed out / not yet synced.
 * Recruiter access comes from the Clerk org role: the DB mirror (webhook-synced) plus the
 * active org role in Clerk's signed session claims, which covers the gap before sync.
 */
export async function resolveRepViewer(
  db: Db,
  clerkAuth: { userId: string | null | undefined; orgRole?: string | null },
): Promise<RepViewer | null> {
  if (!clerkAuth.userId) return null;
  const user = await db.user.findUnique({
    where: { clerkId: clerkAuth.userId },
    select: { id: true, role: true, memberships: { select: { role: true } } },
  });
  if (!user) return null;

  const orgRoles = user.memberships.map((m) => m.role);
  if (clerkAuth.orgRole) orgRoles.push(orgRoleFromClerk(clerkAuth.orgRole));
  return { userId: user.id, recruiterAccess: hasRecruiterAccess({ userRole: user.role, orgRoles }) };
}

/**
 * The recruiter candidate pool (FR-29/FR-34): practitioners with at least one SHOWCASED
 * rep. Nobody a recruiter can't review is ever surfaced. Every candidate-pool query
 * (search, facets) must include this filter.
 */
export function candidatePoolUserWhere() {
  return {
    role: "PRACTITIONER",
    showcases: { some: { visibility: { in: [...SHOWCASED_VISIBILITIES] } } },
  } satisfies Prisma.UserWhereInput;
}

/** Gate for reading ONE rep. Returns who owns it and how it's shared, or throws NOT_FOUND. */
export async function authorizeRepRead(
  db: Db,
  viewer: RepViewer | null,
  sessionId: string,
): Promise<{ ownerId: string; visibility: RepVisibility; isOwner: boolean }> {
  const session = await db.session.findUnique({
    where: { id: sessionId },
    select: { sellerId: true, showcase: { select: { visibility: true } } },
  });
  if (!session) throw notAvailable();

  // No Showcase row = never shared = PRIVATE.
  const visibility = session.showcase?.visibility ?? "PRIVATE";
  if (!canViewRep({ viewer, ownerId: session.sellerId, visibility })) throw notAvailable();
  return { ownerId: session.sellerId, visibility, isOwner: viewer?.userId === session.sellerId };
}

/** Recruiter/manager gate for one rep: must be SHOWCASED, ownership never widens it. */
export async function authorizeShowcasedRep(db: Db, viewer: RepViewer, sessionId: string) {
  const access = await authorizeRepRead(db, viewer, sessionId);
  if (!isShowcased(access.visibility)) throw notAvailable();
  return access;
}

/**
 * A practitioner's shared, scored reps as this viewer may list them. Never includes
 * PRIVATE reps (a portfolio is what's shared), for anyone, owner included.
 */
export async function listVisibleReps(db: Db, viewer: RepViewer | null, ownerId: string) {
  const visibilities = repVisibilityScope(viewer, ownerId);
  const rows = await db.showcase.findMany({
    where: { userId: ownerId, visibility: { in: visibilities } },
    orderBy: { createdAt: "desc" },
    select: {
      visibility: true,
      session: {
        select: {
          id: true,
          sellerId: true,
          createdAt: true,
          scenarioId: true,
          scores: { where: { subjectUserId: ownerId }, select: { overall: true, status: true } },
        },
      },
    },
  });

  // Defense in depth: every row must also pass the pure rule, belong to the owner as
  // seller, be showcased, and be scored. A query bug can't widen what's returned.
  const visible = rows.filter(
    (r) =>
      r.session.sellerId === ownerId &&
      isShowcased(r.visibility) &&
      canViewRep({ viewer, ownerId, visibility: r.visibility }) &&
      r.session.scores[0]?.status === "COMPLETE",
  );

  const scenarios = await scenariosById(db, visible.map((r) => r.session.scenarioId));
  return visible.map((r) => ({
    sessionId: r.session.id,
    visibility: r.visibility,
    createdAt: r.session.createdAt,
    overall: r.session.scores[0]?.overall ?? null,
    scenario: r.session.scenarioId ? (scenarios.get(r.session.scenarioId) ?? null) : null,
  }));
}
