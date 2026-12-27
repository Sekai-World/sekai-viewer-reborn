// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from "@testing-library/svelte";
import { afterEach, expect, it, vi } from "vitest";
import type { watchThumbnail as watch } from "#lib/components/content/thumbnail-queue.js";
import type { CardListItem } from "#lib/server/loaders/cards.js";
import type { NowSong } from "#lib/server/loaders/now.js";
import HomeDiscovery from "./HomeDiscovery.svelte";

const { oshi, watchThumbnail, openLayer, loadCardIndex, toggleWanted } = vi.hoisted(() => ({
  oshi: new Array<number>(),
  openLayer: vi.fn(),
  loadCardIndex: vi.fn<(region: string) => CardListItem[] | null>(() => []),
  toggleWanted: vi.fn(),
  watchThumbnail: vi.fn<typeof watch>(() => () => {})
}));
vi.mock("#lib/components/content/thumbnail-queue.js", () => ({ watchThumbnail }));
vi.mock("#lib/local/local-store.svelte.js", () => ({
  local: {
    loaded: true,
    data: { oshi, reading: {} },
    account: () => ({ data: { owned: [] }, isWanted: () => false, toggleWanted })
  }
}));
vi.mock("../me/me-api.svelte.js", () => ({
  useCardIndex: (region: () => string | null) => {
    const server = region();
    const cards = server ? loadCardIndex(server) : null;
    return { cards, failed: server !== null && cards === null };
  }
}));
vi.mock("#lib/prefs/prefs.svelte.js", () => ({ prefs: { level: "off" } }));
vi.mock("#lib/i18n/context.js", () => ({
  useText: () => () => ({
    locale: "en",
    t: (key: string) => key,
    f: (key: string, values: { date?: string }) =>
      key === "now.oshi.birthday" ? `BD · ${values.date}` : key
  })
}));
vi.mock("#lib/layers/controller.js", () => ({ openHref: vi.fn(), openLayer }));
vi.mock("#lib/prefs/view-url.js", () => ({ viewHref: (url: string) => url }));
vi.mock("$app/navigation", () => ({ preloadData: async () => ({}) }));

afterEach(() => {
  cleanup();
  oshi.length = 0;
  vi.restoreAllMocks();
  vi.clearAllMocks();
  vi.unstubAllGlobals();
});

const now = Date.UTC(2026, 11, 24);
const data = {
  now,
  current: null,
  upcomingEvents: [],
  upcomingCards: [],
  currentGachas: [],
  region: "tw" as const,
  birthdays: [{ characterId: 1, month: 12, day: 24, daysLeft: 0, at: now }],
  bonus: { characters: [1], attr: null, rarity: [], deck: [] },
  recentCards: [],
  recentSongs: []
};
const props = { data, eventLive: true, sections: ["oshi", "cards", "songs", "guide"] };
const link = (name: string) => screen.getByRole("link", { name });
const card: CardListItem = {
  id: 12,
  prefix: "First light",
  characterId: 1,
  assetBundleName: "card_12",
  rarity: "rarity_4",
  attr: null,
  initialTrained: false,
  releaseAt: now,
  skillKind: null,
  supportUnit: null
};
const song: NowSong = {
  id: 34,
  title: "Morning",
  assetBundleName: "jacket_34",
  assetServer: "jp",
  publishedAt: now
};

function stubResizeObserver() {
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe = vi.fn();
      unobserve = vi.fn();
      disconnect = vi.fn();
    }
  );
}

it("keeps the JP birthday date in both views when midnight falls on the previous UTC day", async () => {
  stubResizeObserver();
  const warn = vi.spyOn(console, "warn");
  oshi.push(1, 2);
  render(HomeDiscovery, {
    ...props,
    data: {
      ...data,
      region: "jp",
      birthdays: [{ ...data.birthdays[0], at: Date.UTC(2026, 11, 23, 15) }]
    }
  });
  const birthday = screen.getByRole("link", { name: /now.oshi.kind.birthday/ });
  expect(within(birthday).getByText("12/24")).toBeTruthy();
  await fireEvent.click(screen.getByRole("radio", { name: "character.1" }));
  expect(screen.getByText("BD · 12/24")).toBeTruthy();
  // Switching immediately removes the birthday row while its CharacterTag is still fitting.
  expect(warn).not.toHaveBeenCalled();
});

