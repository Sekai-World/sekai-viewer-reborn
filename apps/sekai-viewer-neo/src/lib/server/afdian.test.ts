import { beforeEach, describe, expect, it, vi } from "vitest";

const env = vi.hoisted(() => ({ AFDIAN_USER_ID: "", AFDIAN_API_TOKEN: "" }));
vi.mock("$app/env/private", () => env);

const NOW = 1_800_000_000_000;
const seconds = NOW / 1000;
const day = 86_400;

const sponsor = (
  id: string,
  name: string,
  plan: { name: string; price?: string; expire_time?: number },
  paidDaysAgo = 1
) => ({
  current_plan: plan,
  last_pay_time: seconds - paidDaysAgo * day,
  user: { user_id: id, name }
});
const none = { name: "" };
const small = { name: "Small", price: "5.00", expire_time: seconds + day };
const big = { name: "Big", price: "30.00", expire_time: seconds + day };

const page = (list: unknown[], total_page = 1) => ({
  ec: 200,
  em: "",
  data: { total_count: list.length, total_page, list }
});

const setUp = () => {
  env.AFDIAN_USER_ID = "abc";
  env.AFDIAN_API_TOKEN = "123";
};

beforeEach(() => {
  vi.resetModules();
  vi.useFakeTimers({ now: NOW, toFake: ["Date"] });
  env.AFDIAN_USER_ID = "";
  env.AFDIAN_API_TOKEN = "";
  return () => vi.useRealTimers();
});

describe("afdianTiers", () => {
  it("groups people by their current tier, dearest first, then recent one-off support", async () => {
    const { afdianTiers } = await import("./afdian.js");
    expect(
      afdianTiers(
        [
          page([
            sponsor("1", "Yuki", small),
            sponsor("2", "ann", big),
            sponsor("3", " Bob ", big),
            sponsor("4", "Tip", none, 89),
            sponsor("5", "Old tip", none, 91),
            sponsor("6", "Ran out", { ...big, expire_time: seconds - 1 }, 40),
            sponsor("7", "  ", big)
          ]),
          // the same person again: the list moved while it was read
          page([
            sponsor("1", "Yuki", small),
            sponsor("8", "Forever", { name: "Small", price: "5.00" })
          ])
        ],
        NOW
      )
    ).toEqual([
      { title: "Big", amountCents: 3000, names: ["ann", "Bob"] },
      { title: "Small", amountCents: 500, names: ["Forever", "Yuki"] },
      { title: null, amountCents: 0, names: ["Ran out", "Tip"], tips: true }
    ]);
  });

  it("is empty for a body without sponsors", async () => {
    const { afdianTiers } = await import("./afdian.js");
    expect(afdianTiers([null, {}, page([])], NOW)).toEqual([]);
  });
});

describe("afdianRequest", () => {
  it("signs token, then the sorted fields", async () => {
    const { afdianRequest } = await import("./afdian.js");
    expect(afdianRequest("abc", "123", 1, 1_624_339_905_999)).toEqual({
      user_id: "abc",
      params: '{"page":1}',
      ts: 1_624_339_905,
      // md5 of: 123params{"page":1}ts1624339905user_idabc
      sign: "51c9ed02cecefb0d96264675eb2980be"
    });
  });
});

describe("loadAfdianSupporters", () => {
  it("is null without a user id or a token", async () => {
    const { afdianEnabled, loadAfdianSupporters } = await import("./afdian.js");
    const fetcher = vi.fn<typeof fetch>();
    expect(afdianEnabled()).toBe(false);
    expect(await loadAfdianSupporters(fetcher)).toBeNull();
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("reads every page once and keeps the list for an hour", async () => {
    setUp();
    const { afdianEnabled, loadAfdianSupporters } = await import("./afdian.js");
    const fetcher = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(Response.json(page([sponsor("1", "Yuki", small)], 2)))
      .mockResolvedValueOnce(Response.json(page([sponsor("2", "ann", big)], 2)));
    expect(afdianEnabled()).toBe(true);
    const tiers = await loadAfdianSupporters(fetcher);
    expect(tiers?.map((tier) => tier.names)).toEqual([["ann"], ["Yuki"]]);
    expect(await loadAfdianSupporters(fetcher)).toBe(tiers);
    expect(fetcher).toHaveBeenCalledTimes(2);
    const sent = fetcher.mock.calls.map(([url, init]) => ({
      url,
      params: JSON.parse(String(init?.body)).params
    }));
    expect(sent).toEqual([
      { url: "https://afdian.com/api/open/query-sponsor", params: '{"page":1}' },
      { url: "https://afdian.com/api/open/query-sponsor", params: '{"page":2}' }
    ]);
    expect(JSON.stringify(fetcher.mock.calls)).not.toContain('"123"');
  });

  it("is null when it fails before ever answering, and logs only the error code", async () => {
    setUp();
    const { loadAfdianSupporters } = await import("./afdian.js");
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const fetcher = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(Response.json({ ec: 400005, data: { request: { sign: "s3cret" } } }))
      .mockResolvedValueOnce(new Response("", { status: 502 }));
    expect(await loadAfdianSupporters(fetcher)).toBeNull();
    expect(await loadAfdianSupporters(fetcher)).toBeNull();
    expect(error.mock.calls.map(([thrown]) => String(thrown))).toEqual([
      "Error: afdian sponsors: code 400005",
      "Error: afdian sponsors: HTTP 502"
    ]);
  });

  it("keeps the last list when a later read fails", async () => {
    setUp();
    const { loadAfdianSupporters } = await import("./afdian.js");
    vi.spyOn(console, "error").mockImplementation(() => {});
    const fetcher = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(Response.json(page([sponsor("1", "Yuki", small)])))
      .mockRejectedValueOnce(new Error("timeout"));
    const tiers = await loadAfdianSupporters(fetcher);
    vi.setSystemTime(NOW + 3_600_001);
    expect(await loadAfdianSupporters(fetcher)).toBe(tiers);
    expect(fetcher).toHaveBeenCalledTimes(2);
  });
});
