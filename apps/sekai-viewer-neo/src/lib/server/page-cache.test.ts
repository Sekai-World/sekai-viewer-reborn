import { afterEach, describe, expect, it, vi } from "vitest";

const env = vi.hoisted(() => ({ PAGE_CACHE: "true" }));
vi.mock("$app/env/private", () => ({
  get PAGE_CACHE() {
    return env.PAGE_CACHE;
  }
}));

import {
  applyEdgeCache,
  CDN_CACHE_CONTROL_HEADER,
  composedImageCacheHeaders,
  EDGE_CACHE_CONTROL,
  EDGE_CACHE_TAG,
  EDGE_HOLD_MS,
  endpointPolicies,
  isCompleteDataPayload,
  NO_STORE_CONTROL,
  pageTiers,
  redirectPageRoutes,
  skipEdgeCache,
  type EdgeCacheEvent
} from "./page-cache.js";
import { request, resetRequest } from "#lib/test/app-server.js";

const routeIdOf = (file: string): string =>
  file
    .replace(/^\/src\/routes/, "")
    .replace(/\/\+(page|page\.server|server)\.ts$|\/\+page\.svelte$/, "") || "/";

const pageFiles = Object.keys({
  ...import.meta.glob("/src/routes/**/+page.svelte"),
  ...import.meta.glob("/src/routes/**/+page.server.ts")
});
const endpointFiles = Object.keys(import.meta.glob("/src/routes/**/+server.ts"));

const event = (
  routeId: string | null,
  options: { method?: string; data?: boolean; locals?: App.Locals } = {}
): EdgeCacheEvent => ({
  request: new Request("https://neo.test/", { method: options.method ?? "GET" }),
  route: { id: routeId },
  locals: options.locals ?? {},
  isDataRequest: options.data ?? false
});

const html = (status = 200, headers: Record<string, string> = {}) =>
  new Response("<!doctype html><p>page</p>", {
    status,
    headers: { "content-type": "text/html", ...headers }
  });

const data = (body: string) =>
  new Response(body, {
    headers: { "content-type": "text/sveltekit-data", "cache-control": NO_STORE_CONTROL }
  });

const endpoint = (status = 200, cacheControl?: string) =>
  new Response(JSON.stringify({ ok: true }), {
    status,
    headers: {
      "content-type": "application/json",
      ...(cacheControl === undefined ? {} : { "cache-control": cacheControl })
    }
  });

const edge = (tier: keyof typeof EDGE_CACHE_CONTROL) => ({
  "cache-control": "public, max-age=0",
  [CDN_CACHE_CONTROL_HEADER]: EDGE_CACHE_CONTROL[tier],
  "cache-tag": EDGE_CACHE_TAG
});

const headersOf = async (response: Promise<Response>) => {
  const answer = await response;
  return {
    "cache-control": answer.headers.get("cache-control"),
    [CDN_CACHE_CONTROL_HEADER]: answer.headers.get(CDN_CACHE_CONTROL_HEADER) ?? undefined,
    "cache-tag": answer.headers.get("cache-tag") ?? undefined
  };
};

const noStore = {
  "cache-control": NO_STORE_CONTROL,
  [CDN_CACHE_CONTROL_HEADER]: undefined,
  "cache-tag": undefined
};

afterEach(() => {
  env.PAGE_CACHE = "true";
  resetRequest();
  vi.useRealTimers();
});

describe("route tables", () => {
  it("classify every page route exactly once", () => {
    const routes = [...new Set(pageFiles.map(routeIdOf))].sort();
    const classified = [...Object.keys(pageTiers), ...redirectPageRoutes].sort();
    expect(classified).toEqual(routes);
  });

  it("give every endpoint a policy", () => {
    expect(Object.keys(endpointPolicies).sort()).toEqual(endpointFiles.map(routeIdOf).sort());
  });
});

