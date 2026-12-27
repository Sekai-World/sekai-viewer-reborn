import { toEventSummary } from "@platform/sekai-domain";
import { expect, it } from "vitest";
import type { MeCard } from "../me/me-data.js";
import {
  latestOshiCards,
  oshiHighlights,
  releasedOshiCards,
  type OshiHomeData
} from "./oshi-home.js";

const card = (id: number, characterId: number, releaseAt: number | null = id) => ({
  id,
  characterId,
  releaseAt,
  prefix: String(id),
  assetBundleName: null,
  rarity: null,
  skillKind: null,
  attr: null,
  supportUnit: null,
  initialTrained: false
});
const gacha = (id: number, endAt: number) => ({
  id,
  name: String(id),
  startAt: 1,
  endAt,
  assetBundleName: null,
  gachaType: null
});
const data: OshiHomeData = {
  region: "en",
  now: 100,
  birthdays: [{ characterId: 2, at: 90, month: 1, day: 1, daysLeft: 0 }],
  current: toEventSummary({ id: 8, name: "Live", aggregateAt: 140 }),
  bonus: { characters: [1, 2, 3], attr: null, deck: [], rarity: [] },
  currentGachas: [gacha(6, 125), gacha(7, 100), gacha(8, 110)],
  recentCards: [],
  recentSongs: [
    {
      id: 9,
      title: "Duet",
      publishedAt: 88,
      vocalCharacterIds: [1, 2, 2, 3],
      assetBundleName: null,
      assetServer: "jp"
    }
  ],
  upcomingCards: [],
  upcomingEvents: []
};
const cards: MeCard[] = [card(1, 1), card(2, 2), card(3, 1), card(4, 3)];
const pickups = [
  { id: 6, cardIds: [2, 3, 1, 4] },
  { id: 7, cardIds: [2] },
  { id: 8, cardIds: [4] }
];

it("keeps one latest release per oshi in All, three per focus and no undated or unreleased cards", () => {
  const index = [...cards, card(5, 1), card(6, 1), card(7, 1, 101), card(8, 2, null)];
  const released = releasedOshiCards(index, [1, 2], 100);
  expect(latestOshiCards(released, true).map((item) => item.id)).toEqual([6, 2]);
  expect(latestOshiCards(releasedOshiCards(index, [1], 100), false).map((item) => item.id)).toEqual(
    [6, 5, 3]
  );
  expect(releasedOshiCards(index, [], 100)).toEqual([]);
  expect(
    latestOshiCards(
      Array.from({ length: 26 }, (_, i) => card(i, i + 1)),
      true
    )
  ).toHaveLength(6);
});

it("merges shared pick-ups, bonuses and vocals once with only the matching oshi", () => {
  const rows = oshiHighlights(data, [2, 1], cards, pickups, true);
  expect(rows.map(({ kind, characters, href }) => [kind, characters, href])).toEqual([
    ["birthday", [2], "/characters?c=2"],
    ["gacha", [2, 1], "/gacha/en/6"],
    ["bonus", [2, 1], "/event/en/8?tab=bonus"],
    ["song", [2, 1], "/music/en/9"]
  ]);
  expect(oshiHighlights(data, [2], cards, pickups, true).map((row) => row.kind)).toEqual([
    "gacha",
    "song"
  ]);
  expect(oshiHighlights(data, [1, 2], [], [], false).map((row) => row.kind)).toEqual([
    "birthday",
    "song"
  ]);
});

it("limits highlights to five and takes announcements only from the Home loader", () => {
  const event = toEventSummary({ id: 12, bannerGameCharacterId: 2, startAt: 120 });
  const source = {
    ...data,
    upcomingEvents: event ? [event] : [],
    upcomingCards: [card(15, 3, 101), card(16, 1, 130), card(17, 1, 100)]
  };
  const rows = oshiHighlights(source, [2, 1], cards, pickups, true);
  expect(rows).toHaveLength(5);
  expect(rows.at(-1)?.href).toBe("/event/en/12");
  expect(oshiHighlights(source, [1], cards, [], false).map((row) => row.href)).toEqual([
    "/music/en/9",
    "/card/en/16"
  ]);
});
