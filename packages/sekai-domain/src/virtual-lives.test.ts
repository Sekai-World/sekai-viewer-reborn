import { describe, expect, it } from "vitest";
import {
  characterOfUnit,
  dayKey,
  expandWeeklyShows,
  nextShow,
  showsByDay,
  toCheerItems,
  toSetlist,
  toVirtualLive,
  toVirtualLiveShows,
  zoneOffset
} from "./index.js";

// Shaped like `/virtualLives/jp/527` (trimmed).
const rawLive = {
  id: 527,
  name: "Spark the Pulse アフターライブ",
  virtualLiveType: "normal",
  assetbundleName: "vlentrance_00527",
  startAt: 1796018400000,
  endAt: 1796968799000,
  screenMvMusicVocal: { musicId: 716 },
  virtualLiveCharacters: [
    { gameCharacterUnitId: 22, seq: 5 },
    { gameCharacterUnitId: 9, seq: 1 }
  ],
  virtualLiveRewards: [
    {
      virtualLiveType: "normal",
      resourceBox: {
        details: [
          { resourceType: "jewel", resourceQuantity: 300, seq: 2 },
          {
            resourceType: "stamp",
            resourceName: "[スタンプ]冬弥：世界で歌いたい",
            resourceAssetbundleName: "stamp1016",
            resourceQuantity: 1,
            seq: 1
          }
        ]
      }
    }
  ],
  virtualLiveBeginnerSchedules: [
    { dayOfWeek: "monday", startTime: "20:00:00", endTime: "20:14:00" }
  ]
};

describe("toVirtualLive", () => {
  it("reads the live, its performers and rewards", () => {
    const live = toVirtualLive(rawLive);
    expect(live).toMatchObject({
      id: 527,
      type: "normal",
      characterUnitIds: [9, 22],
      screenMusicId: 716,
      weeklyShows: [{ dayOfWeek: 1, start: 1200, end: 1214 }]
    });
    expect(live?.rewards[0].items.map((item) => item.type)).toEqual(["stamp", "jewel"]);
    expect(toVirtualLive({})).toBeNull();
  });

  it("orders shows and the setlist", () => {
    expect(
      toVirtualLiveShows([
        { startAt: 300, endAt: 400 },
        { startAt: 100, endAt: 200 },
        { startAt: null, endAt: 1 }
      ])
    ).toEqual([
      { startAt: 100, endAt: 200 },
      { startAt: 300, endAt: 400 }
    ]);
    expect(
      toSetlist([
        { id: 2, seq: 2, virtualLiveSetlistType: "music", musicId: 679, musicVocalId: 1793 },
        { id: 3, seq: 3, virtualLiveSetlistType: "mc_timeline", musicId: 679 },
        { id: 1, seq: 1, virtualLiveSetlistType: "mc" }
      ])
    ).toEqual([
      { id: 1, kind: "mc", musicId: null, musicVocalId: null },
      { id: 2, kind: "song", musicId: 679, musicVocalId: 1793 },
      { id: 3, kind: "mc", musicId: null, musicVocalId: null }
    ]);
  });

  it("lists the cheer items anyone can throw, cheapest first", () => {
    const items = toCheerItems([
      { id: 5, name: "レーザー", costVirtualCoin: 450, virtualItemCategory: "spread", seq: 150 },
      { id: 1, name: "紙吹雪", costVirtualCoin: 30, virtualItemCategory: "normal", seq: 10 },
      { id: 19, name: "鳴り響くギター", costVirtualCoin: 300, gameCharacterUnitId: 1 },
      { id: 222, name: "一歌応援うちわ", costVirtualCoin: 300, virtualItemType: "user_owned" }
    ]);
    expect(items.map((item) => [item.id, item.venueWide, item.special])).toEqual([
      [1, false, false],
      [19, false, true],
      [5, true, false]
    ]);
  });

  it("maps game character units to characters", () => {
    expect(characterOfUnit(9)).toBe(9);
    expect(characterOfUnit(27)).toBe(21);
    expect(characterOfUnit(31)).toBe(21);
    expect(characterOfUnit(32)).toBe(22);
    expect(characterOfUnit(56)).toBe(26);
    expect(characterOfUnit(57)).toBeNull();
  });
});

describe("show times", () => {
  // 2026-12-14 (a Monday) 12:00 in Japan.
  const mondayNoonJst = Date.UTC(2026, 11, 14, 3);

  it("knows a zone's offset and calendar day", () => {
    expect(zoneOffset(mondayNoonJst, "Asia/Tokyo")).toBe(540);
    expect(zoneOffset(Date.UTC(2026, 6, 1), "America/Los_Angeles")).toBe(-420);
    expect(dayKey(Date.UTC(2026, 11, 14, 16), "Asia/Tokyo")).toBe("2026-12-15");
    expect(dayKey(Date.UTC(2026, 11, 14, 16), "UTC")).toBe("2026-12-14");
  });

  it("expands a weekly schedule into show times", () => {
    const shows = expandWeeklyShows(
      [{ dayOfWeek: 1, start: 20 * 60, end: 20 * 60 + 14 }],
      mondayNoonJst,
      8,
      "Asia/Tokyo"
    );
    expect(shows).toEqual([
      { startAt: Date.UTC(2026, 11, 14, 11), endAt: Date.UTC(2026, 11, 14, 11, 14) },
      { startAt: Date.UTC(2026, 11, 21, 11), endAt: Date.UTC(2026, 11, 21, 11, 14) }
    ]);
  });

  it("places a show right after a daylight-saving change at the right instant", () => {
    // Los Angeles moves to PDT (UTC−7) at 02:00 on Sunday 2027-03-14; 05:00 is 12:00 UTC.
    const shows = expandWeeklyShows(
      [{ dayOfWeek: 0, start: 5 * 60, end: 5 * 60 + 30 }],
      Date.UTC(2027, 2, 13, 20),
      2,
      "America/Los_Angeles"
    );
    expect(shows[0]?.startAt).toBe(Date.UTC(2027, 2, 14, 12));
  });

  it("finds the next show and groups shows by day", () => {
    const shows = [
      { startAt: Date.UTC(2026, 11, 14, 10), endAt: Date.UTC(2026, 11, 14, 10, 10) },
      { startAt: Date.UTC(2026, 11, 14, 16), endAt: Date.UTC(2026, 11, 14, 16, 10) }
    ];
    expect(nextShow(shows, Date.UTC(2026, 11, 14, 10, 5))).toBe(shows[0]);
    expect(nextShow(shows, Date.UTC(2026, 11, 14, 11))).toBe(shows[1]);
    expect(nextShow(shows, Date.UTC(2026, 11, 15))).toBeNull();
    expect(showsByDay(shows, "Asia/Tokyo").map((day) => [day.day, day.shows.length])).toEqual([
      ["2026-12-14", 1],
      ["2026-12-15", 1]
    ]);
  });
});
