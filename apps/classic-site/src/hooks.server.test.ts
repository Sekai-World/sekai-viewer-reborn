import { describe, expect, it, vi } from "vitest";

import { handle } from "./hooks.server";

type HandleInput = Parameters<typeof handle>[0];

const run = async (
  path: string,
  region?: string,
  method = "GET",
  routeId: string | null = null,
  status = 200
) => {
  const url = new URL(path, "https://viewer.example");
  const event = {
    cookies: { get: (name: string) => (name.includes("region") ? region : undefined) },
    request: new Request(url, { method }),
    url,
    route: { id: routeId },
    locals: {},
    isDataRequest: false
  } as unknown as HandleInput["event"];
  const resolve = vi.fn<HandleInput["resolve"]>(async () => new Response("page", { status }));
  const response = await handle({ event, resolve });
  return { response, resolve };
};

it.each([400, 404, 499, 500])("keeps music download errors (%i) private", async (status) => {
  const { response } = await run(
    "/classic/music/jp/1/download",
    undefined,
    "GET",
    "/(classic)/music/[region]/[id]/download",
    status
  );
  expect(response.headers.get("cache-control")).toBe("private, no-store");
});

it("prevents negative caching of missing music files", async () => {
  const { response } = await run(
    "/classic/music/jp/1/download/invalid.mp3",
    undefined,
    "GET",
    "/(classic)/music/[region]/[id]/download/[file]",
    404
  );
  expect(response.headers.get("cache-control")).toBe("private, no-store");
});

it("keeps the Patreon callback out of caches and referrers", async () => {
  const { response } = await run(
    "/classic/link/patreon?code=example",
    undefined,
    "GET",
    "/(classic)/link/patreon"
  );
  expect(response.headers.get("cache-control")).toBe("private, no-store");
  expect(response.headers.get("referrer-policy")).toBe("no-referrer");
});

describe("classic hooks: old addresses", () => {
  it("redirects a content address to today's page in the saved region before rendering", async () => {
    const { response, resolve } = await run("/classic/card/12?x=1", "tw");
    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe("/classic/card/tw/12?x=1");
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(resolve).not.toHaveBeenCalled();
  });

  it("redirects a percent-encoded content address as its plain spelling", async () => {
    const { response } = await run("/classic/%63ard/%31%32", "tw");
    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe("/classic/card/tw/12");
  });

  it("falls back to JP without a saved region", async () => {
    const { response } = await run("/classic/music");
    expect(response.headers.get("location")).toBe("/classic/musics/jp");
  });

  it("sends a tool address to the tool's page on this site", async () => {
    const { response, resolve } = await run("/classic/eventtracker?region=en&id=150");
    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe("/classic/tracker/en?eventId=150");
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(resolve).not.toHaveBeenCalled();
  });

  it("moves a media address that is the same for everyone, not permanently", async () => {
    const { response } = await run("/classic/l2d/v2_01ichika?x=1");
    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe("/classic/live2d/v2_01ichika?x=1");
    expect(response.headers.get("cache-control")).toBeNull();
  });

  it("sends a story selector leaf to the story in the saved region", async () => {
    const { response } = await run("/classic/storyreader/eventStory/120/1", "en");
    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe("/classic/story-reader/en/event/120-1");
    expect(response.headers.get("cache-control")).toBe("private, no-store");
  });

  it("leaves other requests and other methods to the router", async () => {
    expect((await run("/classic/support")).resolve).toHaveBeenCalled();
    expect((await run("/classic/storyreader/eventStory")).resolve).toHaveBeenCalled();
    expect((await run("/classic/tracker/jp")).resolve).toHaveBeenCalled();
    expect((await run("/classic/card/12", undefined, "POST")).resolve).toHaveBeenCalled();
    expect((await run("/card/12")).resolve).toHaveBeenCalled();
  });
});
