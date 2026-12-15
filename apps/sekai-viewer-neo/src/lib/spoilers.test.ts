import { describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({ hideSpoilers: true }));
vi.mock("#lib/prefs/prefs.svelte.js", () => ({ prefs: { current: state } }));

const { isHiddenSpoiler, withoutSpoilers } = await import("./spoilers.js");

describe("spoilers", () => {
  const now = 1_000;
  it("hides cards and songs released after now while the setting is on", () => {
    expect(isHiddenSpoiler({ releaseAt: 2_000 }, now)).toBe(true);
    expect(isHiddenSpoiler({ publishedAt: 2_000 }, now)).toBe(true);
    expect(isHiddenSpoiler({ releaseAt: 500 }, now)).toBe(false);
    expect(isHiddenSpoiler({ startAt: 2_000 }, now)).toBe(false);
    expect(isHiddenSpoiler({ releaseAt: null }, now)).toBe(false);
  });

  it("shows everything when the setting is off", () => {
    state.hideSpoilers = false;
    expect(isHiddenSpoiler({ releaseAt: 2_000 }, now)).toBe(false);
    expect(withoutSpoilers([{ releaseAt: Date.now() + 60_000 }])).toHaveLength(1);
    state.hideSpoilers = true;
  });
});
