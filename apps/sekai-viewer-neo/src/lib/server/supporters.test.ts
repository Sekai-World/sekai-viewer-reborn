import { beforeEach, describe, expect, it, vi } from "vitest";

const env = vi.hoisted(() => ({ SEKAI_API_BASE_URL: "https://api.test/api/" }));
const skipEdgeCache = vi.hoisted(() => vi.fn());
vi.mock("$app/env/private", () => env);
vi.mock("./page-cache.js", () => ({ skipEdgeCache }));

const fresh = async () => {
  vi.resetModules();
  return import("./supporters.js");
};
const answer = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const list = (name: string) =>
  answer({ status: "success", data: { members: [], tips: [{ name, sites: [] }] }, message: null });
const respond = (...answers: Response[]) => {
  const fetcher = vi.fn<(url: string) => Promise<Response>>();
  for (const each of answers) fetcher.mockResolvedValueOnce(each);
  return fetcher as typeof fetcher & typeof fetch;
};

const top = { name: "Miku", level: 4, sites: [], avatar: null };

describe("loadTopSupporters", () => {
  it("answers the top level, and goes on without a list that is late", async () => {
    const { loadTopSupporters } = await fresh();
    let late: (value: Response) => void = () => {};
    const fetcher = vi.fn(() => new Promise<Response>((resolve) => (late = resolve)));
    skipEdgeCache.mockClear();
    expect(await loadTopSupporters(fetcher)).toEqual([]);
    expect(skipEdgeCache).toHaveBeenCalled();
    late(answer({ members: [top, { ...top, level: 3 }], tips: [] }));
    expect(await loadTopSupporters(fetcher)).toEqual([top]);
    expect(fetcher).toHaveBeenCalledTimes(1);
  });
});

describe("loadSupporters", () => {
  beforeEach(() => {
    vi.useRealTimers();
    env.SEKAI_API_BASE_URL = "https://api.test/api/";
    skipEdgeCache.mockClear();
    vi.spyOn(console, "error").mockImplementation(() => undefined);
  });

  it("reads sekai-api's list once for five minutes", async () => {
    const { loadSupporters } = await fresh();
    const fetcher = respond(list("Rin"));
    const [first, second] = await Promise.all([loadSupporters(fetcher), loadSupporters(fetcher)]);
    expect(first?.tips).toEqual([{ name: "Rin", sites: [] }]);
    expect(second).toBe(first);
    expect(await loadSupporters(fetcher)).toBe(first);
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(fetcher.mock.calls[0]?.[0]).toBe("https://api.test/supporters");
    expect(skipEdgeCache).not.toHaveBeenCalled();
  });

  it("keeps the last list when a read fails or answers none, never at the edge", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const { loadSupporters } = await fresh();
    const fetcher = respond(list("Rin"), answer({}, 500), answer({ data: null }), list("Len"));
    const first = await loadSupporters(fetcher);
    vi.setSystemTime(Date.now() + 300_001);
    expect(await Promise.all([loadSupporters(fetcher), loadSupporters(fetcher)])).toEqual([
      first,
      first
    ]);
    expect(skipEdgeCache).toHaveBeenCalledTimes(2);
    expect(await loadSupporters(fetcher)).toBe(first);
    expect((await loadSupporters(fetcher))?.tips[0]?.name).toBe("Len");
  });

  it("is null before any read, and without a sekai-api", async () => {
    const { loadSupporters, supportersEnabled } = await fresh();
    expect(await loadSupporters(respond(answer({}, 404)))).toBeNull();
    env.SEKAI_API_BASE_URL = "";
    const fetcher = respond();
    expect(supportersEnabled()).toBe(false);
    expect(await loadSupporters(fetcher)).toBeNull();
    expect(fetcher).not.toHaveBeenCalled();
  });
});
