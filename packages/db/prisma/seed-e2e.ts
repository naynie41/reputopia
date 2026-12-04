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
    if (isPractitioner) {
      const user = await prisma.user.findUniqueOrThrow({ where: { clerkId: u.clerkId } });
      await prisma.skillProfile.upsert({
        where: { userId: user.id },
        create: { userId: user.id },
        update: {},
      });
    }
  }
  console.log(`[e2e] seeded ${users.length} test users`);
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
