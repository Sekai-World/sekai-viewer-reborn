import {
  cardRarities,
  num,
  objs,
  parseBirthday,
  str,
  unitOfCharacter,
  type MasterApi,
  type MonthDay,
  type Region
} from "@platform/sekai-domain";
import { optional } from "#lib/server/api.js";
import { fetchCardPage, type CardPage } from "./cards.js";
import {
  fetchAllEvents,
  fetchEventBonusCharacters,
  isOngoing,
  type EventRow
} from "./events-list.js";
import { CARD_PAGE_SIZE } from "#lib/card-paging.js";
import { fetchAllSongs, songsSungBy, type SongRow } from "./library.js";

export const characterTabs = ["cards", "songs", "story", "events"] as const;
export type CharacterTab = (typeof characterTabs)[number];

export const isCharacterTab = (value: unknown): value is CharacterTab =>
  typeof value === "string" && (characterTabs as readonly string[]).includes(value);

/** The library's card page size, so "show more" continues where the first page ends. */
export const CHARACTER_CARD_PAGE_SIZE = CARD_PAGE_SIZE;

export type UnitChapter = {
  readonly id: number;
  readonly unit: string | null;
  readonly title: string;
  readonly episodes: number;
};

export type CardStory = {
  readonly cardId: number;
  readonly parts: readonly number[];
};

/** Events a character leads: the character on the banner, newest first. */
export const bannerEvents = (events: readonly EventRow[], characterId: number): EventRow[] =>
  events.filter((event) => event.bannerCharacterId === characterId);

const fetchUnitChapters = async (
  api: MasterApi,
  region: Region,
  unit: string | null
): Promise<UnitChapter[]> => {
  const body = await api.get(`unitStories/${region}/list`, { page_size: 100 });
  return objs(body.items)
    .filter((story) => str(story.unit) === unit)
    .flatMap((story) => objs(story.chapters))
    .map((chapter) => ({
      id: num(chapter.id) ?? 0,
      unit: str(chapter.unit),
      title: str(chapter.title) ?? "",
      episodes: objs(chapter.episodes).length
    }))
    .filter((chapter) => chapter.id > 0 && chapter.episodes > 0);
};

const PART_NUMBER: Readonly<Record<string, number>> = { first_part: 1, second_part: 2 };

/** Which side stories (part 1, part 2) each card has. */
const fetchCardStories = async (
  api: MasterApi,
  region: Region,
  cardIds: readonly number[]
): Promise<CardStory[]> => {
  if (cardIds.length === 0) return [];
  const body = await api.get(`cardEpisodes/${region}/list`, {
    card_id: cardIds.join(","),
    page_size: 100
  });
  const parts = new Map<number, Set<number>>();
  for (const episode of objs(body.items)) {
    const cardId = num(episode.cardId);
    const part = PART_NUMBER[str(episode.cardEpisodePartType) ?? ""];
    if (cardId === null || part === undefined) continue;
    parts.set(cardId, (parts.get(cardId) ?? new Set()).add(part));
  }
  return cardIds
    .filter((id) => parts.has(id))
    .map((cardId) => ({ cardId, parts: [...(parts.get(cardId) ?? [])].sort() }));
};

export type CharacterPageQuery = {
  readonly id: number;
  readonly tab: CharacterTab;
  readonly rarity: string | null;
};

/** Everything the characters page shows for one character and tab. */
export const loadCharacterPage = async (
  api: MasterApi,
  region: Region,
  { id, tab, rarity }: CharacterPageQuery,
  now = Date.now()
) => {
  const unit = unitOfCharacter(id);
  const validRarity =
    rarity && (cardRarities as readonly string[]).includes(rarity) ? rarity : null;
  const empty: CardPage = { items: [], total: 0, hasNext: false, page: 1 };

  const [profile, events, cards, songs, unitChapters] = await Promise.all([
    optional(() => api.get(`gameCharacters/${region}/${id}/profile`)),
    optional(() => fetchAllEvents(api, region)),
    optional(() =>
      fetchCardPage(api, region, {
        character: [id],
        rarity: tab === "cards" && validRarity ? [validRarity] : undefined,
        pageSize: CHARACTER_CARD_PAGE_SIZE
      })
    ),
    tab === "songs"
      ? optional(() => fetchAllSongs(api, region).then((all) => songsSungBy(all, [id])))
      : Promise.resolve(null),
    tab === "story" ? optional(() => fetchUnitChapters(api, region, unit)) : Promise.resolve(null)
  ]);

  const allEvents = events ?? [];
  const current = allEvents.find((event) => isOngoing(event, now)) ?? null;
  const [currentBonus, cardStories] = await Promise.all([
    current
      ? optional(() => fetchEventBonusCharacters(api, region, current.id))
      : Promise.resolve(null),
    tab === "story"
      ? optional(() =>
          fetchCardStories(
            api,
            region,
            (cards?.items ?? []).slice(0, 12).map((card) => card.id)
          )
        )
      : Promise.resolve(null)
  ]);

  const led = bannerEvents(allEvents, id);
  const bonusNow = current !== null && (currentBonus ?? []).includes(id);
  // The event running now leads the list when the character gives its bonus.
  const characterEvents =
    bonusNow && current && !led.some((event) => event.id === current.id) ? [current, ...led] : led;

  const birthday: MonthDay | null = parseBirthday(str(profile?.birthday));

  return {
    region,
    id,
    tab,
    rarity: validRarity,
    unit,
    birthday,
    hasProfile: profile !== null,
    cards: cards ?? empty,
    songs: songs as SongRow[] | null,
    events: characterEvents,
    current: bonusNow ? current : null,
    unitChapters: unitChapters ?? [],
    cardStories: cardStories ?? [],
    now
  };
};

export type CharacterPageData = Awaited<ReturnType<typeof loadCharacterPage>>;
