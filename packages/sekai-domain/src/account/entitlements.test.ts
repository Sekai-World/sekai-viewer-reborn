import { describe, expect, it } from "vitest";
import { adsAllowedFor, entitlementsOf } from "./entitlements.js";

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
