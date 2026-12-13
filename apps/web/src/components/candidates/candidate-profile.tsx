"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { useTRPC } from "@/trpc/client";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import {
  AVAILABILITY_LABEL,
  EXPERIENCE_LABEL,
  formatDate,
  formatRelative,
  scoreTone,
  SKILL_TRACKS,
  TRACK_LABEL,
} from "@/components/rep/format";

/** A candidate as a recruiter sees them (FR-30/31): profile, skills, showcased reps only. */
export function CandidateProfile({ candidateId }: { candidateId: string }) {
  const trpc = useTRPC();
  const query = useQuery(trpc.candidate.getProfile.queryOptions({ candidateId }));

  if (query.isLoading) return <Centered>Loading candidate…</Centered>;
  if (query.isError || !query.data) {
    const code = query.error?.data?.code;
    return (
      <Centered>
        {code === "FORBIDDEN"
          ? "Candidate profiles need recruiter access."
          : "This candidate isn't available."}
      </Centered>
    );
  }

  const { profile, reps } = query.data;
  const skills = profile.skillProfile;

  return (
    <div className="mx-auto max-w-4xl px-8 py-10">
      <Link href="/candidates" className="text-sm text-muted-foreground hover:text-foreground">
        ← Candidates
      </Link>

      <header className="mt-3 flex items-center gap-4">
        <Avatar src={profile.avatarUrl} name={profile.name ?? "Candidate"} className="size-16" />
        <div>
          <h1 className="text-2xl font-bold tracking-tight">{profile.name ?? "Unnamed candidate"}</h1>
          {profile.headline && <p className="mt-0.5 text-muted-foreground">{profile.headline}</p>}
          <div className="mt-2 flex flex-wrap gap-1.5">
            {profile.targetRole && <Badge variant="brand">{profile.targetRole}</Badge>}
            {profile.experienceLevel && (
              <Badge variant="secondary">{EXPERIENCE_LABEL[profile.experienceLevel]}</Badge>
            )}
            {profile.availability && (
              <Badge variant={profile.availability === "OPEN" ? "success" : "outline"}>
                {AVAILABILITY_LABEL[profile.availability]}
              </Badge>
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
            {skills?.repsCount ?? 0} scored reps
            {skills?.lastRepAt ? ` · active ${formatRelative(skills.lastRepAt)}` : ""}
          </span>
        </div>
        <div className="mt-3 grid grid-cols-2 gap-4 sm:grid-cols-4">
          {SKILL_TRACKS.map((t) => (
            <Card key={t.key}>
              <CardContent className="pt-6">
                <div className="text-3xl font-semibold tabular-nums">{skills?.[t.key] ?? 0}</div>
                <div className="mt-1 text-sm text-muted-foreground">{t.label}</div>
              </CardContent>
            </Card>
          ))}
        </div>
        <p className="mt-3 text-xs text-muted-foreground">
          Rolling averages across all of this candidate&apos;s AI-scored reps.
        </p>
      </section>

      <section className="mt-10">
        <h2 className="text-sm font-medium text-muted-foreground">Shared reps</h2>
        <ul className="mt-3 divide-y rounded-lg border">
          {reps.map((rep) => (
            <li key={rep.sessionId}>
              <Link
                href={`/candidates/${profile.id}/reps/${rep.sessionId}`}
                className="flex items-center justify-between gap-4 px-4 py-3 hover:bg-muted/30"
              >
                <div className="min-w-0">
                  <div className="truncate text-sm font-medium">{rep.scenario?.title ?? "Open roleplay"}</div>
                  <div className="text-xs text-muted-foreground">
                    {rep.scenario ? `${TRACK_LABEL[rep.scenario.track] ?? rep.scenario.track} · ` : ""}
                    {formatDate(rep.createdAt)}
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
      </section>
    </div>
  );
}

function Centered({ children }: { children: React.ReactNode }) {
  return <div className="mx-auto max-w-4xl px-8 py-20 text-center text-muted-foreground">{children}</div>;
}
