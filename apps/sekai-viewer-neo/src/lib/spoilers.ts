// Settings › Spoilers ("hide unreleased content"): cards, songs and costumes the master data
// already holds but the game has not released yet. Events, gachas and virtual lives are announced
// ahead in the game, so they stay visible.

import { prefs } from "#lib/prefs/prefs.svelte.js";

type Dated = { readonly releaseAt?: number | null; readonly publishedAt?: number | null };

/** Whether `item` is unreleased content the visitor chose not to see. */
export const isHiddenSpoiler = (item: unknown, now: number = Date.now()): boolean => {
  if (!prefs.current.hideSpoilers || typeof item !== "object" || item === null) return false;
  const { releaseAt, publishedAt } = item as Dated;
  const at = releaseAt ?? publishedAt ?? null;
  return at !== null && at > now;
};

/** `items` without the unreleased ones the visitor chose not to see. */
export const withoutSpoilers = <T>(items: readonly T[]): T[] =>
  items.filter((item) => !isHiddenSpoiler(item));
