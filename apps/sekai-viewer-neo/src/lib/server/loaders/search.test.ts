import { describe, expect, it } from "vitest";
import { parseLibraryQuery } from "#lib/views/library/library-query.js";
import { applySearch } from "#lib/views/library/search-apply.js";
import { textOnlySearch } from "./search.js";

const tab = (params: string) =>
  textOnlySearch(applySearch(parseLibraryQuery(new URLSearchParams(params))).query);

describe("textOnlySearch", () => {
  it("pages a tab through the search when text is its only condition", () => {
    expect(tab("cat=songs&q=melt")).toBe("musics");
    expect(tab("cat=cards&q=melt")).toBe("cards");
    expect(tab("cat=events&q=melt")).toBe("events");
  });

  it("keeps the list for other conditions, sorts and tabs", () => {
    expect(tab("cat=songs")).toBeNull();
    expect(tab("cat=songs&q=leo/need")).toBeNull();
    expect(tab("cat=songs&q=melt&unit=idol")).toBeNull();
    expect(tab("cat=songs&q=melt&sort=masterLevel&order=desc")).toBeNull();
    expect(tab("cat=cards&q=miku melt")).toBeNull();
    expect(tab("cat=cards&q=melt&rarity=rarity_4")).toBeNull();
    expect(tab("cat=costumes&q=melt")).toBeNull();
  });
});
