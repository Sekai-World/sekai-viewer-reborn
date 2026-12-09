import { afterEach, describe, expect, it } from "vitest";
import {
  appendDetailListPage,
  armDetailListNav,
  DETAIL_LIST_NAV_MAX_ENTRIES,
  DETAIL_LIST_NAV_STORAGE_KEY,
  getDetailListNeighbours,
  getDetailPath,
  getNextDataHref,
  readDetailListContext,
  resolveDetailListContext,
  writeDetailListContext,
  type DetailListContext
} from "./detail-list-nav";

const context = (overrides: Partial<DetailListContext> = {}): DetailListContext => ({
  kind: "card",
  listKey: "/cards/jp?sort_by=id",
  listHref: "/cards/jp?sort_by=id&view=agenda",
  dataHref: "/cards/jp/data?page=1&sort_by=id",
  page: 1,
  hasNext: true,
  spoiler: false,
  detailPrefix: "/card/jp/",
  entries: [
    { id: "1", title: "One" },
    { id: "2", title: "Two" },
    { id: "3", title: "Three" }
  ],
  currentPath: "/card/jp/2",
  ...overrides
});

afterEach(() => {
  sessionStorage.clear();
  armDetailListNav("", "");
});

describe("detail list context storage", () => {
  it("writes and reads the context back", () => {
    writeDetailListContext(context());
    expect(readDetailListContext()).toEqual(context());
  });

  it("reads nothing from missing, broken, or foreign data", () => {
    expect(readDetailListContext()).toBeNull();
    sessionStorage.setItem(DETAIL_LIST_NAV_STORAGE_KEY, "{");
    expect(readDetailListContext()).toBeNull();
    for (const value of [
      [],
      { ...context(), kind: "stamp" },
      { ...context(), page: "1" },
      { ...context(), dataHref: 3 },
      { ...context(), entries: [{ id: 1, title: "One" }] }
    ]) {
      sessionStorage.setItem(DETAIL_LIST_NAV_STORAGE_KEY, JSON.stringify(value));
      expect(readDetailListContext()).toBeNull();
    }
    expect(readDetailListContext(null)).toBeNull();
  });

  it("ignores storage that cannot be written", () => {
    const storage = {
      setItem: () => {
        throw new Error("full");
      }
    } as unknown as Storage;
    expect(writeDetailListContext(context(), storage)).toEqual(context());
  });

  it("keeps the part of a long list around the current item, so loading more follows on", () => {
    const entries = Array.from({ length: DETAIL_LIST_NAV_MAX_ENTRIES + 10 }, (_, index) => ({
      id: String(index),
      title: ""
    }));
    const late = writeDetailListContext(context({ entries, currentPath: "/card/jp/500" }));
    expect(late.entries).toHaveLength(DETAIL_LIST_NAV_MAX_ENTRIES);
    expect(late.entries[0]!.id).toBe("10");
    expect(late.hasNext).toBe(true);

    // Near the start, the tail goes and the list stops there.
    const early = writeDetailListContext(context({ entries, currentPath: "/card/jp/3" }));
    expect(early.entries[0]!.id).toBe("3");
    expect(early.entries).toHaveLength(DETAIL_LIST_NAV_MAX_ENTRIES);
    expect(early.hasNext).toBe(false);
  });
});

describe("resolveDetailListContext", () => {
  const visit = (type: string | null, from: string | null = "/cards/jp", path = "/card/jp/2") => ({
    kind: "card" as const,
    type,
    from,
    path
  });

  it("accepts a link only when the list armed it", () => {
    expect(resolveDetailListContext(context(), visit("link"))).toBeNull();
    armDetailListNav("/cards/jp", "/card/jp/2");
    expect(resolveDetailListContext(context(), visit("link"))).toEqual(context());
    expect(resolveDetailListContext(context(), visit("goto"))).toEqual(context());
    // The same item opened from elsewhere has no list.
    expect(resolveDetailListContext(context(), visit("link", "/"))).toBeNull();
  });

  it("keeps the list on a reload or a history step to the same page", () => {
    expect(resolveDetailListContext(context(), visit("enter", null))).toEqual(context());
    expect(resolveDetailListContext(context(), visit("popstate"))).toEqual(context());
    expect(resolveDetailListContext(context(), visit(null, null))).toEqual(context());
  });

  it("has no list for another page, kind, or an item outside the list", () => {
    expect(resolveDetailListContext(null, visit("enter"))).toBeNull();
    expect(resolveDetailListContext(context(), visit("enter", null, "/card/jp/3"))).toBeNull();
    expect(resolveDetailListContext(context(), { ...visit("enter"), kind: "music" })).toBeNull();
    expect(
      resolveDetailListContext(
        context({ currentPath: "/card/jp/9" }),
        visit("enter", null, "/card/jp/9")
      )
    ).toBeNull();
  });
});

