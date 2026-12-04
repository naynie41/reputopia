import type { Metadata } from "next";
import { RepDetail } from "@/components/rep/rep-detail";
import { PublicShell } from "@/components/public-shell";

// Shareable rep link (PRD FR-5 "public link"). Reachable signed out (see proxy.ts);
// whether this viewer may see the rep is decided by score.getBySession (canViewRep).
// Kept out of search engines: shared with a link, not published.
export const metadata: Metadata = {
  title: "Shared rep · Sales Roleplay",
  robots: { index: false, follow: false },
};

export default async function SharedRepPage({
  params,
}: {
  params: Promise<{ sessionId: string }>;
}) {
  const { sessionId } = await params;
  return (
    <PublicShell>
      <RepDetail sessionId={sessionId} />
    </PublicShell>
  );
}
