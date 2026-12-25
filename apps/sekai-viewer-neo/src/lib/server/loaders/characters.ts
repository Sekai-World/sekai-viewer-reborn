import {
  cardRarities,
  num,
  objs,
  parseBirthday,
  str,
  unitCodes,
  unitOfCharacter,
  type Json,
  type MasterApi,
  type MonthDay,
  type Region,
  type UnitCode
} from "@platform/sekai-domain";
import { optional } from "#lib/server/api.js";
import { fetchCardPage, type CardPage } from "./cards.js";
import {
  fetchAllEvents,
  fetchAllPages,
  fetchEventBonusCharacters,
  isOngoing,
  type EventRow
} from "./events-list.js";
import { CARD_PAGE_SIZE } from "#lib/card-paging.js";
import type { CharacterTab } from "#lib/views/characters/character-query.js";
import { fetchAllSongs, fetchSongPage, songsSungBy, type SongRow } from "./library.js";

export { parseCharacterTab, type CharacterTab } from "#lib/views/characters/character-query.js";

/** The profile fields shown, in the order of the list. */
export const profileFields = [
  "birthday",
  "height",
  "school",
  "schoolYear",
  "characterVoice",
  "hobby",
  "specialSkill",
  "favoriteFood",
  "hatedFood",
  "weak"
] as const;
export type ProfileField = (typeof profileFields)[number];

/** A character's profile, in the server's language; a missing or blank value is null. */
export type CharacterProfile = {
  readonly introduction: string | null;
} & { readonly [field in ProfileField]: string | null };

// The game breaks profile lines for its own text box, often mid-word ("動画視\n聴"): join them
// again, with nothing between Japanese or Chinese characters and a space elsewhere.
const cjk = String.raw`\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}ー、。・，`;
const cjkChar = new RegExp(`^[${cjk}]$`, "u");
const isCjk = (char: string | undefined): boolean => char !== undefined && cjkChar.test(char);
const unwrap = (text: string): string => {
  let joined = "";
  let last: string | undefined;
  for (const line of text.split("\n")) {
    const part = line.trim();
    if (!part) continue;
    const first = String.fromCodePoint(part.codePointAt(0) ?? 0);
    if (joined) joined += isCjk(last) && isCjk(first) ? "" : " ";
    joined += part;
    last = Array.from(part).at(-1);
  }
  return joined;
};
const profileText = (value: unknown): string | null => unwrap(str(value)?.trim() ?? "") || null;

export const toCharacterProfile = (body: Record<string, unknown>): CharacterProfile => ({
  introduction: profileText(body.introduction),
  ...(Object.fromEntries(profileFields.map((field) => [field, profileText(body[field])])) as {
    [field in ProfileField]: string | null;
  })
});

/** One part of a name (family or given) with its reading, when the server has one. */
export type NamePart = { readonly text: string; readonly ruby: string | null };

/** Who the character is, from `gameCharacters` (and `gameCharacterUnits` for a Virtual Singer). */
export type CharacterInfo = {
  /** The name in the server's language, family name first as the game writes it. */
  readonly name: readonly NamePart[];
  /** The game's romanized name, when it is not just the name itself (EN). */
  readonly englishName: string | null;
  /** The units a Virtual Singer appears in besides their own, in the game's unit order. */
  readonly supportUnits: readonly UnitCode[];
};

const nameText = (value: unknown): string | null => str(value)?.trim() || null;

export const toCharacterInfo = (
  character: Json,
  characterUnits: readonly Json[] = []
): CharacterInfo => {
  const name = (
    [
      [character.firstName, character.firstNameRuby],
      [character.givenName, character.givenNameRuby]
    ] as const
  ).flatMap(([text, ruby]) => {
    const part = nameText(text);
    return part ? [{ text: part, ruby: nameText(ruby) }] : [];
  });
  const english = [character.firstNameEnglish, character.givenNameEnglish]
    .map(nameText)
    .filter((part): part is string => part !== null)
    .join(" ");
  const plain = name.map((part) => part.text).join(" ");
  const id = num(character.id);
  const own = str(character.unit);
  const units = new Set(
    characterUnits
      .filter((entry) => num(entry.gameCharacterId) === id)
      .map((entry) => str(entry.unit))
  );
  return {
    name,
    englishName: english && english.toLowerCase() !== plain.toLowerCase() ? english : null,
    supportUnits: unitCodes.filter((code) => code !== own && units.has(code))
  };
};

const fetchCharacterInfo = async (
  api: MasterApi,
  region: Region,
  id: number,
  unit: UnitCode | null
): Promise<CharacterInfo> => {
  // Only a Virtual Singer appears in other units; the list has 56 rows, one page.
  const [character, characterUnits] = await Promise.all([
    api.get(`gameCharacters/${region}/${id}`),
    unit === "piapro"
      ? optional(() => api.get(`gameCharacterUnits/${region}/list`, { page_size: 100 }))
      : Promise.resolve(null)
  ]);
  return toCharacterInfo(character, objs(characterUnits?.items));
};

