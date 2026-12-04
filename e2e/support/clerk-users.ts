import { e2eEnv } from "./env";

/**
 * Idempotently provision a test user in the Clerk DEVELOPMENT instance via the Backend
 * API, returning its Clerk user id. No password is set: specs sign in with
 * `clerk.signIn({ emailAddress })`, which mints a server-side sign-in token instead.
 */

const CLERK_API = "https://api.clerk.com/v1";

type ClerkUser = { id: string };

async function clerkApi<T>(pathAndQuery: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${CLERK_API}${pathAndQuery}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${e2eEnv.clerkSecretKey}`,
      "Content-Type": "application/json",
      ...init?.headers,
    },
  });
  if (!res.ok) {
    // Clerk error bodies describe the problem (e.g. a required field) and contain no secrets.
    throw new Error(`[e2e] Clerk API ${init?.method ?? "GET"} ${pathAndQuery.split("?")[0]} failed: ${res.status} ${await res.text()}`);
  }
  return (await res.json()) as T;
}

export async function ensureClerkUser(user: {
  email: string;
  firstName: string;
  lastName: string;
}): Promise<string> {
  const existing = await clerkApi<ClerkUser[]>(
    `/users?email_address=${encodeURIComponent(user.email)}&limit=1`,
  );
  if (existing[0]) return existing[0].id;

  const created = await clerkApi<ClerkUser>("/users", {
    method: "POST",
    body: JSON.stringify({
      email_address: [user.email],
      first_name: user.firstName,
      last_name: user.lastName,
      skip_password_requirement: true,
    }),
  });
  return created.id;
}
