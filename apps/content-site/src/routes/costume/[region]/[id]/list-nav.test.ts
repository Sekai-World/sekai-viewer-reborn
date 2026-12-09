import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/svelte";
import { tick, type ComponentProps } from "svelte";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  armDetailListNav,
  readDetailListContext,
  resolveDetailListContext,
  writeDetailListContext,
  type DetailListContext
} from "#lib/detail-list-nav.js";
import "#lib/icons/mdi.js";
import {
  appendPagedState,
  clearListReturns,
  saveListReturn,
  takeListReturn
} from "#lib/list-return.js";
import { navigationHarness } from "#lib/test/navigation-harness.js";

const kit = vi.hoisted(() => ({
  url: new URL("http://localhost/costume/jp/2"),
  goto: vi.fn(async () => {})
}));
vi.mock("$app/navigation", async () => {
  const harness = await import("#lib/test/navigation-harness.js");
  return {
    goto: kit.goto,
    beforeNavigate: harness.beforeNavigate,
    afterNavigate: harness.afterNavigate
  };
});
vi.mock("$app/state", async () => {
  const harness = await import("#lib/test/navigation-harness.js");
  return {
    navigating: harness.navigating,
    page: {
      get url() {
        return kit.url;
      },
      data: {},
      state: {},
      shallow: null
    }
  };
});
vi.mock("$app/env/public", async (importOriginal) => ({
  ...(await importOriginal<Record<string, string>>()),
  PUBLIC_REMOTE_ASSET_BASE_URL: "https://assets.test"
}));

import CostumePage from "./+page.svelte";

type PageData = ComponentProps<typeof CostumePage>["data"];

const listContext = (overrides: Partial<DetailListContext> = {}): DetailListContext => ({
  kind: "costume",
  listKey: "/costumes/jp?rarity=rare",
  listHref: "/costumes/jp?rarity=rare",
  dataHref: "/costumes/jp/data?page=1&rarity=rare",
  page: 1,
  hasNext: false,
  spoiler: false,
  ongoingFirst: false,
  detailPrefix: "/costume/jp/",
  entries: [
    { id: "1", title: "Outfit 1" },
    { id: "2", title: "Outfit 2" },
    { id: "3", title: "" }
  ],
  currentPath: "/costume/jp/2",
  ...overrides
});

const renderDetail = (id: string) => {
  kit.url = new URL(`http://localhost/costume/jp/${id}`);
  return render(CostumePage, {
    data: {
      region: "jp",
      id,
      payload: new Promise(() => {}),
      characters: Promise.resolve([]),
      uiLocale: "en",
      i18nMessages: {
        "shared.shell.home": "Home",
        "navigation.costumes": "3D Costumes",
        listNavPrevious:
          "{hasTitle, select, yes {Previous in list: {title}} other {Previous in list}}",
        listNavNext: "{hasTitle, select, yes {Next in list: {title}} other {Next in list}}"
      },
      preferredRegion: "jp",
      globalNotices: [],
      siteVersion: "test",
      sidebarCollapsed: false
    } as unknown as PageData,
    params: { region: "jp", id },
    form: null
  });
};

/** Opens a detail page from the list, as a link click on one of its items does. */
const openFromList = async (id: string, context: DetailListContext): Promise<void> => {
  writeDetailListContext(context);
  armDetailListNav("/costumes/jp", `/costume/jp/${id}`);
  navigationHarness.begin("link", `/costume/jp/${id}`, "/costumes/jp");
  renderDetail(id);
  await tick();
  navigationHarness.finish();
  await tick();
};

const button = (name: RegExp) => screen.getByRole("button", { name });
const listCrumb = () => screen.getByRole("link", { name: "3D Costumes" });

beforeEach(() => {
  kit.goto.mockClear();
  vi.stubGlobal("scrollTo", vi.fn());
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  navigationHarness.reset();
  clearListReturns();
  sessionStorage.clear();
  armDetailListNav("", "");
});