function renderOshiPanel(ids: number[]) {
  oshi.push(...ids);
  stubResizeObserver();
  const fetchCard = vi.fn();
  vi.stubGlobal("fetch", fetchCard);
  loadCardIndex.mockReturnValueOnce([
    card,
    { ...card, id: 13, characterId: 26, prefix: "Last light" }
  ]);
  render(HomeDiscovery, {
    ...props,
    sections: ["oshi"],
    data: {
      ...data,
      recentSongs: [{ ...song, vocalCharacterIds: [1, 26] }],
      upcomingCards: [{ ...card, id: 14, characterId: 26, prefix: "Sunset", releaseAt: now + 1000 }]
    }
  });
  return fetchCard;
}

it("links both oshi highlights, shared songs and unreleased cards", async () => {
  const fetchCard = renderOshiPanel([1, 26]);
  expect(link("Last light").getAttribute("href")).toBe("/card/tw/13");
  const sharedSong = screen.getByRole("link", { name: /Morning/ });
  expect(sharedSong.getAttribute("href")).toBe("/music/tw/34");
  expect(within(sharedSong).getAllByRole("img")).toHaveLength(2);
  const future = screen.getByRole("link", { name: /Sunset/ });
  expect(future.getAttribute("href")).toBe("/card/tw/14");
  expect(within(future).getByText("spoilers.notOut")).toBeTruthy();
  expect(screen.getByRole("link", { name: /now.oshi.kind.birthday/ }).getAttribute("href")).toBe(
    "/characters?c=1"
  );
  expect(link("layout.viewOshi").getAttribute("href")).toBe("/characters?oshi=1");
  expect((await screen.findByRole("link", { name: /First light/ })).getAttribute("href")).toBe(
    "/card/tw/12"
  );
  expect(fetchCard).not.toHaveBeenCalled();
  expect(toggleWanted).not.toHaveBeenCalled();
});

it("starts with all 26 oshi and keeps keyboard focus while narrowing and restoring the panel", async () => {
  const fetchCard = renderOshiPanel(Array.from({ length: 26 }, (_, index) => index + 1));
  const picker = within(screen.getByRole("radiogroup", { name: "now.oshi.title" }));
  const radios = picker.getAllByRole("radio");
  expect(radios).toHaveLength(27);
  const all = picker.getByRole("radio", { name: "now.oshi.group", checked: true });
  const first = picker.getByRole("radio", { name: "character.1" });
  expect(screen.getByText("Last light")).toBeTruthy();
  expect(screen.getByText("Sunset")).toBeTruthy();
  const details = screen.getByText("now.oshi.details");
  expect(details.closest("details")?.open).toBe(false);
  await fireEvent.click(details);
  const meters = screen.getAllByText("now.oshi.cards");
  expect(meters).toHaveLength(26);
  const lastRow = meters.at(-1)?.closest("li");
  if (!lastRow) throw new Error("Missing last collection row");
  expect(
    within(lastRow)
      .getByRole("link", { name: /character\.26 .*now.oshi.cards/ })
      .getAttribute("href")
  ).toBe("/characters?c=26");
  all.focus();
  await fireEvent.keyDown(all, { key: "ArrowRight" });
  expect(document.activeElement).toBe(first);
  expect(link("character.1").getAttribute("href")).toBe("/characters?c=1");
  expect(screen.queryByText("Last light")).toBeNull();
  expect(screen.queryByText("Sunset")).toBeNull();
  expect(screen.getByText("now.oshi.birthdayToday")).toBeTruthy();
  expect(screen.getByText("now.oshi.bonusYes")).toBeTruthy();
  expect(screen.getByText("now.oshi.missingFour")).toBeTruthy();
  expect(screen.getByText("now.oshi.unread")).toBeTruthy();
  await fireEvent.keyDown(first, { key: "End" });
  const last = picker.getByRole("radio", { name: "character.26", checked: true });
  expect(document.activeElement).toBe(last);
  expect(link("character.26").getAttribute("href")).toBe("/characters?c=26");
  expect(details.closest("details")?.open).toBe(true);
  expect(screen.getByText("now.oshi.bonusNo")).toBeTruthy();
  expect(picker.getByRole("radio", { checked: true })).toBe(last);
  await fireEvent.keyDown(last, { key: "Home" });
  expect(document.activeElement).toBe(all);
  expect(all.getAttribute("aria-checked")).toBe("true");
  expect(link("First light")).toBeTruthy();
  expect(fetchCard).not.toHaveBeenCalled();
  expect(toggleWanted).not.toHaveBeenCalled();
  expect(oshi[0]).toBe(1);
});

it("links the only oshi directly and keeps Want behind the collection disclosure", async () => {
  oshi.push(1);
  loadCardIndex.mockReturnValueOnce([card]);
  render(HomeDiscovery, props);
  expect(screen.queryByRole("radiogroup")).toBeNull();
  expect(link("character.1").getAttribute("href")).toBe("/characters?c=1");
  expect(screen.queryByText("now.oshi.activity")).toBeNull();
  await fireEvent.click(screen.getByText("now.oshi.details"));
  await fireEvent.click(screen.getByRole("button", { name: "now.oshi.want" }));
  expect(toggleWanted).toHaveBeenCalledWith(12);
  await fireEvent.click(screen.getByRole("button", { name: "now.oshi.pick" }));
  expect(openLayer).toHaveBeenCalledWith("oshi");
});

