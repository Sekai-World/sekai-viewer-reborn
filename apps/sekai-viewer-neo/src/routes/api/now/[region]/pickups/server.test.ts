import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { request, resetRequest } from "#lib/test/app-server.js";

vi.mock("$app/env/private", () => ({
  SEKAI_MASTER_API_BASE_URL: "https://master.test/api/v1"
}));

import { GET } from "./+server.js";

const NOW = Date.parse("2026-12-19T00:00:00.000Z");
const DAY = 86_400_000;

type Routes = Record<string, unknown | Response>;

const json = (body: unknown) => new Response(JSON.stringify(body), { status: 200 });

const call = async (region: string, routes: Routes) => {
  const urls: string[] = [];
  let activeDetailReads = 0;
  let maxDetailReads = 0;
  const fetch = vi.fn(async (input: string | URL | Request) => {
    const url = new URL(String(input));
    const key = url.pathname.replace("/api/v1/", "");
    urls.push(`${url.pathname}${url.search}`);
    const isDetail = /^gachas\/[^/]+\/\d+$/.test(key);
    if (isDetail) {
      activeDetailReads += 1;
      maxDetailReads = Math.max(maxDetailReads, activeDetailReads);
    }
    await Promise.resolve();
    if (isDetail) activeDetailReads -= 1;
    const body = routes[key];
    if (body instanceof Response) return body;
    return body === undefined ? new Response("{}", { status: 404 }) : json(body);
  });
  const headers: Record<string, string> = {};
  const response = await GET({
    params: { region },
    fetch,
    setHeaders: (values: Record<string, string>) => Object.assign(headers, values)
  } as unknown as Parameters<typeof GET>[0]);
  return { response, headers, urls, maxDetailReads };
};

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(NOW);
});

afterEach(() => {
  vi.useRealTimers();
  resetRequest();
});

describe("GET /api/now/[region]/pickups", () => {
  it("returns only pick-up IDs from open short gachas, sorted by end time", async () => {
    const items = [
      { id: 1, startAt: NOW - 10 * DAY, endAt: NOW + 3 * DAY },
      { id: 2, startAt: NOW - DAY, endAt: NOW + DAY },
      { id: 6, startAt: NOW - 2 * DAY, endAt: NOW + 2 * DAY },
      { id: 3, startAt: NOW - 60 * DAY, endAt: NOW + DAY },
      { id: 4, startAt: NOW + DAY, endAt: NOW + 2 * DAY },
      { id: 5, startAt: NOW - 2 * DAY, endAt: NOW }
    ];
    const { response, headers, urls } = await call("jp", {
      "gachas/jp/list": { items },
      "gachas/jp/1": {
        id: 1,
        gachaDetails: [{ cardId: 900, weight: 1 }],
        gachaPickups: [{ cardId: 101 }, { cardId: 101 }, { cardId: "102" }, { cardId: "bad" }]
      },
      "gachas/jp/2": { id: 2, gachaDetails: [{ cardId: 901, weight: 1 }] },
      "gachas/jp/6": {
        id: 6,
        gachaDetails: [{ cardId: 902, weight: 1 }],
        gachaPickups: [{ cardId: 200 }]
      }
    });

    expect(await response.json()).toEqual([
      { id: 6, cardIds: [200] },
      { id: 1, cardIds: [101, 102] }
    ]);
    expect(headers).toEqual({ "cache-control": "public, max-age=300" });
    expect(urls.filter((url) => url.includes("/gachas/jp/list?"))).toHaveLength(1);
    expect(urls[0]).toContain("ongoing=true");
    expect(urls.every((url) => !url.includes("/cards/"))).toBe(true);
    expect(urls.filter((url) => /^.*\/gachas\/jp\/\d+$/.test(url))).toHaveLength(3);
  });

  it("reads at most six details concurrently, choosing the soonest ending eligible gachas", async () => {
    const items = Array.from({ length: 10 }, (_, index) => ({
      id: index + 1,
      startAt: NOW - DAY,
      endAt: NOW + (index + 1) * DAY
    })).reverse();
    const routes: Routes = { "gachas/jp/list": { items } };
    for (let id = 1; id <= 6; id += 1) {
      routes[`gachas/jp/${id}`] = { id, gachaPickups: [{ cardId: 100 + id }] };
    }
    const { response, urls, maxDetailReads } = await call("jp", routes);

    expect((await response.json()).map((gacha: { id: number }) => gacha.id)).toEqual([
      1, 2, 3, 4, 5, 6
    ]);
    expect(urls.filter((url) => /^.*\/gachas\/jp\/\d+$/.test(url))).toEqual(
      Array.from({ length: 6 }, (_, index) => `/api/v1/gachas/jp/${index + 1}`)
    );
    expect(maxDetailReads).toBe(6);
  });

  it("skips a failed detail and marks the degraded answer for cache bypass", async () => {
    const { response } = await call("jp", {
      "gachas/jp/list": {
        items: [
          { id: 1, startAt: NOW - DAY, endAt: NOW + DAY },
          { id: 2, startAt: NOW - DAY, endAt: NOW + 2 * DAY }
        ]
      },
      "gachas/jp/1": new Response("unavailable", { status: 503 }),
      "gachas/jp/2": { id: 2, gachaPickups: [{ cardId: 200 }] }
    });

    expect(await response.json()).toEqual([{ id: 2, cardIds: [200] }]);
    expect(request.locals.edgeCache).toBe("skip");
  });

  it("answers 404 for an unknown region without asking the API", async () => {
    const fetch = vi.fn();
    await expect(
      GET({ params: { region: "xx" }, fetch, setHeaders: vi.fn() } as unknown as Parameters<
        typeof GET
      >[0])
    ).rejects.toMatchObject({ status: 404 });
    expect(fetch).not.toHaveBeenCalled();
  });
});
