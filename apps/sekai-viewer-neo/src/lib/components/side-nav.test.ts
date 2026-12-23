// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/svelte";
import { tick } from "svelte";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const address = vi.hoisted(() => ({
  current: new URL("https://example.test/"),
  pending: null as URL | null
}));
vi.mock("#lib/layers/controller.js", () => ({ pageUrl: () => address.current }));
vi.mock("#lib/pending-url.svelte.js", () => ({ pendingUrl: () => address.pending }));
vi.mock("#lib/prefs/prefs.svelte.js", () => ({ prefs: { current: { shortcuts: true } } }));
vi.mock("#lib/i18n/context.js", () => ({ useText: () => () => ({ t: (key: string) => key }) }));

const { default: SideNav } = await import("./SideNav.svelte");
const toggle = () => screen.getByRole("button", { name: "library.categories" });
const link = (name: string) => screen.getByRole("link", { name });

beforeEach(() => {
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
  expect(link("nav.now").getAttribute("aria-current")).toBe("page");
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
  expect(link("nav.now").getAttribute("aria-current")).toBe("page");
});
