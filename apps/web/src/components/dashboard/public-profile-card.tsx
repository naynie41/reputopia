"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMutation } from "@tanstack/react-query";
import { useTRPC } from "@/trpc/client";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { CopyLinkButton } from "@/components/rep/visibility-control";

/**
 * Shareable public profile toggle (FR-28). Off by default. The profile shows the user's
 * skill scores plus only the reps they've shared: public ones for everyone, and
 * recruiter-only ones for signed-in recruiters.
 */
export function PublicProfileCard({
  userId,
  enabled,
  sharedCount,
}: {
  userId: string;
  enabled: boolean;
  sharedCount: number;
}) {
  const trpc = useTRPC();
  const router = useRouter();
  const toggle = useMutation(
    trpc.showcase.setPublicProfile.mutationOptions({ onSuccess: () => router.refresh() }),
  );
  const on = toggle.isPending && toggle.variables ? toggle.variables.enabled : enabled;
  const path = `/u/${userId}`;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Public profile</CardTitle>
        <CardDescription>
          {on
            ? `Live. Shows your skill scores and ${sharedCount} shared ${sharedCount === 1 ? "rep" : "reps"}.`
            : "Off. Turn it on to get a link you can send to recruiters."}
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-wrap items-center gap-2">
        <Button
          variant={on ? "outline" : "default"}
          size="sm"
          disabled={toggle.isPending}
          onClick={() => toggle.mutate({ enabled: !on })}
        >
          {on ? "Turn off" : "Turn on"}
        </Button>
        {on && (
          <>
            <CopyLinkButton path={path} label="Copy link" />
            <Button asChild variant="ghost" size="sm">
              <Link href={path}>Preview</Link>
            </Button>
          </>
        )}
        {toggle.isError && <p className="w-full text-xs text-destructive">{toggle.error.message}</p>}
      </CardContent>
    </Card>
  );
}
