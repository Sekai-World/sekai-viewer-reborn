import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  SUPPORT_HIDDEN_KEY,
  SUPPORT_HIDE_MS,
  supportBandHidden,
  supportHiddenUntil
} from "./support-links.js";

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

  it("is read before first paint under the same key", () => {
    const html = readFileSync(new URL("../app.html", import.meta.url), "utf8");
    expect(html).toContain(`readStorage("${SUPPORT_HIDDEN_KEY}")`);
    expect(html).toContain("root.dataset.supportHidden");
  });
});
