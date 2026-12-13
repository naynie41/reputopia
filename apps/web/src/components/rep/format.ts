/** Display helpers shared by the portfolio views (My Reps, dashboard, public profile). */

export const TRACK_LABEL: Record<string, string> = {
  DM_SETTING: "DM / Cold setting",
  OBJECTION: "Objection handling",
  DISCOVERY: "Discovery",
  CLOSING: "Closing",
};

/** The four rolling skill tracks, keyed as on SkillProfile / skillTrend points. */
export const SKILL_TRACKS = [
  { key: "discovery", label: "Discovery" },
  { key: "objection", label: "Objection" },
  { key: "dmSetting", label: "DM / Cold" },
  { key: "closing", label: "Closing" },
] as const;
export type SkillTrackKey = (typeof SKILL_TRACKS)[number]["key"];

export function scoreTone(score: number): "success" | "brand" | "secondary" {
  if (score >= 80) return "success";
  if (score >= 60) return "brand";
  return "secondary";
}

/** mm:ss from seconds. */
export function clock(totalSeconds: number): string {
  const s = Math.max(0, Math.round(totalSeconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

const dateFormat = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric" });
export function formatDate(d: Date | string): string {
  return dateFormat.format(new Date(d));
}

export const EXPERIENCE_LABEL: Record<string, string> = {
  STUDENT: "Student",
  JUNIOR: "Junior",
  MID: "Mid-level",
  SENIOR: "Senior",
  LEAD: "Lead",
};

export const AVAILABILITY_LABEL: Record<string, string> = {
  OPEN: "Open to offers",
  PASSIVE: "Open to the right role",
  NOT_LOOKING: "Not looking",
};

const relative = new Intl.RelativeTimeFormat("en-US", { numeric: "auto" });
/** "today", "3 days ago", "2 months ago". */
export function formatRelative(d: Date | string, now = Date.now()): string {
  const days = Math.round((new Date(d).getTime() - now) / 86_400_000);
  if (Math.abs(days) < 30) return relative.format(days, "day");
  if (Math.abs(days) < 365) return relative.format(Math.round(days / 30), "month");
  return relative.format(Math.round(days / 365), "year");
}

export const VISIBILITY_LABEL = {
  PRIVATE: "Private",
  SHOWCASE: "Recruiters",
  PUBLIC: "Public link",
} as const;
