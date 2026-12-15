import { describe, expect, it } from "vitest";
import { pickTeam, type OwnedBonusCard } from "./event-data.js";

const card = (id: number, characterId: number | null, bonus: number): OwnedBonusCard =>
  ({
    id,
    characterId,
    bonus,
    rarity: "rarity_4",
    match: { kind: "full", rate: 50 }
  }) as unknown as OwnedBonusCard;

describe("pickTeam", () => {
  it("takes the five highest bonuses, one card per character", () => {
    const team = pickTeam([
      card(1, 21, 50),
      card(2, 21, 45),
      card(3, 1, 40),
      card(4, 2, 40),
      card(5, 3, 30),
      card(6, 4, 30),
      card(7, 5, 20)
    ]);
    expect(team.map((item) => item.id)).toEqual([1, 4, 3, 6, 5]);
  });
});
