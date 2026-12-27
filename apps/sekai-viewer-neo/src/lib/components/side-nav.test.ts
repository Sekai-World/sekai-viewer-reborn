// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/svelte";
import { tick } from "svelte";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { namedPin } from "#lib/prefs/layout.js";
import { sidebarDetail } from "./sidebar-detail.js";

const address = vi.hoisted(() => ({
  current: new URL("https://example.test/"),
  pending: null as URL | null
}));
vi.mock("#lib/layers/controller.js", () => ({ pageUrl: () => address.current }));
vi.mock("#lib/pending-url.svelte.js", () => ({ pendingUrl: () => address.pending }));
const layout = vi.hoisted(() => ({ sidebar: ["now", "library", "characters", "me"] }));
vi.mock("#lib/prefs/prefs.svelte.js", () => ({ prefs: { current: { shortcuts: true, layout } } }));
vi.mock("#lib/i18n/context.js", () => ({ useText: () => () => ({ t: (key: string) => key }) }));

const { default: SideNav } = await import("./SideNav.svelte");
const toggle = () => screen.getByRole("button", { name: "library.categories" });
const link = (name: string) => screen.getByRole("link", { name });

beforeEach(() => {
  layout.sidebar = ["now", "library", "characters", "me"];
  address.current = new URL("https://example.test/");
  address.pending = null;
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    }
  );
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  sessionStorage.clear();
});

it("keeps Library a link and follows pending, retargeted and cancelled navigation", async () => {
  const { rerender } = render(SideNav, { pendingPath: undefined });
  expect(screen.getAllByRole("link").map((a) => a.getAttribute("href"))).toEqual([
    "/",
    "/library",
    "/characters",
    "/me"
  ]);
  expect(screen.queryByRole("button", { name: "layout.more" })).toBeNull();
  expect(link("nav.library").getAttribute("href")).toBe("/library");
  link("nav.library").dispatchEvent(new MouseEvent("mouseover"));
  expect(toggle().getAttribute("aria-expanded")).toBe("false");
  address.pending = new URL("/library?cat=songs&q=sky", address.current);
  await rerender({ pendingPath: "/library" });
  expect(link("nav.library").getAttribute("aria-current")).toBe("page");
  expect(link("library.cat.songs").getAttribute("aria-current")).toBe("page");
  expect(link("library.cat.cards").getAttribute("href")).toContain("q=sky");
  expect(toggle().getAttribute("aria-expanded")).toBe("true");
  await rerender({ pendingPath: "/me" });
  expect(link("nav.me").getAttribute("aria-current")).toBe("page");
  expect(toggle().getAttribute("aria-expanded")).toBe("false");
  await rerender({ pendingPath: undefined });
  expect(link("shared.shell.home").getAttribute("aria-current")).toBe("page");
});

it.each([
  ["/card/jp/12", "cards"],
  ["/music/tw/10/", "songs"],
  ["/player", "songs"],
  ["/event/en/23", "events"],
  ["/gacha/cn/1", "gacha"],
  ["/gacha/kr/2/pool", "gacha"],
  ["/live/jp/3", "live"],
  ["/costume/jp/4", "costumes"],
  ["/mysekai/material/jp/5", "materials"],
  ["/mysekai/fixture/jp/6", "fixtures"],
  ["/unit/jp/light_sound", "characters"],
  ["/model/character-21", "characters"],
  ["/story/jp/event/1-2", "events"],
  ["/story/jp/live/4-1", "live"],
  ["/story/jp/card/3", "cards"],
  ["/story/jp/unit/1-2", "characters"],
  ["/story/jp/character/21", "characters"],
  ["/story/jp/other/1", null],
  ["/card/jp/not-an-id", null],
  ["/library", null],
  ["/support", null]
] as const)("resolves the sidebar context of %s", (path, expected) => {
  expect(sidebarDetail(path)).toBe(expected);
});

it("reveals the detail's category on a direct visit without replacing saved filters", async () => {
  address.current = new URL("https://example.test/card/jp/12?cat=songs&c=21&q=wrong");
  const saved = JSON.stringify({ shared: { characters: [1] }, tabs: { cards: "order=asc" } });
  sessionStorage.setItem("neo_library_tabs", saved);
  render(SideNav);
  await tick();
  expect(link("nav.library").getAttribute("aria-current")).toBe("page");
  expect(toggle().getAttribute("aria-expanded")).toBe("true");
  expect(link("library.cat.cards").getAttribute("aria-current")).toBe("page");
  expect(link("library.cat.cards").getAttribute("href")).toBe("/library?cat=cards&order=asc&c=1");
  expect(sessionStorage.getItem("neo_library_tabs")).toBe(saved);
});

it("follows a pending detail, a new destination after collapse and cancellation", async () => {
  const { rerender } = render(SideNav, { pendingPath: undefined });
  await rerender({ pendingPath: "/event/jp/2" });
  expect(link("library.cat.events").getAttribute("aria-current")).toBe("page");
  toggle().click();
  await tick();
  expect(toggle().getAttribute("aria-expanded")).toBe("false");
  await rerender({ pendingPath: "/gacha/jp/1/pool" });
  expect(link("library.cat.gacha").getAttribute("aria-current")).toBe("page");
  await rerender({ pendingPath: "/model/character-21" });
  expect(link("nav.characters").getAttribute("aria-current")).toBe("page");
  expect(toggle().getAttribute("aria-expanded")).toBe("false");
  await rerender({ pendingPath: undefined });
  expect(link("shared.shell.home").getAttribute("aria-current")).toBe("page");
});

