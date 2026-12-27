// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from "@testing-library/svelte";
import { tick } from "svelte";
import { SvelteSet } from "svelte/reactivity";
import { afterEach, expect, it, vi } from "vitest";
import type { watchThumbnail as watch } from "#lib/components/content/thumbnail-queue.js";
import CharacterDirectory from "./CharacterDirectory.svelte";

const oshi = new SvelteSet<number>();
const { openLayer, watchThumbnail } = vi.hoisted(() => ({
  openLayer: vi.fn(),
  watchThumbnail: vi.fn<typeof watch>(() => () => {})
}));
vi.mock("#lib/components/content/thumbnail-queue.js", () => ({ watchThumbnail }));
vi.mock("#lib/components/PinButton.svelte", () => ({ default: () => {} }));
vi.mock("#lib/local/local-store.svelte.js", () => ({
  local: {
    data: {
      get oshi() {
        return [...oshi];
      }
    }
  }
}));
vi.mock("#lib/i18n/context.js", () => ({ useText: () => () => ({ t: (key: string) => key }) }));
vi.mock("#lib/layers/controller.js", () => ({ openHref: vi.fn(), openLayer }));
vi.mock("#lib/prefs/view-url.js", () => ({ viewHref: (url: string) => url }));
vi.mock("$app/navigation", () => ({ preloadData: async () => ({}) }));

afterEach(() => {
  cleanup();
  oshi.clear();
  openLayer.mockClear();
  watchThumbnail.mockClear();
});

const links = (section: HTMLElement) =>
  within(section)
    .getAllByRole("link")
    .map((link) => link.getAttribute("href"));

it("links all 26 characters in game order and updates only unit destinations on a server change", async () => {
  const { rerender } = render(CharacterDirectory, { region: "cn" });
  const sections = screen.getAllByRole("region");
  expect(sections).toHaveLength(6);
  expect(screen.getByRole("link", { name: "me.oshi.title" }).getAttribute("href")).toBe(
    "/characters?oshi=1"
  );
  expect(openLayer).not.toHaveBeenCalled();
  const units = ["light_sound", "idol", "street", "theme_park", "school_refusal", "piapro"];
  for (const [index, section] of sections.entries()) {
    expect(links(section)).toEqual([
      `/unit/cn/${units[index]}`,
      ...Array.from({ length: index === 5 ? 6 : 4 }, (_, n) => `/characters?c=${index * 4 + n + 1}`)
    ]);
  }
  await rerender({ region: "jp" });
  expect(links(sections[0]).slice(0, 2)).toEqual(["/unit/jp/light_sound", "/characters?c=1"]);
  expect(watchThumbnail).toHaveBeenCalledTimes(26);
});

it.each([false, true])(
  "scales singers and other portraits by the same height (oshi only: %s)",
  (oshiOnly) => {
    oshi.add(17).add(21);
    render(CharacterDirectory, { region: "jp", oshiOnly });
    const portraits = watchThumbnail.mock.calls.map(([image]) => image);
    expect(portraits).toHaveLength(oshiOnly ? 2 : 26);
    const heights = portraits.map((image) => {
      expect(image.classList.contains("w-auto")).toBe(true);
      expect(image.closest(".\\@container")?.tagName).toBe(oshiOnly ? "SPAN" : "UL");
      return [...image.classList].find((name) => name.startsWith("h-[calc("));
    });
    expect(heights[0]).toContain("840/376");
    expect(new Set(heights).size).toBe(1);
  }
);

it("puts saved oshi first without removing them from their units or queuing duplicate art", () => {
  oshi.add(21).add(1);
  render(CharacterDirectory, { region: "tw" });
  const first = screen.getAllByRole("region")[0];
  expect(first).toBe(screen.getByRole("region", { name: "me.oshi.title" }));
  expect(within(first).getByRole("link", { name: "layout.viewOshi" }).getAttribute("href")).toBe(
    "/characters?oshi=1"
  );
  expect(links(within(first).getByRole("list"))).toEqual(["/characters?c=21", "/characters?c=1"]);
  expect(screen.getAllByRole("link", { name: "character.21" })).toHaveLength(2);
  expect(watchThumbnail).toHaveBeenCalledTimes(26);
});

it("keeps My oshi opt-in and updates both card filters as the selection changes", async () => {
  const { rerender } = render(CharacterDirectory, { region: "jp", oshiOnly: true });
  const section = screen.getByRole("region", { name: "me.oshi.title" });
  const pick = screen.getByRole("button", { name: "me.oshi.pick" });
  expect(openLayer).not.toHaveBeenCalled();
  expect(watchThumbnail).not.toHaveBeenCalled();
  expect(links(section)).toEqual(["/characters"]);
  await fireEvent.click(pick);
  expect(openLayer).toHaveBeenCalledWith("oshi");

  oshi.add(21).add(1);
  await tick();
  expect(watchThumbnail).toHaveBeenCalledTimes(2);
  expect(links(section)).toEqual([
    "/characters",
    "/characters?c=21",
    "/characters?c=1",
    "/library?cat=cards&c=21%2C1",
    "/library?cat=cards&c=21%2C1&rarity=rarity_4"
  ]);
  await fireEvent.click(pick);
  expect(openLayer).toHaveBeenCalledTimes(2);
  oshi.delete(21);
  await tick();
  expect(links(section)).toEqual([
    "/characters",
    "/characters?c=1",
    "/library?cat=cards&c=1",
    "/library?cat=cards&c=1&rarity=rarity_4"
  ]);
  oshi.clear();
  await tick();
  expect(links(section)).toEqual(["/characters"]);
  await rerender({ oshiOnly: false });
  expect(screen.getAllByRole("region")).toHaveLength(6);
  expect(screen.queryByRole("button", { name: "me.oshi.pick" })).toBeNull();
});

it("falls back to the matching local avatar when the queued portrait fails", async () => {
  render(CharacterDirectory, { region: "jp" });
  const link = screen.getByRole("link", { name: "character.1" });
  const request = watchThumbnail.mock.calls.find(([image]) => link.contains(image));
  expect(request?.[1]).toMatch(/\/character_select\/chr_tl_1.webp$/);
  request?.[3]();
  await tick();
  expect(link.querySelector("img")?.src).toMatch(/\/chr\/1.png$/);
  expect(link.getAttribute("href")).toBe("/characters?c=1");
});
