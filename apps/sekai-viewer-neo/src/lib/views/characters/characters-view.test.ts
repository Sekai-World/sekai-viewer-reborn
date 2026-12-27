// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from "@testing-library/svelte";
import { afterEach, expect, it, vi } from "vitest";
import { navigate } from "#lib/navigate.js";
import { openLayer } from "#lib/layers/controller.js";
import { local } from "#lib/local/local-store.svelte.js";
import { pendingUrl } from "#lib/pending-url.svelte.js";
import type { CharacterPageData } from "#lib/server/loaders/characters.js";
import CharactersView from "./CharactersView.svelte";

vi.mock("#lib/navigate.js", () => ({ navigate: vi.fn() }));
vi.mock("#lib/layers/controller.js", () => ({ openLayer: vi.fn(), openHref: vi.fn() }));
vi.mock("#lib/prefs/prefs.svelte.js", () => ({
  prefs: { current: { region: "tw", layout: { sidebar: ["character:2"], dock: [] } } }
}));
vi.mock("#lib/pending-url.svelte.js", () => ({ pendingUrl: vi.fn(() => null) }));
vi.mock("#lib/components/content/thumbnail-queue.js", () => ({ watchThumbnail: vi.fn() }));
vi.mock("#lib/i18n/context.js", () => ({
  useText: () => () => ({
    locale: "en",
    t: (key: string) => key,
    f: (key: string, values: Record<string, number>) =>
      key === "characters.collection" ? `${values.owned}/${values.total} owned` : key
  })
}));
vi.mock("#lib/local/local-store.svelte.js", () => ({
  local: {
    loaded: true,
    data: { oshi: [2] },
    isOshi: () => false,
    toggleOshi: vi.fn(),
    account: (region: string) => ({ isOwned: (id: number) => region === "tw" && id === 42 })
  }
}));

const current = {
  id: 8,
  name: "Live event",
  bannerCharacterId: 1,
  startAt: null,
  aggregateAt: null,
  closedAt: null,
  assetBundleName: null,
  unit: null,
  eventType: null
};
const data: CharacterPageData = {
  id: 1,
  region: "tw",
  tab: "overview",
  activityUnavailable: false,
  now: Date.UTC(2026, 0, 1),
  rarity: null,
  birthday: null,
  unit: null,
  profile: null,
  hasProfile: false,
  character: null,
  collectionIds: [1, 42],
  cards: {
    items: [
      {
        id: 1,
        characterId: 1,
        prefix: "First card",
        attr: null,
        assetBundleName: null,
        rarity: "rarity_4",
        initialTrained: false,
        releaseAt: null,
        skillKind: null,
        supportUnit: null
      }
    ],
    hasNext: true,
    page: 1,
    total: 2
  },
  songs: [
    {
      id: 9,
      title: "Latest song",
      unit: null,
      composer: null,
      assetBundleName: null,
      publishedAt: null,
      levels: [],
      vocalCharacterIds: [1],
      availableRegions: null,
      masterLevel: null,
      appendLevel: null
    }
  ],
  current,
  events: [current],
  cardStories: [],
  unitChapters: []
};

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

it("links back to the directory and shows regional activity and ownership across all pages", () => {
  render(CharactersView, { data });
  expect(navigate).not.toHaveBeenCalled();
  expect(screen.getByRole("link", { name: "characters.directory" }).getAttribute("href")).toBe(
    "/characters"
  );
  const panel = within(screen.getByRole("tabpanel", { name: "characters.tab.overview" }));
  for (const [name, href] of [
    [/1\/2 owned/, "/characters?c=1&tab=cards"],
    [/First card/, "/card/tw/1"],
    [/Latest song/, "/music/tw/9"],
    [/Live event/, "/event/tw/8"],
    [/characters.story.selfTitle/, "/story/tw/character/1"]
  ] as const) {
    expect(panel.getByRole("link", { name }).getAttribute("href")).toBe(href);
  }
});

it("opens navigation pinning independently of My oshi", async () => {
  render(CharactersView, { data });
  await fireEvent.click(screen.getByRole("button", { name: "layout.pinNav" }));
  expect(openLayer).toHaveBeenCalledWith("pin");
  expect(local.toggleOshi).not.toHaveBeenCalled();
  await fireEvent.click(screen.getByRole("button", { name: "characters.oshi.add" }));
  expect(local.toggleOshi).toHaveBeenCalledWith(1);
  expect(openLayer).toHaveBeenCalledTimes(1);
});

it("hides pinning while switching characters", () => {
  vi.mocked(pendingUrl).mockReturnValue(new URL("https://example.org/characters?c=2"));
  render(CharactersView, { data });
  expect(screen.queryByRole("button", { name: "layout.pinNav" })).toBeNull();
});

it("keeps successful activity sections when songs fail", () => {
  render(CharactersView, { data: { ...data, activityUnavailable: true, songs: null } });
  expect(screen.getByRole("status").textContent).toBe("characters.activityUnavailable");
  const panel = within(screen.getByRole("tabpanel"));
  expect(panel.getByRole("link", { name: /First card/ })).toBeTruthy();
  expect(panel.getByRole("link", { name: /Live event/ })).toBeTruthy();
  expect(screen.getByRole("figure")).toBeTruthy();
});

it.each([true, false])(
  "distinguishes a timeout from empty activity (unavailable: %s)",
  (activityUnavailable) => {
    render(CharactersView, {
      data: {
        ...data,
        activityUnavailable,
        current: null,
        events: [],
        songs: activityUnavailable ? null : [],
        collectionIds: activityUnavailable ? null : [],
        cards: { items: [], total: 0, page: 1, hasNext: false }
      }
    });
    expect(screen.queryByText("characters.activityUnavailable") !== null).toBe(activityUnavailable);
    expect(screen.queryByRole("figure")).toBeNull();
    expect(screen.getByRole("link", { name: /characters.story.selfTitle/ })).toBeTruthy();
  }
);

it("omits unavailable progress and keeps all original tabs addressable", async () => {
  render(CharactersView, { data: { ...data, collectionIds: null } });
  expect(screen.queryByText(/owned/)).toBeNull();
  for (const tab of ["profile", "cards", "songs", "story", "events", "overview"]) {
    await fireEvent.click(screen.getByRole("tab", { name: `characters.tab.${tab}` }));
    expect(navigate).toHaveBeenLastCalledWith(
      tab === "overview" ? "/characters?c=1" : `/characters?c=1&tab=${tab}`,
      { replace: true, reset: false }
    );
  }
});

it.each(["?c=1", "?c=2", "?c=1&tab=invalid"])("selects overview while loading %s", (query) => {
  vi.mocked(pendingUrl).mockReturnValue(new URL(`/characters${query}`, "https://example.org"));
  render(CharactersView, { data: { ...data, tab: "events" } });
  expect(screen.getByRole("tab", { selected: true }).textContent).toBe("characters.tab.overview");
});
