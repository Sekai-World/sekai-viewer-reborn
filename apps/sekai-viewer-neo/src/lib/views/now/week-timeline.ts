// Now › This week: what happens at a moment (virtual lives, birthdays) as marks on the timeline.
// Marks that would cover each other go to rows of their own.

import type { NowBirthday } from "#lib/server/loaders/now.js";

const DAY_MS = 86_400_000;
/** A day's width in px on the narrowest desktop (lg), so marks keep clear on every wider one. */
const NARROW_DAY_PX = 64;

export type BirthdayMark = { readonly at: number; readonly characterIds: readonly number[] };

/** One mark a day: characters born on the same day (Rin and Len) share it. */
export const birthdayMarks = (birthdays: readonly NowBirthday[]): BirthdayMark[] => {
  const days = new Map<number, number[]>();
  for (const { at, characterId } of birthdays) {
    days.set(at, [...(days.get(at) ?? []), characterId]);
  }
  return [...days]
    .map(([at, characterIds]) => ({ at, characterIds }))
    .sort((left, right) => left.at - right.at);
};

/** The row of each mark, in the order given: the first one where it covers no earlier mark. */
export const markRows = (marks: readonly { at: number; widthPx: number }[]): number[] => {
  const rows = new Array<number>(marks.length).fill(0);
  const ends: number[] = [];
  const order = marks.map((_, index) => index).sort((a, b) => marks[a].at - marks[b].at);
  for (const index of order) {
    const { at, widthPx } = marks[index];
    const half = ((widthPx / NARROW_DAY_PX) * DAY_MS) / 2;
    const free = ends.findIndex((end) => end <= at - half);
    const row = free === -1 ? ends.length : free;
    ends[row] = at + half;
    rows[index] = row;
  }
  return rows;
};
