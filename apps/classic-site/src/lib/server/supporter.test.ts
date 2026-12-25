import { describe, expect, it, vi } from "vitest";
import { accountResponse, publicSupport } from "./supporter.js";

vi.mock("$app/env/private", () => ({ SEKAI_API_BASE_URL: "https://api.test/api/" }));

const request = (method: string) =>
  new Request("https://classic.test", {
    method,
    headers: { authorization: "Bearer example", "content-type": "application/json" },
    body: method === "POST" || method === "PUT" ? "{}" : undefined
  });

describe("Classic supporter endpoints", () => {
  it.each([
    ["GET", "entitlements"],
    ["POST", "links/patreon/start"],
    ["DELETE", "links/kofi"],
    ["PUT", "supporter-list"],
    ["POST", "tickets/redeem"],
    ["PUT", "votes/11111111-2222-3333-4444-555555555555"]
  ])("forwards %s %s privately", async (method, path) => {
    const fetcher = vi.fn(async () => Response.json({ status: "success", data: { level: 2 } }));
    const response = await accountResponse(fetcher, request(method), path);
    expect(fetcher).toHaveBeenCalledWith(
      `https://api.test/me/${path}`,
      expect.objectContaining({
        method,
        headers: expect.objectContaining({ authorization: "Bearer example" })
      })
    );
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(await response.json()).toEqual({ level: 2 });
  });

  it("rejects unrelated paths, unexpected methods and missing tokens before forwarding", async () => {
    const fetcher = vi.fn();
    for (const path of [
      "data",
      "admin/tickets",
      "../admin",
      "tickets/redeem",
      "links/not-real",
      "entitlements?x=1"
    ]) {
      expect((await accountResponse(fetcher, request("GET"), path)).status).toBe(404);
    }
    expect(
      (await accountResponse(fetcher, new Request("https://classic.test"), "links")).status
    ).toBe(401);
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("only returns public fields and fails closed on malformed polls", async () => {
    const fetcher = vi.fn(async () => Response.json({ members: [], tips: [], extra: true }));
    expect(await (await publicSupport(fetcher, "supporters")).json()).toEqual({
      members: [],
      tips: []
    });
    expect((await publicSupport(fetcher, "polls")).status).toBe(502);
  });
});
