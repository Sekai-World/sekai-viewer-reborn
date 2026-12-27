// Now › the week timeline: what shows on it, on which row, and which part of it is in view.

import { zoneOffset } from "@platform/sekai-domain";
import type { NowBirthday } from "#lib/server/loaders/now.js";

export const DAY_MS = 86_400_000;
/** How much is in view at once, and how much of it lies before now when it opens. */
export const VIEW_MS = 10 * DAY_MS;
const BEFORE_NOW_MS = 4 * DAY_MS;
/** A day's width in px on the narrowest desktop (lg), so marks keep clear on every wider one. */
const NARROW_DAY_PX = 64;

type Range = { readonly from: number; readonly to: number };

/** Midnight and six-hour guides on the same clock as the schedule's dates and times. */
export const scheduleTicks = (
  { from, to }: Range,
  timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone
): { at: number; hour: number }[] => {
  const step = DAY_MS / 4;
  const offsetAt = (at: number) => zoneOffset(at, timeZone) * 60_000;
  let offset = offsetAt(from);
  const endOffset = offsetAt(to);
  const first = Math.ceil((from + offset) / step) * step;
  const ticks = [];
  for (let wall = first; wall < to + endOffset; wall += step) {
    // A daylight-saving change can put 06:00 five or seven hours after midnight.
    if (offset !== endOffset) offset = offsetAt(wall - offset);
    const at = wall - offset;
    if (at >= from && at < to) ticks.push({ at, hour: new Date(wall).getUTCHours() });
  }
  return ticks;
};

/** The start of the part in view, kept inside the timeline. */
export const clampView = (at: number, { from, to }: Range): number =>
  Math.min(Math.max(at, from), Math.max(from, to - VIEW_MS));

/** Where the timeline opens, and where NOW leads back to. */
export const homeView = (now: number, range: Range): number =>
  clampView(now - BEFORE_NOW_MS, range);

export type BirthdayMark = { readonly at: number; readonly characterIds: readonly number[] };

/**
 * One mark a day: characters born on the same day (Rin and Len) share it. `birthdays` holds the
 * next one of each; the last one counts too when it falls into the range.
 */
export const birthdayMarks = (
  birthdays: readonly NowBirthday[],
  { from, to }: Range
): BirthdayMark[] => {
  const days = new Map<number, number[]>();
  for (const { at, characterId } of birthdays) {
    const last = new Date(at);
    last.setUTCFullYear(last.getUTCFullYear() - 1);
    for (const day of [last.getTime(), at]) {
      if (day >= from && day < to) days.set(day, [...(days.get(day) ?? []), characterId]);
    }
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

type Bar = { readonly start: number; readonly end: number };

/** Running ones first (the newest first), then the ones ahead, soonest first, then the past. */
export const byNearness =
  (now: number) =>
  (left: Bar, right: Bar): number => {
    const group = (bar: Bar): number => {
      if (bar.end <= now) return 2;
      return bar.start > now ? 1 : 0;
    };
    const difference = group(left) - group(right);
    if (difference !== 0) return difference;
    return group(left) === 1 ? left.start - right.start : right.start - left.start;
  };

/** Bars on as few rows as they need, those given first on top; past `limit` rows they are left out. */
export const barRows = <T extends Bar>(
  bars: readonly T[],
  limit = Infinity
): (T & { readonly row: number })[] => {
  const rows: Bar[][] = [];
  const placed: (T & { row: number })[] = [];
  for (const bar of bars) {
    const free = rows.findIndex((row) =>
      row.every((other) => other.end <= bar.start || other.start >= bar.end)
    );
    const row = free === -1 ? rows.length : free;
    if (row >= limit) continue;
    (rows[row] ??= []).push(bar);
    placed.push({ ...bar, row });
  }
  return placed;
};
