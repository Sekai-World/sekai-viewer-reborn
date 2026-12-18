import { CARD_PAGE_SIZE } from "#lib/card-paging.js";
import {
  musicTagByUnit,
  num,
  obj,
  str,
  time,
  toCard,
  toMusic,
  type ComicSummary,
  type CostumeSummary,
  type HonorSummary,
  type MasterApi,
  type MusicDifficultyName,
  type Region,
  type StampSummary,
  type UnitCode
} from "@platform/sekai-domain";
import type { LibraryQuery } from "#lib/views/library/library-query.js";
import { listSpoiler } from "../api.js";
import { applySearch } from "#lib/views/library/search-apply.js";
import { toCardListItem, type CardListItem } from "./cards.js";
import { fetchComicPage, fetchCostumePage, fetchHonorPage, fetchStampPage } from "./collections.js";
import {
  fetchAllPages,
  fetchEventPage,
  toEventRow,
  toListPage,
  type EventRow,
  type ListPage
} from "./events-list.js";
import { fetchSearch, searchKindPage, textOnlySearch, type SearchKind } from "./search.js";

export type { ListPage } from "./events-list.js";

/** A song as lists show it. */
export type SongRow = {
  readonly id: number;
  readonly title: string;
  readonly assetBundleName: string | null;
  readonly unit: UnitCode | null;
  readonly composer: string | null;
  readonly publishedAt: number | null;
  readonly masterLevel: number | null;
  readonly appendLevel: number | null;
  /** Every difficulty's level, in game order. */
  readonly levels: readonly { readonly difficulty: MusicDifficultyName; readonly level: number }[];
  /** Characters who sing any of the song's versions. */
  readonly vocalCharacterIds: number[];
  readonly availableRegions: readonly string[] | null;
};

export const toSongRow = (value: unknown): SongRow | null => {
  const music = toMusic(value);
  if (music === null) return null;
  const raw = obj(value);
  const level = (name: string): number | null =>
    music.difficulties.find((difficulty) => difficulty.difficulty === name)?.level ?? null;
  return {
    id: music.id,
    title: music.title,
    assetBundleName: music.assetBundleName,
    unit: music.unit,
    composer: music.composer,
    publishedAt: music.publishedAt,
    masterLevel: level("master"),
    appendLevel: level("append"),
    levels: music.difficulties.map(({ difficulty, level }) => ({ difficulty, level })),
    vocalCharacterIds: [
      ...new Set(
        (Array.isArray(raw?.vocalCharacterIds) ? raw.vocalCharacterIds : [])
          .map(num)
          .filter((id): id is number => id !== null)
      )
    ],
    availableRegions: music.availableRegions
  };
};

export type GachaRow = {
  readonly id: number;
  readonly name: string;
  /** `ceil` (with a pity exchange), `normal`, `gift`, `beginner`. */
  readonly gachaType: string | null;
  readonly assetBundleName: string | null;
  readonly startAt: number | null;
  readonly endAt: number | null;
};

export const toGachaRow = (value: unknown): GachaRow | null => {
  const raw = obj(value);
  const id = num(raw?.id);
  if (!raw || id === null) return null;
  return {
    id,
    name: str(raw.name) ?? "",
    gachaType: str(raw.gachaType),
    assetBundleName: str(raw.assetbundleName),
    startAt: time(raw.startAt),
    endAt: time(raw.endAt)
  };
};

export type LiveRow = {
  readonly id: number;
  readonly name: string;
  readonly virtualLiveType: string | null;
  readonly assetBundleName: string | null;
  readonly startAt: number | null;
  readonly endAt: number | null;
};

export const toLiveRow = (value: unknown): LiveRow | null => {
  const raw = obj(value);
  const id = num(raw?.id);
  if (!raw || id === null) return null;
  return {
    id,
    name: str(raw.name) ?? "",
    virtualLiveType: str(raw.virtualLiveType),
    assetBundleName: str(raw.assetbundleName),
    startAt: time(raw.startAt),
    endAt: time(raw.endAt)
  };
};

export type SongQuery = {
  readonly page?: number;
  readonly pageSize?: number;
  readonly name?: string;
  readonly unit?: UnitCode | null;
  /** Songs of any of these units (`unit` wins when set). */
  readonly units?: readonly UnitCode[];
  readonly sortBy?: string;
  readonly sortOrder?: "asc" | "desc";
};

export const fetchSongPage = async (
  api: MasterApi,
  region: Region,
  query: SongQuery = {}
): Promise<ListPage<SongRow>> =>
  toListPage(
    await api.get(`musics/${region}/list`, {
      page: query.page ?? 1,
      page_size: query.pageSize ?? 50,
      name: query.name || undefined,
      tag: query.unit
        ? musicTagByUnit[query.unit]
        : query.units?.map((unit) => musicTagByUnit[unit]).join(",") || undefined,
      spoiler: listSpoiler(),
      sort_by: query.sortBy ?? "publishedAt",
      sort_order: query.sortOrder ?? "desc"
    }),
    toSongRow
  );

/** All of a region's songs, newest first. */
export const fetchAllSongs = (api: MasterApi, region: Region): Promise<SongRow[]> =>
  fetchAllPages((page) => fetchSongPage(api, region, { page, pageSize: 100 }));

