import { beforeEach, describe, expect, it, vi } from "vitest";

const env = vi.hoisted(() => ({
  private: { SEKAI_API_BASE_URL: "" },
  public: { PUBLIC_PATREON_URL: "" }
}));
vi.mock("$app/env/private", () => env.private);
vi.mock("$app/env/public", () => env.public);

const load = async () => {
  vi.resetModules();
  return import("./patreon.js");
};

const data = {
  tiers: [
    { title: "Yay", amountCents: 1000, names: ["ann", "Bob"] },
    { title: null, amountCents: 0, names: ["Cleo"] }
  ]
};
const answer = () => Response.json({ status: "success", data, message: null });

beforeEach(() => {
  vi.useRealTimers();
  env.private.SEKAI_API_BASE_URL = "https://api.test/api/";
  env.public.PUBLIC_PATREON_URL = "https://www.patreon.com/c/SekaiViewer";
});

describe("patreonTiers", () => {
  it("keeps sekai-api's order and drops tiers without a name", async () => {
    const { patreonTiers } = await load();
    expect(patreonTiers(data)).toEqual(data.tiers);
    expect(
      patreonTiers({ tiers: [{ title: "Odd", names: [null, ""] }, { title: "None" }] })
    ).toEqual([]);
    expect(patreonTiers(null)).toEqual([]);
  });
});

describe("loadSupporters", () => {
  it("reads sekai-api's list once in five minutes, and keeps it when a read fails", async () => {
    vi.useFakeTimers();
    const { loadSupporters } = await load();
    const fetcher = vi.fn<typeof fetch>().mockResolvedValueOnce(answer());
    expect(await loadSupporters(fetcher)).toEqual(data.tiers);
    await loadSupporters(fetcher);
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(fetcher.mock.calls[0]?.[0]).toBe("https://api.test/supporters/patreon");

    vi.advanceTimersByTime(300_000);
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    fetcher.mockResolvedValueOnce(new Response("", { status: 500 }));
    expect(await loadSupporters(fetcher)).toEqual(data.tiers);
    expect(fetcher).toHaveBeenCalledTimes(2);
    expect(error).toHaveBeenCalledOnce();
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
