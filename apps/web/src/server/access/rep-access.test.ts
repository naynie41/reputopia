// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { TRPCError } from "@trpc/server";

/**
 * FR-34 boundary test: a PRIVATE (or never-shared) rep must not be reachable through ANY
 * recruiter/manager-facing path: not by id, not in a list, not via the /share URL's
 * query, not via a public profile. Drives the real tRPC routers end to end over an
 * in-memory database. The fake evaluates only the query shapes these paths use and
 * THROWS on any other filter, so a changed query fails loudly instead of passing.
 */

vi.mock("server-only", () => ({}));
vi.mock("@sr/db", () => ({ prisma: {} }));
vi.mock("@clerk/nextjs/server", () => ({ auth: vi.fn(), currentUser: vi.fn(), clerkClient: vi.fn() }));
vi.mock("../r2", () => ({
  getSignedPlaybackUrl: async (key: string) => `https://signed.example/${key}`,
}));

const { createCallerFactory, createTRPCRouter } = await import("../trpc/init");
const { candidateRouter } = await import("../trpc/routers/candidate");
const { scoreRouter } = await import("../trpc/routers/score");
const { showcaseRouter } = await import("../trpc/routers/showcase");

const router = createTRPCRouter({
  candidate: candidateRouter,
  score: scoreRouter,
  showcase: showcaseRouter,
});
const createCaller = createCallerFactory(router);
type Ctx = Parameters<typeof createCaller>[0];

// ---------------------------------------------------------------------------------------
// In-memory data. Practitioner "p" owns four reps, one per sharing state.
// ---------------------------------------------------------------------------------------

type Vis = "PRIVATE" | "SHOWCASE" | "PUBLIC";
type Membership = { role: "RECRUITER" | "MANAGER" | "ADMIN" };
type U = {
  id: string;
  clerkId: string;
  role: "PRACTITIONER" | "RECRUITER" | "MANAGER" | "ADMIN";
  email: string;
  name: string;
  publicProfileEnabled: boolean;
  memberships: Membership[];
};

const users: U[] = [
  { id: "p", clerkId: "clerk_p", role: "PRACTITIONER", email: "p@x.test", name: "Pat", publicProfileEnabled: true, memberships: [] },
  { id: "q", clerkId: "clerk_q", role: "PRACTITIONER", email: "q@x.test", name: "Quinn", publicProfileEnabled: false, memberships: [] },
  { id: "r", clerkId: "clerk_r", role: "RECRUITER", email: "r@x.test", name: "Rec", publicProfileEnabled: false, memberships: [{ role: "RECRUITER" }] },
  { id: "m", clerkId: "clerk_m", role: "RECRUITER", email: "m@x.test", name: "Mgr", publicProfileEnabled: false, memberships: [] },
  { id: "n", clerkId: "clerk_n", role: "RECRUITER", email: "n@x.test", name: "NoOrg", publicProfileEnabled: false, memberships: [] },
  { id: "x", clerkId: "clerk_x", role: "PRACTITIONER", email: "x@x.test", name: "PracInOrg", publicProfileEnabled: false, memberships: [{ role: "ADMIN" }] },
];

const REPS: { id: string; visibility: Vis | null }[] = [
  { id: "s_private", visibility: "PRIVATE" },
  { id: "s_unshared", visibility: null }, // no Showcase row = never shared
  { id: "s_showcase", visibility: "SHOWCASE" },
  { id: "s_public", visibility: "PUBLIC" },
];
const HIDDEN = ["s_private", "s_unshared"];
const SHOWN = ["s_showcase", "s_public"];
const ALL_IDS = [...REPS.map((r) => r.id), "s_missing"];

const sessions = REPS.map((r) => ({
  id: r.id,
  sellerId: "p",
  videoEnabled: false,
  recordingKey: `rec-${r.id}`,
  recordingStatus: "READY",
  createdAt: new Date("2026-11-01"),
  scenarioId: null as string | null,
}));
const showcases = REPS.filter((r) => r.visibility).map((r) => ({
  sessionId: r.id,
  userId: "p",
  visibility: r.visibility as Vis,
  createdAt: new Date("2026-11-02"),
}));
const scores = REPS.map((r) => ({
  sessionId: r.id,
  subjectUserId: "p",
  status: "COMPLETE",
  overall: 77,
  dimensionsJson: [],
  deterministicJson: null,
  strengths: [`strength-${r.id}`],
  growthAreas: [],
  momentsJson: [],
  model: "test-model",
  rubricVersion: "1",
  error: null,
}));
const transcripts = REPS.map((r) => ({
  sessionId: r.id,
  status: "READY",
  diarizedJson: { turns: [{ speaker: "A", text: `SECRET-${r.id}`, start_s: 0, end_s: 1 }] },
  durationS: 60,
}));

