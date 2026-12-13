import "server-only";
import type {
  DeterministicMetrics,
  DiarizedTranscript,
  Moment,
  RepVisibility,
  ScoredDimension,
} from "@sr/core";
import type { PrismaClient } from "@sr/db";
import { getSignedPlaybackUrl } from "./r2";

/**
 * The full rep view (score, transcript, signed recording URL). Does NO authorization:
 * call it only after rep-access has authorized the read (authorizeRepRead /
 * authorizeShowcasedRep), and pass the result through.
 */
export async function loadRepPayload(
  db: Pick<PrismaClient, "session" | "score" | "transcript">,
  sessionId: string,
  access: { isOwner: boolean; visibility: RepVisibility },
) {
  const session = await db.session.findUniqueOrThrow({
    where: { id: sessionId },
    select: {
      id: true,
      sellerId: true,
      videoEnabled: true,
      recordingKey: true,
      recordingStatus: true,
      createdAt: true,
      seller: { select: { id: true, name: true, avatarUrl: true, publicProfileEnabled: true } },
    },
  });

  const [score, transcript] = await Promise.all([
    db.score.findUnique({
      where: { sessionId_subjectUserId: { sessionId: session.id, subjectUserId: session.sellerId } },
    }),
    db.transcript.findUnique({ where: { sessionId: session.id } }),
  ]);

  // Short-lived signed URL for the private recording (never served directly). 1h so the
  // player keeps working while the viewer reviews; the URL never leaves this response.
  const recordingUrl = session.recordingKey
    ? await getSignedPlaybackUrl(session.recordingKey, 3600)
    : null;

  return {
    isOwner: access.isOwner,
    visibility: access.visibility,
    createdAt: session.createdAt,
    owner: {
      id: session.seller.id,
      name: session.seller.name,
      avatarUrl: session.seller.avatarUrl,
      publicProfileEnabled: session.seller.publicProfileEnabled,
    },
    status: score?.status ?? "NONE",
    transcriptStatus: transcript?.status ?? "NONE",
    recording: {
      url: recordingUrl,
      status: session.recordingStatus,
      videoEnabled: session.videoEnabled,
    },
    // The JSON columns were written via the @sr/core scoring contract, so casting back
    // to those types is sound and gives the client typed access.
    score: score
      ? {
          overall: score.overall,
          dimensions: (score.dimensionsJson ?? []) as ScoredDimension[],
          deterministic: score.deterministicJson as DeterministicMetrics | null,
          strengths: score.strengths,
          growthAreas: score.growthAreas,
          moments: (score.momentsJson ?? []) as Moment[],
          model: score.model,
          rubricVersion: score.rubricVersion,
          // Internal pipeline errors are for the owner only.
          error: access.isOwner ? score.error : null,
        }
      : null,
    transcript: (transcript?.diarizedJson ?? null) as DiarizedTranscript | null,
    durationS: transcript?.durationS ?? null,
  };
}
