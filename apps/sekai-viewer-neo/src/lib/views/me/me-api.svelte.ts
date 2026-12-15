import type { CompareCard, SongTitle } from "#lib/server/loaders/me.js";
import { cardsById, type MeCard } from "./me-data.js";

// The browser side of /api/me/*: the visitor's data is local, so Me asks for what it shows.

const getJson = async <T>(url: string): Promise<T> => {
  const response = await fetch(url, { headers: { accept: "application/json" } });
  if (!response.ok) throw new Error(`${response.status}`);
  return (await response.json()) as T;
};

const cardIndexes: Record<string, Promise<MeCard[]> | undefined> = {};

/** Every card of a region, fetched once per visit (and cached by the browser). */
export const loadCardIndex = (region: string): Promise<MeCard[]> => {
  let index = cardIndexes[region];
  if (!index) {
    index = getJson<MeCard[]>(`/api/me/${region}/cards`);
    index.catch(() => {
      cardIndexes[region] = undefined;
    });
    cardIndexes[region] = index;
  }
  return index;
};

export const loadCompare = (region: string, ids: readonly number[]): Promise<CompareCard[]> =>
  ids.length === 0
    ? Promise.resolve([])
    : getJson<CompareCard[]>(`/api/me/${region}/compare?ids=${ids.join(",")}`);

export const loadSongTitles = (region: string, ids: readonly number[]): Promise<SongTitle[]> =>
  ids.length === 0
    ? Promise.resolve([])
    : getJson<SongTitle[]>(
        `/api/me/${region}/songs?ids=${[...ids].sort((a, b) => a - b).join(",")}`
      );

/**
 * A region's cards as reactive state: `cards` is null while they load, `failed` when they could
 * not be. Call in a component (it uses an effect); `region` is read reactively, and null loads
 * nothing (yet).
 */
export const useCardIndex = (region: () => string | null) => {
  let cards = $state<MeCard[] | null>(null);
  let failed = $state(false);
  const byId = $derived(cardsById(cards ?? []));
  $effect(() => {
    const current = region();
    if (current === null) return;
    let live = true;
    failed = false;
    loadCardIndex(current).then(
      (loaded) => {
        if (live) cards = loaded;
      },
      () => {
        if (live) failed = true;
      }
    );
    return () => {
      live = false;
    };
  });
  return {
    get cards() {
      return cards;
    },
    get failed() {
      return failed;
    },
    get byId() {
      return byId;
    }
  };
};
