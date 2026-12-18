import type { EventSummary, MasterApi } from "@platform/sekai-domain";
import { describe, expect, it, vi } from "vitest";
import {
  loadEventRanking,
  loadRankingGraph,
  speedBaseTime,
  toRankingSnapshot,
  toSnapshotTimes,
  withSpeed
} from "./events.js";

vi.mock("$app/env/private", () => ({ SEKAI_API_BASE_URL: "https://ranking.test/api/" }));

const HOUR = 3_600_000;
const T0 = Date.parse("2026-12-16T12:00:00.000Z");
const iso = (at: number): string => new Date(at).toISOString();

const row = (rank: number, score: number, at = T0, extra: Record<string, unknown> = {}) => ({
  eventId: 229,
  timestamp: iso(at),
  rank,
  score: String(score),
  userName: `Player ${rank}`,
  userCard: { cardId: 100 + rank, defaultImage: rank === 1 ? "special_training" : "original" },
  ...extra
});

const event = (overrides: Partial<EventSummary> = {}): EventSummary => ({
  id: 229,
  name: "Event",
  eventType: "marathon",
  unit: null,
  assetBundleName: null,
  bannerCharacterId: null,
  startAt: T0 - 48 * HOUR,
  aggregateAt: T0 + 48 * HOUR,
  closedAt: T0 + 50 * HOUR,
  ...overrides
});

describe("toRankingSnapshot", () => {
  it("reads the live payload by rank, with the leader card", () => {
    const snapshot = toRankingSnapshot(
      {
        status: "success",
        data: { eventRankings: [row(200, 10), row(2, 90), row(1, 100), row(1, 99)] }
      },
      229
    );
    expect(snapshot?.at).toBe(T0);
    expect(snapshot?.tiers.map((tier) => tier.rank)).toEqual([1, 2, 200]);
    expect(snapshot?.tiers[0]).toEqual({
      rank: 1,
      score: 100,
      speed: null,
      name: "Player 1",
      card: { id: 101, trained: true, assetBundleName: null, attr: null, rarity: null }
    });
    expect(snapshot?.tiers[1]?.card).toMatchObject({ id: 102, trained: false });
  });

  it("keeps only the event's rows of the latest time", () => {
    const snapshot = toRankingSnapshot(
      {
        status: "success",
        data: [row(1, 50, T0 - HOUR), row(1, 100), row(2, 90, T0, { eventId: 228 })]
      },
      229
    );
    expect(snapshot?.tiers.map((tier) => [tier.rank, tier.score])).toEqual([[1, 100]]);
  });

  it("is null without rows", () => {
    expect(toRankingSnapshot({ status: "success", data: { eventRankings: [] } }, 229)).toBeNull();
    expect(toRankingSnapshot(null, 229)).toBeNull();
  });
});

describe("snapshot times and speed", () => {
  const times = toSnapshotTimes({
    status: "success",
    data: [iso(T0), iso(T0 - HOUR), iso(T0 - HOUR), iso(T0 - 30 * 60_000), "bad"]
  });

  it("lists each time once, oldest first, with its raw string", () => {
    expect(times.map((time) => time.at)).toEqual([T0 - HOUR, T0 - 30 * 60_000, T0]);
    expect(times[0]?.raw).toBe(iso(T0 - HOUR));
  });

  it("measures from the snapshot nearest an hour back, at least 30 minutes", () => {
    expect(speedBaseTime(times, T0)?.at).toBe(T0 - HOUR);
    expect(speedBaseTime(times, T0 - 40 * 60_000)).toBeNull();
  });

  it("gives each rank its points per hour", () => {
    const latest = toRankingSnapshot([row(1, 3000), row(2, 1000)], 229);
    const earlier = toRankingSnapshot([row(1, 1000, T0 - 2 * HOUR)], 229);
    if (!latest || !earlier) throw new Error("no snapshot");
    expect(withSpeed(latest, earlier).map((tier) => tier.speed)).toEqual([1000, null]);
  });
});

/** A fake sekai-api: answers by path, records the URLs asked. */
const fakeFetch = (routes: Record<string, unknown>) => {
  const urls: string[] = [];
  const fetch = vi.fn(async (input: string | URL | Request) => {
    const url = new URL(String(input));
    urls.push(`${url.pathname}${url.search}`);
    const key = url.searchParams.has("timestamp")
      ? `${url.pathname}@${url.searchParams.get("timestamp")}`
      : url.pathname;
    return key in routes ? Response.json(routes[key]) : new Response("", { status: 404 });
  }) as unknown as typeof globalThis.fetch;
  return { fetch, urls };
};

/** A fake master API with the card batch endpoint; records the IDs asked. */
const fakeApi = (fail = false) => {
  const asked: string[] = [];
  const api: MasterApi = {
    get: (path, query = {}) => {
      asked.push(`${path}?${String(query.ids)}`);
      if (fail) return Promise.reject(new Error("offline"));
      const items = String(query.ids)
        .split(",")
        .map((id) => ({
          id: Number(id),
          assetbundleName: `res001_no${id}`,
          attr: "cute",
          rarityType: "rarity_4"
        }));
      return Promise.resolve({ items });
    }
  };
  return { api, asked };
};

