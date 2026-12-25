import { describe, expect, it } from "vitest";
import { rowClass } from "./row.js";

describe("rowClass", () => {
  it("defaults to the large row and preserves the three minimum heights", () => {
    expect(rowClass()).toBe(rowClass("lg"));
    for (const [size, height] of [
      ["md", 12],
      ["lg", 14],
      ["xl", 16]
    ] as const) {
      expect(rowClass(size).split(" ")).toContain(`min-h-${height}`);
    }
  });

  it("adds the hover color to a row that opens something", () => {
    expect(rowClass().split(" ")).not.toContain("hover:text-hi");
    expect(rowClass("lg", true).split(" ")).toContain("hover:text-hi");
  });
});