// ---------------------------------------------------------------------------------------
// Strict fake: equality and `{ in: [...] }` only; anything else throws.
// ---------------------------------------------------------------------------------------

function matches(row: Record<string, unknown>, where: Record<string, unknown>): boolean {
  return Object.entries(where).every(([key, cond]) => {
    if (cond !== null && typeof cond === "object" && !(cond instanceof Date)) {
      const ops = Object.keys(cond);
      if (ops.length === 1 && ops[0] === "in") return (cond as { in: unknown[] }).in.includes(row[key]);
      throw new Error(`fake prisma: unsupported filter on "${key}": ${JSON.stringify(cond)}`);
    }
    return row[key] === cond;
  });
}

function only<T extends Record<string, unknown>>(rows: T[], where: Record<string, unknown>): T | null {
  return rows.find((r) => matches(r, where)) ?? null;
}

const db = {
  user: {
    findUnique: async ({ where }: { where: Record<string, unknown> }) => {
      const u = only(users, where);
      return u ? { ...u, skillProfile: null, experienceLevel: null, industries: [], headline: null, targetRole: null, avatarUrl: null } : null;
    },
  },
  session: {
    findUnique: async ({ where }: { where: Record<string, unknown> }) => {
      const s = only(sessions, where);
      if (!s) return null;
      const sc = showcases.find((x) => x.sessionId === s.id);
      return { ...s, showcase: sc ? { visibility: sc.visibility } : null };
    },
    findUniqueOrThrow: async ({ where }: { where: Record<string, unknown> }) => {
      const s = only(sessions, where);
      if (!s) throw new Error("not found");
      const seller = users.find((u) => u.id === s.sellerId)!;
      return { ...s, seller: { id: seller.id, name: seller.name, avatarUrl: null, publicProfileEnabled: seller.publicProfileEnabled } };
    },
  },
  score: {
    findUnique: async ({ where }: { where: { sessionId_subjectUserId: { sessionId: string; subjectUserId: string } } }) =>
      only(scores, where.sessionId_subjectUserId),
  },
  transcript: {
    findUnique: async ({ where }: { where: Record<string, unknown> }) => only(transcripts, where),
  },
  showcase: {
    findMany: async ({ where }: { where: Record<string, unknown> }) =>
      showcases
        .filter((r) => matches(r, where))
        .map((r) => {
          const s = sessions.find((x) => x.id === r.sessionId)!;
          return {
            visibility: r.visibility,
            session: { ...s, scores: scores.filter((x) => x.sessionId === s.id && x.subjectUserId === r.userId) },
          };
        }),
  },
  scenario: { findMany: async () => [] },
};

function caller(clerkUserId: string | null, orgRole: string | null = null) {
  const ctx = {
    prisma: db,
    clerkAuth: { userId: clerkUserId, orgRole },
    headers: new Headers(),
  } as unknown as Ctx;
  return createCaller(ctx);
}

async function codeOf(p: Promise<unknown>): Promise<string> {
  try {
    await p;
    return "OK";
  } catch (err) {
    if (err instanceof TRPCError) return err.code;
    throw err;
  }
}

// ---------------------------------------------------------------------------------------

