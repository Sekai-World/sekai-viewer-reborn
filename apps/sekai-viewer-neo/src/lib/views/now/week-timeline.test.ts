import { describe, expect, it } from "vitest";
import { birthdayMarks, markRows } from "./week-timeline.js";

const DAY = 86_400_000;
const birthday = (characterId: number, at: number) => ({
  characterId,
  month: 1,
  day: 1,
  at,
  daysLeft: 0
});

describe("birthdayMarks", () => {
  it("puts characters born on the same day on one mark", () => {
    expect(birthdayMarks([birthday(5, 3 * DAY), birthday(22, DAY), birthday(23, DAY)])).toEqual([
      { at: DAY, characterIds: [22, 23] },
      { at: 3 * DAY, characterIds: [5] }
    ]);
  });
});

describe("markRows", () => {
  const mark = (at: number, widthPx = 52) => ({ at, widthPx });

  it("keeps marks that do not touch on one row", () => {
    expect(markRows([mark(0), mark(DAY), mark(2 * DAY)])).toEqual([0, 0, 0]);
  });

  it("gives marks at the same time rows of their own", () => {
    expect(markRows([mark(DAY), mark(DAY), mark(DAY)])).toEqual([0, 1, 2]);
  });

  it("moves a mark that would cover its neighbour, whatever the order given", () => {
    expect(markRows([mark(DAY + DAY / 2), mark(DAY), mark(3 * DAY)])).toEqual([1, 0, 0]);
  });

  it("takes wider marks into account", () => {
    expect(markRows([mark(0, 150), mark(DAY, 150)])).toEqual([0, 1]);
  });
});
