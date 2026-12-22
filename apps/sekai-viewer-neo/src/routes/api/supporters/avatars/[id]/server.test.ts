import { describe, expect, it, vi } from "vitest";

const env = vi.hoisted(() => ({ SEKAI_API_BASE_URL: "https://api.test" }));
vi.mock("$app/env/private", () => env);

const { GET } = await import("./+server.js");

const id = "0123456789abcdef0123456789abcdef";
const ask = async (answer: Response | Error, asked = id) => {
  const fetch = vi.fn<(url: string) => Promise<Response>>(async () => {
    if (answer instanceof Error) throw answer;
    return answer;
  });
  const response = (await GET({ fetch, params: { id: asked } } as never)) as Response;
  return { fetch, response };
};
const picture = (type: string) => new Response("picture", { headers: { "content-type": type } });

describe("GET /api/supporters/avatars/[id]", () => {
  it("passes a picture on, shareable", async () => {
    const { fetch, response } = await ask(picture("image/webp"));
    expect(fetch.mock.calls[0]?.[0]).toBe(`https://api.test/supporters/avatars/${id}`);
    expect(await response.text()).toBe("picture");
    expect(Object.fromEntries(response.headers)).toMatchObject({
      "content-type": "image/webp",
      "x-content-type-options": "nosniff",
      "cache-control": "public, max-age=86400"
    });
  });

  it("asks for nothing but an id", async () => {
    const { fetch, response } = await ask(picture("image/png"), "../../me/data");
    expect(response.status).toBe(404);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("passes on nothing else", async () => {
    for (const [answer, status] of [
      [new Response(null, { status: 404 }), 404],
      [new Response(null, { status: 500 }), 502],
      [picture("text/html"), 502],
      [new Error("offline"), 502]
    ] as const) {
      const { response } = await ask(answer);
      expect(response.status).toBe(status);
      expect(response.headers.has("cache-control")).toBe(false);
    }
  });
});
