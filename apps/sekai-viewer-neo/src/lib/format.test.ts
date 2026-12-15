import { describe, expect, it } from "vitest";
import { formatDuration, formatPercent, remaining } from "./format.js";

describe("format", () => {
  it("splits the time left into days and a clock", () => {
    const now = 0;
    expect(remaining(((2 * 24 + 9) * 60 + 41) * 60_000 + 30_000, now)).toEqual({
      days: 2,
      clock: "09:41",
      past: false
    });
    expect(remaining(0, 10).past).toBe(true);
  });

  it("formats durations and rates", () => {
    expect(formatDuration(121)).toBe("2:01");
    expect(formatDuration(null)).toBe("—");
    expect(formatPercent(0.004, "en")).toBe("0.4%");
    expect(formatPercent(0.000033, "en")).toBe("0.0033%");
    expect(formatPercent(0.885, "en")).toBe("88.5%");
  });
});
