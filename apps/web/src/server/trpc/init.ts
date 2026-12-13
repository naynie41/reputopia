import { initTRPC, TRPCError } from "@trpc/server";
import superjson from "superjson";
import { auth } from "@clerk/nextjs/server";
import { prisma } from "@sr/db";
import { ensureDbUser } from "../users";
import { resolveRepViewer } from "../access/rep-access";

/**
 * tRPC context — built per request. Carries the Prisma client and the Clerk auth
 * state (userId/orgId/orgRole). Authorization is enforced in procedures below, not
 * just in the UI (per the CLAUDE.md "authorize every read" rule).
 */
export async function createTRPCContext(opts: { headers: Headers }) {
  const clerkAuth = await auth();
  return { prisma, clerkAuth, headers: opts.headers };
}

export type TRPCContext = Awaited<ReturnType<typeof createTRPCContext>>;

const t = initTRPC.context<TRPCContext>().create({
  transformer: superjson,
});

export const createTRPCRouter = t.router;
export const createCallerFactory = t.createCallerFactory;

export const publicProcedure = t.procedure;

/** Requires an authenticated Clerk user; narrows `userId` to a non-null string. */
export const protectedProcedure = t.procedure.use(({ ctx, next }) => {
  if (!ctx.clerkAuth.userId) {
    throw new TRPCError({ code: "UNAUTHORIZED", message: "You must be signed in." });
  }
  return next({
    ctx: {
      ...ctx,
      clerkAuth: { ...ctx.clerkAuth, userId: ctx.clerkAuth.userId },
    },
  });
});

/**
 * Requires the caller to be an ADMIN (DB role is the source of truth). Adds the resolved
 * DB user to context as `dbUser`. Used for scenario CRUD (FR-7) and other admin ops.
 */
export const adminProcedure = protectedProcedure.use(async ({ ctx, next }) => {
  const dbUser = await ensureDbUser(ctx.clerkAuth.userId);
  if (dbUser.role !== "ADMIN") {
    throw new TRPCError({ code: "FORBIDDEN", message: "Admin access required." });
  }
  return next({ ctx: { ...ctx, dbUser } });
});

/**
 * Requires recruiter/manager access: a recruiter-side Clerk org role (RECRUITER, MANAGER
 * or ADMIN) on a non-practitioner account (@sr/core hasRecruiterAccess). Practitioners are
 * denied. Adds the resolved `viewer` to context for the rep-access helpers.
 */
export const recruiterProcedure = protectedProcedure.use(async ({ ctx, next }) => {
  const viewer = await resolveRepViewer(ctx.prisma, ctx.clerkAuth);
  if (!viewer?.recruiterAccess) {
    throw new TRPCError({ code: "FORBIDDEN", message: "Recruiter or manager access required." });
  }
  return next({ ctx: { ...ctx, viewer } });
});
