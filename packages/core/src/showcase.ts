import { z } from "zod";
import type { OrgRole, UserRole } from "./enums";

/**
 * Phase 4 â€” practitioner portfolio (PRD FR-5, FR-25â€“FR-28). Enums mirror the Prisma
 * enums in packages/db/prisma/schema.prisma â€” keep member names in sync.
 */

/**
 * Who may see a rep (FR-5). Every rep is PRIVATE by default (no Showcase row = PRIVATE).
 * SHOWCASE = visible to signed-in recruiters/managers (the Phase 5 seam);
 * PUBLIC = anyone with the link.
 */
export const REP_VISIBILITIES = ["PRIVATE", "SHOWCASE", "PUBLIC"] as const;
export const repVisibilitySchema = z.enum(REP_VISIBILITIES);
export type RepVisibility = z.infer<typeof repVisibilitySchema>;

/** Owner sets a rep's visibility. */
export const setRepVisibilityInputSchema = z.object({
  sessionId: z.string().min(1),
  visibility: repVisibilitySchema,
});
export type SetRepVisibilityInput = z.infer<typeof setRepVisibilityInputSchema>;

/** "My Reps" list (FR-25), cursor-paginated (cursor = last session id seen). */
export const MAX_REPS_PAGE = 50;
export const listRepsInputSchema = z.object({
  limit: z.number().int().min(1).max(MAX_REPS_PAGE).default(20),
  cursor: z.string().min(1).nullish(),
});
export type ListRepsInput = z.infer<typeof listRepsInputSchema>;

/** Turn the shareable public profile (FR-28) on/off. Off by default. */
export const setPublicProfileInputSchema = z.object({ enabled: z.boolean() });
export type SetPublicProfileInput = z.infer<typeof setPublicProfileInputSchema>;

/** Look up a public profile by user id. */
export const publicProfileInputSchema = z.object({ userId: z.string().min(1) });
export type PublicProfileInput = z.infer<typeof publicProfileInputSchema>;

/**
 * "Showcased" = the practitioner explicitly shared the rep: with recruiters (SHOWCASE)
 * or with anyone holding the link (PUBLIC, a superset). PRIVATE is never showcased, and
 * neither is a rep with no Showcase row.
 */
export const SHOWCASED_VISIBILITIES = ["SHOWCASE", "PUBLIC"] as const satisfies readonly RepVisibility[];

export function isShowcased(visibility: RepVisibility): boolean {
  return (SHOWCASED_VISIBILITIES as readonly RepVisibility[]).includes(visibility);
}

/** Clerk org role ("org:admin", "org:manager", "org:member"...) â†’ our OrgRole. */
export function orgRoleFromClerk(clerkRole: string | null | undefined): OrgRole {
  const normalized = (clerkRole ?? "").replace(/^org:/, "").toLowerCase();
  if (normalized === "admin") return "ADMIN";
  if (normalized === "manager") return "MANAGER";
  return "RECRUITER";
}

/** Org roles that grant recruiter/manager access (an org admin runs a recruiter org). */
export const RECRUITER_ORG_ROLES = ["RECRUITER", "MANAGER", "ADMIN"] as const satisfies readonly OrgRole[];

/**
 * Whether a user gets recruiter/manager access (FR-34): they hold a recruiter-side role in
 * a Clerk organization AND their account isn't a practitioner account. Both are required:
 * the org-role mapping defaults unknown Clerk roles to RECRUITER, so org membership alone
 * must never be enough (e.g. a practitioner invited to a team or creating an org).
 */
export function hasRecruiterAccess(args: { userRole: UserRole; orgRoles: readonly OrgRole[] }): boolean {
  if (args.userRole === "PRACTITIONER") return false;
  return args.orgRoles.some((r) => (RECRUITER_ORG_ROLES as readonly OrgRole[]).includes(r));
}

/** A signed-in viewer as the rep rule sees them; `recruiterAccess` comes from hasRecruiterAccess. */
export type RepViewer = { userId: string; recruiterAccess: boolean };

/**
 * The single rep-read authorization rule (CLAUDE.md "authorize every read"). Pure, so it
 * is unit-tested; every non-owner read path goes through it via the server access module.
 *
 * - The owner (the scored seller) always sees their own rep.
 * - PUBLIC reps are visible to anyone, signed in or not.
 * - SHOWCASE reps are visible to viewers with recruiter access only.
 * - PRIVATE reps are visible to the owner only. Recruiters/managers NEVER see them.
 */
export function canViewRep(args: {
  viewer: RepViewer | null;
  ownerId: string;
  visibility: RepVisibility;
}): boolean {
  const { viewer, ownerId, visibility } = args;
  if (viewer?.userId === ownerId) return true;
  if (visibility === "PUBLIC") return true;
  if (visibility === "SHOWCASE") return viewer?.recruiterAccess === true;
  return false;
}

/**
 * Visibilities a viewer may list on a practitioner's portfolio. Lists never include
 * PRIVATE reps, even for the owner (a portfolio is what's shared). Must agree with
 * canViewRep for non-owners.
 */
export function repVisibilityScope(viewer: RepViewer | null, ownerId: string): RepVisibility[] {
  if (viewer?.userId === ownerId || viewer?.recruiterAccess) return [...SHOWCASED_VISIBILITIES];
  return ["PUBLIC"];
}

/** A candidate's showcased reps (recruiter/manager surface). */
export const candidateIdInputSchema = z.object({ candidateId: z.string().min(1) });
export type CandidateIdInput = z.infer<typeof candidateIdInputSchema>;
