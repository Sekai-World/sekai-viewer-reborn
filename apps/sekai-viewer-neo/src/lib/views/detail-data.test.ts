import type { MasterApi } from "@platform/sekai-domain";
import { expect, it } from "vitest";
import { loadCardDetail } from "#lib/server/loaders/cards.js";
import { loadMusicDetail } from "#lib/server/loaders/musics.js";
import { cardDetails, songDetails, type DetailData } from "./detail-data.js";

const values = (model: DetailData) =>
  Object.fromEntries(model.fields.map(({ name, value }) => [name, value]));

it("keeps card IDs and dates exact without exporting private or paginated page state", async () => {
  const api: MasterApi = {
    get: async (path) => {
      if (path === "cards/tw/10/detail") {
        return {
          card: {
            id: 10,
            characterId: 7,
            assetbundleName: "res007_no001",
            releaseAt: 1700000123456
          },
          events: [{ eventId: 42 }],
          episodes: [{ id: 101 }, { id: 102 }],
          gachas: [{ id: 20 }]
        };
      }
      if (path === "events/tw/42") return { id: 42 };
      return { items: [{ id: 21, name: "Other" }] };
    }
  };
  const page = { ...(await loadCardDetail(api, "tw", 10)), account: "private" };
  const model = cardDetails(page, true);
  expect(values(model)).toEqual({
    region: "tw",
    cardId: 10,
    characterId: 7,
    assetBundleName: "res007_no001",
    art: "trained",
    releaseAt: 1700000123456,
    eventIds: "42",
    episodeIds: "101, 102"
  });
  expect(model.key).toBe(cardDetails(page, false).key);
  expect(JSON.parse(model.json())).toMatchObject({
    selection: { art: "trained" },
    card: { id: 10 },
    pickupGachas: [{ id: 20 }]
  });
  expect(model.json()).not.toMatch(/private|otherGachas|Other/);
});

it("uses the selected vocal, chart and detail availability rather than the list defaults", async () => {
  const api: MasterApi = {
    get: async (path) =>
      path.endsWith("/availability")
        ? { regions: ["en"], regionLimited: true }
        : {
            music: { id: 3, title: "Test", assetbundleName: "jacket", publishedAt: 1710000000000 },
            vocals: [{ id: 5 }, { id: 7, assetbundleName: "alternate" }],
            difficulties: [{ musicDifficulty: "hard", playLevel: 16, noteCount: 400 }]
          }
  };
  const data = await loadMusicDetail(api, "en", 3);
  const model = songDetails(data, data.vocals[1], data.difficulties[0]);
  expect(values(model)).toMatchObject({
    region: "en",
    musicId: 3,
    assetBundleName: "jacket",
    publishedAt: 1710000000000,
    vocalId: 7,
    "vocal.assetBundleName": "alternate",
    difficulty: "hard",
    noteCount: 400
  });
  expect(JSON.parse(model.json())).toMatchObject({
    selection: { vocalId: 7, difficulty: "hard" },
    music: { availableRegions: ["en"], regionLimited: true, difficulties: [{ noteCount: 400 }] }
  });
  expect(values(songDetails(data, null, null))).not.toHaveProperty("vocalId");
  expect(values(songDetails(data, null, null))).not.toHaveProperty("noteCount");
});
