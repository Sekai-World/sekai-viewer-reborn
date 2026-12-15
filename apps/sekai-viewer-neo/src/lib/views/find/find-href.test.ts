import { describe, expect, it } from "vitest";
import { findHref } from "./find-href.js";

describe("findHref", () => {
  it("is the bare page without conditions", () => {
    expect(findHref({ characters: [], attr: null, rarity: null, q: "  " })).toBe("/find");
  });

  it("puts every condition in the query", () => {
    expect(findHref({ characters: [17, 20], attr: "cute", rarity: "rarity_4", q: " ミク " })).toBe(
      `/find?c=17%2C20&attr=cute&rarity=rarity_4&q=${encodeURIComponent("ミク")}`
    );
  });
});
