import { describe, expect, it } from "vitest";
import { parseIds } from "./me.js";

describe("parseIds", () => {
  it("keeps positive whole IDs once, up to the limit", () => {
    expect(parseIds("3,1,3,x,-2,0,1.5,7", 10)).toEqual([3, 1, 7]);
    expect(parseIds("1,2,3,4", 3)).toEqual([1, 2, 3]);
    expect(parseIds(null, 3)).toEqual([]);
  });
});
