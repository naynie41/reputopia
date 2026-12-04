import { execSync } from "node:child_process";
import { clerk, clerkSetup } from "@clerk/testing/playwright";
import { expect, test as setup } from "@playwright/test";
import { REPO_ROOT, testProcessEnv } from "../support/env";
import { ensureClerkUser } from "../support/clerk-users";
import { authFile, TEST_USERS, type TestRole } from "../support/users";

/**
 * Runs once before the suite (the `setup` project). Steps share state, so serial.
 * 1. Migrate + seed the TEST database (never the dev one: env.ts guards this).
 * 2. Provision the test users in Clerk (dev instance) and upsert onboarded DB rows.
 * 3. Fetch Clerk's testing token (bypasses bot protection for this run).
 * 4. Sign each role in programmatically and save its browser state for specs.
 */
setup.describe.configure({ mode: "serial" });

/** Run a repo command against the test database; surface its output only on failure. */
function run(command: string, extraEnv: Record<string, string> = {}) {
  try {
    execSync(command, {
      cwd: REPO_ROOT,
      env: { ...testProcessEnv(), ...extraEnv },
      stdio: "pipe",
    });
  } catch (err) {
    const e = err as { stdout?: Buffer; stderr?: Buffer };
    throw new Error(
      `[e2e] "${command}" failed:\n${e.stdout?.toString() ?? ""}\n${e.stderr?.toString() ?? ""}`,
    );
  }
}

setup("prepare test database and users", async () => {
  setup.setTimeout(180_000);

  run("pnpm --filter @sr/db exec prisma migrate deploy");
  // Base seed (scenario library etc.) so later specs have realistic data.
  run("pnpm --filter @sr/db exec tsx prisma/seed.ts");

  const seedUsers = [];
  for (const user of Object.values(TEST_USERS)) {
    const clerkId = await ensureClerkUser(user);
    seedUsers.push({
      clerkId,
      email: user.email,
      name: `${user.firstName} ${user.lastName}`,
      role: user.role,
    });
  }
  run("pnpm --filter @sr/db exec tsx prisma/seed-e2e.ts", {
    E2E_SEED_ALLOWED: "1",
    E2E_SEED_USERS: JSON.stringify(seedUsers),
  });
});

setup("get Clerk testing token", async () => {
  await clerkSetup();
});

const landingCheck: Record<TestRole, RegExp> = {
  practitioner: /skill profile/i,
  recruiter: /candidate discovery/i,
};

for (const role of Object.keys(TEST_USERS) as TestRole[]) {
  setup(`sign in as ${role}`, async ({ page }) => {
    setup.setTimeout(120_000);
    const user = TEST_USERS[role];

    // Clerk's helpers need a page that loads Clerk; the public landing page does.
    await page.goto("/");
    await clerk.signIn({ page, emailAddress: user.email });

    // Prove the session reaches a role-gated page before saving it.
    await page.goto("/dashboard");
    await expect(page.getByRole("heading", { name: new RegExp(user.firstName) })).toBeVisible();
    await expect(page.getByText(landingCheck[role]).first()).toBeVisible();

    await page.context().storageState({ path: authFile(role) });
  });
}
