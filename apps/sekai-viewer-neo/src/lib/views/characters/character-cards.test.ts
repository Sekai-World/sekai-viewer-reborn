// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from "@testing-library/svelte";
import { SvelteSet } from "svelte/reactivity";
import { afterEach, expect, it, vi } from "vitest";
import type { CardListItem } from "#lib/server/loaders/cards.js";
import { MoreList } from "../library/more-list.svelte.js";
import CharacterCards from "./CharacterCards.svelte";

const actions = vi.hoisted(() => ({
  currentLayers: vi.fn((): string[] => []),
  openOwnCard: vi.fn(),
  openHref: vi.fn(() => true),
  set: vi.fn(),
  addOwned: vi.fn((ids: number[]) => {
    for (const id of ids) owned.add(id);
    return ids.length;
  })
}));
const owned = new SvelteSet<number>();
const data = { compare: [8], favoriteCards: [7] };
vi.mock("#lib/layers/controller.js", () => actions);
vi.mock("#lib/prefs/view-url.js", () => ({ viewHref: (url: string) => url }));
vi.mock("$app/navigation", () => ({ preloadData: async () => ({}) }));
vi.mock("#lib/local/local-store.svelte.js", () => ({
  local: {
    loaded: true,
    get data() {
      return data;
    },
    set: actions.set,
    account: (region: string) => ({
      isOwned: (id: number) => region === "tw" && owned.has(id),
      addOwned: actions.addOwned
    })
  }
}));
vi.mock("#lib/i18n/context.js", () => ({
  useText: () => () => ({
    locale: "en",
    t: (key: string) => key,
    f: (key: string, { action, count }: { action?: string; count: number }) =>
      [key, action, count].filter((value) => value !== undefined).join(" ")
  })
}));

const card = (id: number): CardListItem => ({
  id,
  prefix: `Card ${id}`,
  characterId: 1,
  assetBundleName: null,
  rarity: "rarity_4",
  initialTrained: false,
  releaseAt: null,
  attr: null,
  skillKind: null,
  supportUnit: null
});
const page = (ids: number[], hasNext = false) => ({
  items: ids.map(card),
  page: 1,
  total: ids.length + Number(hasNext),
  hasNext
});
const setup = (hasNext = false) => {
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    }
  );
  const cards = new MoreList(page([7, 8], hasNext), () => "/more");
  render(CharacterCards, { cards, region: "tw" });
  return cards;
};
const button = (name: string, pressed?: boolean) => screen.getByRole("button", { name, pressed });
const select = async (...ids: number[]) => {
  await fireEvent.click(button("characters.cardsSelect"));
  for (const id of ids) await fireEvent.click(button(`Card ${id}`, false));
};
const noWrites = () => {
  expect(actions.set).not.toHaveBeenCalled();
  expect(actions.addOwned).not.toHaveBeenCalled();
  expect(actions.openOwnCard).not.toHaveBeenCalled();
};
const emptyActions = () => {
  const group = screen.getByRole("group", { name: "characters.cardsActions" });
  const controls = within(group).getAllByRole("button");
  expect(controls).toEqual([
    button("characters.cardsAddOwned"),
    button("characters.cardsAddCompare"),
    button("characters.cardsAddFavorite")
  ]);
  expect(controls.every((control) => control.hasAttribute("disabled"))).toBe(true);
  return group;
};
afterEach(() => {
  cleanup();
  owned.clear();
  data.compare = [8];
  data.favoriteCards = [7];
  vi.clearAllMocks();
  vi.unstubAllGlobals();
});

it("keeps browsing tiles as links, stages changes without writing and discards on Cancel", async () => {
  setup();
  const grid = within(screen.getByRole("list"));
  expect(grid.queryAllByRole("button")).toHaveLength(0);
  await fireEvent.click(grid.getAllByRole("link")[0]!);
  expect(actions.openHref).toHaveBeenCalledWith("/card/tw/7");
  await select();
  expect(grid.queryAllByRole("link")).toHaveLength(0);
  const group = emptyActions();
  await fireEvent.click(button("Card 7", false));
  expect(screen.getByText("characters.cardsSelected 1")).toBeTruthy();
  await fireEvent.click(button("Card 7", true));
  expect(emptyActions()).toBe(group);
  await fireEvent.click(button("Card 8", false));
  await fireEvent.click(button("card.own.cancel"));
  expect(grid.getAllByRole("link")).toHaveLength(2);
  await select();
  expect(screen.getByText("characters.cardsSelected 0")).toBeTruthy();
  noWrites();
});

