import { RepDetail } from "@/components/rep/rep-detail";

// Review a candidate's showcased rep (FR-31). The read goes through the rep-access
// chokepoint: recruiters only ever get SHOWCASED reps; anything else is "not available".
export default async function CandidateRepPage({
  params,
}: {
  params: Promise<{ userId: string; sessionId: string }>;
}) {
  const { userId, sessionId } = await params;
  return <RepDetail sessionId={sessionId} backHref={`/candidates/${userId}`} backLabel="Candidate" />;
}
