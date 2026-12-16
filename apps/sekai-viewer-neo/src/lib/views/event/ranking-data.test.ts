import { afterEach, describe, expect, it, vi } from "vitest";
import type { RankingTier } from "#lib/server/loaders/events.js";
import {
  chartParam,
  chartRankOptions,
  gapAbove,
  linearProjection,
  loadRankingGraph,
  parseChartRanks,
  toggleChartRank
} from "./ranking-data.js";

const HOUR = 3_600_000;

const tier = (rank: number, score: number): RankingTier => ({
  rank,
  score,
  speed: null,
  name: null,
  card: null
});

describe("gapAbove", () => {
  const tiers = [tier(1, 1000), tier(2, 900), tier(4, 700), tier(100, 50), tier(200, 40)];

  it("is the points behind the place right above", () => {
    expect(gapAbove(tiers, 1)).toBe(100);
  });

  it("is null for the first place, a missing place above, and borders", () => {
    expect(gapAbove(tiers, 0)).toBeNull();
    expect(gapAbove(tiers, 2)).toBeNull();
    expect(gapAbove(tiers, 4)).toBeNull();
  });
});

describe("chart ranks", () => {
  const options = chartRankOptions(
    [1, 2, 3, 4, 10, 11, 100, 200, 1000, 5000, 300000].map((rank) => tier(rank, 1))
  );

  it("offers a few of the top 100 and every border", () => {
    expect(options).toEqual([1, 2, 3, 10, 100, 200, 1000, 5000, 300000]);
  });

  it("reads offered ranks from the query, else the default ones", () => {
    expect(parseChartRanks("1,200,7,1", options)).toEqual([1, 200]);
    expect(parseChartRanks("1,2,3,10,100,200", options)).toHaveLength(5);
    expect(parseChartRanks(null, options)).toEqual([10, 100, 1000, 5000]);
    expect(parseChartRanks("7", options)).toEqual([10, 100, 1000, 5000]);
  });

  it("adds past the limit by dropping the earliest, and can turn every rank off", () => {
    expect(toggleChartRank([10, 100, 1000, 5000, 1], 200)).toEqual([100, 1000, 5000, 1, 200]);
    expect(toggleChartRank([10, 100], 10)).toEqual([100]);
    expect(toggleChartRank([10], 10)).toEqual([]);
  });

  it("leaves the default ranks out of the query", () => {
    expect(chartParam([5000, 10, 1000, 100], options)).toBeNull();
    expect(chartParam([1, 100], options)).toBe("1,100");
  });

  it("keeps a cleared chart cleared", () => {
    expect(chartParam([], options)).toBe("none");
    expect(parseChartRanks("none", options)).toEqual([]);
  });
});

describe("linearProjection", () => {
  it("goes on at the average speed of the last 24 hours", () => {
    const points = [
      { at: 0, score: 0 },
      { at: 24 * HOUR, score: 100_000 },
      { at: 36 * HOUR, score: 130_000 },
      { at: 48 * HOUR, score: 160_000 }
    ];
    // 60,000 points over the last 24 h: 2,500 an hour, for 10 more hours.
    expect(linearProjection(points, 58 * HOUR)).toEqual([
      { at: 48 * HOUR, score: 160_000 },
      { at: 58 * HOUR, score: 185_000 }
    ]);
  });

  it("uses the time since the first point when it is under 24 hours", () => {
    const points = [
      { at: 0, score: 0 },
      { at: 2 * HOUR, score: 1_000 }
    ];
    expect(linearProjection(points, 4 * HOUR)?.at(-1)).toEqual({ at: 4 * HOUR, score: 2_000 });
  });

  it("is null with one point or once the end has passed", () => {
    expect(linearProjection([{ at: 0, score: 1 }], HOUR)).toBeNull();
    expect(
      linearProjection(
        [
          { at: 0, score: 0 },
          { at: HOUR, score: 1 }
        ],
        HOUR
      )
    ).toBeNull();
  });
});

describe("loadRankingGraph", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("asks the same-origin endpoint once per rank and retries after a failure", async () => {
    const points = [{ at: 1, score: 2 }];
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(new Response("", { status: 503 }))
      .mockResolvedValue(Response.json({ rank: 10, points }));
    vi.stubGlobal("fetch", fetch);

    await expect(loadRankingGraph("jp", 1, 10)).rejects.toThrow("503");
    expect(await loadRankingGraph("jp", 1, 10)).toEqual(points);
    expect(await loadRankingGraph("jp", 1, 10)).toEqual(points);
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(fetch.mock.calls[0]?.[0]).toBe("/api/ranking/jp/1?rank=10");
  });
});
