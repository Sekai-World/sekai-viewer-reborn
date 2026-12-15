// Numbers, dates and durations in the interface language. Times show in the visitor's time zone.

export const formatNumber = (value: number | null | undefined, locale: string): string =>
  value === null || value === undefined ? "—" : new Intl.NumberFormat(locale).format(value);

/** "12/14" style month and day. */
export const formatMonthDay = (time: number | null | undefined, locale: string): string =>
  time ? new Intl.DateTimeFormat(locale, { month: "numeric", day: "numeric" }).format(time) : "—";

/** Date with the year in numbers, such as "2026/12/14". */
export const formatDate = (time: number | null | undefined, locale: string): string =>
  time
    ? new Intl.DateTimeFormat(locale, { year: "numeric", month: "2-digit", day: "2-digit" }).format(
        time
      )
    : "—";

export const formatDateTime = (time: number | null | undefined, locale: string): string =>
  time
    ? new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short" }).format(time)
    : "—";

export const formatTime = (time: number | null | undefined, locale: string): string =>
  time ? new Intl.DateTimeFormat(locale, { timeStyle: "short" }).format(time) : "—";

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
