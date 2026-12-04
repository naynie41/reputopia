import { z } from "zod";
import type { UserRole } from "./enums";

/**
 * Phase 4 — practitioner portfolio (PRD FR-5, FR-25–FR-28). Enums mirror the Prisma
 * enums in packages/db/prisma/schema.prisma — keep member names in sync.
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

/** Roles allowed to see SHOWCASE reps (FR-34: recruiters only ever see showcased reps). */
export function isRecruiterSide(role: UserRole): boolean {
  return role === "RECRUITER" || role === "MANAGER" || role === "ADMIN";
}

/**
 * The single rep-read authorization rule (CLAUDE.md "authorize every read"). Pure, so it
 * is unit-tested and shared by every read path (rep detail, public profile).
 *
 * - The owner (the scored seller) always sees their own rep.
 * - PUBLIC reps are visible to anyone, signed in or not.
 * - SHOWCASE reps are visible to signed-in recruiter-side users only.
 * - PRIVATE reps are visible to the owner only.
 */
export function canViewRep(args: {
  viewer: { id: string; role: UserRole } | null;
  ownerId: string;
  visibility: RepVisibility;
}): boolean {
  const { viewer, ownerId, visibility } = args;
  if (viewer?.id === ownerId) return true;
  if (visibility === "PUBLIC") return true;
  if (visibility === "SHOWCASE") return viewer !== null && isRecruiterSide(viewer.role);
  return false;
}

/** Visibilities a given viewer may see on someone else's portfolio. */
export function visibleRepVisibilities(viewer: { role: UserRole } | null): RepVisibility[] {
  return viewer && isRecruiterSide(viewer.role) ? ["SHOWCASE", "PUBLIC"] : ["PUBLIC"];
}
