import { afterEach, describe, expect, it } from "vitest";
import {
  appendDetailListPage,
  armDetailListNav,
  clearDetailListContext,
  DETAIL_LIST_NAV_MAX_ENTRIES,
  DETAIL_LIST_NAV_STORAGE_KEY,
  getDetailListNeighbours,
  getDetailPath,
  disarmDetailListNav,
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
  ongoingFirst: false,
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
  disarmDetailListNav();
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
      { ...context(), entries: [{ id: 1, title: "One" }] },
      { ...context(), entries: [{ id: "1", title: "One", ongoing: "yes" }] },
      { ...context(), ongoingFirst: undefined }
    ]) {
      sessionStorage.setItem(DETAIL_LIST_NAV_STORAGE_KEY, JSON.stringify(value));
      expect(readDetailListContext()).toBeNull();
    }
    expect(readDetailListContext(null)).toBeNull();
  });

  it("refuses addresses that leave the site or the kind's pages", () => {
    const stored = (overrides: Record<string, unknown>) => {
      sessionStorage.setItem(
        DETAIL_LIST_NAV_STORAGE_KEY,
        JSON.stringify({ ...context(), ...overrides })
      );
      return readDetailListContext();
    };
    for (const listHref of [
      "javascript:alert(1)",
      "//evil.test/cards/jp",
      "/\\evil.test/cards/jp",
      "https://evil.test/cards/jp",
      "/musics/jp",
      "/cards/jp\nx"
    ]) {
      expect(stored({ listHref })).toBeNull();
    }
    expect(stored({ dataHref: "//evil.test/cards/jp/data" })).toBeNull();
    expect(stored({ detailPrefix: "/music/jp/" })).toBeNull();
    expect(stored({ detailPrefix: "/card/jp" })).toBeNull();
    expect(stored({ currentPath: "/card/de/2" })).toBeNull();
    expect(stored({ currentPath: "javascript:alert(1)" })).toBeNull();
    expect(stored({ dataHref: null })).toEqual(context({ dataHref: null }));
    expect(
      stored({
        kind: "mysekaiFixture",
        listHref: "/mysekai/fixtures/jp",
        dataHref: "/mysekai/fixtures/jp/data",
        detailPrefix: "/mysekai/fixture/jp/",
        currentPath: "/mysekai/fixture/jp/2"
      })?.kind
    ).toBe("mysekaiFixture");
  });

  it("forgets the context on request", () => {
    writeDetailListContext(context());
    clearDetailListContext();
    expect(readDetailListContext()).toBeNull();
    const broken = {
      removeItem: () => {
        throw new Error("blocked");
      }
    } as unknown as Storage;
    expect(() => clearDetailListContext(broken)).not.toThrow();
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

  it("accepts a link only when the list armed it, once", () => {
    expect(resolveDetailListContext(context(), visit("link"))).toBeNull();
    armDetailListNav("/cards/jp", "/card/jp/2");
    // The same item opened from elsewhere has no list, and leaves the arm in place.
    expect(resolveDetailListContext(context(), visit("link", "/"))).toBeNull();
    expect(resolveDetailListContext(context(), visit("link"))).toEqual(context());
    // A later link along the same way is not the armed one any more.
    expect(resolveDetailListContext(context(), visit("link"))).toBeNull();
    armDetailListNav("/cards/jp", "/card/jp/2");
    expect(resolveDetailListContext(context(), visit("goto"))).toEqual(context());
    armDetailListNav("/cards/jp", "/card/jp/2");
    disarmDetailListNav();
    expect(resolveDetailListContext(context(), visit("link"))).toBeNull();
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

  it("orders the entries ongoing first when the list did", () => {
    const now = Date.UTC(2026, 5, 1);
    const ongoingFirst = context({
      kind: "gacha",
      listHref: "/gachas/jp",
      dataHref: "/gachas/jp/data?page=1",
      detailPrefix: "/gacha/jp/",
      currentPath: "/gacha/jp/2",
      ongoingFirst: true,
      entries: [
        { id: "1", title: "Running", ongoing: true },
        { id: "2", title: "Ended", ongoing: false }
      ]
    });
    const payload = {
      items: [
        { id: "3", title: "Also running", startAt: now - 1000, endAt: now + 1000 },
        { id: "4", title: "Old", startAt: now - 2000, endAt: now - 1000 }
      ],
      pagination: { page: 2, hasNext: false }
    };
    expect(
      appendDetailListPage(ongoingFirst, payload, now)?.entries.map((entry) => entry.id)
    ).toEqual(["1", "3", "2", "4"]);
    // Without the order, the page goes at the end.
    expect(
      appendDetailListPage({ ...ongoingFirst, ongoingFirst: false }, payload, now)?.entries.map(
        (entry) => entry.id
      )
    ).toEqual(["1", "2", "3", "4"]);

    const event = (item: Record<string, unknown>) =>
      appendDetailListPage(
        { ...ongoingFirst, kind: "event", entries: [{ id: "1", title: "", ongoing: false }] },
        { items: [{ id: "9", ...item }], pagination: { page: 2, hasNext: false } },
        now
      )?.entries[0]?.id;
    expect(event({ startAt: new Date(now - 1000).toISOString(), endAt: now + 1000 })).toBe("9");
    expect(event({ startAt: null, endAt: null })).toBe("1");
    const live = (status: string) =>
      appendDetailListPage(
        {
          ...ongoingFirst,
          kind: "virtualLive",
          entries: [{ id: "1", title: "", ongoing: false }]
        },
        { items: [{ id: "9", status }], pagination: { page: 2, hasNext: false } },
        now
      )?.entries[0]?.id;
    expect(live("ongoing")).toBe("9");
    expect(live("ended")).toBe("1");
  });

  it("rejects a payload that is not a list page", () => {
    expect(appendDetailListPage(context(), null)).toBeNull();
    expect(appendDetailListPage(context(), { items: [] })).toBeNull();
    expect(
      appendDetailListPage(context(), { items: [], pagination: { page: "2", hasNext: true } })
    ).toBeNull();
  });
});
