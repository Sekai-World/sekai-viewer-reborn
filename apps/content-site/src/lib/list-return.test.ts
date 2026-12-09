import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  appendListReturnPage,
  appendPagedState,
  captureListAnchor,
  clearListReturns,
  findListLink,
  getListReturnKey,
  LIST_RETURN_LIMITS,
  restoreListAnchor,
  saveListReturn,
  setListReturnAnchor,
  takeListReturn
} from "./list-return";

const entry = (state: string, itemCount = 1) => ({
  state,
  spoiler: false,
  anchor: null,
  itemCount
});

afterEach(() => {
  clearListReturns();
  document.body.innerHTML = "";
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("getListReturnKey", () => {
  it("names the list by its path and data parameters in a stable order", () => {
    expect(getListReturnKey(new URL("http://localhost/cards/jp"))).toBe("/cards/jp");
    expect(
      getListReturnKey(new URL("http://localhost/cards/jp?unit=b&sort_by=id&unit=a&view=agenda"))
    ).toBe(getListReturnKey(new URL("http://localhost/cards/jp?sort_by=id&unit=a&unit=b")));
    expect(getListReturnKey(new URL("http://localhost/cards/jp?page=3&name=x"))).toBe(
      "/cards/jp?name=x"
    );
    expect(getListReturnKey(new URL("http://localhost/cards/jp?a=1&a=1"))).toBe(
      "/cards/jp?a=1&a=1"
    );
    expect(getListReturnKey(new URL("http://localhost/cards/en"))).not.toBe("/cards/jp");
  });
});

describe("list return cache", () => {
  it("hands back a kept list until it expires", () => {
    expect(saveListReturn("/cards/jp", entry("cards"), 1000)).toBe(true);
    expect(takeListReturn("/cards/jp", false, 1000 + LIST_RETURN_LIMITS.ttlMs)?.state).toBe(
      "cards"
    );
    expect(takeListReturn("/cards/jp", false, 1001 + LIST_RETURN_LIMITS.ttlMs)).toBeNull();
    // An expired list is forgotten.
    expect(takeListReturn("/cards/jp", false, 1000)).toBeNull();
    expect(takeListReturn("/musics/jp", false)).toBeNull();
  });

  it("drops a list kept under another spoiler setting", () => {
    saveListReturn("/cards/jp", entry("cards"));
    expect(takeListReturn("/cards/jp", true)).toBeNull();
    expect(takeListReturn("/cards/jp", false)).toBeNull();
  });

  it("keeps only the most recently saved lists", () => {
    const keys = Array.from({ length: LIST_RETURN_LIMITS.maxEntries + 1 }, (_, i) => `/l/${i}`);
    for (const key of keys) saveListReturn(key, entry(key));
    expect(takeListReturn(keys[0]!, false)).toBeNull();
    for (const key of keys.slice(1)) expect(takeListReturn(key, false)?.state).toBe(key);

    // Saving again moves a list to the newest place.
    saveListReturn(keys[1]!, entry("again"));
    saveListReturn("/l/new", entry("new"));
    expect(takeListReturn(keys[1]!, false)?.state).toBe("again");
    expect(takeListReturn(keys[2]!, false)).toBeNull();
  });

  it("does not keep a list with too many items, and forgets the older copy", () => {
    saveListReturn("/cards/jp", entry("small"));
    expect(saveListReturn("/cards/jp", entry("big", LIST_RETURN_LIMITS.maxItems + 1))).toBe(false);
    expect(takeListReturn("/cards/jp", false)).toBeNull();
  });

  it("moves the anchor of a kept list to another item", () => {
    saveListReturn("/cards/jp", {
      ...entry("cards"),
      anchor: { path: "/card/jp/1", offset: 40 }
    });
    setListReturnAnchor("/cards/jp", "/card/jp/2");
    setListReturnAnchor("/musics/jp", "/music/jp/2");
    expect(takeListReturn("/cards/jp", false)?.anchor).toEqual({
      path: "/card/jp/2",
      offset: null
    });
  });
});

const placeLinks = (tops: Record<string, number>, height = 100): HTMLElement => {
  const root = document.createElement("div");
  for (const path of Object.keys(tops)) {
    const link = document.createElement("a");
    link.href = path;
    // Reads the page position on every call, so a test can move the item.
    link.getBoundingClientRect = () => {
      const top = tops[path]! - window.scrollY;
      return { top, bottom: top + height, height } as DOMRect;
    };
    root.append(link);
  }
  document.body.append(root);
  return root;
};

describe("adding pages to a kept list", () => {
  const state = { items: [{ id: "1" }, { id: "2" }], page: 1, hasNext: true, total: 4 };
  const pageTwo = {
    items: [{ id: "2" }, { id: 3 }, "junk", { name: "no id" }],
    pagination: { page: 2, hasNext: false }
  };

  it("appends the page that follows, without repeats, keeping the rest of the state", () => {
    expect(appendPagedState(state, pageTwo)).toEqual({
      state: { items: [{ id: "1" }, { id: "2" }, { id: 3 }], page: 2, hasNext: false, total: 4 },
      itemCount: 3
    });
  });

  it("refuses a page that does not follow on, or is not a list page", () => {
    expect(
      appendPagedState(state, { ...pageTwo, pagination: { page: 3, hasNext: true } })
    ).toBeNull();
    expect(
      appendPagedState(state, { ...pageTwo, pagination: { page: 2, hasNext: "no" } })
    ).toBeNull();
    expect(appendPagedState(state, { items: [] })).toBeNull();
    expect(appendPagedState(state, null)).toBeNull();
  });

  it("uses the list's own item key", () => {
    const outfits = { items: [{ id: 1 }, { name: "no id" }], page: 1, hasNext: true };
    const next = appendPagedState(
      outfits,
      { items: [{ name: "also no id" }, { id: 2 }], pagination: { page: 2, hasNext: false } },
      (item: { id?: number }) => item.id ?? 0
    );
    // Both items without an id share the key 0, as PagedList keys them.
    expect(next?.state.items).toEqual([{ id: 1 }, { name: "no id" }, { id: 2 }]);
  });

  it("updates the kept entry, and forgets one grown past the limit", () => {
    saveListReturn("/cards/jp", {
      state,
      spoiler: false,
      anchor: null,
      itemCount: 2,
      append: appendPagedState
    });
    expect(appendListReturnPage("/cards/jp", { items: [] })).toBe(false);
    expect(appendListReturnPage("/cards/jp", pageTwo)).toBe(true);
    expect(takeListReturn<typeof state>("/cards/jp", false)?.state.page).toBe(2);

    const many = {
      items: Array.from({ length: LIST_RETURN_LIMITS.maxItems }, (_, index) => ({
        id: `x${index}`
      })),
      pagination: { page: 3, hasNext: true }
    };
    expect(appendListReturnPage("/cards/jp", many)).toBe(false);
    expect(takeListReturn("/cards/jp", false)).toBeNull();
  });

  it("adds nothing to a missing, expired, or non-appendable entry", () => {
    expect(appendListReturnPage("/none", pageTwo)).toBe(false);
    saveListReturn("/plain", entry("kept"));
    expect(appendListReturnPage("/plain", pageTwo)).toBe(false);
    saveListReturn("/old", { ...entry("kept"), append: () => null }, 0);
    expect(appendListReturnPage("/old", pageTwo, LIST_RETURN_LIMITS.ttlMs + 1)).toBe(false);
  });
});

describe("list anchors", () => {
  beforeEach(() => {
    window.scrollY = 0;
  });

  it("finds the link to a path", () => {
    const root = placeLinks({ "/card/jp/1": 0, "/card/jp/2?view=agenda": 0 });
    expect(findListLink(root, "/card/jp/2")?.getAttribute("href")).toBe("/card/jp/2?view=agenda");
    expect(findListLink(root, "/card/jp/9")).toBeNull();
  });

  it("anchors on the followed link, else on the first visible one", () => {
    const root = placeLinks({ "/card/jp/1": -300, "/card/jp/2": 120, "/card/jp/3": 900 });
    expect(captureListAnchor(root, "/card/jp/3", 800)).toEqual({ path: "/card/jp/3", offset: 900 });
    expect(captureListAnchor(root, "/sidebar", 800)).toEqual({ path: "/card/jp/2", offset: 120 });
    expect(captureListAnchor(root, null, 800)).toEqual({ path: "/card/jp/2", offset: 120 });
    expect(captureListAnchor(placeLinks({ "/card/jp/1": 2000 }), null, 800)).toBeNull();
    expect(captureListAnchor(null, "/card/jp/3", 800)).toBeNull();
  });
});

describe("restoreListAnchor", () => {
  type Listener = () => void;
  const fakeView = (innerHeight = 800) => {
    const listeners = new Map<string, Listener>();
    const view = {
      innerHeight,
      document: { documentElement: { scrollHeight: 10_000 } },
      get scrollY() {
        return window.scrollY;
      },
      scrollBy: vi.fn(({ top }: { top: number }) => {
        window.scrollY += top;
      }),
      setTimeout: vi.fn((callback: Listener) => {
        view.expire = callback;
        return 1;
      }),
      clearTimeout: vi.fn(),
      addEventListener: vi.fn((type: string, listener: Listener) => listeners.set(type, listener)),
      removeEventListener: vi.fn((type: string) => listeners.delete(type)),
      expire: (() => {}) as Listener,
      listeners
    };
    return view;
  };
  let resize: Listener = () => {};
  const disconnect = vi.fn();

  beforeEach(() => {
    window.scrollY = 0;
    disconnect.mockClear();
    vi.stubGlobal(
      "ResizeObserver",
      class {
        constructor(callback: Listener) {
          resize = callback;
        }
        observe() {}
        disconnect = disconnect;
      }
    );
  });

  it("puts the anchor back at its offset and keeps it there while the layout settles", () => {
    const tops = { "/card/jp/1": 1000 };
    const root = placeLinks(tops);
    const view = fakeView();
    restoreListAnchor(root, { path: "/card/jp/1", offset: 200 }, view as unknown as Window);
    expect(view.scrollBy).toHaveBeenLastCalledWith({ top: 800, behavior: "instant" });

    // An image above loads and pushes the item down; the anchor follows.
    tops["/card/jp/1"] = 1100;
    resize();
    expect(view.scrollBy).toHaveBeenLastCalledWith({ top: 100, behavior: "instant" });

    // Already in place: nothing moves.
    view.scrollBy.mockClear();
    resize();
    expect(view.scrollBy).not.toHaveBeenCalled();

    // The user scrolls: pinning stops.
    view.listeners.get("wheel")?.();
    expect(disconnect).toHaveBeenCalled();
    expect(view.listeners.size).toBe(0);
  });

  it("brings an item chosen elsewhere into view once, then keeps it there", () => {
    const root = placeLinks({ "/card/jp/1": 100, "/card/jp/7": 3000 });
    const view = fakeView();
    const stop = restoreListAnchor(root, { path: "/card/jp/7", offset: null }, view as never);
    expect(view.scrollBy).toHaveBeenCalledWith({ top: 3000 - 350, behavior: "instant" });
    view.scrollBy.mockClear();
    resize();
    expect(view.scrollBy).not.toHaveBeenCalled();
    stop();
    stop();
    expect(disconnect).toHaveBeenCalledOnce();
  });

  it("leaves a visible item where it is, and ignores a missing one", () => {
    const root = placeLinks({ "/card/jp/1": 100 });
    const view = fakeView();
    restoreListAnchor(root, { path: "/card/jp/1", offset: null }, view as never);
    restoreListAnchor(root, { path: "/card/jp/9", offset: 10 }, view as never);
    expect(view.scrollBy).not.toHaveBeenCalled();
    view.expire();
    expect(disconnect).toHaveBeenCalled();
  });

  it("stops when the page is scrolled away from the anchor, but not by its own moves", () => {
    const tops = { "/card/jp/1": 1000 };
    const root = placeLinks(tops);
    const view = fakeView();
    restoreListAnchor(root, { path: "/card/jp/1", offset: 200 }, view as never);
    const scroll = () => view.listeners.get("scroll")?.();

    // The scroll pinning made itself.
    scroll();
    expect(disconnect).not.toHaveBeenCalled();

    // The browser's scroll anchoring follows content added above: the item stays in place.
    tops["/card/jp/1"] = 1300;
    window.scrollY += 300;
    scroll();
    expect(disconnect).not.toHaveBeenCalled();

    // A scrollbar drag moves the page and the item.
    window.scrollY += 400;
    scroll();
    expect(disconnect).toHaveBeenCalled();
    expect(view.listeners.size).toBe(0);
  });

  it("keeps pinning when a shorter page clamps the scroll position at its end", () => {
    const tops = { "/card/jp/1": 1000 };
    const root = placeLinks(tops);
    const view = fakeView();
    restoreListAnchor(root, { path: "/card/jp/1", offset: 200 }, view as never);

    // Content below went away: the page ends at 1200 and the browser clamps scrollY there.
    view.document.documentElement.scrollHeight = 1200 + view.innerHeight;
    window.scrollY = 1200;
    view.listeners.get("scroll")?.();
    expect(disconnect).not.toHaveBeenCalled();
  });

  it("works without ResizeObserver", () => {
    vi.stubGlobal("ResizeObserver", undefined);
    const root = placeLinks({ "/card/jp/1": 500 });
    const view = fakeView();
    const stop = restoreListAnchor(root, { path: "/card/jp/1", offset: 0 }, view as never);
    expect(view.scrollBy).toHaveBeenCalledWith({ top: 500, behavior: "instant" });
    stop();
  });
});
