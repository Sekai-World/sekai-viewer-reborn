import { describe, expect, it } from "vitest";
import {
  barRows,
  birthdayMarks,
  byNearness,
  clampView,
  homeView,
  markRows,
  scheduleTicks,
  VIEW_MS
} from "./week-timeline.js";

const DAY = 86_400_000;
const range = { from: 0, to: 28 * DAY };
const birthday = (characterId: number, at: number) => ({
  characterId,
  month: 1,
  day: 1,
  at,
  daysLeft: 0
});

describe("scheduleTicks", () => {
  it("includes the left edge, excludes the right and divides each day into quarters", () => {
    const ticks = scheduleTicks(range, "UTC");
    expect(ticks).toHaveLength(28 * 4);
    expect(ticks.slice(0, 4)).toEqual([
      { at: 0, hour: 0 },
      { at: DAY / 4, hour: 6 },
      { at: DAY / 2, hour: 12 },
      { at: (3 * DAY) / 4, hour: 18 }
    ]);
  });

  it("aligns partial days to the selected server clock, not the window start", () => {
    const hour = DAY / 24;
    expect(scheduleTicks({ from: 4 * hour, to: 16 * hour }, "Asia/Tokyo")).toEqual([
      { at: 9 * hour, hour: 18 },
      { at: 15 * hour, hour: 0 }
    ]);
  });

  it.each([
    ["2026-03-08T08:00:00Z", 5],
    ["2026-11-01T07:00:00Z", 7]
  ] as const)("keeps 06:00 aligned across the clock change on %s", (start, elapsed) => {
    const from = Date.parse(start);
    const ticks = scheduleTicks({ from, to: from + 2 * DAY }, "America/Los_Angeles");
    expect(ticks[1]).toEqual({ at: from + elapsed * 3_600_000, hour: 6 });
    expect(ticks[4]).toEqual({ at: from + (elapsed + 18) * 3_600_000, hour: 0 });
  });
});

describe("the part in view", () => {
  it("stays inside the timeline", () => {
    expect(clampView(-DAY, range)).toBe(0);
    expect(clampView(5 * DAY, range)).toBe(5 * DAY);
    expect(clampView(27 * DAY, range)).toBe(28 * DAY - VIEW_MS);
  });

  it("starts at the beginning of a timeline shorter than the view", () => {
    expect(clampView(3 * DAY, { from: DAY, to: 4 * DAY })).toBe(DAY);
  });

  it("opens four days before now", () => {
    expect(homeView(14 * DAY, range)).toBe(10 * DAY);
    expect(homeView(2 * DAY, range)).toBe(0);
  });
});

describe("birthdayMarks", () => {
  it("puts characters born on the same day on one mark", () => {
    expect(
      birthdayMarks([birthday(5, 3 * DAY), birthday(22, DAY), birthday(23, DAY)], range)
    ).toEqual([
      { at: DAY, characterIds: [22, 23] },
      { at: 3 * DAY, characterIds: [5] }
    ]);
  });

  it("keeps a birthday that has just passed, whose next one is a year away", () => {
    const from = Date.UTC(2026, 11, 20, 15);
    const marks = birthdayMarks([birthday(22, Date.UTC(2027, 11, 26, 15))], {
      from,
      to: from + 28 * DAY
    });
    expect(marks).toEqual([{ at: Date.UTC(2026, 11, 26, 15), characterIds: [22] }]);
  });

  it("leaves out birthdays outside the range", () => {
    expect(birthdayMarks([birthday(5, 28 * DAY), birthday(6, 90 * DAY)], range)).toEqual([]);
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

const bar = (id: string, start: number, end: number) => ({
  id,
  start: start * DAY,
  end: end * DAY
});

describe("byNearness", () => {
  it("puts running bars first, then the next ones, then the past", () => {
    const bars = [
      bar("past", 1, 5),
      bar("later", 20, 25),
      bar("older", 8, 16),
      bar("just over", 6, 14),
      bar("next", 15, 18),
      bar("newer", 12, 16)
    ];
    expect(bars.sort(byNearness(14 * DAY)).map(({ id }) => id)).toEqual([
      "newer",
      "older",
      "next",
      "later",
      "just over",
      "past"
    ]);
  });
});

describe("barRows", () => {
  const rows = (bars: ReturnType<typeof bar>[], limit?: number) =>
    barRows(bars, limit).map(({ id, row }) => [id, row]);

  it("puts bars one after another on one row, and overlapping ones on their own", () => {
    expect(rows([bar("a", 5, 8), bar("b", 0, 5), bar("c", 4, 6), bar("d", 8, 9)])).toEqual([
      ["a", 0],
      ["b", 0],
      ["c", 1],
      ["d", 0]
    ]);
  });

  it("leaves out what does not fit the rows, and still fills the room that is left", () => {
    expect(rows([bar("a", 0, 5), bar("b", 1, 6), bar("c", 5, 9)], 1)).toEqual([
      ["a", 0],
      ["c", 0]
    ]);
  });
});
