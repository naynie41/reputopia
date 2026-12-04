import path from "node:path";
import { E2E_ROOT } from "./env";

/**
 * The seeded test users, one per role we exercise. Emails use Clerk's `+clerk_test`
 * subaddress, so the dev instance never sends real mail to them. global.setup creates
 * them in Clerk if missing, upserts matching onboarded rows in the TEST database, and
 * saves a signed-in browser state per role for specs to reuse.
 */
export const TEST_USERS = {
  practitioner: {
    email: "e2e-practitioner+clerk_test@example.com",
    firstName: "Pat",
    lastName: "Practitioner",
    role: "PRACTITIONER",
  },
  recruiter: {
    email: "e2e-recruiter+clerk_test@example.com",
    firstName: "Riley",
    lastName: "Recruiter",
    role: "RECRUITER",
  },
} as const;

export type TestRole = keyof typeof TEST_USERS;

/** Saved signed-in browser state for a role. Gitignored: it holds session cookies. */
export function authFile(role: TestRole): string {
  return path.join(E2E_ROOT, "playwright", ".clerk", `${role}.json`);
}
