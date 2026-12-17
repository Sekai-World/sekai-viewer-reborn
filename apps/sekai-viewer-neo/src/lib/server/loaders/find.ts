import {
  toCard,
  unitOfCharacter,
  type ComicSummary,
  type CostumeSummary,
  type MasterApi,
  type Region,
  type StampSummary,
  type UnitCode
} from "@platform/sekai-domain";
import type { LibraryQuery } from "#lib/views/library/library-query.js";
import { listSpoiler, optional } from "#lib/server/api.js";
import { toCardListItem, type CardListItem } from "./cards.js";
import { fetchComicPage, fetchCostumePage, fetchStampPage } from "./collections.js";
import { fetchEventPage, toListPage, type EventRow, type ListPage } from "./events-list.js";
import {
  fetchSongPage,
  toGachaRow,
  toLiveRow,
  type GachaRow,
  type LiveRow,
  type SongRow
} from "./library.js";

/** How many items each section of All shows; "Show more" leads to the category. */
export const ALL_SECTION_SIZE = {
  cards: 4,
  events: 3,
  gacha: 3,
  songs: 3,
  live: 3,
  costumes: 4,
  stamps: 6,
  comics: 3
} as const;

/** A section's first items, null when the API fails; the section itself is null when it cannot
 * apply the conditions (no character or name filter for its kind). */
type Section<T> = Promise<ListPage<T> | null> | null;

export type AllSections = {
  readonly cards: Section<CardListItem>;
  readonly events: Section<EventRow>;
  readonly gacha: Section<GachaRow>;
  readonly songs: Section<SongRow>;
  readonly live: Section<LiveRow>;
  readonly costumes: Section<CostumeSummary>;
  readonly stamps: Section<StampSummary>;
  readonly comics: Section<ComicSummary>;
};

/** The units of `characters`, without repeats. */
export const unitsOf = (characters: readonly number[]): UnitCode[] => [
  ...new Set(characters.map(unitOfCharacter).filter((unit): unit is UnitCode => unit !== null))
];

/**
 * The library's All tab: the first items of every kind, one request each, side by side and
 * streamed so the page never waits for them. Characters narrow cards, costumes and stamps by
 * character and events and songs by the characters' units; the text searches names; the
 * attribute narrows cards. A kind the API cannot narrow by an active condition is left out:
 * gachas, virtual lives and comics with characters, gachas and comics with text, events with an
 * attribute (the event list cannot filter by its bonus attribute).
 */
export const loadAll = (api: MasterApi, region: Region, query: LibraryQuery) => {
  const { characters, attr, q } = query;
  const units = unitsOf(characters);
  const byCharacter = characters.length > 0;
  const blank = !byCharacter && !attr && !q;
  const name = q || undefined;
  const size = ALL_SECTION_SIZE;

  const sections: AllSections = {
    cards: optional(async () =>
      toListPage(
        await api.get(`cards/${region}/list`, {
          page: 1,
          page_size: size.cards,
          character: characters.join(",") || undefined,
          attr: attr ?? undefined,
          name,
          spoiler: listSpoiler(),
          sort_by: "releaseAt",
          sort_order: "desc"
        }),
        (value) => {
          const card = toCard(value);
          return card && toCardListItem(card);
        }
      )
    ),
    events: attr
      ? null
      : optional(() =>
          fetchEventPage(api, region, {
            pageSize: size.events,
            name,
            unit: byCharacter ? units : undefined
          })
        ),
    gacha:
      byCharacter || q
        ? null
        : optional(async () =>
            toListPage(
              await api.get(`gachas/${region}/list`, {
                page: 1,
                page_size: size.gacha,
                sort_by: "startAt",
                sort_order: "desc"
              }),
              toGachaRow
            )
          ),
    songs: optional(() =>
      fetchSongPage(api, region, {
        pageSize: size.songs,
        name,
        units: byCharacter ? units : undefined
      })
    ),
    live: byCharacter
      ? null
      : optional(async () =>
          toListPage(
            await api.get(`virtualLives/${region}/list`, {
              page: 1,
              page_size: size.live,
              name,
              sort_by: "startAt",
              sort_order: "desc"
            }),
            toLiveRow
          )
        ),
    costumes: optional(() =>
      fetchCostumePage(api, region, { pageSize: size.costumes, characters, name })
    ),
    stamps: optional(() =>
      fetchStampPage(api, region, { pageSize: size.stamps, characters, name })
    ),
    comics:
      byCharacter || q
        ? null
        : optional(() => fetchComicPage(api, region, { pageSize: size.comics }))
  };
  return { region, query, blank, sections };
};

export type AllData = ReturnType<typeof loadAll>;
