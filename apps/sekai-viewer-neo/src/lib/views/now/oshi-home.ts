import type { NowData } from "#lib/server/loaders/now.js";
import type { MeCard } from "../me/me-data.js";

export type OshiHomeData = Pick<
  NowData,
  | "now"
  | "region"
  | "birthdays"
  | "bonus"
  | "current"
  | "currentGachas"
  | "recentCards"
  | "recentSongs"
  | "upcomingCards"
  | "upcomingEvents"
>;

export type Pickup = { readonly id: number; readonly cardIds: readonly number[] };
type Highlight = {
  kind: "gacha" | "bonus" | "birthday" | "song" | "event" | "card";
  id: number;
  name: string;
  href: string;
  at: number;
  characters: number[];
};

/** The shared card index includes unreleased cards, even when spoilers are off. */
export function releasedOshiCards(cards: readonly MeCard[], ids: readonly number[], now: number) {
  const selected = new Set(ids);
  return cards
    .filter(
      (card) =>
        card.characterId !== null &&
        selected.has(card.characterId) &&
        card.releaseAt !== null &&
        card.releaseAt <= now
    )
    .sort((a, b) => (b.releaseAt ?? 0) - (a.releaseAt ?? 0) || b.id - a.id);
}

export function latestOshiCards(released: readonly MeCard[], group: boolean) {
  if (!group) return released.slice(0, 3);
  const seen = new Set<number>();
  const latest: MeCard[] = [];
  for (const card of released) {
    if (card.characterId === null || seen.has(card.characterId)) continue;
    seen.add(card.characterId);
    latest.push(card);
    if (latest.length === 6) break;
  }
  return latest;
}

/** Match each item once, not once per participant. A focused character has separate BD/bonus labels. */
export function oshiHighlights(
  data: OshiHomeData,
  selected: readonly number[],
  released: readonly MeCard[],
  pickups: readonly Pickup[],
  eventLive: boolean
): Highlight[] {
  const { region, current, now } = data;
  const live: Highlight[] = [];
  const upcoming: Highlight[] = [];
  const songs: Highlight[] = [];
  const owners = new Map(released.map((card) => [card.id, card.characterId]));
  for (const gacha of data.currentGachas) {
    if (gacha.startAt > now || gacha.endAt <= now) continue;
    const pickup = pickups.find((item) => item.id === gacha.id);
    if (!pickup) continue;
    const featured = new Set(pickup.cardIds.map((id) => owners.get(id)));
    const characters = selected.filter((id) => featured.has(id));
    if (characters.length)
      live.push({
        kind: "gacha",
        id: gacha.id,
        name: gacha.name,
        at: gacha.endAt,
        href: `/gacha/${region}/${gacha.id}`,
        characters
      });
  }
  if (selected.length > 1) {
    const characters = selected.filter((id) => data.bonus.characters.includes(id));
    const end = current?.aggregateAt ?? current?.closedAt;
    if (eventLive && current && end && end > now && characters.length) {
      live.push({
        kind: "bonus",
        id: current.id,
        name: current.name,
        at: end,
        href: `/event/${region}/${current.id}?tab=bonus`,
        characters
      });
    }
    for (const { characterId: id, at, daysLeft } of data.birthdays) {
      if (!selected.includes(id) || daysLeft > 45) continue;
      (daysLeft === 0 ? live : upcoming).push({
        kind: "birthday",
        id,
        name: "",
        at,
        href: `/characters?c=${id}`,
        characters: [id]
      });
    }
  }
  // Only the Home loader's spoiler-filtered lists may supply future releases.
  for (const { id, name, startAt, bannerCharacterId } of data.upcomingEvents) {
    if (startAt && startAt > now && bannerCharacterId && selected.includes(bannerCharacterId)) {
      upcoming.push({
        kind: "event",
        id,
        name,
        at: startAt,
        href: `/event/${region}/${id}`,
        characters: [bannerCharacterId]
      });
    }
  }
  for (const { id, prefix, releaseAt, characterId } of data.upcomingCards) {
    if (releaseAt && releaseAt > now && characterId && selected.includes(characterId)) {
      upcoming.push({
        kind: "card",
        id,
        name: prefix,
        at: releaseAt,
        href: `/card/${region}/${id}`,
        characters: [characterId]
      });
    }
  }
  for (const { id, title, publishedAt, vocalCharacterIds } of data.recentSongs) {
    const characters = selected.filter((character) => vocalCharacterIds?.includes(character));
    if (publishedAt !== null && publishedAt <= now && characters.length) {
      songs.push({
        kind: "song",
        id,
        name: title,
        at: publishedAt,
        href: `/music/${region}/${id}`,
        characters
      });
    }
  }
  const soonest = (a: Highlight, b: Highlight) => a.at - b.at;
  return [...live.sort(soonest), ...songs, ...upcoming.sort(soonest)].slice(0, 5);
}
