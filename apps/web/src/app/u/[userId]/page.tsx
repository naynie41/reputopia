import { cache } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { TRPCError } from "@trpc/server";
import { getServerApi } from "@/trpc/server";
import { PublicShell } from "@/components/public-shell";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { formatDate, scoreTone, SKILL_TRACKS, TRACK_LABEL } from "@/components/rep/format";

const EXPERIENCE_LABEL: Record<string, string> = {
  STUDENT: "Student",
  JUNIOR: "Junior",
  MID: "Mid-level",
  SENIOR: "Senior",
  LEAD: "Lead",
};

/** One read per request, shared by metadata + page. Null = not available to this viewer. */
const loadProfile = cache(async (userId: string) => {
  const api = await getServerApi();
  try {
    return await api.showcase.publicProfile({ userId });
  } catch (err) {
    if (err instanceof TRPCError && err.code === "NOT_FOUND") return null;
    throw err;
  }
});

export async function generateMetadata({
  params,
}: {
  params: Promise<{ userId: string }>;
}): Promise<Metadata> {
  const { userId } = await params;
  const data = await loadProfile(userId);
  return {
    title: data ? `${data.profile.name ?? "Practitioner"} · Sales Roleplay` : "Sales Roleplay",
    // Shared by link, not published: keep profiles out of search engines.
    robots: { index: false, follow: false },
  };
}

// Shareable practitioner profile (PRD FR-28). Reachable signed out (see proxy.ts); the
// procedure returns NOT_FOUND unless the owner turned the profile on, and lists only the
// reps this viewer may see.
export default async function PublicProfilePage({
  params,
}: {
  params: Promise<{ userId: string }>;
}) {
  const { userId } = await params;
  const data = await loadProfile(userId);
  if (!data) notFound();

  const { profile, reps, isOwner } = data;
  const skills = profile.skillProfile;
  const scored = (skills?.repsCount ?? 0) > 0;

  return (
    <PublicShell>
      <div className="mx-auto max-w-4xl px-8 py-10">
        {isOwner && (
          <div className="mb-6 rounded-lg border border-indigo-200 bg-indigo-50 px-4 py-3 text-sm text-indigo-900 dark:border-indigo-900/60 dark:bg-indigo-950/40 dark:text-indigo-200">
            {profile.publicProfileEnabled
              ? "This is your public profile. Reps marked Recruiters only appear to signed-in recruiters."
              : "Preview only: your public profile is off, so nobody else can open this page."}{" "}
            <Link href="/dashboard" className="underline underline-offset-4">
              Back to dashboard
            </Link>
          </div>
        )}

        <header className="flex items-center gap-4">
          <Avatar src={profile.avatarUrl} name={profile.name ?? "Practitioner"} className="size-16" />
          <div>
            <h1 className="text-2xl font-bold tracking-tight">{profile.name ?? "Practitioner"}</h1>
            {profile.headline && <p className="mt-0.5 text-muted-foreground">{profile.headline}</p>}
            <div className="mt-2 flex flex-wrap gap-1.5">
              {profile.targetRole && <Badge variant="brand">{profile.targetRole}</Badge>}
              {profile.experienceLevel && (
                <Badge variant="secondary">{EXPERIENCE_LABEL[profile.experienceLevel]}</Badge>
              )}
              {profile.industries.map((i) => (
                <Badge key={i} variant="outline">
                  {i}
                </Badge>
              ))}
            </div>
          </div>
        </header>

        <section className="mt-8">
          <div className="flex items-baseline justify-between">
            <h2 className="text-sm font-medium text-muted-foreground">Skill scores</h2>
            <span className="text-sm text-muted-foreground">
              {skills?.repsCount ?? 0} AI-scored {skills?.repsCount === 1 ? "rep" : "reps"}
            </span>
          </div>
          <div className="mt-3 grid grid-cols-2 gap-4 sm:grid-cols-4">
            {SKILL_TRACKS.map((t) => (
              <Card key={t.key}>
                <CardContent className="pt-6">
                  <div className="text-3xl font-semibold tabular-nums">
                    {scored ? (skills?.[t.key] ?? 0) : "—"}
                  </div>
                  <div className="mt-1 text-sm text-muted-foreground">{t.label}</div>
                </CardContent>
              </Card>
            ))}
          </div>
          <p className="mt-3 text-xs text-muted-foreground">
            Rolling averages from live roleplay calls, scored by AI against a fixed rubric.
          </p>
        </section>

        <section className="mt-10">
          <h2 className="text-sm font-medium text-muted-foreground">Featured reps</h2>
          {reps.length === 0 ? (
            <p className="mt-3 rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">
              No reps shared yet.
            </p>
          ) : (
            <ul className="mt-3 divide-y rounded-lg border">
              {reps.map((rep) => (
                <li key={rep.sessionId}>
                  <Link
                    href={`/share/${rep.sessionId}`}
                    className="flex items-center justify-between gap-4 px-4 py-3 hover:bg-muted/30"
                  >
                    <div className="min-w-0">
                      <div className="truncate text-sm font-medium">
                        {rep.scenario?.title ?? "Open roleplay"}
                      </div>
                      <div className="text-xs text-muted-foreground">
                        {rep.scenario
                          ? `${TRACK_LABEL[rep.scenario.track] ?? rep.scenario.track} · `
                          : ""}
                        {formatDate(rep.createdAt)}
                        {isOwner && rep.visibility === "SHOWCASE" && " · Recruiters only"}
                      </div>
                    </div>
                    {rep.overall !== null && (
                      <Badge variant={scoreTone(rep.overall)} className="tabular-nums">
                        {rep.overall}
                      </Badge>
                    )}
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </PublicShell>
  );
}
