// E2E test-user seed. Run ONLY by the Playwright global setup (e2e/tests/global.setup.ts),
// which points DATABASE_URL at the dedicated test branch and passes the users in.
// Upserts one onboarded user per role, keyed by Clerk id, so the signed-in test
// sessions land on role-gated pages without going through onboarding.
//
// `../src/load-env` first: it never overrides vars the runner already set, so the
// test-branch DATABASE_URL wins over the repo .env.
import "../src/load-env";
import { z } from "zod";
import { userRoleSchema } from "@sr/core";
import { prisma } from "../src/index";

// Guard against an accidental manual run against a real database.
if (process.env.E2E_SEED_ALLOWED !== "1") {
  throw new Error("seed-e2e is run by the Playwright setup only (E2E_SEED_ALLOWED=1 not set).");
}

const seedUsersSchema = z.array(
  z.object({
    clerkId: z.string().min(1),
    email: z.string().email(),
    name: z.string().min(1),
    role: userRoleSchema,
  }),
);

async function main() {
  const users = seedUsersSchema.parse(JSON.parse(process.env.E2E_SEED_USERS ?? "[]"));

  for (const u of users) {
    const isPractitioner = u.role === "PRACTITIONER";
    await prisma.user.upsert({
      where: { clerkId: u.clerkId },
      create: {
        clerkId: u.clerkId,
        email: u.email,
        name: u.name,
        role: u.role,
        onboardedAt: new Date(),
        ...(isPractitioner ? { skillProfile: { create: {} } } : {}),
      },
      // Reset role + onboarding each run so tests start from a known state.
      update: { email: u.email, name: u.name, role: u.role, onboardedAt: new Date() },
    });
    const user = await prisma.user.findUniqueOrThrow({ where: { clerkId: u.clerkId } });
    if (isPractitioner) {
      await prisma.skillProfile.upsert({
        where: { userId: user.id },
        create: { userId: user.id },
        update: {},
      });
    } else {
      // Recruiter access comes from the Clerk org role (mirrored in OrgMembership).
      await seedRecruiterOrg(user.id);
    }
  }
  await seedCandidates();
  console.log(`[e2e] seeded ${users.length} test users + ${CANDIDATES.length} search candidates`);
}

async function seedRecruiterOrg(userId: string) {
  const org = await prisma.organization.upsert({
    where: { clerkId: "e2e_org_recruiting" },
    create: { clerkId: "e2e_org_recruiting", name: "E2E Recruiting" },
    update: {},
  });
  await prisma.orgMembership.upsert({
    where: { userId_organizationId: { userId, organizationId: org.id } },
    create: { userId, organizationId: org.id, role: "RECRUITER" },
    update: { role: "RECRUITER" },
  });
}

/**
 * Candidate-search end state. A real scored rep needs a live 2-person call plus async
 * scoring, so we seed the outcome instead: DB-only practitioners (they never sign in),
 * each with one COMPLETE scored rep, a SkillProfile, and a visibility.
 * Cy has the best scores but only a PRIVATE rep, so must never appear in search.
 */
const CANDIDATES = [
  {
    key: "ada",
    name: "Ada Highscore",
    experienceLevel: "SENIOR",
    availability: "OPEN",
    industries: ["SaaS"],
    skills: { discovery: 74, objection: 88, dmSetting: 70, closing: 79 },
    visibility: "SHOWCASE",
  },
  {
    key: "ben",
    name: "Ben Midscore",
    experienceLevel: "MID",
    availability: "PASSIVE",
    industries: ["Fintech"],
    skills: { discovery: 66, objection: 62, dmSetting: 71, closing: 58 },
    visibility: "PUBLIC",
  },
  {
    key: "cy",
    name: "Cy Hidden",
    experienceLevel: "LEAD",
    availability: "OPEN",
    industries: ["SaaS"],
    skills: { discovery: 95, objection: 95, dmSetting: 95, closing: 95 },
    visibility: "PRIVATE",
  },
] as const;

async function seedCandidates() {
  const now = new Date();
  for (const c of CANDIDATES) {
    const user = await prisma.user.upsert({
      where: { clerkId: `e2e_cand_${c.key}` },
      create: {
        clerkId: `e2e_cand_${c.key}`,
        email: `e2e-cand-${c.key}@example.test`,
        name: c.name,
        role: "PRACTITIONER",
        onboardedAt: now,
        experienceLevel: c.experienceLevel,
        availability: c.availability,
        industries: [...c.industries],
      },
      update: {
        name: c.name,
        experienceLevel: c.experienceLevel,
        availability: c.availability,
        industries: [...c.industries],
      },
    });
    await prisma.skillProfile.upsert({
      where: { userId: user.id },
      create: { userId: user.id, ...c.skills, repsCount: 1, lastRepAt: now },
      update: { ...c.skills, repsCount: 1, lastRepAt: now },
    });

    const sessionId = `e2e_sess_${c.key}`;
    await prisma.session.upsert({
      where: { id: sessionId },
      create: {
        id: sessionId,
        roomId: `e2e-room-${c.key}`,
        status: "ENDED",
        sellerId: user.id,
        startedAt: now,
        endedAt: now,
      },
      update: {},
    });
    const overall = Math.round(
      (c.skills.discovery + c.skills.objection + c.skills.dmSetting + c.skills.closing) / 4,
    );
    await prisma.score.upsert({
      where: { sessionId_subjectUserId: { sessionId, subjectUserId: user.id } },
      create: { sessionId, subjectUserId: user.id, status: "COMPLETE", overall },
      update: { status: "COMPLETE", overall },
    });
    await prisma.showcase.upsert({
      where: { sessionId },
      create: { sessionId, userId: user.id, visibility: c.visibility },
      update: { visibility: c.visibility },
    });
  }
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
