import { describe, expect, it, vi } from "vitest";
import { createHttpLayerFetcher, PictureSourceError } from "./http-layer-fetcher";

const resolveUrl = (key: string, region: string): string =>
  `https://assets.example.test/${region}/${key}`;

const request = { key: "thumbnail/chara/res001_no001_normal.webp", region: "jp" } as const;

const streamOf = (...chunks: number[]): ReadableStream<Uint8Array> =>
  new ReadableStream({
    start(controller) {
      for (const size of chunks) controller.enqueue(new Uint8Array(size).fill(7));
      controller.close();
    }
  });

describe("createHttpLayerFetcher", () => {
  it("reads the body from the resolved URL with a timeout signal", async () => {
    const fetch = vi.fn(async () => new Response(streamOf(3, 2)));
    const fetchLayer = createHttpLayerFetcher({ resolveUrl, fetch });
    const bytes = await fetchLayer(request);
    expect(bytes).toEqual(new Uint8Array(5).fill(7));
    expect(fetch).toHaveBeenCalledWith(
      "https://assets.example.test/jp/thumbnail/chara/res001_no001_normal.webp",
      { signal: expect.any(AbortSignal) }
    );
  });

  it("reads an empty body", async () => {
    const fetchLayer = createHttpLayerFetcher({
      resolveUrl,
      fetch: async () => new Response(null, { status: 200 })
    });
    expect(await fetchLayer(request)).toEqual(new Uint8Array());
  });

  it.each([403, 404, 410])("answers null for a %i, so the next region is tried", async (status) => {
    const fetchLayer = createHttpLayerFetcher({
      resolveUrl,
      fetch: async () => new Response("missing", { status })
    });
    expect(await fetchLayer(request)).toBeNull();
  });

  it.each([500, 502, 429])("fails on a %i", async (status) => {
    const fetchLayer = createHttpLayerFetcher({
      resolveUrl,
      fetch: async () => new Response("error", { status })
    });
    await expect(fetchLayer(request)).rejects.toThrow(
      new PictureSourceError(`The jp layer answered ${status}.`)
    );
  });

  it("refuses a body declared larger than the cap", async () => {
    const fetchLayer = createHttpLayerFetcher({
      resolveUrl,
      maxBytes: 4,
      fetch: async () => new Response(streamOf(8), { headers: { "content-length": "8" } })
    });
    await expect(fetchLayer(request)).rejects.toThrow(/8 bytes, over 4/);
  });

  it("stops reading a body that grows past the cap", async () => {
    const fetchLayer = createHttpLayerFetcher({
      resolveUrl,
      maxBytes: 4,
      fetch: async () => new Response(streamOf(3, 3))
    });
    await expect(fetchLayer(request)).rejects.toThrow(/over 4 bytes/);
  });

  it("fails when the request times out or the network fails", async () => {
    const fetchLayer = createHttpLayerFetcher({
      resolveUrl,
      timeoutMs: 5,
      fetch: (_url, init) =>
        new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () => reject(init.signal?.reason));
        })
    });
    const failure = await fetchLayer(request).catch((error: unknown) => error);
    expect(failure).toBeInstanceOf(PictureSourceError);
    expect((failure as Error).message).toBe("The jp layer could not be read.");
    expect((failure as Error).cause).toBeInstanceOf(DOMException);
  });

  it("uses the global fetch of the time of each request by default", async () => {
    const fetchLayer = createHttpLayerFetcher({ resolveUrl });
    const stubbed = vi.fn(async () => new Response(new Uint8Array([7])));
    vi.stubGlobal("fetch", stubbed);
    try {
      expect(await fetchLayer(request)).toEqual(new Uint8Array([7]));
      expect(stubbed).toHaveBeenCalledOnce();
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