it("keeps highlights available when the card index fails", () => {
  oshi.push(1);
  loadCardIndex.mockReturnValueOnce(null);
  render(HomeDiscovery, {
    ...props,
    sections: ["oshi"],
    data: { ...data, recentSongs: [{ ...song, vocalCharacterIds: [1] }] }
  });
  expect(screen.getByText("now.oshi.failed")).toBeTruthy();
  expect(screen.getByRole("link", { name: /Morning/ }).getAttribute("href")).toBe("/music/tw/34");
  expect(screen.queryByText("now.oshi.latest")).toBeNull();
});

it("offers a manual choice without fetching or opening a sheet on arrival", async () => {
  const fetchCard = vi.fn();
  vi.stubGlobal("fetch", fetchCard);
  const { container } = render(HomeDiscovery, props);
  expect(screen.getAllByRole("region")).toHaveLength(1);
  expect(openLayer).not.toHaveBeenCalled();
  expect(loadCardIndex).not.toHaveBeenCalled();
  expect(fetchCard).not.toHaveBeenCalled();
  expect(oshi).toEqual([]);
  await fireEvent.click(screen.getByRole("button", { name: "now.oshi.pick" }));
  expect(openLayer).toHaveBeenCalledWith("oshi");
  const details = container.querySelector("details");
  expect(details?.open).toBe(false);
  await fireEvent.click(screen.getByText("now.discover.guide"));
  expect(details?.open).toBe(true);
  expect(link("nav.characters").getAttribute("href")).toBe("/characters");
  expect(link("library.cat.cards").getAttribute("href")).toBe("/library?cat=cards");
  expect(link("library.cat.songs").getAttribute("href")).toBe("/library?cat=songs");
});

it("does not load a saved oshi when the panel is hidden", () => {
  oshi.push(1);
  const fetchCard = vi.fn();
  vi.stubGlobal("fetch", fetchCard);
  render(HomeDiscovery, { ...props, sections: ["guide"] });
  expect(screen.queryByRole("region")).toBeNull();
  expect(fetchCard).not.toHaveBeenCalled();
  expect(loadCardIndex).not.toHaveBeenCalled();
});

it("mounts only the requested discovery panels in keyboard order", async () => {
  const { rerender } = render(HomeDiscovery, {
    ...props,
    data: { ...data, recentCards: [card], recentSongs: [song] },
    sections: ["guide"]
  });
  expect(screen.queryByRole("region")).toBeNull();
  expect(watchThumbnail).not.toHaveBeenCalled();
  await rerender({ sections: ["songs", "oshi", "cards"] });
  expect(screen.queryByText("now.discover.guide")).toBeNull();
  expect(screen.getAllByRole("heading").map((node) => node.textContent)).toEqual([
    "now.discover.recentSongs",
    "now.oshi.title",
    "now.discover.recentCards"
  ]);
  await rerender({ sections: ["cards"] });
  expect(screen.queryByText(song.title)).toBeNull();
  expect(screen.queryByRole("button")).toBeNull();
  expect(link(card.prefix)).toBeTruthy();
});

it("links each queued thumbnail and catalogue independently on the active server", async () => {
  const { rerender } = render(HomeDiscovery, {
    ...props,
    data: { ...data, recentCards: [card], recentSongs: [song] }
  });
  for (const [name, href] of [
    [card.prefix, "/card/tw/12"],
    [song.title, "/music/tw/34"]
  ]) {
    const item = link(name);
    expect(item.getAttribute("href")).toBe(href);
    expect(watchThumbnail.mock.calls.some(([img]) => item.contains(img))).toBe(true);
  }
  expect(link("unitPage.allCards").getAttribute("href")).toBe("/library?cat=cards");
  expect(link("unitPage.allSongs").getAttribute("href")).toBe("/library?cat=songs");
  await rerender({ data: { ...data, recentSongs: [song] } });
  expect(screen.queryByText("now.discover.recentCards")).toBeNull();
  expect(
    within(screen.getByRole("region", { name: "now.discover.recentSongs" })).getByText(song.title)
  ).toBeTruthy();
  await rerender({ data: { ...data, recentCards: [card] } });
  expect(screen.queryByText("now.discover.recentSongs")).toBeNull();
  expect(link(card.prefix)).toBeTruthy();
});
