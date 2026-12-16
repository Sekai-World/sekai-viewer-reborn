// Settings › Spoilers.
// 1. "Hide content that isn't public yet": cards, songs, costumes and events the master data
//    already holds but the game has not released yet show in lists as a placeholder with only
//    their release date. A direct link still opens them. Gachas and virtual lives are announced
//    ahead in the game and stay as they are.
// 2. "Hide Japan-first content": on a server other than JP, a JP page (/…/jp/…) of a card, an
//    event, a song or their stories that is not out on the chosen server yet folds until tapped.

import { prefs } from "#lib/prefs/prefs.svelte.js";
import type { Region } from "#lib/prefs/prefs.js";

type Dated = { readonly releaseAt?: number | null; readonly publishedAt?: number | null };

/** `at` when it is still ahead and spoilers are hidden, else null. */
export const unreleasedUntil = (
  at: number | null | undefined,
  hide: boolean,
  now: number
): number | null => (hide && typeof at === "number" && at > now ? at : null);

/** A card's or a costume's release time, or a song's publication time. */
export const releaseTimeOf = (item: unknown): number | null => {
  if (typeof item !== "object" || item === null) return null;
  const { releaseAt, publishedAt } = item as Dated;
  return releaseAt ?? publishedAt ?? null;
};

/** The date a list shows instead of `item` (a card, a song, a costume), or null to show it. */
export const hiddenUntil = (item: unknown, now: number = Date.now()): number | null =>
  unreleasedUntil(releaseTimeOf(item), prefs.current.hideSpoilers, now);

/** The date a list shows instead of an event (public from its start), or null to show it. */
export const eventHiddenUntil = (
  event: { readonly startAt: number | null },
  now: number = Date.now()
): number | null => unreleasedUntil(event.startAt, prefs.current.hideSpoilers, now);

/** Whether `item` is unreleased content the visitor chose not to see. */
export const isHiddenSpoiler = (item: unknown, now: number = Date.now()): boolean =>
  hiddenUntil(item, now) !== null;

/** What a JP page shows, as the availability check on another server asks for it. */
export type JpFirstTarget = { readonly kind: "card" | "event" | "music"; readonly id: number };

const jpPaths: readonly (readonly [RegExp, JpFirstTarget["kind"]])[] = [
  [/^\/card\/jp\/(\d+)\/?$/, "card"],
  [/^\/event\/jp\/(\d+)\/?$/, "event"],
  [/^\/music\/jp\/(\d+)\/?$/, "music"],
  // Story keys start with their event's or card's ID ("12-3").
  [/^\/story\/jp\/event\/(\d+)-[\w-]+\/?$/, "event"],
  [/^\/story\/jp\/card\/(\d+)-[\w-]+\/?$/, "card"]
];

/** The card, event or song of a JP page, or null for any other path. */
export const jpFirstTarget = (pathname: string): JpFirstTarget | null => {
  for (const [pattern, kind] of jpPaths) {
    const id = Number(pattern.exec(pathname)?.[1]);
    if (Number.isSafeInteger(id) && id > 0) return { kind, id };
  }
  return null;
};

/** Whether a JP page may need folding: another server is chosen and the switch is on. */
export const checksJpFirst = (
  target: JpFirstTarget | null,
  region: Region,
  hide: boolean
): target is JpFirstTarget => target !== null && region !== "jp" && hide;

/**
 * Whether content out on JP is not out on `region` yet: it is missing there (`at` null) or its
 * release there is still ahead.
 */
export const isJpFirst = (at: number | null, now: number): boolean => at === null || at > now;
