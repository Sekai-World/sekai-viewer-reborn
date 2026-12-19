import { describe, expect, it } from "vitest";
import { assumedDetail, detailStats, fitDetail, levelCap } from "./card-detail.js";

const range = { top: 60, trainable: true, skillTop: 4, stories: 2 };
const powers = [
  { level: 50, performance: 100, technique: 100, stamina: 100 },
  { level: 60, performance: 200, technique: 200, stamina: 200 }
];
const episodes = [
  { bonus: { performance: 10, technique: 0, stamina: 0 } },
  { bonus: { performance: 0, technique: 20, stamina: 0 } }
];
const training = { performance: 1, technique: 1, stamina: 1 };

describe("card detail", () => {
  it("caps the level 10 lower untrained and takes a card without detail as fully raised", () => {
    expect(levelCap(range, false)).toBe(50);
    expect(levelCap(range, true)).toBe(60);
    expect(assumedDetail(range)).toEqual({
      level: 60,
      trained: true,
      masterRank: 0,
      skillLevel: 4,
      sideStories: 2
    });
  });

  it("keeps a detail inside the card's range", () => {
    expect(
      fitDetail({ level: 58, trained: false, masterRank: 9, skillLevel: 0, sideStories: 3 }, range)
    ).toEqual({ level: 50, trained: false, masterRank: 5, skillLevel: 1, sideStories: 2 });
  });

  it("adds training and the side stories read to the level's power", () => {
    const detail = { level: 60, trained: true, masterRank: 0, skillLevel: 1, sideStories: 1 };
    expect(detailStats(powers, episodes, training, detail)?.total).toBe(600 + 3 + 10);
    expect(
      detailStats(powers, episodes, training, { ...detail, level: 55, trained: false })?.total
    ).toBe(300 + 10);
  });
});
