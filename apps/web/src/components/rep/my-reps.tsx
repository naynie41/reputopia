"use client";

import Link from "next/link";
import { useInfiniteQuery } from "@tanstack/react-query";
import type { inferRouterOutputs } from "@trpc/server";
import type { AppRouter } from "@/server/trpc/root";
import { useTRPC } from "@/trpc/client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { clock, formatDate, scoreTone, TRACK_LABEL, VISIBILITY_LABEL } from "./format";

type RepItem = inferRouterOutputs<AppRouter>["rep"]["list"]["items"][number];

const PAGE_SIZE = 20;

/** "My Reps" (FR-25): every call, newest first, with score + who can see it. */
export function MyReps() {
  const trpc = useTRPC();
  const reps = useInfiniteQuery(
    trpc.rep.list.infiniteQueryOptions(
      { limit: PAGE_SIZE },
      { getNextPageParam: (last) => last.nextCursor },
    ),
  );

  const items = reps.data?.pages.flatMap((p) => p.items) ?? [];

  return (
    <div className="mx-auto max-w-5xl px-8 py-10">
      <header className="flex items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">My reps</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Every roleplay you&apos;ve done. Open a rep to review it or choose who can see it.
          </p>
        </div>
        <Button asChild>
          <Link href="/roleplays">Find a match</Link>
        </Button>
      </header>

      {reps.isLoading ? (
        <p className="mt-10 text-sm text-muted-foreground">Loading your reps…</p>
      ) : reps.isError ? (
        <p className="mt-10 text-sm text-muted-foreground">We couldn&apos;t load your reps.</p>
      ) : items.length === 0 ? (
        <div className="mt-8 rounded-lg border border-dashed p-10 text-center">
          <p className="font-medium">No reps yet</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Your calls appear here once you&apos;ve done one. Join the queue to get matched.
          </p>
        </div>
      ) : (
        <>
          <div className="mt-6 overflow-hidden rounded-lg border">
            <table className="w-full text-sm">
              <thead className="bg-muted/50 text-left text-xs text-muted-foreground">
                <tr>
                  <th className="px-4 py-2.5 font-medium">Scenario</th>
                  <th className="px-4 py-2.5 font-medium">Role</th>
                  <th className="px-4 py-2.5 font-medium">Date</th>
                  <th className="px-4 py-2.5 text-right font-medium">Score</th>
                  <th className="px-4 py-2.5 font-medium">Status</th>
                  <th className="px-4 py-2.5 font-medium">Visibility</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {items.map((rep) => (
                  <RepRow key={rep.sessionId} rep={rep} />
                ))}
              </tbody>
            </table>
          </div>
          {reps.hasNextPage && (
            <div className="mt-4 flex justify-center">
              <Button
                variant="outline"
                disabled={reps.isFetchingNextPage}
                onClick={() => reps.fetchNextPage()}
              >
                {reps.isFetchingNextPage ? "Loading…" : "Load more"}
              </Button>
            </div>
          )}
        </>
      )}
    </div>
  );
}

function RepRow({ rep }: { rep: RepItem }) {
  const isSeller = rep.role === "seller";
  const title = rep.scenario?.title ?? "Open roleplay";
  return (
    <tr className="hover:bg-muted/30">
      <td className="px-4 py-3">
        {isSeller ? (
          <Link href={`/reps/${rep.sessionId}`} className="font-medium hover:underline">
            {title}
          </Link>
        ) : (
          <span className="font-medium">{title}</span>
        )}
        <div className="text-xs text-muted-foreground">
          {rep.scenario ? (TRACK_LABEL[rep.scenario.track] ?? rep.scenario.track) : "No scenario"}
          {rep.durationS !== null && ` · ${clock(rep.durationS)}`}
        </div>
      </td>
      <td className="px-4 py-3 text-muted-foreground">{isSeller ? "Seller" : "Counterpart"}</td>
      <td className="px-4 py-3 whitespace-nowrap text-muted-foreground">{formatDate(rep.createdAt)}</td>
      <td className="px-4 py-3 text-right">
        {rep.overall !== null ? (
          <Badge variant={scoreTone(rep.overall)} className="tabular-nums">
            {rep.overall}
          </Badge>
        ) : (
          <span className="text-muted-foreground">—</span>
        )}
      </td>
      <td className="px-4 py-3 text-muted-foreground">{statusLabel(rep)}</td>
      <td className="px-4 py-3 text-muted-foreground">
        {rep.visibility ? VISIBILITY_LABEL[rep.visibility] : "—"}
      </td>
    </tr>
  );
}

function statusLabel(rep: RepItem): string {
  if (rep.role === "counterpart") return "Not scored (counterpart)";
  if (rep.sessionStatus === "LIVE") return "In progress";
  switch (rep.scoreStatus) {
    case "COMPLETE":
      return "Scored";
    case "FAILED":
      return "Scoring failed";
    case "PENDING":
    case "PROCESSING":
      return "Analyzing";
    default:
      return "Awaiting analysis";
  }
}
