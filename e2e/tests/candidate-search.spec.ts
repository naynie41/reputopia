import { expect, test } from "@playwright/test";
import { authFile } from "../support/users";

/**
 * Phase 5 acceptance: a recruiter filters candidates by a skill threshold and sees the
 * matching candidates. Uses the seeded end state from packages/db/prisma/seed-e2e.ts:
 *   Ada  — Objection 88, shared with recruiters
 *   Ben  — Objection 62, public link
 *   Cy   — Objection 95, but only a PRIVATE rep → must never appear
 */

test.describe("recruiter candidate search", () => {
  test.use({ storageState: authFile("recruiter") });

  test("filters by a skill threshold and shows only matching, showcased candidates", async ({ page }) => {
    await page.goto("/candidates");
    const results = page.getByRole("region", { name: "Results" });

    await expect(results.getByRole("heading", { name: "Ada Highscore" })).toBeVisible();
    await expect(results.getByRole("heading", { name: "Ben Midscore" })).toBeVisible();
    // Showcased-only pool: a candidate with nothing shared is never surfaced.
    await expect(results.getByRole("heading", { name: "Cy Hidden" })).toHaveCount(0);

    await page.getByLabel("Objection handling").fill("80");

    await expect(results.getByRole("heading", { name: "Ada Highscore" })).toBeVisible();
    await expect(results.getByRole("heading", { name: "Ben Midscore" })).toHaveCount(0);
    await expect(results.getByRole("heading", { name: "Cy Hidden" })).toHaveCount(0);
    await expect(page.getByText(/1 candidate match/)).toBeVisible();
    // The search is in the URL, so it can be shared.
    await expect(page).toHaveURL(/objection=80/);
  });

  test("combines filters and shows an empty state when nothing matches", async ({ page }) => {
    await page.goto("/candidates?objection=80&exp=MID");
    await expect(page.getByText("No candidates match these filters")).toBeVisible();
    await page.getByRole("button", { name: "Clear filters" }).first().click();
    await expect(page.getByRole("heading", { name: "Ben Midscore" })).toBeVisible();
  });

  test("opens a candidate and their showcased rep", async ({ page }) => {
    await page.goto("/candidates?objection=80");
    await page.getByRole("heading", { name: "Ada Highscore" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Ada Highscore" })).toBeVisible();
    await page.getByRole("link", { name: /open roleplay/i }).click();
    await expect(page.getByRole("heading", { name: /rep by ada highscore/i })).toBeVisible();
  });

  test("a private rep's URL is not available to a recruiter", async ({ page }) => {
    await page.goto("/candidates/any/reps/e2e_sess_cy");
    await expect(page.getByText("This rep isn't available to you.")).toBeVisible();
  });
});

test.describe("practitioner", () => {
  test.use({ storageState: authFile("practitioner") });

  test("is denied candidate search", async ({ page }) => {
    await page.goto("/candidates");
    await expect(page.getByText("Candidate search needs recruiter access")).toBeVisible();
  });
});
