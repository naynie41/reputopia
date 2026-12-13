import { CandidateProfile } from "@/components/candidates/candidate-profile";

// Recruiter view of one candidate (FR-30). candidate.getProfile returns NOT_FOUND unless
// the candidate has a showcased rep, and only ever lists showcased reps.
export default async function CandidatePage({ params }: { params: Promise<{ userId: string }> }) {
  const { userId } = await params;
  return <CandidateProfile candidateId={userId} />;
}
