import { describe, expect, it } from "vitest";
import {
  backupFileName,
  backupSettings,
  emptyLocalData,
  isBackup,
  mergeBackup,
  parseStored,
  pushViewed,
  toBackup,
  toggle,
  toggleCompare
} from "./local-data.js";

describe("local data", () => {
  it("toggles lists and keeps three cards to compare", () => {
    expect(toggle([1, 2], 2)).toEqual([1]);
    expect(toggle([1], 3)).toEqual([1, 3]);
    expect(toggleCompare([1, 2, 3], 4)).toEqual([2, 3, 4]);
  });

  it("keeps the newest viewed item once", () => {
    const a = { kind: "card" as const, href: "/card/jp/1", title: "A", at: 1 };
    const b = { kind: "card" as const, href: "/card/jp/2", title: "B", at: 2 };
    expect(pushViewed([a, b], { ...a, at: 3 }).map((item) => item.href)).toEqual([
      "/card/jp/1",
      "/card/jp/2"
    ]);
  });

  it("falls back on malformed stored values", () => {
    expect(parseStored("owned", ["x"])).toEqual([]);
    expect(parseStored("owned", [3, 4])).toEqual([3, 4]);
    expect(parseStored("lastFind", "x")).toBeNull();
    expect(parseStored("reading", [])).toEqual({});
  });

  it("merges a backup without overwriting", () => {
    const current = {
      ...emptyLocalData(),
      oshi: [20],
      owned: [1],
      reading: { a: { line: 5, total: 9, read: false, at: 2 } }
    };
    const backup = toBackup(
      {
        ...emptyLocalData(),
        oshi: [18, 20],
        owned: [2],
        reading: {
          a: { line: 1, total: 9, read: false, at: 1 },
          b: { line: 9, total: 9, read: true, at: 1 }
        }
      },
      {},
      0
    );
    const merged = mergeBackup(current, backup);
    expect(merged.oshi).toEqual([20, 18]);
    expect(merged.owned).toEqual([1, 2]);
    expect(merged.reading.a.line).toBe(5);
    expect(merged.reading.b.read).toBe(true);
    expect(mergeBackup(current, "nonsense")).toBe(current);
  });

  it("recognizes backup files and reads their settings", () => {
    const backup = toBackup(emptyLocalData(), { neo_speed: "fast" }, 0);
    expect(isBackup(JSON.parse(JSON.stringify(backup)))).toBe(true);
    expect(isBackup({ owned: [1] })).toBe(false);
    expect(isBackup(null)).toBe(false);
    expect(backupSettings(backup)).toEqual({ neo_speed: "fast" });
    expect(backupSettings({ settings: { neo_speed: 3 } })).toEqual({});
  });

  it("names a backup by the visitor's date", () => {
    expect(backupFileName(new Date(2026, 11, 5, 23, 59).getTime())).toBe(
      "sekai-viewer-neo-backup-2026-12-05.json"
    );
  });
});
