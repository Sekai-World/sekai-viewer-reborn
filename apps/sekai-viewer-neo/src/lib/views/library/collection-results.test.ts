// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from "@testing-library/svelte";
import { afterEach, expect, it, vi } from "vitest";
import type { HonorRow } from "#lib/server/loaders/collections.js";
import type { LibraryPage } from "#lib/server/loaders/library.js";
import { openComic } from "./comic-viewer.js";
import LibraryList from "./LibraryList.svelte";
import { parseLibraryQuery } from "./library-query.js";

vi.mock("./comic-viewer.js", () => ({ openComic: vi.fn() }));
vi.mock("#lib/components/content/thumbnail-queue.js", () => ({
  watchThumbnail(image: HTMLImageElement, src: string, ready: () => void, fail: () => void) {
    image.src = src;
    image.addEventListener("error", fail);
    ready();
    return () => image.removeEventListener("error", fail);
  }
}));
vi.mock("#lib/pending-url.svelte.js", () => ({ pendingUrl: () => null }));
vi.mock("#lib/prefs/prefs.svelte.js", () => ({ prefs: { current: { region: "tw" } } }));
vi.mock("#lib/i18n/context.js", () => ({
  useText: () => () => ({ locale: "en", t: (key: string) => key, f: (key: string) => key })
}));

const setup = (page: LibraryPage, matches: boolean) => {
  const media = Object.assign(new EventTarget(), { matches });
  vi.stubGlobal("matchMedia", () => media);
  render(LibraryList, {
    catLabel: page.cat,
    data: { region: "tw", query: parseLibraryQuery(new URLSearchParams({ cat: page.cat })), page }
  });
};
const view = (name: string) => screen.getByRole("radio", { name: `library.view.${name}` });
const single = { page: 1, total: 1, hasNext: false };

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  localStorage.clear();
});

it.each([true, false])(
  "keeps the comic viewer in loaded order across views (wide: %s)",
  async (wide) => {
    const first = { id: 8, title: "First", assetBundleName: "first", fromUserRank: null };
    const next = { ...first, id: 3, title: "Next", assetBundleName: "next" };
    const request = vi.fn(async () => Response.json({ items: [next], page: 2, hasNext: false }));
    vi.stubGlobal("fetch", request);
    setup({ cat: "comics", items: [first], page: 1, total: 2, hasNext: true }, wide);
    expect(view("grid").getAttribute("aria-checked")).toBe("true");
    await fireEvent.click(screen.getByRole("button", { name: /content.loadMore/ }));
    await screen.findByText("Next");
    for (const mode of ["list", "grid"]) {
      await fireEvent.click(view(mode));
      await fireEvent.click(screen.getByRole("button", { name: "Next" }));
      expect(openComic).toHaveBeenLastCalledWith("library.cat.comics", [first, next], "tw", 3);
    }
    expect(request).toHaveBeenCalledTimes(1);
  }
);

it("keeps the costume link, designer and spoiler badge in both views", async () => {
  setup(
    {
      ...single,
      cat: "costumes",
      items: [
        {
          id: 1,
          name: "Dress",
          designer: "A",
          characterIds: [],
          partTypes: [],
          thumbnailAssetBundleName: null,
          publishedAt: Date.now() + 86400000
        }
      ]
    },
    true
  );
  for (const mode of ["grid", "list"]) {
    await fireEvent.click(view(mode));
    const link = screen.getByRole("link", { name: /Dress/ });
    expect(link.getAttribute("href")).toBe("/costume/tw/1");
    expect(within(link).getByText("spoilers.notOut")).toBeTruthy();
    expect(within(link).getByText("library.costume.designer")).toBeTruthy();
  }
});

it("shows each stamp once in grid and list", async () => {
  setup(
    {
      ...single,
      cat: "stamps",
      items: [
        { id: 1, name: "Hello", characterIds: [], assetBundleName: "hello", description: null }
      ]
    },
    false
  );
  expect(screen.getByText("Hello")).toBeTruthy();
  await fireEvent.click(view("list"));
  expect(screen.getByText("Hello")).toBeTruthy();
});

it.each([
  { wide: true, mode: "table" },
  { wide: true, mode: "grid" },
  { wide: false, mode: "grid" },
  { wide: false, mode: "list" }
])(
  "uses composed titles and falls back to safe artwork or text ($mode, wide: $wide)",
  async ({ wide, mode }) => {
    const honor: HonorRow = {
      picture: null,
      id: 1,
      name: "Title",
      groupName: "Group",
      description: "Details",
      honorType: "character",
      assetBundleName: "title",
      rarity: null,
      levels: 1
    };
    setup(
      {
        ...single,
        cat: "honors",
        total: 5,
        items: [
          honor,
          { ...honor, id: 2, name: "Missing", assetBundleName: null },
          { ...honor, id: 3, name: "Event", honorType: "event" },
          { ...honor, id: 4, name: "Rank", honorType: "event", picture: "/img/rank" },
          { ...honor, id: 5, name: "Framed", picture: "/img/framed" }
        ]
      },
      wide
    );
    expect(view(wide ? "table" : "grid").getAttribute("aria-checked")).toBe("true");
    await fireEvent.click(view(mode));
    const results = screen.getByRole(mode === "table" ? "table" : "list");
    const images = results.querySelectorAll("img");
    expect(images).toHaveLength(3);
    const [raw, rank, framed] = images;
    expect(raw.src).toContain("honor/title/degree_main.webp");
    expect(rank.getAttribute("src")).toBe("/img/rank");
    expect(framed.getAttribute("src")).toBe("/img/framed");
    await fireEvent.error(rank);
    expect(rank.isConnected).toBe(false);
    await fireEvent.error(framed);
    expect(framed.src).toBe(raw.src);
    await fireEvent.error(framed);
    expect(results.querySelectorAll("img")).toHaveLength(1);
    expect(screen.getByText("Missing")).toBeTruthy();
    expect(screen.getByText("Event")).toBeTruthy();
    expect(screen.getByText("Rank")).toBeTruthy();
    expect(screen.getAllByText("Group · Details")).toHaveLength(5);
  }
);