describe("costume detail previous/next", () => {
  it("names the neighbours and links the breadcrumb to the filtered list", async () => {
    await openFromList("2", listContext());

    expect(button(/^Previous in list: Outfit 1$/).getAttribute("aria-disabled")).toBeNull();
    // An item without a title is still named by the list.
    expect(button(/^Next in list$/).getAttribute("aria-disabled")).toBeNull();
    expect(listCrumb().getAttribute("href")).toBe("/costumes/jp?rarity=rare");
  });

  it("disables previous at the start and next at the end of a finished list", async () => {
    await openFromList("1", listContext({ currentPath: "/costume/jp/1" }));
    expect(button(/^Previous in list$/).getAttribute("aria-disabled")).toBe("true");
    cleanup();
    navigationHarness.reset();

    await openFromList("3", listContext({ currentPath: "/costume/jp/3" }));
    expect(button(/^Next in list$/).getAttribute("aria-disabled")).toBe("true");
    expect(button(/^Previous in list: Outfit 2$/).getAttribute("aria-disabled")).toBeNull();
  });

  it("shows no previous/next and the plain list link without a list", async () => {
    // A list context from earlier browsing does not apply to a link from elsewhere.
    writeDetailListContext(listContext());
    navigationHarness.begin("link", "/costume/jp/2", "/");
    renderDetail("2");
    await tick();
    navigationHarness.finish();
    await tick();

    expect(screen.queryByRole("button", { name: /in list/ })).toBeNull();
    expect(listCrumb().getAttribute("href")).toBe("/costumes/jp");
  });

  it("keeps the list across a reload of the detail page", async () => {
    writeDetailListContext(listContext());
    renderDetail("2");
    navigationHarness.finish();
    await tick();

    expect(button(/^Previous in list: Outfit 1$/)).toBeTruthy();
  });

  it("steps by replacing the history entry and moves the list's anchor along", async () => {
    saveListReturn("/costumes/jp?rarity=rare", {
      state: "kept",
      spoiler: false,
      anchor: { path: "/costume/jp/2", offset: 120 },
      itemCount: 3
    });
    await openFromList("2", listContext());

    await fireEvent.click(button(/^Previous in list/));

    expect(kit.goto).toHaveBeenCalledWith("/costume/jp/1", { replace: true, reset: false });
    expect(readDetailListContext()?.currentPath).toBe("/costume/jp/1");
    expect(takeListReturn("/costumes/jp?rarity=rare", false)?.anchor).toEqual({
      path: "/costume/jp/1",
      offset: null
    });

    // The neighbour opens with the list, as the step armed it.
    navigationHarness.begin("goto", "/costume/jp/1", "/costume/jp/2");
    navigationHarness.finish();
    await tick();
    expect(button(/^Next in list: Outfit 2$/)).toBeTruthy();
    expect(button(/^Previous in list$/).getAttribute("aria-disabled")).toBe("true");
  });

  it("loads the list's next page once at the end of the loaded items", async () => {
    const fetchMock = vi.fn<(href: string) => Promise<Response>>(
      async () =>
        new Response(
          JSON.stringify({
            items: [
              { id: 3, name: "" },
              { id: 4, name: "Outfit 4" }
            ],
            pagination: { page: 2, pageSize: 2, total: 4, hasNext: false }
          })
        )
    );
    vi.stubGlobal("fetch", fetchMock);
    await openFromList("3", listContext({ currentPath: "/costume/jp/3", hasNext: true }));

    const next = button(/^Next in list$/);
    expect(next.getAttribute("aria-disabled")).toBeNull();
    await fireEvent.click(next);
    await fireEvent.click(next);

    await waitFor(() =>
      expect(kit.goto).toHaveBeenCalledWith("/costume/jp/4", { replace: true, reset: false })
    );
    expect(fetchMock).toHaveBeenCalledOnce();
    expect(String(fetchMock.mock.calls[0]![0])).toBe("/costumes/jp/data?page=2&rarity=rare");
    const stored = readDetailListContext();
    expect(stored?.entries.map((entry) => entry.id)).toEqual(["1", "2", "3", "4"]);
    expect(stored?.hasNext).toBe(false);
  });

  it("stays put when the next page cannot load", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("{}", { status: 500 }))
    );
    await openFromList("3", listContext({ currentPath: "/costume/jp/3", hasNext: true }));

    await fireEvent.click(button(/^Next in list$/));
    await tick();

    expect(kit.goto).not.toHaveBeenCalled();
    expect(button(/^Next in list$/).getAttribute("aria-disabled")).toBeNull();
  });

  it("keeps focus on the button through a step, and at the end of the list", async () => {
    await openFromList("2", listContext());
    const previous = button(/^Previous in list/);
    previous.focus();

    await fireEvent.click(previous);
    kit.url = new URL("http://localhost/costume/jp/1");
    navigationHarness.begin("goto", "/costume/jp/1", "/costume/jp/2");
    navigationHarness.finish();
    await tick();

    // The new item opens at the top, and the button, now at the start, keeps focus.
    expect(window.scrollTo).toHaveBeenCalledWith({ top: 0, left: 0, behavior: "instant" });
    expect(document.activeElement).toBe(previous);
    expect(previous.getAttribute("aria-disabled")).toBe("true");
    // Clicking it does nothing.
    kit.goto.mockClear();
    await fireEvent.click(previous);
    expect(kit.goto).not.toHaveBeenCalled();
  });

  it("marks Next busy while the next page loads, and adds the page to the kept list", async () => {
    let respond: (response: Response) => void = () => {};
    vi.stubGlobal(
      "fetch",
      vi.fn(
        () =>
          new Promise<Response>((resolve) => {
            respond = resolve;
          })
      )
    );
    const kept = { items: [{ id: 1 }, { id: 2 }, { id: 3 }], page: 1, hasNext: true };
    saveListReturn("/costumes/jp?rarity=rare", {
      state: kept,
      spoiler: false,
      anchor: { path: "/costume/jp/3", offset: 100 },
      itemCount: 3,
      append: appendPagedState
    });
    await openFromList("3", listContext({ currentPath: "/costume/jp/3", hasNext: true }));

    await fireEvent.click(button(/^Next in list$/));
    expect(button(/^Next in list$/).getAttribute("aria-busy")).toBe("true");
    expect(button(/^Next in list$/).getAttribute("aria-disabled")).toBe("true");
    expect(button(/^Previous in list/).getAttribute("aria-disabled")).toBe("true");

    respond(
      new Response(
        JSON.stringify({
          items: [{ id: 4, name: "Outfit 4" }],
          pagination: { page: 2, pageSize: 1, total: 4, hasNext: false }
        })
      )
    );
    await waitFor(() =>
      expect(kit.goto).toHaveBeenCalledWith("/costume/jp/4", { replace: true, reset: false })
    );
    expect(button(/^Next in list: Outfit 4$/).getAttribute("aria-busy")).toBeNull();

    // Back to the list shows the loaded page too, centred on the item viewed last.
    const entry = takeListReturn<typeof kept>("/costumes/jp?rarity=rare", false);
    expect(entry?.state.items.map((item) => item.id)).toEqual([1, 2, 3, 4]);
    expect(entry?.state.page).toBe(2);
    expect(entry?.anchor).toEqual({ path: "/costume/jp/4", offset: null });
  });

  it("puts everything back when the navigation fails", async () => {
    kit.goto.mockRejectedValueOnce(new Error("offline"));
    saveListReturn("/costumes/jp?rarity=rare", {
      state: "kept",
      spoiler: false,
      anchor: { path: "/costume/jp/2", offset: 120 },
      itemCount: 3
    });
    await openFromList("2", listContext());

    await fireEvent.click(button(/^Next in list$/));
    await tick();

    expect(window.scrollTo).not.toHaveBeenCalled();
    expect(readDetailListContext()?.currentPath).toBe("/costume/jp/2");
    expect(takeListReturn("/costumes/jp?rarity=rare", false)?.anchor).toEqual({
      path: "/costume/jp/2",
      offset: 120
    });
    // The step's arm is gone: a link to the neighbour does not open the list.
    expect(
      resolveDetailListContext(listContext({ currentPath: "/costume/jp/3" }), {
        kind: "costume",
        type: "goto",
        from: "/costume/jp/2",
        path: "/costume/jp/3"
      })
    ).toBeNull();
    expect(button(/^Next in list$/).getAttribute("aria-disabled")).toBeNull();
  });

  it("keeps loading pages, up to three, until one brings a next item", async () => {
    const pages = [
      // Only an item the list already has.
      { items: [{ id: 3, name: "" }], pagination: { page: 2, hasNext: true } },
      { items: [], pagination: { page: 3, hasNext: true } },
      { items: [{ id: 5, name: "Outfit 5" }], pagination: { page: 4, hasNext: true } }
    ];
    const fetchMock = vi.fn(async () => new Response(JSON.stringify(pages.shift())));
    vi.stubGlobal("fetch", fetchMock);
    await openFromList("3", listContext({ currentPath: "/costume/jp/3", hasNext: true }));

    await fireEvent.click(button(/^Next in list$/));

    await waitFor(() =>
      expect(kit.goto).toHaveBeenCalledWith("/costume/jp/5", { replace: true, reset: false })
    );
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it("stops after three pages without a next item", async () => {
    const fetchMock = vi.fn(
      async (href: string) =>
        new Response(
          JSON.stringify({
            items: [],
            pagination: {
              page: Number(new URL(href, "http://x").searchParams.get("page")),
              hasNext: true
            }
          })
        )
    );
    vi.stubGlobal("fetch", fetchMock);
    await openFromList("3", listContext({ currentPath: "/costume/jp/3", hasNext: true }));

    await fireEvent.click(button(/^Next in list$/));
    // More remains, so Next becomes available again for another try.
    await waitFor(() => expect(button(/^Next in list$/).getAttribute("aria-disabled")).toBeNull());
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(kit.goto).not.toHaveBeenCalled();
  });
});
