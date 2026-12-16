// Now › Upcoming: what is announced ahead, soonest first. Unreleased events, cards and songs keep
// only their date while Settings › Spoilers hides them (src/lib/spoilers.ts); gachas and virtual
// lives are announced ahead in the game and show as they are. Items of one kind at the same time
// (a festival's gachas closing together, twins' birthdays) are one row.

import type { CardListItem } from "#lib/server/loaders/cards.js";
import type { NowData } from "#lib/server/loaders/now.js";
import { unreleasedUntil } from "#lib/spoilers.js";

export type UpcomingKind = "eventStart" | "gachaStart" | "live" | "cards" | "song" | "birthday";

export type UpcomingItem = {
  readonly key: string;
  readonly kind: UpcomingKind;
  readonly at: number;
  /** The item's name; null while it is a hidden spoiler, and for a birthday or a card release. */
  readonly name: string | null;
  /**
   * Where it leads (the first item's): its layer, or for a birthday the character's page; null
   * for a hidden spoiler or a card release.
   */
  readonly href: string | null;
  /** How many items of this kind happen at this time; the row stands for all of them. */
  readonly count: number;
  /** The names of the other items of the row (none while hidden). */
  readonly others: readonly string[];
  /** A birthday's characters. */
  readonly characterIds?: readonly number[];
  /** A card release's cards (empty while hidden); each opens its own layer. */
  readonly cards?: readonly CardListItem[];
};

export type UpcomingSource = Pick<
  NowData,
  | "region"
  | "current"
  | "upcomingEvents"
  | "currentGachas"
  | "upcomingGachas"
  | "lives"
  | "upcomingCards"
  | "upcomingSongs"
  | "upcomingBirthdays"
>;

export const UPCOMING_LIMIT = 8;

export const buildUpcoming = (
  data: UpcomingSource,
  now: number,
  hideSpoilers: boolean,
  limit = UPCOMING_LIMIT
): UpcomingItem[] => {
  const { region } = data;
  const items: Omit<UpcomingItem, "count" | "others">[] = [];

  for (const event of data.upcomingEvents) {
    if (event.startAt === null || event.startAt <= now) continue;
    const hidden = unreleasedUntil(event.startAt, hideSpoilers, now) !== null;
    items.push({
      key: `es${event.id}`,
      kind: "eventStart",
      at: event.startAt,
      name: hidden ? null : event.name,
      href: hidden ? null : `/event/${region}/${event.id}`
    });
  }

  for (const gacha of data.upcomingGachas) {
    if (gacha.startAt <= now) continue;
    items.push({
      key: `gs${gacha.id}`,
      kind: "gachaStart",
      at: gacha.startAt,
      name: gacha.name,
      href: `/gacha/${region}/${gacha.id}`
    });
  }

  for (const live of data.lives) {
    if (live.showAt === null || live.showAt < now) continue;
    items.push({
      key: `l${live.id}`,
      kind: "live",
      at: live.showAt,
      name: live.name,
      href: `/live/${region}/${live.id}`
    });
  }

  // Cards released together (a gacha's or an event's) are one item.
  const releases = new Map<number, CardListItem[]>();
  for (const card of data.upcomingCards) {
    if (card.releaseAt === null || card.releaseAt <= now) continue;
    releases.set(card.releaseAt, [...(releases.get(card.releaseAt) ?? []), card]);
  }
  for (const [at, cards] of releases) {
    const hidden = unreleasedUntil(at, hideSpoilers, now) !== null;
    items.push({
      key: `c${at}`,
      kind: "cards",
      at,
      name: null,
      href: null,
      cards: hidden ? [] : [...cards].sort((left, right) => left.id - right.id)
    });
  }

  for (const song of data.upcomingSongs) {
    if (song.publishedAt === null || song.publishedAt <= now) continue;
    const hidden = unreleasedUntil(song.publishedAt, hideSpoilers, now) !== null;
    items.push({
      key: `s${song.id}`,
      kind: "song",
      at: song.publishedAt,
      name: hidden ? null : song.title,
      href: hidden ? null : `/music/${region}/${song.id}`
    });
  }

  for (const birthday of data.upcomingBirthdays) {
    items.push({
      key: `b${birthday.characterId}`,
      kind: "birthday",
      at: birthday.at,
      name: null,
      href: `/characters?c=${birthday.characterId}`,
      characterIds: [birthday.characterId]
    });
  }

  const rows = new Map<string, UpcomingItem>();
  for (const item of items.sort((left, right) => left.at - right.at)) {
    const group = `${item.kind}@${item.at}`;
    const first = rows.get(group);
    rows.set(
      group,
      first === undefined
        ? { ...item, count: 1, others: [] }
        : {
            ...first,
            count: first.count + 1,
            others: item.name === null ? first.others : [...first.others, item.name],
            characterIds:
              first.characterIds && item.characterIds
                ? [...first.characterIds, ...item.characterIds]
                : undefined
          }
    );
  }
  return [...rows.values()].slice(0, limit);
};