/** Songs any of `characters` sings, newest first. */
export const songsSungBy = (songs: readonly SongRow[], characters: readonly number[]): SongRow[] =>
  songs.filter((song) => characters.some((id) => song.vocalCharacterIds.includes(id)));

export type LibraryPage =
  | (ListPage<CardListItem> & { readonly cat: "cards" })
  | (ListPage<SongRow> & { readonly cat: "songs" })
  | (ListPage<EventRow> & { readonly cat: "events" })
  | (ListPage<GachaRow> & { readonly cat: "gacha" })
  | (ListPage<LiveRow> & { readonly cat: "live" })
  | (ListPage<CostumeSummary> & { readonly cat: "costumes" })
  | (ListPage<HonorSummary> & { readonly cat: "honors" })
  | (ListPage<StampSummary> & { readonly cat: "stamps" })
  | (ListPage<ComicSummary> & { readonly cat: "comics" });

/** Rows per page, like the card lists (`CARD_PAGE_SIZE`). */
export const LIBRARY_PAGE_SIZE = 20;

/** A card of a list or search answer, as the Library lists it. */
export const toCardRow = (value: unknown): CardListItem | null => {
  const card = toCard(value);
  return card && toCardListItem(card);
};

/** A tab's page through the cross-language search (`search.ts`). */
const fetchSearchedPage = async (
  api: MasterApi,
  region: Region,
  q: string,
  page: number,
  kind: SearchKind
): Promise<LibraryPage> => {
  const body = await fetchSearch(api, region, {
    q,
    type: kind,
    page,
    pageSize: kind === "cards" ? CARD_PAGE_SIZE : LIBRARY_PAGE_SIZE,
    spoiler: listSpoiler()
  });
  switch (kind) {
    case "musics":
      return { cat: "songs", ...searchKindPage(body, kind, toSongRow) };
    case "cards":
      return { cat: "cards", ...searchKindPage(body, kind, toCardRow) };
    case "events":
      return { cat: "events", ...searchKindPage(body, kind, toEventRow) };
  }
};

/** One page of a library category, with the search text's terms applied (`search-apply.ts`). */
export const fetchLibraryPage = async (
  api: MasterApi,
  region: Region,
  asked: LibraryQuery
): Promise<LibraryPage> => {
  const query = applySearch(asked).query;
  const searchKind = textOnlySearch(query);
  if (searchKind) return fetchSearchedPage(api, region, query.q, query.page, searchKind);
  const page = query.page;
  const pageSize = LIBRARY_PAGE_SIZE;
  const sortBy = query.sort?.key;
  const sortOrder = query.sort?.order;
  switch (query.cat) {
    case "cards":
      // Asked of the API directly: the card helper sorts by release or ID only.
      return {
        cat: "cards",
        ...toListPage(
          await api.get(`cards/${region}/list`, {
            page,
            page_size: CARD_PAGE_SIZE,
            character: query.characters.join(",") || undefined,
            attr: query.attr ?? undefined,
            rarity: query.rarity ?? undefined,
            unit: query.unit ?? undefined,
            name: query.q || undefined,
            spoiler: listSpoiler(),
            sort_by: sortBy ?? "releaseAt",
            sort_order: sortOrder ?? "desc"
          }),
          toCardRow
        )
      };
    case "songs":
      return {
        cat: "songs",
        ...(await fetchSongPage(api, region, {
          page,
          pageSize,
          name: query.q,
          unit: query.unit as UnitCode | null,
          sortBy,
          sortOrder
        }))
      };
    case "events":
      return {
        cat: "events",
        ...(await fetchEventPage(api, region, {
          page,
          pageSize,
          name: query.q,
          unit: query.unit ? [query.unit] : undefined,
          eventType: query.type ? [query.type] : undefined,
          attr: query.attr ?? undefined,
          sortBy: sortBy as "startAt" | undefined,
          sortOrder
        }))
      };
    case "gacha":
      return {
        cat: "gacha",
        ...toListPage(
          await api.get(`gachas/${region}/list`, {
            page,
            page_size: pageSize,
            ongoing: query.ongoing || undefined,
            sort_by: sortBy ?? "startAt",
            sort_order: sortOrder ?? "desc"
          }),
          toGachaRow
        )
      };
    case "live":
      return {
        cat: "live",
        ...toListPage(
          await api.get(`virtualLives/${region}/list`, {
            page,
            page_size: pageSize,
            name: query.q || undefined,
            virtual_live_type: query.type ?? undefined,
            sort_by: sortBy ?? "startAt",
            sort_order: sortOrder ?? "desc"
          }),
          toLiveRow
        )
      };
    case "costumes":
      return {
        cat: "costumes",
        ...(await fetchCostumePage(api, region, {
          page,
          pageSize,
          character: query.characters[0] ?? null,
          name: query.q,
          sortBy,
          sortOrder
        }))
      };
    case "honors":
      return {
        cat: "honors",
        ...(await fetchHonorPage(api, region, { page, pageSize, sortOrder }))
      };
    case "stamps":
      return {
        cat: "stamps",
        ...(await fetchStampPage(api, region, {
          page,
          pageSize,
          character: query.characters[0] ?? null,
          name: query.q,
          sortOrder
        }))
      };
    case "comics":
      return { cat: "comics", ...(await fetchComicPage(api, region, { page, pageSize })) };
  }
};
