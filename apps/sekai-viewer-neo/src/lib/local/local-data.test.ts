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

describe("backup safety", () => {
  it("keeps the cards already in compare when a backup adds more", () => {
    const current = { ...emptyLocalData(), compare: [1, 2, 3] };
    expect(mergeBackup(current, { compare: [4] }).compare).toEqual([1, 2, 3]);
    expect(
      mergeBackup({ ...emptyLocalData(), compare: [1] }, { compare: [4, 5, 6] }).compare
    ).toEqual([1, 4, 5]);
  });

  it("drops malformed entries instead of keeping them", () => {
    const merged = mergeBackup(emptyLocalData(), {
      viewed: [
        { kind: "card", href: "javascript:alert(1)", title: "x", at: 1 },
        { kind: "card", href: "//evil.example/x", title: "x", at: 1 },
        { kind: "card", href: "/card/jp/1", title: "ok", at: 2 }
      ],
      reading: { "event/1/1": null, "event/1/2": { line: 3, total: 10, read: false, at: 5 } },
      ownedAddedAt: { "1": "x", "2": 7 },
      planner: { "jp-1": 4 }
    });
    expect(merged.viewed.map((item) => item.href)).toEqual(["/card/jp/1"]);
    expect(Object.keys(merged.reading)).toEqual(["event/1/2"]);
    expect(merged.ownedAddedAt).toEqual({ "2": 7 });
    expect(merged.planner).toEqual({});
  });
});
