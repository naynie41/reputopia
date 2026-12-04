import { MyReps } from "@/components/rep/my-reps";

// "My Reps" (PRD FR-25). Auth + onboarding gating handled by the (app) layout; the list
// is scoped to the caller in rep.list.
export default function RepsPage() {
  return <MyReps />;
}
