// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from "@testing-library/svelte";
import { afterEach, expect, it, vi } from "vitest";
import { openGallery } from "#lib/layers/controller.js";
import FixturesList from "./FixturesList.svelte";
import FramesList from "./FramesList.svelte";
import MaterialsList from "./MaterialsList.svelte";

vi.mock("#lib/pending-url.svelte.js", () => ({ pendingUrl: () => null }));
vi.mock("#lib/prefs/prefs.svelte.js", () => ({ prefs: { current: { region: "tw" } } }));
vi.mock("#lib/layers/controller.js", () => ({ openGallery: vi.fn(), openHref: vi.fn() }));
vi.mock("#lib/i18n/context.js", () => ({
  useText: () => () => ({ locale: "en", t: (key: string) => key, f: (key: string) => key })
}));
vi.mock("#lib/data/assets.js", () => ({
  assets: { url: (region: string, path: string) => `/${region}/${path}` }
}));

const viewport = (matches: boolean) => {
  const media = Object.assign(new EventTarget(), { matches });
  vi.stubGlobal("matchMedia", () => media);
};
const view = (name: string) => screen.getByRole("radio", { name: `library.view.${name}` });

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  vi.unstubAllGlobals();
  localStorage.clear();
});

it.each([true, false])(
  "keeps the filtered material and its rarity when switching (wide: %s)",
  async (wide) => {
    viewport(wide);
    render(MaterialsList, {
      data: {
        cat: "materials",
        region: "tw",
        query: { cat: "materials", q: "", tab: "wood" },
        page: {
          page: 1,
          total: 1,
          hasNext: false,
          items: [
            {
              id: 3,
              name: "Oak",
              materialType: "wood",
              description: null,
              rarity: 2,
              iconBundle: null,
              seq: null,
              sites: [],
              characterIds: []
            }
          ]
        }
      }
    });
    expect(view(wide ? "table" : "grid").getAttribute("aria-checked")).toBe("true");
    if (wide)
      expect(within(screen.getByRole("table")).getByText("mysekai.material.wood")).toBeTruthy();
    expect(screen.getByRole("link").getAttribute("href")).toBe("/mysekai/material/tw/3");
    await fireEvent.click(view(wide ? "grid" : "list"));
    expect(screen.queryByRole("table")).toBeNull();
    expect(
      screen.getByRole("button", { name: "mysekai.material.wood", pressed: true })
    ).toBeTruthy();
    const link = screen.getByRole("link", { name: /Oak/ });
    expect(link.getAttribute("href")).toBe("/mysekai/material/tw/3");
    expect(within(link).getByText("★★")).toBeTruthy();
  }
);

it("keeps the next page of furniture across both switches without a second request", async () => {
  viewport(true);
  const fixture = (id: number) => ({
    id,
    name: `Chair ${id}`,
    fixtureType: null,
    assetBundleName: null,
    layoutType: null,
    mainGenreId: null,
    subGenreId: null,
    gridSize: null
  });
  const request = vi.fn(async () =>
    Response.json({ items: [fixture(2)], page: 2, hasNext: false })
  );
  vi.stubGlobal("fetch", request);
  render(FixturesList, {
    data: {
      cat: "fixtures",
      region: "tw",
      filters: null,
      query: {
        cat: "fixtures",
        q: "Chair",
        order: "asc",
        page: 1,
        genre: null,
        sub: null,
        tag: null
      },
      page: { page: 1, total: 2, hasNext: true, items: [fixture(1)] }
    }
  });
  expect(view("grid").getAttribute("aria-checked")).toBe("true");
  await fireEvent.click(screen.getByRole("button", { name: /content.loadMore/ }));
  await screen.findByText("Chair 2");
  for (const option of ["list", "grid"]) {
    await fireEvent.click(view(option));
    expect(screen.getAllByRole("link").map((link) => link.getAttribute("href"))).toEqual([
      "/mysekai/fixture/tw/1",
      "/mysekai/fixture/tw/2"
    ]);
  }
  expect(request).toHaveBeenCalledTimes(1);
});

it("opens the selected frame in gallery order and excludes missing images in either view", async () => {
  viewport(false);
  render(FramesList, {
    data: {
      cat: "frames",
      region: "tw",
      query: { cat: "frames" },
      page: {
        page: 1,
        total: 3,
        hasNext: false,
        items: [1, 2, 3].map((id) => ({
          id,
          seq: id,
          name: `Frame ${id}`,
          description: null,
          assetBundleName: id === 2 ? null : `frame${id}`
        }))
      }
    }
  });
  expect(view("grid").getAttribute("aria-checked")).toBe("true");
  for (const option of ["grid", "list"]) {
    await fireEvent.click(view(option));
    expect(screen.getByRole("button", { name: "Frame 2" }).hasAttribute("disabled")).toBe(true);
    await fireEvent.click(screen.getByRole("button", { name: "Frame 3" }));
    expect(openGallery).toHaveBeenLastCalledWith({
      title: "mysekai.cat.frames",
      index: 1,
      items: [1, 3].map((id) => ({
        key: String(id),
        label: `Frame ${id}`,
        sources: [`/jp/mysekai/photo_frame/preview/frame${id}.webp`]
      }))
    });
  }
  expect(openGallery).toHaveBeenCalledTimes(2);
});
