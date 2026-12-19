import { describe, expect, it } from "vitest";
import { fetchAllPages, toEventRow } from "./events-list.js";
import { songsSungBy, toGachaRow, toLiveRow, toSongRow } from "./library.js";

describe("library rows", () => {
  it("reads a song with its levels and singers", () => {
    const song = toSongRow({
      id: 797,
      title: "ラプラスショコラ",
      assetbundleName: "jacket_s_797",
      tags: ["all", "idol"],
      composer: "Kai",
      publishedAt: 1796104800000,
      availableRegions: ["jp"],
      difficulties: [
        { musicDifficulty: "expert", playLevel: 25 },
        { musicDifficulty: "master", playLevel: 30 }
      ],
      vocalCharacterIds: ["5", "6", "21", "21"]
    });
    expect(song).toMatchObject({
      id: 797,
      unit: "idol",
      masterLevel: 30,
      appendLevel: null,
      vocalCharacterIds: [5, 6, 21]
    });
    expect(songsSungBy(song ? [song] : [], [21])).toHaveLength(1);
    expect(songsSungBy(song ? [song] : [], [20])).toHaveLength(0);
  });

  it("reads events, gacha and virtual lives", () => {
    expect(
      toEventRow({
        id: 228,
        name: "Spark the Pulse",
        eventType: "marathon",
        unit: "street",
        bannerGameCharacterId: 12,
        startAt: 1,
        aggregateAt: 2
      })
    ).toMatchObject({ id: 228, bannerCharacterId: 12, unit: "street" });
    expect(toGachaRow({ id: 1, name: "G", gachaType: "ceil", endAt: 5 })).toMatchObject({
      gachaType: "ceil",
      endAt: 5
    });
    expect(toLiveRow({ id: 2, virtualLiveType: "streaming" })).toMatchObject({
      name: "",
      virtualLiveType: "streaming"
    });
    expect(toEventRow({ name: "no id" })).toBeNull();
  });

  it("fetches every page of a list", async () => {
    const pages: number[] = [];
    const all = await fetchAllPages(async (page) => {
      pages.push(page);
      return { items: [page * 10, page * 10 + 1], total: 5, hasNext: page < 3, page };
    });
    expect(pages.sort()).toEqual([1, 2, 3]);
    expect(all).toEqual([10, 11, 20, 21, 30, 31]);
  });
});
