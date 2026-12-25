import { describe, expect, it, vi } from "vitest";
import { accountRequest, supporterApi } from "./supporter-api.js";

describe("supporterApi", () => {
  it("uses the supplied site API prefix and bearer token", async () => {
    const fetch = vi.fn(async () => Response.json({ level: 0, adFree: { until: null } }));
    const api = supporterApi(fetch as unknown as typeof globalThis.fetch, "/classic/api");
    await api.entitlements("token");
    expect(fetch).toHaveBeenCalledWith(
      "/classic/api/account/entitlements",
      expect.objectContaining({
        method: "GET",
        headers: { authorization: "Bearer token" }
      })
    );
  });

  it("supports the default Neo API prefix and extracts error codes", async () => {
    const fetch = vi.fn(async () => new Response('{"code":"INVALID_LINK_CODE"}', { status: 400 }));
    const send = accountRequest(fetch as unknown as typeof globalThis.fetch);
    await expect(send("token", "links/kofi")).rejects.toMatchObject({
      name: "Error",
      code: "INVALID_LINK_CODE"
    });
    expect(fetch).toHaveBeenCalledWith("/api/account/links/kofi", expect.any(Object));
  });
});
