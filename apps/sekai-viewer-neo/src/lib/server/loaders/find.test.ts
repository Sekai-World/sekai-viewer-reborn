import type { MasterApi } from "@platform/sekai-domain";
import { describe, expect, it } from "vitest";
import { parseAllQuery } from "#lib/views/library/library-query.js";
import { loadAll } from "./find.js";

const recorder = () => {
  const calls: { path: string; query: Record<string, unknown> }[] = [];
  const api: MasterApi = {
    get: async (path, query = {}) => {
      calls.push({ path: path.replace(/\/jp\/list$/, ""), query });
      return { items: [], pagination: { total: 0, page: 1, has_next: false } };
    }
  };
  return { api, calls };
};

const settle = async (sections: object): Promise<void> => {
  await Promise.all(Object.values(sections));
};

describe("loadAll", () => {
  it("asks for a few of every kind without conditions, one request each", async () => {
    const { api, calls } = recorder();
    const { sections, blank } = loadAll(api, "jp", parseAllQuery(new URLSearchParams()));
    await settle(sections);
    expect(blank).toBe(true);
    expect(calls.map((call) => call.path).sort()).toEqual(
      [
        "cards",
        "comics",
        "costume3dOutfits",
        "events",
        "gachas",
        "musics",
        "stamps",
        "virtualLives"
      ].sort()
    );
    expect(calls.find((call) => call.path === "cards")?.query.page_size).toBe(4);
  });

  it("narrows by a character where the API can and leaves the other kinds out", async () => {
    const { api, calls } = recorder();
    const { sections } = loadAll(api, "jp", parseAllQuery(new URLSearchParams("c=20")));
    await settle(sections);
    expect(sections.gacha).toBeNull();
    expect(sections.live).toBeNull();
    expect(sections.comics).toBeNull();
    const query = (path: string) => calls.find((call) => call.path === path)?.query;
    expect(calls).toHaveLength(5);
    expect(query("cards")?.character).toBe("20");
    expect(query("events")?.unit).toBe("school_refusal");
    expect(query("musics")?.tag).toBe("school_refusal");
    expect(query("costume3dOutfits")?.character_id).toBe("20");
    expect(query("stamps")?.character_id).toBe("20");
  });

  it("narrows events by bonus attribute and drops kinds without name search with text", () => {
    const { api, calls } = recorder();
    const { sections } = loadAll(api, "jp", parseAllQuery(new URLSearchParams("attr=cute&q=x")));
    expect(sections.events).not.toBeNull();
    expect(calls.find((call) => call.path === "events")?.query.attr).toBe("cute");
    expect(sections.gacha).toBeNull();
    expect(sections.comics).toBeNull();
    expect(sections.live).not.toBeNull();
  });
});
