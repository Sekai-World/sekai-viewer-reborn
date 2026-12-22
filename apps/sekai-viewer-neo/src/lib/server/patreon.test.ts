import { beforeEach, describe, expect, it, vi } from "vitest";

const env = vi.hoisted(() => ({
  private: { SEKAI_API_BASE_URL: "" },
  public: { PUBLIC_PATREON_URL: "" }
}));
vi.mock("$app/env/private", () => env.private);
vi.mock("$app/env/public", () => env.public);
const skipEdgeCache = vi.hoisted(() => vi.fn());
vi.mock("./page-cache.js", () => ({ skipEdgeCache }));

const load = async () => {
  vi.resetModules();
  return import("./patreon.js");
};

const data = {
  members: [
    { name: "Dan", level: 3, tier: null },
    { name: "Bob", level: 3, tier: "Yay" },
    { name: "ann", level: 3, tier: "Yay" },
    { name: "Eve", level: 2, tier: "Dear" },
    { name: "Fay", level: 2, tier: "Cheap" },
    { name: "Cleo", level: 1, tier: null }
  ]
};
const tiers = [
  { title: "Yay", level: 3, names: ["ann", "Bob"] },
  { title: "Dear", level: 2, names: ["Eve"] },
  { title: "Cheap", level: 2, names: ["Fay"] },
  { title: null, level: null, names: ["Cleo", "Dan"] }
];
const answer = () => Response.json({ status: "success", data, message: null });

beforeEach(() => {
  vi.useRealTimers();
  skipEdgeCache.mockClear();
  env.private.SEKAI_API_BASE_URL = "https://api.test/api/";
  env.public.PUBLIC_PATREON_URL = "https://www.patreon.com/c/SekaiViewer";
});

describe("patreonTiers", () => {
  it("groups by tier, highest level first, then members outside any", async () => {
    const { patreonTiers } = await load();
    expect(patreonTiers(data)).toEqual(tiers);
    expect(patreonTiers({ members: [{ name: null, tier: "Odd" }, { name: " " }] })).toEqual([]);
    expect(patreonTiers({ members: [{ name: "New", level: 9, tier: "Later" }] })).toEqual([
      { title: "Later", level: null, names: ["New"] }
    ]);
  });

  it("refuses an answer without a list", async () => {
    const { patreonTiers } = await load();
    expect(() => patreonTiers(null)).toThrow("no list");
    expect(() => patreonTiers({ tiers: [] })).toThrow("no list");
  });
});

describe("loadSupporters", () => {
  it("reads sekai-api's list once in five minutes, and keeps it when a read fails", async () => {
    vi.useFakeTimers();
    const { loadSupporters } = await load();
    const fetcher = vi.fn<typeof fetch>().mockResolvedValueOnce(answer());
    expect(await loadSupporters(fetcher)).toEqual(tiers);
    await loadSupporters(fetcher);
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(fetcher.mock.calls[0]?.[0]).toBe("https://api.test/supporters/patreon");

    vi.advanceTimersByTime(300_000);
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    fetcher.mockResolvedValueOnce(new Response("", { status: 500 }));
    expect(await loadSupporters(fetcher)).toEqual(tiers);
    expect(fetcher).toHaveBeenCalledTimes(2);
    expect(error).toHaveBeenCalledOnce();
    expect(skipEdgeCache).toHaveBeenCalledOnce();

    // a 200 without a list is a failed read too
    fetcher.mockResolvedValueOnce(Response.json({ status: "success", data: {}, message: null }));
    expect(await loadSupporters(fetcher)).toEqual(tiers);
  });

  it("keeps every request that shares a failed read out of the edge cache", async () => {
    const { loadSupporters } = await load();
    vi.spyOn(console, "error").mockImplementation(() => {});
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(new Response("", { status: 500 }));
    await Promise.all([loadSupporters(fetcher), loadSupporters(fetcher)]);
    expect(fetcher).toHaveBeenCalledOnce();
    expect(skipEdgeCache).toHaveBeenCalledTimes(2);
  });

  it.each([
    ["Patreon is not linked", () => (env.public.PUBLIC_PATREON_URL = "")],
    ["there is no sekai-api", () => (env.private.SEKAI_API_BASE_URL = "")]
  ])("is null when %s", async (_name, unset) => {
    unset();
    const { loadSupporters, supportersEnabled } = await load();
    const fetcher = vi.fn<typeof fetch>();
    expect(supportersEnabled()).toBe(false);
    expect(await loadSupporters(fetcher)).toBeNull();
    expect(fetcher).not.toHaveBeenCalled();
  });
});
