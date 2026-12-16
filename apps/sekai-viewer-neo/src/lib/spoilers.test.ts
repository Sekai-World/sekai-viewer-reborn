import { describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({ hideSpoilers: true }));
vi.mock("#lib/prefs/prefs.svelte.js", () => ({ prefs: { current: state } }));

const {
  checksJpFirst,
  eventHiddenUntil,
  hiddenUntil,
  isHiddenSpoiler,
  isJpFirst,
  jpFirstTarget,
  unreleasedUntil
} = await import("./spoilers.js");

describe("spoilers", () => {
  const now = 1_000;

  it("shows only the release date of cards, songs and costumes still ahead", () => {
    expect(hiddenUntil({ releaseAt: 2_000 }, now)).toBe(2_000);
    expect(hiddenUntil({ publishedAt: 3_000 }, now)).toBe(3_000);
    expect(hiddenUntil({ releaseAt: 500 }, now)).toBeNull();
    expect(hiddenUntil({ releaseAt: 1_000 }, now)).toBeNull();
    expect(hiddenUntil({ startAt: 2_000 }, now)).toBeNull();
    expect(hiddenUntil({ releaseAt: null }, now)).toBeNull();
    expect(hiddenUntil(null, now)).toBeNull();
    expect(isHiddenSpoiler({ releaseAt: 2_000 }, now)).toBe(true);
  });

  it("treats an event as public from its start", () => {
    expect(eventHiddenUntil({ startAt: 2_000 }, now)).toBe(2_000);
    expect(eventHiddenUntil({ startAt: 900 }, now)).toBeNull();
    expect(eventHiddenUntil({ startAt: null }, now)).toBeNull();
  });

  it("shows everything when the setting is off", () => {
    state.hideSpoilers = false;
    expect(hiddenUntil({ releaseAt: 2_000 }, now)).toBeNull();
    expect(eventHiddenUntil({ startAt: 2_000 }, now)).toBeNull();
    expect(unreleasedUntil(2_000, false, now)).toBeNull();
    state.hideSpoilers = true;
  });

  it("finds the card, event or song of a JP page", () => {
    expect(jpFirstTarget("/card/jp/1501")).toEqual({ kind: "card", id: 1501 });
    expect(jpFirstTarget("/event/jp/228")).toEqual({ kind: "event", id: 228 });
    expect(jpFirstTarget("/music/jp/797/")).toEqual({ kind: "music", id: 797 });
    expect(jpFirstTarget("/story/jp/event/228-3")).toEqual({ kind: "event", id: 228 });
    expect(jpFirstTarget("/story/jp/card/1501-1")).toEqual({ kind: "card", id: 1501 });
    expect(jpFirstTarget("/card/tw/1501")).toBeNull();
    expect(jpFirstTarget("/gacha/jp/4000")).toBeNull();
    expect(jpFirstTarget("/story/jp/unit/3-1")).toBeNull();
  });

  it("checks JP pages only on another server with the switch on", () => {
    const target = { kind: "card", id: 1 } as const;
    expect(checksJpFirst(target, "tw", true)).toBe(true);
    expect(checksJpFirst(target, "jp", true)).toBe(false);
    expect(checksJpFirst(target, "tw", false)).toBe(false);
    expect(checksJpFirst(null, "tw", true)).toBe(false);
  });

  it("calls content Japan-first until it is out on the chosen server", () => {
    expect(isJpFirst(null, now)).toBe(true);
    expect(isJpFirst(2_000, now)).toBe(true);
    expect(isJpFirst(500, now)).toBe(false);
  });
});