describe("applyEdgeCache", () => {
  it("changes nothing while PAGE_CACHE is off", async () => {
    env.PAGE_CACHE = "";
    const response = html();
    expect(await applyEdgeCache(event("/"), response, Date.now())).toBe(response);
  });

  it("lets the edge keep a page's complete HTML by its tier", async () => {
    const answer = await applyEdgeCache(event("/"), html(), Date.now());
    expect(await answer.text()).toBe("<!doctype html><p>page</p>");
    expect(await headersOf(Promise.resolve(answer))).toEqual(edge("live"));
    expect(
      await headersOf(applyEdgeCache(event("/card/[region]/[id]"), html(), Date.now()))
    ).toEqual(edge("catalogue"));
  });

  it("keeps failed, marked and personal answers off the edge", async () => {
    const skipped = event("/", { locals: { edgeCache: "skip" } });
    expect(await headersOf(applyEdgeCache(skipped, html(), Date.now()))).toEqual(noStore);
    expect(await headersOf(applyEdgeCache(event("/"), html(503), Date.now()))).toEqual(noStore);
    const cookie = html(200, { "set-cookie": "a=b" });
    expect(await headersOf(applyEdgeCache(event("/"), cookie, Date.now()))).toEqual(noStore);
    expect(await headersOf(applyEdgeCache(event(null), html(404), Date.now()))).toEqual(noStore);
  });

  it("checks a mark made while the body streamed", async () => {
    const locals: App.Locals = {};
    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(new TextEncoder().encode("<p>"));
        setTimeout(() => {
          locals.edgeCache = "skip";
          controller.close();
        }, 5);
      }
    });
    const response = new Response(body, { headers: { "content-type": "text/html" } });
    const answer = applyEdgeCache(event("/library", { locals }), response, Date.now());
    expect(await headersOf(answer)).toEqual(noStore);
  });

  it("streams a page on uncached once the hold runs out", async () => {
    const answer = await applyEdgeCache(event("/"), html(), Date.now() - EDGE_HOLD_MS);
    expect(await answer.text()).toBe("<!doctype html><p>page</p>");
    expect(answer.headers.get("cache-control")).toBe(NO_STORE_CONTROL);
  });

  it("caches a legacy page's permanent redirect", async () => {
    const moved = () => new Response(null, { status: 308, headers: { location: "/library" } });
    expect(
      await headersOf(applyEdgeCache(event("/cards/[[region]]"), moved(), Date.now()))
    ).toEqual(edge("catalogue"));
    expect(await headersOf(applyEdgeCache(event("/me"), moved(), Date.now()))).toEqual(noStore);
  });

  it("lets the edge keep complete layer data", async () => {
    const complete = '{"type":"data","nodes":[{"type":"skip"},{"type":"data","data":[{}]}]}\n';
    const answer = applyEdgeCache(event("/me", { data: true }), data(complete), Date.now());
    expect(await headersOf(answer)).toEqual(edge("catalogue"));
    const partial = '{"type":"data","nodes":[null,{"type":"skip"}]}\n';
    const kept = applyEdgeCache(event("/me", { data: true }), data(partial), Date.now());
    expect(await headersOf(kept)).toEqual(noStore);
  });

  it("gives an endpoint's shareable answer its tier", async () => {
    const shared = endpoint(200, "public, max-age=600");
    expect(
      await headersOf(applyEdgeCache(event("/api/me/[region]/cards"), shared, Date.now()))
    ).toEqual(edge("catalogue"));
    const ranking = endpoint(200, "public, max-age=30");
    expect(
      await headersOf(
        applyEdgeCache(event("/api/ranking/[region]/[id]/latest"), ranking, Date.now())
      )
    ).toEqual(edge("ranking"));
  });

  it("keeps an endpoint's fallback and errors off the edge", async () => {
    const marked = event("/api/schedule/[region]", { locals: { edgeCache: "skip" } });
    const fallback = endpoint(200, "public, max-age=300");
    expect(await headersOf(applyEdgeCache(marked, fallback, Date.now()))).toEqual(noStore);
    const failed = endpoint(503);
    expect(
      await headersOf(applyEdgeCache(event("/api/schedule/[region]"), failed, Date.now()))
    ).toEqual(noStore);
    const probe = new Response("ok", { headers: { "cache-control": "no-store" } });
    expect(
      (await applyEdgeCache(event("/healthz"), probe, Date.now())).headers.get("cache-control")
    ).toBe("no-store");
  });

  it("leaves writes alone", async () => {
    const response = endpoint(200, "public, max-age=60");
    expect(await applyEdgeCache(event("/library/more", { method: "POST" }), response, 0)).toBe(
      response
    );
  });
});

describe("isCompleteDataPayload", () => {
  it("needs every streamed promise resolved", () => {
    const head = '{"type":"data","nodes":[null,{"type":"data","data":[{"a":1},["Promise",1]]}]}';
    expect(isCompleteDataPayload(`${head}\n`)).toBe(false);
    expect(isCompleteDataPayload(`${head}\n{"type":"chunk","id":1,"data":[1]}\n`)).toBe(true);
    expect(isCompleteDataPayload(`${head}\n{"type":"chunk","id":1,"error":{}}\n`)).toBe(false);
    expect(isCompleteDataPayload('{"type":"redirect","location":"/"}')).toBe(false);
  });
});

describe("composedImageCacheHeaders", () => {
  it("keeps complete pictures for 30 days and partial ones for five minutes", () => {
    expect(composedImageCacheHeaders(true)).toEqual({
      [CDN_CACHE_CONTROL_HEADER]: "max-age=2592000, stale-while-revalidate=31536000"
    });
    expect(composedImageCacheHeaders(false)).toEqual({ [CDN_CACHE_CONTROL_HEADER]: "max-age=300" });
    env.PAGE_CACHE = "false";
    expect(composedImageCacheHeaders(true)).toEqual({});
  });
});

describe("skipEdgeCache", () => {
  it("marks the current request", () => {
    skipEdgeCache();
    expect(request.locals.edgeCache).toBe("skip");
  });
});
