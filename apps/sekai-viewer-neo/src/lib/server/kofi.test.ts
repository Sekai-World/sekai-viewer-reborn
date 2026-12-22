import { beforeEach, describe, expect, it, vi } from "vitest";

const env = vi.hoisted(() => ({
  private: { SEKAI_API_BASE_URL: "https://api.test/api/" },
  public: { PUBLIC_KOFI_URL: "https://ko-fi.com/sekaiviewer" }
}));
vi.mock("$app/env/private", () => env.private);
vi.mock("$app/env/public", () => env.public);

const load = async () => {
  vi.resetModules();
  return import("./kofi.js");
};

const respond = (body: unknown, status = 200) =>
  vi.fn<(url: string) => Promise<Response>>(() =>
    Promise.resolve(new Response(JSON.stringify(body), { status }))
  );

describe("kofiTiers", () => {
  it("groups members by tier, then the tips", async () => {
    const { kofiTiers } = await load();
    expect(
      kofiTiers({
        members: [
          { name: "Abe", tier: "Other", level: 1 },
          { name: "Low", tier: "Basic", level: 1 },
          { name: "Aoi", tier: "Basic", level: 1 },
          { name: "Aoi", tier: "Gold", level: 3 },
          { name: "Mina", tier: "Gold", level: 3 },
          { name: "Aoi", tier: "Gold", level: 3 },
          { name: "Ren", tier: null, level: 1 },
          { name: " ", tier: "Gold", level: 3 }
        ],
        tips: [{ name: "Sora" }, { name: "Sora" }, { name: "Haru" }]
      })
    ).toEqual([
      { title: "Gold", level: 3, names: ["Aoi", "Mina"] },
      { title: "Basic", level: 1, names: ["Aoi", "Low"] },
      { title: "Other", level: 1, names: ["Abe"] },
      { title: null, level: null, names: ["Ren"] },
      { title: null, level: null, names: ["Haru", "Sora"], tips: true }
    ]);
  });

  it("is empty for an empty list and refuses an odd body", async () => {
    const { kofiTiers } = await load();
    expect(kofiTiers({ members: [], tips: [] })).toEqual([]);
    expect(() => kofiTiers(null)).toThrow("no list");
    expect(() => kofiTiers({ members: [] })).toThrow("no list");
  });
});

describe("loadKofiSupporters", () => {
  beforeEach(() => {
    env.public.PUBLIC_KOFI_URL = "https://ko-fi.com/sekaiviewer";
    env.private.SEKAI_API_BASE_URL = "https://api.test/api/";
  });

  it("reads sekai-api's list once and caches it", async () => {
    const { loadKofiSupporters } = await load();
    const fetcher = respond({
      status: "success",
      data: { members: [], tips: [{ name: "Sora" }] },
      message: null
    });
    const first = await loadKofiSupporters(fetcher as unknown as typeof fetch);
    await loadKofiSupporters(fetcher as unknown as typeof fetch);
    expect(first?.[0]?.names).toEqual(["Sora"]);
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(fetcher.mock.calls[0]?.[0]).toBe("https://api.test/supporters/kofi");
  });

  it("is null when Ko-fi is not linked", async () => {
    env.public.PUBLIC_KOFI_URL = "";
    const { kofiEnabled, loadKofiSupporters } = await load();
    const fetcher = respond({});
    expect(kofiEnabled()).toBe(false);
    expect(await loadKofiSupporters(fetcher as unknown as typeof fetch)).toBeNull();
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("is null when sekai-api fails before any read", async () => {
    const { loadKofiSupporters } = await load();
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const fetcher = respond({}, 404);
    expect(await loadKofiSupporters(fetcher as unknown as typeof fetch)).toBeNull();
  });
});
