import { describe, expect, it } from "vitest";
import { eventDays, isOngoing } from "./event-time.js";
import { libraryParams, moreHref, parseLibraryQuery, parseCharacters } from "./library-query.js";

const parse = (search: string) => parseLibraryQuery(new URLSearchParams(search));

describe("library query", () => {
  it("defaults to newest cards", () => {
    const query = parse("");
    expect(query.cat).toBe("cards");
    expect(query.sort).toMatchObject({ key: "releaseAt", order: "desc" });
    expect(libraryParams(query).toString()).toBe("cat=cards");
  });

  it("keeps only the filters a category has", () => {
    const query = parse("cat=songs&unit=street&rarity=rarity_4&c=20&attr=cute&q=x");
    expect(query).toMatchObject({ cat: "songs", unit: "street", rarity: null, attr: null, q: "x" });
    expect(query.characters).toEqual([]);
    expect(parse("cat=events&type=world_bloom").type).toBe("world_bloom");
    expect(parse("cat=events&type=nope").type).toBeNull();
    expect(parse("cat=gacha&ongoing=1").ongoing).toBe(true);
    expect(parse("cat=honors&q=x").q).toBe("");
  });

  it("accepts only sorts the API supports", () => {
    expect(parse("cat=cards&sort=prefix&order=asc").sort).toMatchObject({ key: "prefix" });
    expect(parse("cat=cards&sort=power&order=desc").sort).toMatchObject({ key: "releaseAt" });
    expect(parse("cat=comics").sort).toBeNull();
  });

  it("writes non-default values back and pages through the endpoint", () => {
    const query = parse("cat=cards&sort=releaseAt&order=asc&c=20,20,99&rarity=rarity_4");
    expect(query.characters).toEqual([20]);
    expect(libraryParams(query).toString()).toBe(
      "cat=cards&sort=releaseAt&order=asc&c=20&rarity=rarity_4"
    );
    expect(moreHref(query, 2, "jp")).toBe(
      "/library/more?cat=cards&sort=releaseAt&order=asc&c=20&rarity=rarity_4&page=2&region=jp"
    );
  });

  it("reads character lists", () => {
    expect(parseCharacters("17,20,x,0,27,17")).toEqual([17, 20]);
    expect(parseCharacters(null)).toEqual([]);
  });
});

describe("event time", () => {
  const event = { startAt: 0, aggregateAt: 8 * 86_400_000 + 3_600_000 };
  it("counts the days an event runs", () => {
    expect(eventDays(event)).toBe(8);
    expect(eventDays({ startAt: null, aggregateAt: 1 })).toBeNull();
  });
  it("tells whether it is running", () => {
    expect(isOngoing(event, 1)).toBe(true);
    expect(isOngoing(event, event.aggregateAt)).toBe(false);
  });
});
