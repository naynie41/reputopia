import "server-only";
import type { PrismaClient } from "@sr/db";

export type ScenarioSummary = { id: string; title: string; track: string; difficulty: number };

/** Scenario titles for a set of sessions (Session.scenarioId is a plain id, no relation). */
export async function scenariosById(
  db: Pick<PrismaClient, "scenario">,
  ids: (string | null)[],
): Promise<Map<string, ScenarioSummary>> {
  const unique = [...new Set(ids.filter((id): id is string => id !== null))];
  if (unique.length === 0) return new Map();
  const rows = await db.scenario.findMany({
    where: { id: { in: unique } },
    select: { id: true, title: true, track: true, difficulty: true },
  });
  return new Map(rows.map((r) => [r.id, r]));
}