it("keeps all controls and the first tile mounted across repeated taps and a compare limit", async () => {
  data.compare = [1, 2, 8];
  owned.add(7);
  setup();
  await select();
  const group = emptyActions();
  const controls = within(group).getAllByRole("button");
  for (const control of controls) await fireEvent.click(control);
  const tile = button("Card 7", false);
  await fireEvent.click(tile);
  expect(button("Card 7", true)).toBe(tile);
  expect(button("characters.cardsEditOwned")).toBe(controls[0]);
  expect(button("characters.cardsAddCompare").getAttribute("aria-describedby")).toBe(
    screen.getByText("characters.cardsCompareLimit 3").id
  );
  expect(button("characters.cardsRemoveFavorite")).toBe(controls[2]);
  await fireEvent.click(tile);
  expect(button("Card 7", false)).toBe(tile);
  expect(emptyActions()).toBe(group);
  expect(screen.queryByText("characters.cardsCompareLimit 3")).toBeNull();
  expect(controls[1]?.hasAttribute("aria-describedby")).toBe(false);
  await fireEvent.click(button("Card 8", false));
  expect(button("characters.cardsRemoveCompare")).toBe(controls[1]);
  noWrites();
});

it("adds only missing copies and reports the number added before returning to browsing", async () => {
  owned.add(7);
  setup();
  await select(7, 8);
  noWrites();
  await fireEvent.click(button("characters.cardsAddOwned"));
  expect(actions.addOwned).toHaveBeenCalledWith([8]);
  expect(screen.getByRole("status").textContent).toBe(
    "characters.cardsApplied characters.cardsAddOwned 1"
  );
  expect(screen.getAllByRole("link")).toHaveLength(2);
  await select(7);
  await fireEvent.click(button("characters.cardsEditOwned"));
  expect(actions.openOwnCard).toHaveBeenCalledWith("tw", 7);
  expect([...owned]).toEqual([7, 8]);
  expect(actions.addOwned).toHaveBeenCalledTimes(1);
});

it.each([
  ["cardsAddCompare", "compare", [7, 8], [8, 7]],
  ["cardsAddFavorite", "favoriteCards", [7, 8], [7, 8]],
  ["cardsRemoveCompare", "compare", [8], []],
  ["cardsRemoveFavorite", "favoriteCards", [7], []]
] as const)(
  "%s changes only the requested list and clears the selection",
  async (label, key, ids, next) => {
    setup();
    await select(...ids);
    noWrites();
    await fireEvent.click(button(`characters.${label}`));
    expect(actions.set).toHaveBeenCalledExactlyOnceWith(key, next);
    expect(screen.getByRole("status").textContent).toBe(
      `characters.cardsApplied characters.${label} 1`
    );
    await select();
    emptyActions();
  }
);

it("blocks a comparison that would evict another card, but still allows removal", async () => {
  data.compare = [1, 2, 8];
  setup();
  await select(7, 8);
  const compare = button("characters.cardsAddCompare");
  expect(compare.hasAttribute("disabled")).toBe(true);
  expect(compare.getAttribute("aria-describedby")).toBe(
    screen.getByText("characters.cardsCompareLimit 3").id
  );
  await fireEvent.click(compare);
  noWrites();
  await fireEvent.click(button("Card 7", true));
  await fireEvent.click(button("characters.cardsRemoveCompare"));
  expect(actions.set).toHaveBeenCalledExactlyOnceWith("compare", [1, 2]);
});

it("keeps staged cards while loading another page", async () => {
  const cards = setup(true);
  vi.stubGlobal("fetch", async () => Response.json(page([9])));
  await select(7);
  await fireEvent.click(screen.getByRole("button", { name: /content.loadMore/ }));
  await fireEvent.click(await screen.findByRole("button", { name: "Card 9" }));
  expect(cards.items).toHaveLength(3);
  expect(screen.getByText("characters.cardsSelected 2")).toBeTruthy();
  noWrites();
  await fireEvent.click(button("characters.cardsAddOwned"));
  expect(actions.addOwned).toHaveBeenCalledWith([7, 9]);
});

it("leaves Escape to open layers, then cancels and returns focus to Select", async () => {
  setup();
  await select(7);
  actions.currentLayers.mockReturnValueOnce(["ownCard"]);
  expect(await fireEvent.keyDown(window, { key: "Escape" })).toBe(true);
  button("Card 7", true).focus();
  await fireEvent.keyDown(window, { key: "Escape" });
  expect(document.activeElement).toBe(button("characters.cardsSelect"));
  noWrites();
});
