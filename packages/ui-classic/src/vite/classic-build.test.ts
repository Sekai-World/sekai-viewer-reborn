import { describe, expect, it } from "vitest";
import { readClassicBasePath } from "./classic-build.js";

describe("CLASSIC_BASE_PATH", () => {
  it("defaults to the root of the site's own host", () => {
    expect(readClassicBasePath(undefined)).toBe("");
    expect(readClassicBasePath("")).toBe("");
    expect(readClassicBasePath(" / ")).toBe("");
  });

  it("drops a trailing slash and rejects values SvelteKit would refuse", () => {
    expect(readClassicBasePath("/old/classic/")).toBe("/old/classic");
    expect(() => readClassicBasePath("classic")).toThrow();
    expect(() => readClassicBasePath("/a b")).toThrow();
  });
});
