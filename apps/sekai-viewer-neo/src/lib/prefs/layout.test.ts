import { describe, expect, it } from "vitest";
import { navEntries } from "#lib/nav.js";
import {
  areas,
  defaultLayout,
  destination,
  matchingPin,
  namedPin,
  navigation,
  optionsFor,
  parseLayout,
  presetItems,
  presets,
  validItems
} from "./layout.js";
import { libraryDestination, pinTarget } from "./pins.js";

describe("pins", () => {
  it("keeps My oshi separate from a character and from the directory", () => {
    const ids = ["oshi", "characters", "character:21"];
    for (const area of ["sidebar", "dock"] as const) {
      expect(presetItems(area, "collect")).toContain("oshi");
      expect(presetItems(area, "default")).not.toContain("oshi");
    }
    expect(destination("oshi")?.href).toBe("/characters?oshi=1");
    expect(destination("character:21")?.href).toBe("/characters?c=21");
    for (const [query, active] of [
      ["oshi=1", "oshi"],
      ["c=21&tab=story", "character:21"],
      ["c=1", "characters"],
      ["", "characters"]
    ]) {
      expect(navigation(ids, "/characters", new URLSearchParams(query)).active).toBe(active);
    }
    expect(pinTarget(new URL("https://example.test/characters?c=27"))).toBeNull();
    expect(pinTarget(new URL("https://example.test/characters?tab=story"))).toBe("character:21");
    expect(pinTarget(new URL("https://example.test/characters?c=21&tab=cards&region=tw"))).toBe(
      "character:21"
    );
  });

  it.each([
    ["cat=cards&region=tw&page=7&spoiler=1", "cards"],
    ["q=hello%23world&region=en&foo=42", "find:q=hello%23world"],
    [
      "rarity=rarity_4&cat=cards&c=21,1,1,99&page=2&order=asc&sort=releaseAt",
      "find:cat=cards&sort=releaseAt&order=asc&c=21%2C1&rarity=rarity_4"
    ],
    ["cat=fixtures&sub=13&genre=4&page=5&region=cn", "find:cat=fixtures&genre=4&sub=13"],
    ["cat=materials&unknown=1", "materials"],
    ["cat=bogus&garbage=true", "library"]
  ])("retains only canonical Library conditions from %s", (query, expected) => {
    const target = libraryDestination(new URLSearchParams(query));
    expect(target).toBe(expected);
    expect(destination(expected)).toBeDefined();
  });

  it("prefers a saved search over its category even on a different server or results page", () => {
    const target = "find:cat=cards&c=21&rarity=rarity_4";
    const id = namedPin(target, "  Miku #4  ");
    const sidebar = ["library", "cards", id];
    expect(destination(id)).toMatchObject({
      label: "Miku #4",
      href: "/library?cat=cards&c=21&rarity=rarity_4"
    });
    expect(parseLayout(JSON.stringify({ sidebar })).sidebar).toEqual(sidebar);
    expect(matchingPin(sidebar, target)).toBe(id);
    expect(validItems("sidebar", [...sidebar, namedPin(target, "4★")])).toBe(false);
    const params = new URLSearchParams("region=kr&cat=cards&page=4&rarity=rarity_4&c=21");
    expect(navigation(sidebar, "/library", params).active).toBe(id);
    params.delete("rarity");
    expect(navigation(sidebar, "/library", params).active).toBe("cards");
  });

  it("rejects malformed or noncanonical pins from storage without losing other areas", () => {
    const dock = ["oshi", "character:21"];
    for (const id of [
      null,
      {},
      21,
      "character:0",
      "character:002",
      "character:27",
      "find:cat=cards",
      "find:q=a&region=jp",
      "find:q=b# ",
      `find:q=a#${"a".repeat(25)}`,
      "find://example.org"
    ]) {
      expect(parseLayout(JSON.stringify({ sidebar: ["library", id], dock }))).toEqual({
        ...defaultLayout,
        dock
      });
    }
  });
});

describe("layout presets", () => {
  it.each(["desktop", "mobile"] as const)(
    "shows My oshi once in place of the old spotlight on %s",
    (area) => {
      expect(defaultLayout[area].slice(0, 4)).toEqual(["oshi", "event", "cards", "songs"]);
      expect(optionsFor(area).some(({ id }) => id === "spotlight")).toBe(false);
      const restore = (...ids: string[]) => parseLayout(JSON.stringify({ [area]: ids }))[area];
      expect(restore("news", "spotlight", "songs", "oshi")).toEqual(["news", "oshi", "songs"]);
      expect(restore("oshi", "cards", "spotlight")).toEqual(["oshi", "cards"]);
      expect(restore("spotlight")).toEqual(["oshi"]);
      expect(restore("cards", "songs")).toEqual(["cards", "songs"]);
    }
  );

  it.each(areas)("offers unique, valid starting points for %s", (area) => {
    const options = optionsFor(area);
    expect(new Set(options.map(({ id }) => id)).size).toBe(options.length);
    const choices = presets.map((preset) => presetItems(area, preset));
    expect(new Set(choices.map((items) => items.join())).size).toBe(presets.length);
    for (const items of choices) expect(validItems(area, items)).toBe(true);
    expect(choices[0]).toEqual(defaultLayout[area]);
  });

  it("keeps layouts usable even when loaded from an old or edited backup", () => {
    expect(parseLayout("{")).toEqual(defaultLayout);
    expect(parseLayout(null)).toEqual(defaultLayout);
    expect(
      parseLayout(
        JSON.stringify({
          desktop: ["schedule", "cards"],
          mobile: ["schedule"],
          sidebar: ["library", "https://example.test/"],
          dock: ["me", "me"]
        })
      )
    ).toEqual({ ...defaultLayout, desktop: ["schedule", "cards"] });
    expect(validItems("sidebar", ["now", "characters"])).toBe(false);
    expect(validItems("desktop", [])).toBe(false);
    expect(validItems("dock", ["me"])).toBe(false);
    expect(validItems("dock", ["now", "cards", "songs", "events", "me"])).toBe(false);
    expect(validItems("dock", [...defaultLayout.dock, "cards"])).toBe(true);
  });
});

describe("navigation destinations", () => {
  it("keeps main destinations reachable, even with only two category shortcuts", () => {
    const nav = navigation(["cards", "owned"], "/characters", new URLSearchParams("c=1"));
    expect(nav.entries.map(({ href }) => href)).toEqual(["/library?cat=cards", "/me?tab=owned"]);
    expect(nav.more.map(({ id }) => id)).toEqual(navEntries.map(({ id }) => id));
    expect(nav.active).toBe("characters");
  });

  it("prefers exact pins, keeps key numbers and never matches a different parent's tab", () => {
    const ids = ["me", "owned", "cards", "library", "characters", "now"];
    const params = new URLSearchParams("cat=cards&tab=owned&region=tw");
    const nav = navigation(ids, "/library", params);
    expect(nav.active).toBe("cards");
    expect(nav.entries.map(({ shortcut }) => shortcut)).toEqual([
      "4",
      undefined,
      undefined,
      "2",
      "3",
      "1"
    ]);
    expect(nav.more).toEqual([]);
    expect(navigation(ids, "/me", params).active).toBe("owned");
    expect(navigation(ids, "/me", new URLSearchParams("tab=cards")).active).toBe("me");
    expect(navigation(ids, "/library", new URLSearchParams("cat=gacha")).active).toBe("library");
    expect(navigation(ids, "/card/tw/10", params).active).toBeUndefined();
  });
});
