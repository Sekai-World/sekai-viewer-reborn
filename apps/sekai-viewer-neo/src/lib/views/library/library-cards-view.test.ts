// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from "@testing-library/svelte";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { CardListItem } from "#lib/server/loaders/cards.js";
import { parseLibraryQuery } from "./library-query.js";
import LibraryList from "./LibraryList.svelte";

vi.mock("#lib/pending-url.svelte.js", () => ({ pendingUrl: () => null }));
vi.mock("#lib/prefs/prefs.svelte.js", () => ({ prefs: { current: { region: "tw" } } }));
vi.mock("#lib/i18n/context.js", () => ({
  useText: () => () => ({ locale: "en", t: (key: string) => key, f: (key: string) => key })
}));
vi.mock("#lib/local/local-store.svelte.js", () => ({
  local: {
    isOshi: () => false,
    account: (region: string) => ({ isOwned: (id: number) => region === "tw" && id === 1 }),
    inCompare: (id: number) => id === 1,
    isFavoriteCard: (id: number) => id === 1
  }
}));

const key = "neo_library_cards_view";
const card = (id: number): CardListItem => ({
  id,
  prefix: `Card ${id}`,
  characterId: 1,
  assetBundleName: null,
  rarity: "rarity_4",
  initialTrained: false,
  releaseAt: id === 1 ? Date.now() + 86_400_000 : null,
  attr: null,
  skillKind: null,
  supportUnit: null
});
const setup = () =>
  render(LibraryList, {
    catLabel: "Cards",
    data: {
      region: "tw",
      query: parseLibraryQuery(new URLSearchParams("cat=cards")),
      page: { cat: "cards", items: [card(1)], page: 1, total: 2, hasNext: true }
    }
  });
const view = (name: string) => screen.getByRole("radio", { name: `library.view.${name}` });

const viewport = (matches: boolean) => {
  const media = Object.assign(new EventTarget(), { matches });
  vi.stubGlobal("matchMedia", () => media);
  return media;
};
beforeEach(() => {
  viewport(true);
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  localStorage.clear();
});

it("keeps loaded cards and focus when switching by keyboard without fetching again", async () => {
  const request = vi.fn(async () => Response.json({ items: [card(2)], page: 2, hasNext: false }));
  vi.stubGlobal("fetch", request);
  localStorage.setItem(key, "grid");
  setup();
  expect(view("grid").getAttribute("aria-checked")).toBe("true");
  const tile = screen.getByRole("link", {
    name: /Card 1.*card.owned.*card.compare.*card.favorite/
  });
  expect(tile.getAttribute("href")).toBe("/card/tw/1");
  expect(within(tile).getByText("spoilers.notOut")).toBeTruthy();
  expect(within(tile).queryByRole("button")).toBeNull();
  await fireEvent.click(screen.getByRole("button", { name: /content.loadMore/ }));
  await screen.findAllByText("Card 2");
  view("grid").focus();
  await fireEvent.keyDown(view("grid"), { key: "ArrowRight" });
  expect(document.activeElement).toBe(view("table"));
  expect(localStorage.getItem(key)).toBe("table");
  expect(within(screen.getByRole("table")).getByText("Card 2")).toBeTruthy();
  await fireEvent.click(view("grid"));
  expect(screen.queryByRole("table")).toBeNull();
  expect(screen.getAllByText("Card 2")).toHaveLength(1);
  expect(localStorage.getItem(key)).toBe("grid");
  expect(request).toHaveBeenCalledTimes(1);
});

it("restores the saved table after mounting", async () => {
  localStorage.setItem(key, "table");
  setup();
  expect(await screen.findByRole("table")).toBeTruthy();
  expect(view("table").getAttribute("aria-checked")).toBe("true");
});

it("defaults to table for invalid desktop preferences", () => {
  localStorage.setItem(key, "unknown");
  setup();
  expect(view("table").getAttribute("aria-checked")).toBe("true");
});

it("keeps the phone grid and list choice independent of desktop across resizes", async () => {
  const media = viewport(false);
  setup();
  expect(view("grid").getAttribute("aria-checked")).toBe("true");
  await fireEvent.click(view("list"));
  expect(localStorage.getItem(`${key}_mobile`)).toBe("list");
  media.matches = true;
  media.dispatchEvent(new Event("change"));
  expect(await screen.findByRole("table")).toBeTruthy();
  await fireEvent.click(view("grid"));
  media.matches = false;
  media.dispatchEvent(new Event("change"));
  expect(
    (await screen.findByRole("radio", { name: "library.view.list" })).getAttribute("aria-checked")
  ).toBe("true");
  expect(localStorage.getItem(key)).toBe("grid");
});

it("opens songs on their jackets on phones and keeps the composer in list view", async () => {
  viewport(false);
  render(LibraryList, {
    catLabel: "Songs",
    data: {
      region: "tw",
      query: parseLibraryQuery(new URLSearchParams("cat=songs")),
      page: {
        cat: "songs",
        items: [
          {
            id: 2,
            title: "Song",
            composer: "Composer",
            unit: null,
            assetBundleName: null,
            publishedAt: null,
            availableRegions: null,
            levels: [{ difficulty: "master", level: 29, plus: false }],
            masterLevel: 29,
            appendLevel: null,
            vocalCharacterIds: []
          }
        ],
        page: 1,
        total: 101,
        hasNext: true
      }
    }
  });
  expect(view("grid").getAttribute("aria-checked")).toBe("true");
  expect(screen.getByRole("link", { name: /Song/ }).getAttribute("href")).toBe("/music/tw/2");
  expect(screen.getByText("29")).toBeTruthy();
  await fireEvent.click(view("list"));
  expect(screen.getByText("Composer")).toBeTruthy();
  expect(localStorage.getItem("neo_library_songs_view_mobile")).toBe("list");
});

it("keeps banner rows on phones and offers the table and list on desktop", async () => {
  const media = viewport(false);
  render(LibraryList, {
    catLabel: "Events",
    data: {
      region: "tw",
      query: parseLibraryQuery(new URLSearchParams("cat=events")),
      page: { cat: "events", items: [], page: 1, total: 0, hasNext: false }
    }
  });
  expect(screen.queryByRole("radiogroup", { name: "library.view.label" })).toBeNull();
  media.matches = true;
  media.dispatchEvent(new Event("change"));
  await screen.findByRole("radio", { name: "library.view.table" });
  expect(view("table").getAttribute("aria-checked")).toBe("true");
  await fireEvent.click(view("list"));
  expect(localStorage.getItem("neo_library_events_view")).toBe("list");
});

it("allows switching even when storage is blocked", async () => {
  const blocked = () => {
    throw new DOMException("Blocked", "SecurityError");
  };
  vi.spyOn(Storage.prototype, "getItem").mockImplementation(blocked);
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(blocked);
  setup();
  await fireEvent.click(view("grid"));
  expect(screen.queryByRole("table")).toBeNull();
});
