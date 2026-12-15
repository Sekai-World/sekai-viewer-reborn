import type { MasterApi, Region } from "@platform/sekai-domain";
import type { LibraryQuery } from "#lib/views/library/library-query.js";
import { optional } from "#lib/server/api.js";
import { fetchAllEvents, fetchEventPage, type EventRow } from "./events-list.js";
import { bannerEvents } from "./characters.js";
import {
  fetchAllSongs,
  fetchLibraryPage,
  fetchSongPage,
  songsSungBy,
  type SongRow
} from "./library.js";

/** Text folded for matching: width, case and spacing. */
export const foldText = (value: string): string =>
  value.normalize("NFKC").toLowerCase().replace(/\s+/g, "");

const matches = (name: string, q: string): boolean => !q || foldText(name).includes(foldText(q));

export type FindRelated = {
  readonly events: EventRow[];
  readonly songs: SongRow[];
};

/**
 * Events and songs that match the characters and text of a find query: events the characters
 * lead (on the banner), songs they sing. With text only, the API matches the names.
 */
export const findRelated = async (
  api: MasterApi,
  region: Region,
  characters: readonly number[],
  q: string
): Promise<FindRelated> => {
  if (characters.length === 0 && !q) return { events: [], songs: [] };
  const [events, songs] = await Promise.all([
    optional(async () => {
      if (characters.length === 0)
        return (await fetchEventPage(api, region, { name: q, pageSize: 100 })).items;
      const all = await fetchAllEvents(api, region);
      return characters
        .flatMap((id) => bannerEvents(all, id))
        .filter((event) => matches(event.name, q));
    }),
    optional(async () =>
      characters.length > 0
        ? songsSungBy(await fetchAllSongs(api, region), characters).filter((song) =>
            matches(song.title, q)
          )
        : (await fetchSongPage(api, region, { name: q, pageSize: 100 })).items
    )
  ]);
  return {
    events: [...new Map((events ?? []).map((event) => [event.id, event])).values()].sort(
      (a, b) => (b.startAt ?? 0) - (a.startAt ?? 0)
    ),
    songs: songs ?? []
  };
};

/** The find page: matching cards now, related events and songs streamed after. */
export const loadFind = async (api: MasterApi, region: Region, query: LibraryQuery) => {
  const blank = query.characters.length === 0 && !query.attr && !query.rarity && !query.q;
  if (blank) return { region, query, blank, cards: null, related: null };
  const cards = await fetchLibraryPage(api, region, { ...query, cat: "cards", page: 1 });
  return {
    region,
    query,
    blank,
    cards: cards.cat === "cards" ? cards : null,
    related: findRelated(api, region, query.characters, query.q)
  };
};

export type FindData = Awaited<ReturnType<typeof loadFind>>;
