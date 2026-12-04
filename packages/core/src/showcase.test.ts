import { describe, expect, it } from "vitest";
import { canViewRep, visibleRepVisibilities } from "./showcase";
import { trackScoresFromDimensions } from "./scoring/aggregate";

const owner = { id: "owner", role: "PRACTITIONER" as const };
const peer = { id: "peer", role: "PRACTITIONER" as const };
const recruiter = { id: "rec", role: "RECRUITER" as const };
const manager = { id: "mgr", role: "MANAGER" as const };

describe("canViewRep", () => {
  it("lets the owner see their own rep at every visibility", () => {
    for (const visibility of ["PRIVATE", "SHOWCASE", "PUBLIC"] as const) {
      expect(canViewRep({ viewer: owner, ownerId: "owner", visibility })).toBe(true);
    }
  });

  it("keeps PRIVATE reps owner-only, including from recruiters", () => {
    expect(canViewRep({ viewer: recruiter, ownerId: "owner", visibility: "PRIVATE" })).toBe(false);
    expect(canViewRep({ viewer: peer, ownerId: "owner", visibility: "PRIVATE" })).toBe(false);
    expect(canViewRep({ viewer: null, ownerId: "owner", visibility: "PRIVATE" })).toBe(false);
  });

  it("shows SHOWCASE reps to recruiter-side users only", () => {
    expect(canViewRep({ viewer: recruiter, ownerId: "owner", visibility: "SHOWCASE" })).toBe(true);
    expect(canViewRep({ viewer: manager, ownerId: "owner", visibility: "SHOWCASE" })).toBe(true);
    expect(canViewRep({ viewer: peer, ownerId: "owner", visibility: "SHOWCASE" })).toBe(false);
    expect(canViewRep({ viewer: null, ownerId: "owner", visibility: "SHOWCASE" })).toBe(false);
  });

  it("shows PUBLIC reps to anyone, signed in or not", () => {
    expect(canViewRep({ viewer: null, ownerId: "owner", visibility: "PUBLIC" })).toBe(true);
    expect(canViewRep({ viewer: peer, ownerId: "owner", visibility: "PUBLIC" })).toBe(true);
  });
});

describe("visibleRepVisibilities", () => {
  it("matches canViewRep for non-owners", () => {
    expect(visibleRepVisibilities(null)).toEqual(["PUBLIC"]);
    expect(visibleRepVisibilities(peer)).toEqual(["PUBLIC"]);
    expect(visibleRepVisibilities(recruiter)).toEqual(["SHOWCASE", "PUBLIC"]);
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
