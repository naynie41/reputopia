import path from "node:path";
import { fileURLToPath } from "node:url";
import { config as loadEnv } from "dotenv";

/**
 * E2E environment, resolved once and guarded. Loads the monorepo-root .env (the same
 * single source of truth the app uses) and refuses to run unless tests are pointed at
 * a SEPARATE database and a Clerk DEVELOPMENT instance, so a test run can never touch
 * real data or real accounts.
 */

export const E2E_ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
export const REPO_ROOT = path.dirname(E2E_ROOT);

loadEnv({ path: path.join(REPO_ROOT, ".env") });

function required(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) {
    throw new Error(
      `[e2e] ${name} is not set. Add it to the repo-root .env. See "End-to-end tests" in docs/CLAUDE.md.`,
    );
  }
  return value;
}

/** host + database name: enough to tell two Postgres targets apart, never logs secrets. */
function dbIdentity(url: string): string {
  try {
    const u = new URL(url);
    // Pooled and direct Neon hosts differ only by "-pooler"; compare the endpoint itself.
    return `${u.hostname.replace("-pooler", "")}${u.pathname}`;
  } catch {
    return url;
  }
}

const e2eDatabaseUrl = required("E2E_DATABASE_URL");
const e2eDirectUrl = required("E2E_DIRECT_URL");

const devTargets = [process.env.DATABASE_URL, process.env.DIRECT_URL]
  .filter((u): u is string => Boolean(u))
  .map(dbIdentity);
if (devTargets.includes(dbIdentity(e2eDatabaseUrl)) || devTargets.includes(dbIdentity(e2eDirectUrl))) {
  throw new Error(
    "[e2e] E2E_DATABASE_URL / E2E_DIRECT_URL point at the same database as DATABASE_URL / DIRECT_URL. " +
      "Use a dedicated Neon test branch so tests never touch real data.",
  );
}

const publishableKey = required("NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY");
const secretKey = required("CLERK_SECRET_KEY");
// Clerk's testing helpers (testing tokens, +clerk_test users) are for development
// instances; refuse live keys outright.
if (!publishableKey.startsWith("pk_test_") || !secretKey.startsWith("sk_test_")) {
  throw new Error("[e2e] Clerk keys must be from a DEVELOPMENT instance (pk_test_ / sk_test_).");
}

// @clerk/testing reads the un-prefixed names.
process.env.CLERK_PUBLISHABLE_KEY ??= publishableKey;

const port = Number(process.env.E2E_PORT ?? 3100);

export const e2eEnv = {
  port,
  baseURL: `http://localhost:${port}`,
  databaseUrl: e2eDatabaseUrl,
  directUrl: e2eDirectUrl,
  clerkSecretKey: secretKey,
} as const;

/**
 * Env for child processes (the dev server, migrations, seed): the real env with the
 * database swapped for the test branch and the app URL moved to the e2e port.
 * The app's own dotenv loading never overrides vars already set, so these win.
 */
export function testProcessEnv(): NodeJS.ProcessEnv {
  return {
    ...process.env,
    DATABASE_URL: e2eEnv.databaseUrl,
    DIRECT_URL: e2eEnv.directUrl,
    NEXT_PUBLIC_APP_URL: e2eEnv.baseURL,
  };
}
