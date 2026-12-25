import { describe, expect, it } from "vitest";
import {
  adsAllowedFor,
  entitlementsOf,
  isLinkProvider,
  isSupporterLevel,
  linksOf,
  runningLevel,
  savedEntitlements,
  ticketsOf,
  type Entitlements
} from "./entitlements.js";

const running = entitlementsOf({
  level: 2,
  until: "2027-01-22T00:00:00.000Z",
  adFree: { until: "2027-01-22T00:00:00.000Z" },
  sources: ["patreon"]
});

describe("adsAllowedFor", () => {
  it("fails closed before initialization or while signed-in entitlements are unresolved", () => {
    expect(
      adsAllowedFor({
        initialized: false,
        signedIn: false,
        entitlementsResolved: false,
        entitlements: null,
        now: 0
      })
    ).toBe(false);
    expect(
      adsAllowedFor({
        initialized: true,
        signedIn: true,
        entitlementsResolved: false,
        entitlements: running,
        now: Date.parse("2027-01-01T00:00:00.000Z")
      })
    ).toBe(false);
  });

  it("allows guest and resolved non-ad-free accounts, but respects ad-free expiry", () => {
    expect(
      adsAllowedFor({
        initialized: true,
        signedIn: false,
        entitlementsResolved: false,
        entitlements: null,
        now: 0
      })
    ).toBe(true);
    expect(
      adsAllowedFor({
        initialized: true,
        signedIn: true,
        entitlementsResolved: true,
        entitlements: entitlementsOf({ level: 0, adFree: { until: null } }),
        now: 0
      })
    ).toBe(true);
    expect(
      adsAllowedFor({
        initialized: true,
        signedIn: true,
        entitlementsResolved: true,
        entitlements: running,
        now: Date.parse("2027-01-01T00:00:00.000Z")
      })
    ).toBe(false);
    expect(
      adsAllowedFor({
        initialized: true,
        signedIn: true,
        entitlementsResolved: true,
        entitlements: running,
        now: Date.parse("2027-01-22T00:00:00.000Z")
      })
    ).toBe(true);
  });
});

const until = "2027-01-22T00:00:00.000Z";
const supporter: Entitlements = {
  level: 3,
  until,
  adFree: { until },
  sources: ["patreon", "ticket"]
};

describe("entitlementsOf", () => {
  it("reads known supporter levels, sources and valid times from sekai-api", () => {
    expect(entitlementsOf({ ...supporter, sources: ["patreon", "new-site", "ticket"] })).toEqual(
      supporter
    );
    expect(entitlementsOf({ level: 0, until: null, adFree: { until: null }, sources: [] })).toEqual(
      { level: 0, until: null, adFree: { until: null }, sources: [] }
    );
    expect(isSupporterLevel(1)).toBe(true);
    expect(isSupporterLevel(4)).toBe(true);
    expect(isSupporterLevel(0)).toBe(false);
    expect(isSupporterLevel("2")).toBe(false);
    expect(isLinkProvider("afdian")).toBe(true);
    expect(isLinkProvider("other")).toBe(false);
  });

  it("refuses invalid answers and drops invalid times or sources", () => {
    for (const value of [null, [], "x", {}, { level: 5 }, { level: "2" }]) {
      expect(entitlementsOf(value)).toBeNull();
    }
    expect(
      entitlementsOf({ level: 2, until: "soon", adFree: { until: 1 }, sources: "ticket" })
    ).toEqual({ level: 2, until: null, adFree: { until: null }, sources: [] });
    expect(entitlementsOf({ level: 1, sources: ["ticket", "kofi", null] })?.sources).toEqual([
      "ticket",
      "kofi"
    ]);
  });
});

describe("ticketsOf", () => {
  it("keeps valid tickets and treats only true as having a code", () => {
    const ticket = { id: "t1", level: 2, days: 31, expiresAt: until, hasCode: false };
    expect(
      ticketsOf({
        tickets: [
          { ...ticket, hasCode: true },
          { ...ticket, level: 9 },
          { ...ticket, expiresAt: "x" },
          { ...ticket, id: 2 },
          { ...ticket, days: "31" },
          null
        ]
      })
    ).toEqual([{ ...ticket, hasCode: true }]);
    expect(ticketsOf({ tickets: [{ ...ticket, hasCode: "yes" }] })).toEqual([ticket]);
    for (const value of [null, {}, { tickets: "x" }]) expect(ticketsOf(value)).toBeNull();
  });
});

describe("linksOf", () => {
  it("keeps known providers, reads linked sites and requires a complete answer", () => {
    expect(
      linksOf({
        available: ["patreon", "kofi", "other"],
        links: [{ provider: "kofi", linkedAt: until }, { provider: "other" }, null]
      })
    ).toEqual({ available: ["patreon", "kofi"], linked: ["kofi"], hidden: false });
    expect(linksOf({ available: [], links: [], hidden: true })).toEqual({
      available: [],
      linked: [],
      hidden: true
    });
    expect(linksOf({ available: [], links: [], hidden: "true" })?.hidden).toBe(false);
    expect(linksOf({ available: ["patreon"] })).toBeNull();
    expect(linksOf({ links: [] })).toBeNull();
    expect(linksOf(null)).toBeNull();
  });
});

describe("runningLevel", () => {
  it("ends with the support", () => {
    expect(runningLevel(supporter, Date.parse(until) - 1)).toBe(3);
    expect(runningLevel(supporter, Date.parse(until))).toBeNull();
    expect(runningLevel({ ...supporter, level: 0 }, 0)).toBeNull();
    expect(runningLevel({ ...supporter, until: null }, 0)).toBeNull();
    expect(runningLevel(null, 0)).toBeNull();
  });
});

describe("savedEntitlements", () => {
  it("only answers the account they were saved for", () => {
    const raw = JSON.stringify({ sub: "u1", ...supporter });
    expect(savedEntitlements(raw, "u1")).toEqual(supporter);
    expect(savedEntitlements(raw, "u2")).toBeNull();
    expect(savedEntitlements("{", "u1")).toBeNull();
    expect(savedEntitlements("", "u1")).toBeNull();
    expect(savedEntitlements(null, "u1")).toBeNull();
  });
});
