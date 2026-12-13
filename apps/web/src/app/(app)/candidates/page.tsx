import { CandidateSearch } from "@/components/candidates/candidate-search";
import { filtersFromParams } from "@/components/candidates/search-params";

// Recruiter candidate search (PRD FR-29). Auth + onboarding gating is the (app) layout;
// recruiter access (org role) is enforced by the candidate.* procedures. Filters come
// from the URL so a search can be shared or bookmarked.
export default async function CandidatesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return <CandidateSearch initialFilters={filtersFromParams(await searchParams)} />;
}
