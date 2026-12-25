export * from "@platform/sekai-domain/account/support-links";

// The support band on Now (`SupportCard`): × hides it on this device for 30 days. The inline
// script in src/app.html reads the same key before first paint and sets
// `data-support-hidden` on <html>, so a hidden band never flashes.
export const SUPPORT_HIDDEN_KEY = "neo_support_hidden_until";
export const SUPPORT_HIDE_MS = 30 * 24 * 60 * 60 * 1000;

/** Whether the saved "hidden until" time (ms, as stored) is still ahead of `now`. */
export const supportBandHidden = (saved: string | null, now: number): boolean => {
  const until = Number(saved);
  return Number.isFinite(until) && until > now;
};

/** The "hidden until" time to save when × is pressed at `now`. */
export const supportHiddenUntil = (now: number): string => String(now + SUPPORT_HIDE_MS);
