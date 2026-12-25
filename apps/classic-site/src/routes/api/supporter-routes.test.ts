import { describe, expect, it, vi } from "vitest";
import { GET as account } from "./account/[...path]/+server.js";
import { GET as polls } from "./polls/+server.js";
import { GET as supporters } from "./supporters/+server.js";
import { GET as avatar } from "./supporters/avatars/[id]/+server.js";
import { GET as country } from "./visitor/country/+server.js";
import { GET as redeem } from "../redeem/+server.js";

const env = vi.hoisted(() => ({ SEKAI_API_BASE_URL: "https://api.test/api/" }));
vi.mock("$app/env/private", () => env);

describe("supporter route boundaries", () => {
  it("keeps ticket links under the Classic base", () => {
    expect(() => redeem({} as never)).toThrow(
      expect.objectContaining({ status: 307, location: "/classic/settings#my-support" })
    );
  });

  it.each([
    ["cn", "CN"],
    ["T1", null],
    [null, null]
  ])("keeps visitor region %s private", async (value, expected) => {
    const request = new Request("https://classic.test", {
      headers: value ? { "cf-ipcountry": value } : {}
    });
    const result = await country({ request } as never);
    expect(result.headers.get("cache-control")).toBe("private, no-store");
    expect(await result.json()).toEqual({ country: expected });
  });

  it("forwards only authenticated account operations", async () => {
    const fetch = vi.fn();
    const request = new Request("https://classic.test");
    expect((await account({ fetch, request, params: { path: "votes" } } as never)).status).toBe(
      401
    );
    expect(fetch).not.toHaveBeenCalled();
  });

  it("keeps public lists independent of visitor credentials and marks failures private", async () => {
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(Response.json({ polls: [] }))
      .mockResolvedValueOnce(Response.json({ members: [], tips: [] }))
      .mockResolvedValueOnce(new Response(null, { status: 500 }))
      .mockRejectedValueOnce(new Error("offline"));
    const event = { fetch } as never;
    expect(await (await polls(event)).json()).toEqual({ polls: [] });
    expect(await (await supporters(event)).json()).toEqual({ members: [], tips: [] });
    expect(fetch).toHaveBeenCalledWith(
      "https://api.test/supporters",
      expect.objectContaining({ credentials: "omit", redirect: "error" })
    );
    for (const failed of [await polls(event), await supporters(event)]) {
      expect(failed.status).toBe(503);
      expect(failed.headers.get("cache-control")).toBe("private, no-store");
    }
  });

  it("only serves image responses for known avatar ID shapes", async () => {
    const id = "a123456789012345";
    const fetch = vi.fn();
    const load = (key = id) => avatar({ fetch, params: { id: key } } as never);
    expect((await load("../anything")).status).toBe(404);
    expect(fetch).not.toHaveBeenCalled();
    fetch.mockResolvedValueOnce(
      new Response("image", { headers: { "content-type": "image/webp" } })
    );
    const image = await load();
    expect(image.headers.get("x-content-type-options")).toBe("nosniff");
    expect(await image.text()).toBe("image");
    for (const status of [404, 500, 200]) {
      fetch.mockResolvedValueOnce(new Response("not an image", { status }));
      expect((await load()).status).toBe(status === 404 ? 404 : 502);
    }
    fetch.mockRejectedValueOnce(new Error("offline"));
    expect((await load()).status).toBe(502);
  });
});
