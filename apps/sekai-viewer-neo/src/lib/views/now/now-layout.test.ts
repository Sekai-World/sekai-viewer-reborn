// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/svelte";
import { toEventSummary } from "@platform/sekai-domain";
import { tick } from "svelte";
import { afterEach, expect, it, vi } from "vitest";
import NowView from "./NowView.svelte";

const { openLayer, loadCardIndex } = vi.hoisted(() => ({
  openLayer: vi.fn(),
  loadCardIndex: vi.fn(async () => [])
}));
vi.mock("#lib/layers/controller.js", () => ({ openLayer, openHref: vi.fn() }));
vi.mock("../me/me-api.svelte.js", () => ({
  loadCardIndex,
  useCardIndex: () => ({ cards: null, failed: false })
}));
vi.mock("#lib/i18n/context.js", () => ({
  useText: () => () => ({ locale: "en", t: (key: string) => key, f: (key: string) => key })
}));
vi.mock("#lib/local/local-store.svelte.js", () => ({
  local: {
    loaded: true,
    account: () => ({ data: { wanted: [], owned: [1], cardDetails: {} } }),
    data: { oshi: [], favoriteSongs: [], lastFind: { query: "cat=cards", label: "Cards" } }
  }
}));
vi.mock("#lib/prefs/prefs.svelte.js", () => ({
  prefs: {
    loaded: true,
    current: {
      layout: {
        desktop: ["news", "lastSeen", "upcoming", "guide", "event"],
        mobile: ["oshi", "favorites", "cards", "songs", "running", "lastSeen", "schedule"]
      }
    }
  }
}));
vi.mock("../about/SupportCard.svelte", () => ({ default: () => {} }));
vi.mock("./NowHero.svelte", () => ({ default: () => {} }));
vi.mock("$app/navigation", () => ({ preloadData: async () => ({}) }));
vi.mock("#lib/prefs/view-url.js", () => ({ viewHref: (url: string) => url }));

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

it("shows the oshi picker once on phones and loads event bonuses only on the enabled desktop", async () => {
  const media = Object.assign(new EventTarget(), { matches: false });
  vi.stubGlobal("matchMedia", () => media);
  const now = Date.UTC(2026, 11, 24);
  vi.setSystemTime(now);
  const current = toEventSummary({
    id: 1,
    name: "Live",
    startAt: now - 1000,
    aggregateAt: now + 60000
  });
  render(NowView, {
    data: {
      region: "jp",
      now,
      current,
      latest: null,
      next: null,
      window: { from: now, to: now },
      bonus: { characters: [], attr: null, deck: [], rarity: [] },
      currentGachas: [],
      nextLive: null,
      lives: [],
      recentCards: [],
      recentSongs: [],
      upcomingEvents: [],
      upcomingGachas: [],
      upcomingCards: [],
      upcomingSongs: [],
      upcomingBirthdays: [],
      windowGachas: [],
      timelineEvents: [],
      birthdays: [],
      thanks: [],
      news: Promise.resolve([]),
      versions: Promise.resolve(null)
    }
  });
  await tick();
  expect(screen.getByRole("heading").textContent).toBe("now.oshi.title");
  expect(screen.getByRole("button", { name: "now.oshi.pick" })).toBeTruthy();
  expect(loadCardIndex).not.toHaveBeenCalled();
  await fireEvent.click(screen.getByRole("button", { name: "layout.editHome" }));
  expect(openLayer).toHaveBeenCalledWith("personalize");
  media.matches = true;
  media.dispatchEvent(new Event("change"));
  await tick();
  expect(screen.getAllByRole("heading").map((node) => node.textContent)).toEqual([
    "now.news.title",
    "now.lastSeen.title",
    "now.upcoming.title"
  ]);
  expect(screen.getByRole("navigation", { name: "now.tile.label" })).toBeTruthy();
  expect(loadCardIndex).toHaveBeenCalledTimes(1);
});
