import type { Handle } from "@sveltejs/kit/hooks";
import { afterEach, describe, expect, it, vi } from "vitest";
import { handle } from "./hooks.server";

const privateEnv = vi.hoisted(() => ({ ROBOTS_NOINDEX: "" }));
vi.mock("$app/env/private", async (importOriginal) => ({
  ...(await importOriginal<Record<string, string>>()),
  get ROBOTS_NOINDEX() {
    return privateEnv.ROBOTS_NOINDEX;
  }
}));

type HandleInput = Parameters<Handle>[0];

const renderPage = async ({
  path = "/",
  localeCookie,
  acceptLanguage,
  chunks
}: {
  path?: string;
  localeCookie?: string;
  acceptLanguage?: string;
  chunks: string[];
}) => {
  const event = {
    cookies: { get: vi.fn().mockReturnValue(localeCookie) },
    request: new Request(`https://example.test${path}`, {
      headers: acceptLanguage ? { "accept-language": acceptLanguage } : {}
    }),
    url: new URL(`https://example.test${path}`),
    isDataRequest: false
  } as unknown as HandleInput["event"];

  const resolve: HandleInput["resolve"] = async (_event, options) => {
    const transformPageChunk = options?.transformPageChunk;
    const transformedHtml = chunks
      .map(
        (chunk, index) =>
          transformPageChunk?.({ html: chunk, done: index === chunks.length - 1 }) ?? chunk
      )
      .join("");

    return new Response(transformedHtml, { headers: { "content-type": "text/html" } });
  };

  const response = await handle({ event, resolve });
  return { html: await response.text(), vary: response.headers.get("vary") };
};

const htmlDocument =
  '<!doctype html><html lang="en" dir="ltr"><head></head><body><main>content</main></body></html>';

describe("content-site visitor-neutral HTML", () => {
  it.each([
    ["a saved locale", { localeCookie: "ko-KR" }],
    ["a browser language", { acceptLanguage: "ja-JP,ja;q=0.9" }],
    ["nothing", {}]
  ])("renders the same English document for %s, without Vary", async (_name, visitor) => {
    await expect(renderPage({ ...visitor, chunks: [htmlDocument] })).resolves.toEqual({
      html: htmlDocument,
      vary: null
    });
  });

  it("writes the route's dictionary namespaces and host into the head script", async () => {
    const { html } = await renderPage({
      path: "/card/jp/1",
      localeCookie: "ja-JP",
      chunks: [
        '<script>const baseUrl = "%content-site.i18n.base-url%"; const namespaces = "%content-site.i18n.namespaces%";</script>',
        "<div>%content-site.i18n.namespaces%</div>"
      ]
    });

    expect(html).toBe(
      '<script>const baseUrl = "https://sekai-world.github.io/sekai-i18n-reborn"; const namespaces = "shared,common,card,event,error,server";</script><div>%content-site.i18n.namespaces%</div>'
    );
  });
});

describe("content-site list URLs without a region", () => {
  it("redirects to the preferred region before rendering", async () => {
    const cookies = new Map([["content_site_preferred_region", "tw"]]);
    const event = {
      cookies: { get: (name: string) => cookies.get(name) },
      request: new Request("https://example.test/musics?q=1"),
      url: new URL("https://example.test/musics?q=1")
    } as unknown as HandleInput["event"];
    const resolve = vi.fn<HandleInput["resolve"]>();

    const response = await handle({ event, resolve });

    expect(response.status).toBe(302);
    expect(response.headers.get("location")).toBe("/musics/tw?q=1");
    expect(resolve).not.toHaveBeenCalled();
  });
});

describe("content-site ROBOTS_NOINDEX switch", () => {
  afterEach(() => {
    privateEnv.ROBOTS_NOINDEX = "";
  });

  const pageEvent = (path = "/", acceptLanguage?: string) =>
    ({
      cookies: { get: () => undefined },
      request: new Request(`https://example.test${path}`, {
        headers: acceptLanguage ? { "accept-language": acceptLanguage } : {}
      }),
      url: new URL(`https://example.test${path}`),
      isDataRequest: false
    }) as unknown as HandleInput["event"];
  const htmlPage: HandleInput["resolve"] = async () =>
    new Response("<html>", { headers: { "content-type": "text/html" } });

  it("marks page responses noindex when on, without adding Vary", async () => {
    privateEnv.ROBOTS_NOINDEX = "true";

    const response = await handle({ event: pageEvent("/", "ja"), resolve: htmlPage });

    expect(response.headers.get("x-robots-tag")).toBe("noindex, nofollow");
    expect(response.headers.get("vary")).toBeNull();
    await expect(response.text()).resolves.toBe("<html>");
  });

  it("marks the region-list redirect noindex when on", async () => {
    privateEnv.ROBOTS_NOINDEX = "true";

    const response = await handle({ event: pageEvent("/cards"), resolve: vi.fn() });

    expect(response.status).toBe(302);
    expect(response.headers.get("location")).toBe("/cards/jp");
    expect(response.headers.get("x-robots-tag")).toBe("noindex, nofollow");
  });

  it("copies a response with immutable headers without buffering its body", async () => {
    privateEnv.ROBOTS_NOINDEX = "true";
    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(new TextEncoder().encode("streamed"));
        controller.close();
      }
    });
    const original = new Response(body, {
      status: 203,
      statusText: "Proxied",
      headers: { "content-type": "application/json", "cache-control": "no-store" }
    });
    const headers = original.headers;
    vi.spyOn(headers, "set").mockImplementation(() => {
      throw new TypeError("immutable");
    });

    const response = await handle({ event: pageEvent("/api/x"), resolve: async () => original });

    expect(response).not.toBe(original);
    expect(response.body).toBe(body);
    expect(response.status).toBe(203);
    expect(response.statusText).toBe("Proxied");
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(response.headers.get("x-robots-tag")).toBe("noindex, nofollow");
    await expect(response.text()).resolves.toBe("streamed");
  });

  it("marks a Response.redirect passthrough noindex when on", async () => {
    privateEnv.ROBOTS_NOINDEX = "true";

    const response = await handle({
      event: pageEvent("/old"),
      resolve: async () => Response.redirect("https://example.test/new", 301)
    });

    expect(response.status).toBe(301);
    expect(response.headers.get("location")).toBe("https://example.test/new");
    expect(response.headers.get("x-robots-tag")).toBe("noindex, nofollow");
  });

  it.each(["", "false"])("adds no header when the switch is %j", async (value) => {
    privateEnv.ROBOTS_NOINDEX = value;
    const original = new Response("<html>", { headers: { "content-type": "text/html" } });

    const page = await handle({ event: pageEvent(), resolve: async () => original });
    const redirect = await handle({ event: pageEvent("/cards"), resolve: vi.fn() });

    expect(page).toBe(original);
    expect(page.headers.has("x-robots-tag")).toBe(false);
    expect(redirect.headers.has("x-robots-tag")).toBe(false);
  });
});
