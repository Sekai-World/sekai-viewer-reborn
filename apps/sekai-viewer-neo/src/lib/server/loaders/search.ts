// The master API's cross-language search (`search/{region}`): song, card and event names match
// in every region's language, and the region's own items come back newest first, in the shape
// of their lists. All asks it for plain text, and a Songs, Cards or Events tab whose only
// condition is text pages through it, so an English title finds the song on any server.
import { obj, type Json, type MasterApi, type Region } from "@platform/sekai-domain";
import { sortOptions, type LibraryQuery } from "#lib/views/library/library-query.js";
import { toListPage, type ListPage } from "./events-list.js";

export type SearchKind = "musics" | "cards" | "events";

export type SearchRequest = {
  readonly q: string;
  /** One kind, or all three. */
  readonly type?: SearchKind;
  readonly page?: number;
  /** Items of each kind. */
  readonly pageSize: number;
  readonly spoiler?: true;
};

export const fetchSearch = (
  api: MasterApi,
  region: Region,
  request: SearchRequest
): Promise<Json> =>
  api.get(`search/${region}`, {
    q: request.q,
    type: request.type,
    page: request.page ?? 1,
    page_size: request.pageSize,
    spoiler: request.spoiler
  });

/** One kind's page of a search answer; empty when the answer lacks it. */
export const searchKindPage = <T>(
  body: Json,
  kind: SearchKind,
  read: (value: unknown) => T | null
): ListPage<T> => toListPage(obj(body[kind]) ?? {}, read);

const searchKinds: Partial<Record<LibraryQuery["cat"], SearchKind>> = {
  songs: "musics",
  cards: "cards",
  events: "events"
};

/**
 * The search kind a tab pages through: its text is its only condition (search terms already
 * applied, `search-apply.ts`) and it keeps the default order, newest first, which is the
 * search's own. Any other condition or sort asks the tab's list, which matches names in the
 * region's own language.
 */
export const textOnlySearch = (query: LibraryQuery): SearchKind | null => {
  const kind = searchKinds[query.cat];
  const defaultSort = sortOptions[query.cat][0];
  const defaultOrder =
    query.sort === null ||
    (query.sort.key === defaultSort?.key && query.sort.order === defaultSort.order);
  return kind &&
    query.q !== "" &&
    defaultOrder &&
    query.characters.length === 0 &&
    query.unit === null &&
    query.attr === null &&
    query.rarity === null &&
    query.type === null &&
    !query.ongoing
    ? kind
    : null;
};
