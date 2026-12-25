import { describe, expect, it } from "vitest";
import { SUPPORT_HIDE_MS, supportBandHidden, supportHiddenUntil } from "./support-links.js";

describe("support band", () => {
  const now = 1_800_000_000_000;

  it("stays hidden for 30 days after ×", () => {
    const saved = supportHiddenUntil(now);
    expect(Number(saved) - now).toBe(SUPPORT_HIDE_MS);
    expect(supportBandHidden(saved, now + SUPPORT_HIDE_MS - 1)).toBe(true);
    expect(supportBandHidden(saved, now + SUPPORT_HIDE_MS)).toBe(false);
  });

  it("shows without a saved time or with a broken one", () => {
    expect(supportBandHidden(null, now)).toBe(false);
    expect(supportBandHidden("soon", now)).toBe(false);
  });
});
