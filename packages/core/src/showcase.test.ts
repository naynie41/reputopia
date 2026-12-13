import { describe, expect, it } from "vitest";
import {
  canViewRep,
  hasRecruiterAccess,
  orgRoleFromClerk,
  REP_VISIBILITIES,
  repVisibilityScope,
  type RepViewer,
} from "./showcase";
import { trackScoresFromDimensions } from "./scoring/aggregate";

const owner: RepViewer = { userId: "owner", recruiterAccess: false };
const peer: RepViewer = { userId: "peer", recruiterAccess: false };
const recruiter: RepViewer = { userId: "rec", recruiterAccess: true };

describe("canViewRep", () => {
  it("lets the owner see their own rep at every visibility", () => {
    for (const visibility of REP_VISIBILITIES) {
      expect(canViewRep({ viewer: owner, ownerId: "owner", visibility })).toBe(true);
    }
  });

  it("never shows a PRIVATE rep to anyone but the owner, recruiters included", () => {
    for (const viewer of [recruiter, peer, null]) {
      expect(canViewRep({ viewer, ownerId: "owner", visibility: "PRIVATE" })).toBe(false);
    }
  });

  it("shows SHOWCASE reps to recruiter access only", () => {
    expect(canViewRep({ viewer: recruiter, ownerId: "owner", visibility: "SHOWCASE" })).toBe(true);
    expect(canViewRep({ viewer: peer, ownerId: "owner", visibility: "SHOWCASE" })).toBe(false);
    expect(canViewRep({ viewer: null, ownerId: "owner", visibility: "SHOWCASE" })).toBe(false);
  });

  it("shows PUBLIC reps to anyone, signed in or not", () => {
    for (const viewer of [recruiter, peer, null]) {
      expect(canViewRep({ viewer, ownerId: "owner", visibility: "PUBLIC" })).toBe(true);
    }
  });
});

describe("repVisibilityScope", () => {
  it("never lists PRIVATE reps, and agrees with canViewRep for non-owners", () => {
    for (const viewer of [owner, peer, recruiter, null]) {
      const scope = repVisibilityScope(viewer, "owner");
      expect(scope).not.toContain("PRIVATE");
      if (viewer?.userId !== "owner") {
        for (const v of REP_VISIBILITIES) {
          expect(scope.includes(v)).toBe(canViewRep({ viewer, ownerId: "owner", visibility: v }));
        }
      }
    }
    expect(repVisibilityScope(recruiter, "owner")).toEqual(["SHOWCASE", "PUBLIC"]);
    expect(repVisibilityScope(null, "owner")).toEqual(["PUBLIC"]);
  });
});

describe("hasRecruiterAccess", () => {
  it("requires a recruiter-side org role", () => {
    expect(hasRecruiterAccess({ userRole: "RECRUITER", orgRoles: ["RECRUITER"] })).toBe(true);
    expect(hasRecruiterAccess({ userRole: "RECRUITER", orgRoles: ["MANAGER"] })).toBe(true);
    expect(hasRecruiterAccess({ userRole: "RECRUITER", orgRoles: ["ADMIN"] })).toBe(true);
    expect(hasRecruiterAccess({ userRole: "RECRUITER", orgRoles: [] })).toBe(false);
  });

  it("denies practitioner accounts even if they hold an org role", () => {
    expect(hasRecruiterAccess({ userRole: "PRACTITIONER", orgRoles: ["ADMIN"] })).toBe(false);
    expect(hasRecruiterAccess({ userRole: "PRACTITIONER", orgRoles: ["RECRUITER"] })).toBe(false);
  });
});

describe("orgRoleFromClerk", () => {
  it("maps Clerk org roles", () => {
    expect(orgRoleFromClerk("org:admin")).toBe("ADMIN");
    expect(orgRoleFromClerk("org:manager")).toBe("MANAGER");
    expect(orgRoleFromClerk("org:member")).toBe("RECRUITER");
  });
});

describe("trackScoresFromDimensions", () => {
  it("maps track dimensions and leaves missing tracks null", () => {
    const tracks = trackScoresFromDimensions([
      { key: "discovery", score: 72 },
      { key: "closing", score: 55 },
      { key: "talk_ratio", score: 90 },
    ]);
    expect(tracks).toEqual({ discovery: 72, objection: null, dm_setting: null, closing: 55 });
  });
});