describe("recruiter/manager access is showcased-only", () => {
  beforeEach(() => vi.clearAllMocks());

  const recruiterViewers = [
    ["recruiter (DB org role)", () => caller("clerk_r")],
    ["manager (Clerk session org role only)", () => caller("clerk_m", "org:manager")],
  ] as const;

  for (const [label, make] of recruiterViewers) {
    describe(label, () => {
      it("can fetch a showcased rep, with its score and transcript", async () => {
        const rep = await make().candidate.getShowcasedRep({ sessionId: "s_showcase" });
        expect(rep.score?.overall).toBe(77);
        expect(rep.transcript?.turns[0]?.text).toBe("SECRET-s_showcase");
        expect(rep.isOwner).toBe(false);
        expect(rep.score?.error).toBeNull();
      });

      it("is denied a private or never-shared rep by id (NOT_FOUND, existence not revealed)", async () => {
        const api = make();
        for (const id of [...HIDDEN, "s_missing"]) {
          expect(await codeOf(api.candidate.getShowcasedRep({ sessionId: id }))).toBe("NOT_FOUND");
          expect(await codeOf(api.score.getBySession({ sessionId: id }))).toBe("NOT_FOUND");
        }
      });

      it("only lists showcased reps", async () => {
        const reps = await make().candidate.listShowcasedReps({ candidateId: "p" });
        expect(reps.map((r) => r.sessionId).sort()).toEqual([...SHOWN].sort());
        const profile = await make().showcase.publicProfile({ userId: "p" });
        expect(profile.reps.map((r) => r.sessionId).sort()).toEqual([...SHOWN].sort());
        const candidate = await make().candidate.getProfile({ candidateId: "p" });
        expect(candidate.reps.map((r) => r.sessionId).sort()).toEqual([...SHOWN].sort());
        expect(JSON.stringify(candidate)).not.toContain("@x.test"); // never an email
      });

      it("can't open the candidate profile of someone with nothing showcased", async () => {
        expect(await codeOf(make().candidate.getProfile({ candidateId: "q" }))).toBe("NOT_FOUND");
        expect(await codeOf(make().candidate.getProfile({ candidateId: "r" }))).toBe("NOT_FOUND");
      });

      it("never sees private data through ANY recruiter-facing path", async () => {
        const api = make();
        const outputs: unknown[] = [];
        const collect = async (p: Promise<unknown>) => {
          try {
            outputs.push(await p);
          } catch (err) {
            if (!(err instanceof TRPCError)) throw err;
          }
        };
        await collect(api.candidate.listShowcasedReps({ candidateId: "p" }));
        await collect(api.candidate.getProfile({ candidateId: "p" }));
        await collect(api.showcase.publicProfile({ userId: "p" }));
        for (const id of ALL_IDS) {
          await collect(api.candidate.getShowcasedRep({ sessionId: id }));
          await collect(api.score.getBySession({ sessionId: id })); // the /share/<id> URL
        }

        const dump = JSON.stringify(outputs);
        for (const id of HIDDEN) {
          expect(dump).not.toContain(id); // ids, transcript text, strengths, recording keys
        }
        for (const id of SHOWN) expect(dump).toContain(`SECRET-${id}`); // sanity: the sweep ran
      });
    });
  }
});

describe("recruiter procedures are gated to recruiter/manager org roles", () => {
  const denied = [
    ["practitioner", () => caller("clerk_q")],
    ["practitioner who holds an org admin role", () => caller("clerk_x", "org:admin")],
    ["recruiter account with no org role", () => caller("clerk_n")],
  ] as const;

  for (const [label, make] of denied) {
    it(`denies a ${label}`, async () => {
      const api = make();
      expect(await codeOf(api.candidate.listShowcasedReps({ candidateId: "p" }))).toBe("FORBIDDEN");
      expect(await codeOf(api.candidate.getShowcasedRep({ sessionId: "s_showcase" }))).toBe("FORBIDDEN");
      expect(await codeOf(api.candidate.getProfile({ candidateId: "p" }))).toBe("FORBIDDEN");
      expect(await codeOf(api.candidate.search({}))).toBe("FORBIDDEN");
      expect(await codeOf(api.candidate.facets())).toBe("FORBIDDEN");
      // Without recruiter access, a SHOWCASE rep isn't reachable via /share either.
      expect(await codeOf(api.score.getBySession({ sessionId: "s_showcase" }))).toBe("NOT_FOUND");
    });
  }

  it("rejects signed-out callers", async () => {
    expect(await codeOf(caller(null).candidate.getShowcasedRep({ sessionId: "s_showcase" }))).toBe("UNAUTHORIZED");
  });

  it("still lets the owner read their own private rep (the rule isn't just denying everything)", async () => {
    const rep = await caller("clerk_p").score.getBySession({ sessionId: "s_private" });
    expect(rep.isOwner).toBe(true);
    // ...but the owner isn't a recruiter, so the recruiter surface stays closed.
    expect(await codeOf(caller("clerk_p").candidate.listShowcasedReps({ candidateId: "p" }))).toBe("FORBIDDEN");
  });

  it("lets anyone open a PUBLIC rep's share link", async () => {
    expect(await codeOf(caller(null).score.getBySession({ sessionId: "s_public" }))).toBe("OK");
  });
});
