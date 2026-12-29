import { parseBuffer } from "music-metadata";
import { afterEach, expect, it, vi } from "vitest";
import { setPageCache } from "#classic/test/page-cache.js";
import { GET } from "./+server.js";
import { GET as getFile } from "./[file]/+server.js";
import * as tags from "@platform/music-download/server";

vi.mock("$app/env/private", () => import("#content/lib/test/page-cache-env.js"));
afterEach(() => {
  setPageCache("");
  vi.restoreAllMocks();
});

vi.mock("#content/lib/server/config.js", () => ({
  getMasterApiBaseUrl: () => "https://master.test",
  getInternalRemoteAssetBaseUrl: () => "https://assets.test"
}));
const availability = vi.hoisted(() => vi.fn(async () => ({ data: ["jp"] })));
vi.mock("@platform/sekai-master-api-sdk", () => ({
  getMusicsRegionsByIdAvailability: availability,
  getMusicsByRegionByIdDetail: async () => ({
    data: {
      music: { id: 1, title: "Test", assetbundleName: "jacket", fillerSec: 0.02 },
      vocals: ["First", "Second"].map((name, id) => ({
        id: id + 1,
        musicId: 1,
        assetbundleName: name,
        characters: [{ characterId: id + 1, name }]
      }))
    }
  })
}));

const query = "v=1&format=mp3&vocalId=2&mode=long&trim=1";
const png = Uint8Array.from(
  Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
    "base64"
  )
);
const download = async (
  search = query,
  cover: BodyInit = png,
  headers?: HeadersInit,
  file?: string
) => {
  const url = new URL(`https://classic.test/music/jp/1/download`);
  if (file) url.pathname += `/${file}`;
  url.search = search;
  const audio = new Uint8Array(417 * 5);
  for (let offset = 0; offset < audio.length; offset += 417)
    audio.set([0xff, 0xfb, 0x90, 0x64], offset);
  const event = {
    params: { region: "jp", id: "1", file },
    url,
    request: new Request(url, { headers }),
    fetch: async (input: string, init?: RequestInit) => {
      if (init?.method === "HEAD") return new Response(null);
      return new Response(input.endsWith(".mp3") ? audio : cover);
    }
  };
  return file
    ? getFile(event as unknown as Parameters<typeof getFile>[0])
    : GET(event as unknown as Parameters<typeof GET>[0]);
};

it("serves the same cacheable attachment at the file URL without redirecting", async () => {
  setPageCache("true");
  const original = await download();
  const file = await download("", png, undefined, "v1-2-long-trim.mp3");
  expect(file.status).toBe(200);
  expect(file.headers.get("cloudflare-cdn-cache-control")).toBe("max-age=7776000");
  expect(file.headers.get("content-disposition")).toBe(original.headers.get("content-disposition"));
  expect(await file.arrayBuffer()).toEqual(await original.arrayBuffer());
});

it.each(["v1-2-short-trim.mp3", "v1-2-long-trim.flac", "v2-2-long.mp3", "track.mp3"])(
  "rejects invalid file %s",
  async (file) => {
    await expect(download("", png, undefined, file)).rejects.toMatchObject({ status: 404 });
  }
);

it("rejects query overrides on file links", async () => {
  await expect(download("format=wav", png, undefined, "v1-2-long.mp3")).rejects.toMatchObject({
    status: 404
  });
});

it("keeps the selected vocal's tags after trimming even when the jacket returns HTML", async () => {
  const response = await download(query, "<html>Unavailable</html>");
  expect(response.headers.get("cache-control")).toBe("private, no-store");
  const bytes = new Uint8Array(await response.arrayBuffer());
  expect(response.headers.get("content-length")).toBe(String(bytes.length));
  expect(bytes.length).toBeLessThan(417 * 5);
  const { common } = await parseBuffer(bytes);
  expect(common.artist).toBe("Second");
  expect(common.picture).toBeUndefined();
});

it("caches only the finalized file, with an independent edge lifetime", async () => {
  const browser = await download();
  expect(browser.headers.get("cache-control")).toBe("public, max-age=3600");
  expect(browser.headers.has("cloudflare-cdn-cache-control")).toBe(false);
  setPageCache("true");
  const edge = await download();
  expect(edge.headers.get("cache-control")).toBe("public, max-age=3600");
  expect(edge.headers.get("cloudflare-cdn-cache-control")).toBe(`max-age=${90 * 86400}`);
  expect(edge.headers.get("content-disposition")).toContain("attachment");
  expect(await edge.arrayBuffer()).toEqual(await browser.arrayBuffer());
});

it.each(["tags", "regions", "trim"])("keeps a degraded %s result private", async (failure) => {
  setPageCache("true");
  if (failure === "regions") availability.mockResolvedValueOnce({ data: [] });
  if (failure === "tags") {
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.spyOn(tags, "writeMusicTags").mockRejectedValueOnce(new Error("tagging failed"));
  }
  if (failure === "trim") vi.spyOn(tags, "writeMusicTags").mockResolvedValueOnce(Uint8Array.of(1));
  const response = await download();
  expect(response.status).toBe(200);
  expect(response.headers.get("cache-control")).toBe("private, no-store");
  expect(response.headers.has("cloudflare-cdn-cache-control")).toBe(false);
});

it.each(["&taskId=abc", "&format=flac", "&other=1"])(
  "never caches variants with %s",
  async (extra) => {
    setPageCache("true");
    const response = await download(query + extra);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(response.headers.has("cloudflare-cdn-cache-control")).toBe(false);
  }
);

it("does not cache legacy URLs or requests with credentials or ranges", async () => {
  for (const response of [
    await download(query.slice(4)),
    await download(query, png, { authorization: "Bearer example" }),
    await download(query, png, { range: "bytes=0-8" })
  ]) {
    expect(response.headers.get("cache-control")).toBe("private, no-store");
  }
});