it("prefers a pinned category for details, but never a named search or a character query", async () => {
  layout.sidebar = [
    "cards",
    "library",
    namedPin("find:cat=cards&c=21", "My cards"),
    "character:21"
  ];
  address.current = new URL("https://example.test/card/jp/12?cat=cards&c=21");
  const { rerender } = render(SideNav, { pendingPath: undefined });
  const cards = screen.getAllByRole("link", { name: "library.cat.cards" });
  expect(cards).toHaveLength(2);
  for (const card of cards) expect(card.getAttribute("aria-current")).toBe("page");
  expect(link("My cards").hasAttribute("aria-current")).toBe(false);
  expect(link("nav.library").hasAttribute("aria-current")).toBe(false);
  await rerender({ pendingPath: "/unit/jp/light_sound" });
  expect(link("character.21").hasAttribute("aria-current")).toBe(false);
  expect(screen.getByRole("button", { name: "layout.more" }).getAttribute("aria-current")).toBe(
    "true"
  );
});

it("keeps canonical keys after reordering and expands Library for an exact shortcut", async () => {
  layout.sidebar = ["me", "songs", "library", "now"];
  const { rerender } = render(SideNav, { pendingPath: undefined });
  expect(link("nav.me").querySelector("kbd")?.textContent).toBe("4");
  expect(link("nav.library").querySelector("kbd")?.textContent).toBe("2");
  const shortcut = link("library.cat.songs");
  expect(shortcut.querySelector("kbd")).toBeNull();
  expect(shortcut.getAttribute("href")).toBe("/library?cat=songs");
  address.pending = new URL("/library?cat=songs&q=sky", address.current);
  await rerender({ pendingPath: "/library" });
  expect(shortcut.getAttribute("aria-current")).toBe("page");
  expect(link("nav.library").hasAttribute("aria-current")).toBe(false);
  expect(toggle().getAttribute("aria-expanded")).toBe("true");
  expect(link("library.cat.cards").getAttribute("href")).toContain("q=sky");
  await rerender({ pendingPath: "/characters" });
  expect(screen.getByRole("button", { name: "layout.more" }).getAttribute("aria-current")).toBe(
    "true"
  );
  expect(toggle().getAttribute("aria-expanded")).toBe("false");
});

it("renders full pin names and keeps the selected filter out of CSS transition names", () => {
  layout.sidebar = ["character:21", namedPin("find:cat=cards&c=21", "My cards"), "library"];
  address.current = new URL("https://example.test/library?cat=cards&c=21");
  render(SideNav);
  expect(link("character.21").getAttribute("href")).toBe("/characters?c=21");
  const filter = link("My cards");
  expect(filter.getAttribute("aria-current")).toBe("page");
  expect(filter.getAttribute("title")).toBe("My cards");
  expect(screen.getByText("My cards").style.getPropertyValue("view-transition-name")).toMatch(
    /^nav-label-\d+$/
  );
  expect(toggle().getAttribute("aria-expanded")).toBe("true");
});

it("scrolls only the category list to a deep link and supports manual collapse", async () => {
  address.current = new URL("https://example.test/library?cat=news");
  vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(200);
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (
    this: HTMLElement
  ) {
    return this.getAttribute("href") === "/library?cat=news"
      ? new DOMRect(0, 300, 140, 40)
      : new DOMRect(0, 0, 140, 200);
  });
  render(SideNav);
  await tick();
  const list = screen.getByRole("navigation", { name: "library.categories" });
  expect(list.scrollTop).toBe(140);
  expect(link("news.cat").getAttribute("aria-current")).toBe("page");
  toggle().click();
  await tick();
  expect(toggle().getAttribute("aria-expanded")).toBe("false");
  expect(link("nav.library").getAttribute("aria-current")).toBe("page");
  toggle().click();
  await tick();
  expect(link("news.cat").getAttribute("aria-current")).toBe("page");
});

it("keeps the expanded categories in the sidebar scroll area when ten entries and More fill it", async () => {
  layout.sidebar = [
    "now",
    "songs",
    "events",
    "cards",
    "owned",
    "history",
    "clears",
    "news",
    "library",
    "me"
  ];
  vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockImplementation(function (
    this: HTMLElement
  ) {
    return this.tagName === "BUTTON" ? 44 : 600;
  });
  render(SideNav);
  toggle().click();
  await tick();
  const categories = screen.getByRole("navigation", { name: "library.categories" });
  expect(categories.closest("li")?.classList.contains("shrink-0")).toBe(true);
  expect(categories.classList.contains("overflow-y-auto")).toBe(false);
});

it("reveals a deep link in the whole sidebar when the player leaves only 180px", async () => {
  address.current = new URL("https://example.test/library?cat=news");
  vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockImplementation(function (
    this: HTMLElement
  ) {
    return this.tagName === "UL" ? 180 : 800;
  });
  vi.spyOn(HTMLElement.prototype, "scrollHeight", "get").mockReturnValue(996);
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (
    this: HTMLElement
  ) {
    return this.getAttribute("href") === "/library?cat=news"
      ? new DOMRect(0, 1000, 140, 40)
      : new DOMRect(0, 96, 140, this.clientHeight);
  });
  render(SideNav);
  await tick();
  const categories = screen.getByRole("navigation", { name: "library.categories" });
  expect(categories.scrollTop).toBe(0);
  expect(categories.closest("ul")?.scrollTop).toBe(764);
});

it("restores tab conditions and sort when opened outside Library after a reload", async () => {
  sessionStorage.setItem(
    "neo_library_tabs",
    JSON.stringify({ shared: { characters: [1] }, tabs: { cards: "order=asc" } })
  );
  render(SideNav);
  toggle().click();
  await tick();
  expect(link("library.cat.cards").getAttribute("href")).toBe("/library?cat=cards&order=asc&c=1");
  expect(link("shared.shell.home").getAttribute("aria-current")).toBe("page");
});