/** The library's card page size, so "show more" continues where the first page ends. */
export const CHARACTER_CARD_PAGE_SIZE = CARD_PAGE_SIZE;

export type UnitChapter = {
  readonly id: number;
  readonly unit: string | null;
  readonly title: string;
  readonly episodes: number;
  /** The first episode's number: VIRTUAL SINGER's unit story starts at 4. */
  readonly firstEpisode: number;
};

export type CardStory = {
  readonly cardId: number;
  readonly parts: readonly number[];
};

/** Events a character leads: the character on the banner, newest first. */
export const bannerEvents = (events: readonly EventRow[], characterId: number): EventRow[] =>
  events.filter((event) => event.bannerCharacterId === characterId);

/** A unit's story chapters (the unit story), each with its episode count. */
export const fetchUnitChapters = async (
  api: MasterApi,
  region: Region,
  unit: string | null
): Promise<UnitChapter[]> => {
  const body = await api.get(`unitStories/${region}/list`, { page_size: 100 });
  return objs(body.items)
    .filter((story) => str(story.unit) === unit)
    .flatMap((story) => objs(story.chapters))
    .map((chapter) => {
      const episodes = objs(chapter.episodes);
      const numbers = episodes.flatMap((episode) => num(episode.episodeNo) ?? []);
      return {
        id: num(chapter.id) ?? 0,
        unit: str(chapter.unit),
        title: str(chapter.title) ?? "",
        episodes: episodes.length,
        firstEpisode: numbers.length > 0 ? Math.min(...numbers) : 1
      };
    })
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
    .map((cardId) => ({ cardId, parts: [...(parts.get(cardId) ?? [])].sort((a, b) => a - b) }));
};

export type CharacterPageQuery = {
  readonly id: number;
  readonly tab: CharacterTab;
  readonly rarity: string | null;
};

// There is no singer filter. Stop once the newest-first pages contain three matches.
const recentSongs = async (api: MasterApi, region: Region, id: number) => {
  const matches: SongRow[] = [];
  for (let page = 1; page <= 30; page++) {
    const songs = await fetchSongPage(api, region, { page, pageSize: 100 });
    matches.push(...songsSungBy(songs.items, [id]));
    if (matches.length >= 3 || !songs.hasNext) break;
  }
  return matches.slice(0, 3);
};

const overviewPageSize = 100;

/** Reuse the overview's first page. Never report a partial collection as complete. */
const releasedCardIds = async (
  api: MasterApi,
  region: Region,
  id: number,
  first: CardPage,
  now: number
) => {
  const cards = await fetchAllPages((page) =>
    page === 1
      ? Promise.resolve(first)
      : fetchCardPage(api, region, { character: [id], page, pageSize: overviewPageSize })
  );
  if (cards.length !== first.total) return null;
  return cards
    .filter((card) => card.releaseAt === null || card.releaseAt <= now)
    .map((card) => card.id);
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

  const [profile, character, events, cards, songs, unitChapters] = await Promise.all([
    optional(() => api.get(`gameCharacters/${region}/${id}/profile`)),
    tab === "profile"
      ? optional(() => fetchCharacterInfo(api, region, id, unit))
      : Promise.resolve(null),
    optional(() => fetchAllEvents(api, region)),
    optional(() =>
      fetchCardPage(api, region, {
        character: [id],
        rarity: tab === "cards" && validRarity ? [validRarity] : undefined,
        pageSize: tab === "overview" ? overviewPageSize : CHARACTER_CARD_PAGE_SIZE
      })
    ),
    tab === "overview"
      ? optional(() => recentSongs(api, region, id))
      : tab === "songs"
        ? optional(() => fetchAllSongs(api, region).then((all) => songsSungBy(all, [id])))
        : Promise.resolve(null),
    tab === "story" ? optional(() => fetchUnitChapters(api, region, unit)) : Promise.resolve(null)
  ]);

  const allEvents = events ?? [];
  const current = allEvents.find((event) => isOngoing(event, now)) ?? null;
  const [currentBonus, cardStories, collectionIds] = await Promise.all([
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
      : Promise.resolve(null),
    tab === "overview" && cards
      ? optional(() => releasedCardIds(api, region, id, cards, now))
      : null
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
    activityUnavailable:
      tab === "overview" && (cards === null || events === null || songs === null),
    // Only the profile tab shows it; the introduction is long, so other tabs leave it out.
    profile: tab === "profile" && profile ? toCharacterProfile(profile) : null,
    character,
    cards:
      tab === "overview" && cards
        ? {
            ...cards,
            items: cards.items.slice(0, CHARACTER_CARD_PAGE_SIZE),
            hasNext: cards.total > CHARACTER_CARD_PAGE_SIZE
          }
        : (cards ?? empty),
    collectionIds,
    songs,
    events: characterEvents,
    current: bonusNow ? current : null,
    unitChapters: unitChapters ?? [],
    cardStories: cardStories ?? [],
    now
  };
};

export type CharacterPageData = Awaited<ReturnType<typeof loadCharacterPage>>;
