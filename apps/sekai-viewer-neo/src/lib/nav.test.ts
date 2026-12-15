import { describe, expect, it } from "vitest";
import { findNavEntry, navIndex } from "./nav.js";

describe("findNavEntry", () => {
  it.each([
    ["/", "now"],
    ["/find", "find"],
    ["/characters/21", "characters"],
    ["/library", "library"],
    ["/me", "me"]
  ])("puts %s under %s", (path, id) => {
    expect(findNavEntry(path)?.id).toBe(id);
  });

  it("matches whole path segments only", () => {
    expect(findNavEntry("/finder")).toBeUndefined();
    expect(navIndex("/healthz")).toBe(-1);
  });
});
