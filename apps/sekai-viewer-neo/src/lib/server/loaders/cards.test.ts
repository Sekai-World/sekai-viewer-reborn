import { MasterApiError, type Json, type MasterApi } from "@platform/sekai-domain";
import { describe, expect, it } from "vitest";
import {
  fetchCardGachaPage,
  fetchMasterRankBonuses,
  loadCardEvents,
  toCardGachas
} from "./cards.js";

/** A fake API answering `events/<region>/<id>` from `events`; a missing ID fails like a 404. */
const fakeApi = (events: Record<number, Json>) => {
  const paths: string[] = [];
  const api: MasterApi = {
    get: (path) => {
      paths.push(path);
      const event = events[Number(path.split("/").at(-1))];
      return event
        ? Promise.resolve(event)
        : Promise.reject(new MasterApiError(path, 404, "Not found"));
    }
  };
  return { api, paths };
};

const summary = (id: number, startAt: number) => ({
  id,
  name: `Event ${id}`,
  eventType: "marathon",
  assetbundleName: `event_${id}`,
  startAt,
  aggregateAt: startAt + 10,
  closedAt: startAt + 20
});

describe("loadCardEvents", () => {
  it("reads each event once for its unit and virtual live, newest first", async () => {
    const { api, paths } = fakeApi({
      143: {
        ...summary(143, 2_000),
        unit: "idol",
        virtualLive: {
          id: 326,
          name: "After live",
          virtualLiveType: "normal",
          assetbundleName: "vlentrance_00326",
          startAt: 2_000,
          endAt: 2_020
        }
      },
      90: { ...summary(90, 1_000), unit: "none" }
    });
    const result = await loadCardEvents(api, "jp", [
      { eventId: 90, event: summary(90, 1_000) },
      { eventId: 143, event: summary(143, 2_000) },
      { eventId: 143, event: summary(143, 2_000) }
    ]);

    expect(paths).toEqual(["events/jp/90", "events/jp/143"]);
    expect(result.events.map((event) => [event.id, event.unit])).toEqual([
      [143, "idol"],
      [90, "none"]
    ]);
    expect(result.virtualLives).toEqual([
      {
        id: 326,
        name: "After live",
        type: "normal",
        assetBundleName: "vlentrance_00326",
        startAt: 2_000,
        endAt: 2_020
      }
    ]);
  });

  it("keeps the detail's summary when the event cannot be read", async () => {
    const { api } = fakeApi({});
    const result = await loadCardEvents(api, "en", [{ eventId: 7, event: summary(7, 500) }]);

    expect(result.events).toEqual([
      {
        id: 7,
        name: "Event 7",
        eventType: "marathon",
        unit: null,
        assetBundleName: "event_7",
        startAt: 500,
        aggregateAt: 510,
        closedAt: 520,
        bannerCharacterId: null
      }
    ]);
    expect(result.virtualLives).toEqual([]);
  });

  it("asks nothing for a card without events", async () => {
    const { api, paths } = fakeApi({});
    expect(await loadCardEvents(api, "jp", undefined)).toEqual({ events: [], virtualLives: [] });
    expect(paths).toEqual([]);
  });
});

describe("toCardGachas", () => {
  it("lists the detail's gachas newest first", () => {
    expect(
      toCardGachas([
        { id: 577, name: "Me and my diva", assetbundleName: "ab_gacha_577", startAt: 1_000 },
        { id: 686, name: "Rerun", assetbundleName: "ab_gacha_686", startAt: 3_000 },
        { id: 647, name: "New Year", assetbundleName: "ab_gacha_647", startAt: 2_000 },
        { name: "No ID" }
      ])
    ).toEqual([
      { id: 686, name: "Rerun", startAt: 3_000 },
      { id: 647, name: "New Year", startAt: 2_000 },
      { id: 577, name: "Me and my diva", startAt: 1_000 }
    ]);
  });
});

describe("fetchCardGachaPage", () => {
  it("lists every gacha holding the card, newest first, without its pick-ups", async () => {
    const calls: [string, unknown][] = [];
    const api: MasterApi = {
      get: (path, query) => {
        calls.push([path, query]);
        return Promise.resolve({
          items: [
            { id: 900, name: "Colorful Pass", startAt: 3_000 },
            { id: 686, name: "Rerun", startAt: 2_000 },
            { id: 650, name: "Select", startAt: 1_000 }
          ],
          pagination: { page: 2, total: 30, has_next: true }
        });
      }
    };
    expect(await fetchCardGachaPage(api, "tw", 120, 2, [686, 577])).toEqual({
      items: [
        { id: 900, name: "Colorful Pass", startAt: 3_000 },
        { id: 650, name: "Select", startAt: 1_000 }
      ],
      total: 28,
      hasNext: true,
      page: 2
    });
    expect(calls).toEqual([
      [
        "gachas/tw/list",
        { card_id: "120", page: 2, page_size: 10, sort_by: "startAt", sort_order: "desc" }
      ]
    ]);
  });
});

describe("fetchMasterRankBonuses", () => {
  it("lists a rarity's master rank bonuses in rank order", async () => {
    const asked: string[] = [];
    const lesson = (rarity: string, rank: number, bonus: number) => ({
      cardRarityType: rarity,
      masterRank: rank,
      power1BonusFixed: bonus,
      power2BonusFixed: bonus + 1,
      power3BonusFixed: bonus + 2
    });
    const api: MasterApi = {
      get: (path) => {
        asked.push(path);
        return Promise.resolve({
          items: [
            lesson("rarity_4", 2, 200),
            lesson("rarity_3", 1, 150),
            lesson("rarity_4", 1, 100)
          ]
        });
      }
    };
    expect(await fetchMasterRankBonuses(api, "tw", "rarity_4")).toEqual([
      { performance: 100, technique: 101, stamina: 102 },
      { performance: 200, technique: 201, stamina: 202 }
    ]);
    expect(asked).toEqual(["masterLessons/tw/list"]);
    expect(await fetchMasterRankBonuses(api, "tw", null)).toEqual([]);
    expect(asked).toHaveLength(1);
  });
});
