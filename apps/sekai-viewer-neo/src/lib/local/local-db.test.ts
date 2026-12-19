import { describe, expect, it } from "vitest";
import { legacyRows, legacyStorageKey } from "./local-db.js";

describe("local database", () => {
  it("reads what localStorage held before, skipping values that are not JSON", () => {
    const stored: Record<string, string> = {
      [legacyStorageKey("oshi")]: "[3,1]",
      [legacyStorageKey("owned")]: "{broken"
    };
    const storage = { getItem: (key: string) => stored[key] ?? null };
    expect(legacyRows(storage, ["oshi", "owned", "wanted"], 42)).toEqual([
      { key: "oshi", value: [3, 1], updatedAt: 42 }
    ]);
  });
});
