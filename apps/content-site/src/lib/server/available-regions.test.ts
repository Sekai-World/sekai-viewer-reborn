import { describe, expect, it } from "vitest";
import { normalizeAvailableRegions } from "./available-regions";

describe("normalizeAvailableRegions", () => {
  it("reads a bare list, then a list under availableRegions or regions, also inside data", () => {
    expect(normalizeAvailableRegions(["jp", "xx", 3, "en"])).toEqual(["jp", "en"]);
    expect(normalizeAvailableRegions({ availableRegions: [], regions: ["tw"] })).toEqual(["tw"]);
    expect(normalizeAvailableRegions({ data: { availableRegions: ["kr", "cn"] } })).toEqual([
      "kr",
      "cn"
    ]);
  });

  it("finds nothing in other shapes", () => {
    expect(normalizeAvailableRegions(null)).toEqual([]);
    expect(normalizeAvailableRegions("jp")).toEqual([]);
    expect(normalizeAvailableRegions({ data: null, regions: "jp" })).toEqual([]);
    expect(normalizeAvailableRegions({ availability: { jp: true } })).toEqual([]);
  });

  it("reads region maps only when asked", () => {
    const payload = {
      data: { availability: { jp: true, en: { available: true }, tw: { exists: true }, kr: false } }
    };
    expect(normalizeAvailableRegions(payload, { regionMaps: true })).toEqual(["jp", "en", "tw"]);
    expect(normalizeAvailableRegions({ regions: { cn: "yes" } }, { regionMaps: true })).toEqual([]);
    expect(normalizeAvailableRegions(payload)).toEqual([]);
  });
});
