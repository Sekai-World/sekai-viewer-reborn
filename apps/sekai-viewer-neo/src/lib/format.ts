// Numbers, dates and durations in the interface language. Dates and times show in the time zone of
// Settings › Time (the visitor's own by default).

import { displayTimeZone } from "#lib/prefs/display-time-zone.svelte.js";

/** Date and time options with the chosen time zone. */
const zoned = (options: Intl.DateTimeFormatOptions): Intl.DateTimeFormatOptions =>
  displayTimeZone.current ? { ...options, timeZone: displayTimeZone.current } : options;

export const formatNumber = (value: number | null | undefined, locale: string): string =>
  value === null || value === undefined ? "—" : new Intl.NumberFormat(locale).format(value);

/** "12/14" style month and day. */
export const formatMonthDay = (time: number | null | undefined, locale: string): string =>
  time
    ? new Intl.DateTimeFormat(locale, zoned({ month: "numeric", day: "numeric" })).format(time)
    : "—";

/** Date with the year in numbers, such as "2026/12/14". */
export const formatDate = (time: number | null | undefined, locale: string): string =>
  time
    ? new Intl.DateTimeFormat(
        locale,
        zoned({ year: "numeric", month: "2-digit", day: "2-digit" })
      ).format(time)
    : "—";

export const formatDateTime = (time: number | null | undefined, locale: string): string =>
  time
    ? new Intl.DateTimeFormat(locale, zoned({ dateStyle: "medium", timeStyle: "short" })).format(
        time
      )
    : "—";

export const formatTime = (time: number | null | undefined, locale: string): string =>
  time ? new Intl.DateTimeFormat(locale, zoned({ timeStyle: "short" })).format(time) : "—";

export type Remaining = { readonly days: number; readonly clock: string; readonly past: boolean };

/** Time left until `end`: whole days and "hh:mm" of the rest. */
export const remaining = (end: number, now: number): Remaining => {
  const ms = Math.max(0, end - now);
  const minutes = Math.floor(ms / 60_000);
  const days = Math.floor(minutes / 1440);
  const hours = Math.floor((minutes % 1440) / 60);
  const mins = minutes % 60;
  return {
    days,
    clock: `${String(hours).padStart(2, "0")}:${String(mins).padStart(2, "0")}`,
    past: end <= now
  };
};

/** Seconds as "m:ss". */
export const formatDuration = (seconds: number | null | undefined): string => {
  if (seconds === null || seconds === undefined || !Number.isFinite(seconds)) return "—";
  const whole = Math.round(seconds);
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
};

/** A percentage with 2 significant digits under 0.1 %, else up to 3 (gacha rates). */
export const formatPercent = (ratio: number, locale: string): string => {
  const percent = ratio * 100;
  const digits = percent < 0.1 ? 2 : 3;
  return `${new Intl.NumberFormat(locale, { maximumSignificantDigits: digits }).format(percent)}%`;
};
