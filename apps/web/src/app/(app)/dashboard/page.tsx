import Link from "next/link";
import { getServerApi } from "@/trpc/server";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Sparkline, TrendChart } from "@/components/dashboard/skill-trend";
import { PublicProfileCard } from "@/components/dashboard/public-profile-card";
import { formatDate, scoreTone, SKILL_TRACKS, TRACK_LABEL } from "@/components/rep/format";

const ROLE_LABEL: Record<string, string> = {
  PRACTITIONER: "Practitioner",
  RECRUITER: "Recruiter",
  MANAGER: "Manager",
  ADMIN: "Admin",
};

export default async function DashboardPage() {
  // Auth + onboarding gating handled by the (app) layout.
  const api = await getServerApi();
  const me = await api.profile.current();
  if (!me) return null;

  const isRecruiterSide =
    me.role === "RECRUITER" || me.role === "MANAGER" || me.role === "ADMIN";
  const org = me.memberships[0]?.organization;

  return (
    <div className="mx-auto max-w-5xl px-8 py-10">
      <div className="flex items-start justify-between gap-4">
        <div className="flex items-center gap-4">
          <Avatar src={me.avatarUrl} name={me.name ?? me.email} className="size-14" />
          <div>
            <h1 className="text-2xl font-bold tracking-tight">
              Welcome{me.name ? `, ${me.name}` : ""}.
            </h1>
            <div className="mt-1 flex items-center gap-2">
              <Badge variant="brand">{ROLE_LABEL[me.role] ?? me.role}</Badge>
              {org && <Badge variant="secondary">{org.name}</Badge>}
            </div>
          </div>
        </div>
        <Button asChild variant="outline">
          <Link href="/profile">Edit profile</Link>
        </Button>
      </div>

      {isRecruiterSide ? (
        <Card className="mt-8">
          <CardHeader>
            <CardTitle>Candidate discovery</CardTitle>
            <CardDescription>
              Filtering candidates by skill score arrives in a later phase. Your organization
              {org ? ` (${org.name})` : ""} is set up and ready.
            </CardDescription>
          </CardHeader>
        </Card>
      ) : (
        <PractitionerDashboard
          userId={me.id}
          skillProfile={me.skillProfile}
          publicProfileEnabled={me.publicProfileEnabled}
        />
      )}
    </div>
  );
}

/** Skill profile, trend, recent reps and sharing (FR-25, FR-27, FR-28). */
async function PractitionerDashboard({
  userId,
  skillProfile,
  publicProfileEnabled,
}: {
  userId: string;
  skillProfile: {
    discovery: number;
    objection: number;
    dmSetting: number;
    closing: number;
    repsCount: number;
  } | null;
  publicProfileEnabled: boolean;
}) {
  const api = await getServerApi();
  const [trend, recent, portfolio] = await Promise.all([
    api.rep.skillTrend(),
    api.rep.list({ limit: 5 }),
    // The owner's own profile view: the reps they've shared, even while the profile is off.
    api.showcase.publicProfile({ userId }),
  ]);

  const repsCount = skillProfile?.repsCount ?? 0;
  const overallPoints = trend.flatMap((p) =>
    p.overall === null ? [] : [{ date: p.date, value: p.overall }],
  );

  return (
    <>
      <section className="mt-8">
        <div className="flex items-baseline justify-between">
          <h2 className="text-sm font-medium text-muted-foreground">Skill profile</h2>
          <span className="text-sm text-muted-foreground">
            {repsCount} scored {repsCount === 1 ? "rep" : "reps"}
          </span>
        </div>
        <div className="mt-3 grid grid-cols-2 gap-4 sm:grid-cols-4">
          {SKILL_TRACKS.map((t) => {
            const values = trend.flatMap((p) => (p[t.key] === null ? [] : [p[t.key] as number]));
            return (
              <Card key={t.key}>
                <CardContent className="space-y-2 pt-6">
                  <div className="text-3xl font-semibold tabular-nums">
                    {repsCount > 0 ? (skillProfile?.[t.key] ?? 0) : "—"}
                  </div>
                  <div className="text-sm text-muted-foreground">{t.label}</div>
                  <Sparkline values={values} />
                </CardContent>
              </Card>
            );
          })}
        </div>
        <p className="mt-3 text-xs text-muted-foreground">
          Rolling average across all your scored reps. Lines show your last {trend.length || "few"} reps.
        </p>
      </section>

      <section className="mt-8 grid gap-6 lg:grid-cols-[1fr_320px]">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Overall score over time</CardTitle>
          </CardHeader>
          <CardContent>
            <TrendChart points={overallPoints} />
          </CardContent>
        </Card>
        <PublicProfileCard
          userId={userId}
          enabled={publicProfileEnabled}
          sharedCount={portfolio.reps.length}
        />
      </section>

      <section className="mt-8">
        <div className="flex items-baseline justify-between">
          <h2 className="text-sm font-medium text-muted-foreground">Recent reps</h2>
          <Link href="/reps" className="text-sm text-muted-foreground hover:text-foreground">
            View all →
          </Link>
        </div>
        {recent.items.length === 0 ? (
          <div className="mt-3 rounded-lg border border-dashed p-8 text-center">
            <p className="font-medium">No reps yet</p>
            <p className="mt-1 text-sm text-muted-foreground">
              Do your first roleplay to start building your skill profile.
            </p>
            <Button asChild className="mt-4">
              <Link href="/roleplays">Find a match</Link>
            </Button>
          </div>
        ) : (
          <ul className="mt-3 divide-y rounded-lg border">
            {recent.items.map((rep) => {
              const body = (
                <div className="flex items-center justify-between gap-4 px-4 py-3">
                  <div className="min-w-0">
                    <div className="truncate text-sm font-medium">
                      {rep.scenario?.title ?? "Open roleplay"}
                    </div>
                    <div className="text-xs text-muted-foreground">
                      {rep.scenario ? `${TRACK_LABEL[rep.scenario.track] ?? rep.scenario.track} · ` : ""}
                      {rep.role === "seller" ? "Seller" : "Counterpart"} · {formatDate(rep.createdAt)}
                    </div>
                  </div>
                  {rep.overall !== null ? (
                    <Badge variant={scoreTone(rep.overall)} className="tabular-nums">
                      {rep.overall}
                    </Badge>
                  ) : (
                    <span className="text-xs text-muted-foreground">
                      {rep.role === "seller" ? "Not scored yet" : "Not scored"}
                    </span>
                  )}
                </div>
              );
              return (
                <li key={rep.sessionId}>
                  {rep.role === "seller" ? (
                    <Link href={`/reps/${rep.sessionId}`} className="block hover:bg-muted/30">
                      {body}
                    </Link>
                  ) : (
                    body
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </>
  );
}