describe("loadEventRanking", () => {
  it("takes a running event's places from /event/live and its speed from an hour before", async () => {
    const { fetch, urls } = fakeFetch({
      "/event/live": { status: "success", data: { eventRankings: [row(1, 5000), row(200, 900)] } },
      "/event/229/rankings/time": { status: "success", data: [iso(T0 - HOUR), iso(T0)] },
      [`/event/229/rankings@${iso(T0 - HOUR)}`]: {
        status: "success",
        data: { eventRankings: [row(1, 4000, T0 - HOUR), row(200, 800, T0 - HOUR)] }
      }
    });
    const { api, asked } = fakeApi();
    const ranking = await loadEventRanking(fetch, api, "jp", event(), T0);
    expect(ranking).toMatchObject({
      status: "available",
      updatedAt: T0,
      tiers: [
        {
          rank: 1,
          score: 5000,
          speed: 1000,
          card: { id: 101, trained: true, assetBundleName: "res001_no101", rarity: "rarity_4" }
        },
        { rank: 200, score: 900, speed: 100, card: { id: 300, assetBundleName: null } }
      ]
    });
    expect(urls).toHaveLength(3);
    expect(urls[0]).toBe("/event/live?region=jp");
    // Only the top 100's cards, in one batch.
    expect(asked).toEqual(["cards/jp/batch?101"]);
  });

  it("answers unchanged when the live snapshot is no newer than `after`", async () => {
    const { fetch, urls } = fakeFetch({
      "/event/live": { status: "success", data: { eventRankings: [row(1, 5000)] } }
    });
    const { api, asked } = fakeApi();
    expect(await loadEventRanking(fetch, api, "jp", event(), T0, T0)).toEqual({
      status: "unchanged"
    });
    expect(urls).toEqual(["/event/live?region=jp"]);
    expect(asked).toEqual([]);
  });

  it("reads the rest when the live snapshot is newer than `after`", async () => {
    const { fetch, urls } = fakeFetch({
      "/event/live": { status: "success", data: { eventRankings: [row(1, 5000)] } },
      "/event/229/rankings/time": { status: "success", data: [iso(T0)] }
    });
    const ranking = await loadEventRanking(fetch, fakeApi().api, "jp", event(), T0, T0 - 1);
    expect(ranking).toMatchObject({ status: "available", updatedAt: T0 });
    expect(urls).toEqual(["/event/live?region=jp", "/event/229/rankings/time?region=jp"]);
  });

  it("takes an ended event's final snapshot, without speed", async () => {
    const { fetch, urls } = fakeFetch({
      "/event/229/rankings/time": { status: "success", data: [iso(T0 - HOUR), iso(T0)] },
      [`/event/229/rankings@${iso(T0)}`]: {
        status: "success",
        data: { eventRankings: [row(1, 5000)] }
      }
    });
    const ranking = await loadEventRanking(
      fetch,
      fakeApi(true).api,
      "jp",
      event({ aggregateAt: T0 }),
      T0 + HOUR
    );
    // The card art is left out when the master API fails.
    expect(ranking).toMatchObject({
      status: "available",
      tiers: [{ rank: 1, speed: null, card: { id: 101, assetBundleName: null } }]
    });
    expect(urls).toEqual([
      "/event/229/rankings/time?region=jp",
      `/event/229/rankings?region=jp&timestamp=${encodeURIComponent(iso(T0))}&limit=200`
    ]);
  });

  it("falls back to the snapshots when /event/live shows another event", async () => {
    const { fetch } = fakeFetch({
      "/event/live": {
        status: "success",
        data: { eventRankings: [row(1, 1, T0, { eventId: 230 })] }
      },
      "/event/229/rankings/time": { status: "success", data: [iso(T0)] },
      [`/event/229/rankings@${iso(T0)}`]: { status: "success", data: [row(1, 7)] }
    });
    const ranking = await loadEventRanking(fetch, fakeApi().api, "jp", event(), T0);
    expect(ranking).toMatchObject({ status: "available", tiers: [{ rank: 1, score: 7 }] });
  });

  it("is unavailable when sekai-api fails, for upcoming events and other regions", async () => {
    const failing = vi.fn(async () => {
      throw new Error("offline");
    }) as unknown as typeof globalThis.fetch;
    const { api } = fakeApi();
    const unavailable = { status: "unavailable" };
    expect(await loadEventRanking(failing, api, "jp", event(), T0)).toEqual(unavailable);
    expect(await loadEventRanking(failing, api, "jp", event({ startAt: T0 + HOUR }), T0)).toEqual(
      unavailable
    );
    expect(await loadEventRanking(failing, api, "cn", event(), T0)).toEqual(unavailable);
  });
});

describe("loadRankingGraph", () => {
  it("returns one rank's points, or null without any", async () => {
    const { fetch, urls } = fakeFetch({
      "/event/229/rankings/graph": {
        status: "success",
        data: [row(10, 5, T0 - HOUR), row(10, 9)]
      }
    });
    expect(await loadRankingGraph(fetch, "jp", 229, 10)).toEqual([
      { at: T0 - HOUR, score: 5 },
      { at: T0, score: 9 }
    ]);
    expect(urls).toEqual(["/event/229/rankings/graph?region=jp&rank=10"]);
    expect(await loadRankingGraph(fakeFetch({}).fetch, "jp", 229, 10)).toBeNull();
  });
});