describe("neighbours", () => {
  it("finds the items around the current one", () => {
    expect(getDetailListNeighbours(context(), "/card/jp/2")).toEqual({
      previous: { id: "1", title: "One" },
      next: { id: "3", title: "Three" },
      canLoadMore: false
    });
    expect(getDetailListNeighbours(context(), "/card/jp/1")?.previous).toBeNull();
    expect(getDetailListNeighbours(context(), "/card/jp/9")).toBeNull();
  });

  it("offers to load more at the end of the loaded items when the list has more", () => {
    expect(getDetailListNeighbours(context(), "/card/jp/3")).toEqual({
      previous: { id: "2", title: "Two" },
      next: null,
      canLoadMore: true
    });
    expect(getDetailListNeighbours(context({ hasNext: false }), "/card/jp/3")?.canLoadMore).toBe(
      false
    );
    expect(getDetailListNeighbours(context({ dataHref: null }), "/card/jp/3")?.canLoadMore).toBe(
      false
    );
  });

  it("builds detail paths and the next data page's address", () => {
    expect(getDetailPath(context(), "a b")).toBe("/card/jp/a%20b");
    expect(getNextDataHref(context({ page: 2 }))).toBe("/cards/jp/data?page=3&sort_by=id");
    expect(getNextDataHref(context({ dataHref: "/costumes/jp/data" }))).toBe(
      "/costumes/jp/data?page=2"
    );
    expect(getNextDataHref(context({ hasNext: false }))).toBeNull();
    expect(getNextDataHref(context({ dataHref: null }))).toBeNull();
  });
});

describe("appendDetailListPage", () => {
  const now = Date.UTC(2026, 0, 1);
  const future = now + 1000;

  it("adds new items in order, without repeats, and takes the page's pagination", () => {
    const next = appendDetailListPage(
      context(),
      {
        items: [
          { id: "3", prefix: "Three" },
          { id: 4, prefix: "Four" },
          { id: "5", prefix: 5 },
          { prefix: "No id" },
          "junk"
        ],
        pagination: { page: 2, hasNext: false }
      },
      now
    );
    expect(next?.entries.map((entry) => [entry.id, entry.title])).toEqual([
      ["1", "One"],
      ["2", "Two"],
      ["3", "Three"],
      ["4", "Four"],
      ["5", ""]
    ]);
    expect(next?.page).toBe(2);
    expect(next?.hasNext).toBe(false);
  });

  it("leaves upcoming items out when the list hid spoilers", () => {
    const payload = {
      items: [
        { id: "4", prefix: "Soon", releaseAt: future },
        { id: "5", prefix: "Out", releaseAt: null, archivePublishedAt: now - 1000 },
        { id: "6", prefix: "Odd", releaseAt: { at: future } }
      ],
      pagination: { page: 2, hasNext: true }
    };
    expect(appendDetailListPage(context(), payload, now)?.entries.map((entry) => entry.id)).toEqual(
      ["1", "2", "3", "5", "6"]
    );
    expect(
      appendDetailListPage(context({ spoiler: true }), payload, now)?.entries.map(
        (entry) => entry.id
      )
    ).toEqual(["1", "2", "3", "4", "5", "6"]);
  });

  it("reads each kind's title and release time", () => {
    const page = (item: Record<string, unknown>) => ({
      items: [{ id: "9", ...item }],
      pagination: { page: 2, hasNext: false }
    });
    const titleOf = (kind: DetailListContext["kind"], item: Record<string, unknown>) =>
      appendDetailListPage(context({ kind }), page(item), now)?.entries.at(-1);
    expect(titleOf("music", { title: "Song", publishedAt: now })?.title).toBe("Song");
    expect(titleOf("event", { title: "Event", startAt: new Date(future).toISOString() })?.id).toBe(
      "3"
    );
    expect(titleOf("gacha", { title: "Gacha", startAt: now })?.title).toBe("Gacha");
    expect(titleOf("virtualLive", { name: "Live", startAt: null })?.title).toBe("Live");
    expect(titleOf("costume", { name: "Outfit" })?.title).toBe("Outfit");
    expect(titleOf("mysekaiFixture", { name: "Chair" })?.title).toBe("Chair");
  });

  it("rejects a payload that is not a list page", () => {
    expect(appendDetailListPage(context(), null)).toBeNull();
    expect(appendDetailListPage(context(), { items: [] })).toBeNull();
    expect(
      appendDetailListPage(context(), { items: [], pagination: { page: "2", hasNext: true } })
    ).toBeNull();
  });
});
