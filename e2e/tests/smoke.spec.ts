import { expect, test } from "@playwright/test";
import { authFile } from "../support/users";

/**
 * Harness smoke test: proves the dev server, the test database and the saved Clerk
 * sessions all work. Not a feature test.
 */

test.describe("signed out", () => {
  test("home page renders", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { name: /prove your sales skills/i })).toBeVisible();
    await expect(page.getByRole("link", { name: "Get started" })).toBeVisible();
  });
});

test.describe("signed in as practitioner", () => {
  test.use({ storageState: authFile("practitioner") });

  test("home redirects to the practitioner dashboard", async ({ page }) => {
    await page.goto("/");
    await expect(page).toHaveURL(/\/dashboard$/);
    await expect(page.getByRole("link", { name: "My Reps" })).toBeVisible();
  });
});

test.describe("signed in as recruiter", () => {
  test.use({ storageState: authFile("recruiter") });

  test("home redirects to the recruiter dashboard", async ({ page }) => {
    await page.goto("/");
    await expect(page).toHaveURL(/\/dashboard$/);
    await expect(page.getByText(/candidate discovery/i)).toBeVisible();
    // Role gate: practitioner-only nav isn't shown to recruiters.
    await expect(page.getByRole("link", { name: "My Reps" })).toHaveCount(0);
  });
});
