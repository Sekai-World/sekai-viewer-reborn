import { local } from "#lib/local/local-store.svelte.js";
import { useCardIndex } from "../me/me-api.svelte.js";
import {
  latestOshiCards,
  oshiHighlights,
  releasedOshiCards,
  type OshiHomeData,
  type Pickup
} from "./oshi-home.js";
import { oshiProgress } from "./oshi-progress.js";

export type { OshiHomeData } from "./oshi-home.js";

export function useOshiHome(data: () => OshiHomeData, eventLive: () => boolean) {
  const ids = $derived(
    local.loaded ? local.data.oshi.filter((id, i, all) => all.indexOf(id) === i) : []
  );
  // A new selection starts at All; browsing a character never changes the saved list.
  let focus = $derived<number | null>(ids.length === 1 ? (ids[0] ?? null) : null);
  const selected = $derived(focus === null ? ids : [focus]);
  const region = $derived(ids.length ? data().region : null);
  const index = useCardIndex(() => region);
  const released = $derived(releasedOshiCards(index.cards ?? [], selected, data().now));
  const cards = $derived(latestOshiCards(released, focus === null));
  const progress = $derived.by(() => {
    if (!index.cards) return [];
    const { owned } = local.account(data().region).data;
    return selected.map((id) => ({
      id,
      stats: oshiProgress(released, id, owned, local.data.reading, data().now)
    }));
  });

  // A single public request, independent of which characters the visitor follows or focuses.
  const pickupRegion = $derived(region && data().currentGachas.length ? region : null);
  let pickups = $state.raw<readonly Pickup[]>([]);
  $effect(() => {
    const server = pickupRegion;
    pickups = [];
    if (!server) return;
    const controller = new AbortController();
    fetch(`/api/now/${server}/pickups`, { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) return;
        const rows: unknown = await response.json();
        if (!controller.signal.aborted && Array.isArray(rows)) {
          pickups = rows.filter(
            (row): row is Pickup => Number.isSafeInteger(row?.id) && Array.isArray(row.cardIds)
          );
        }
      })
      .catch(() => {
        /* Optional: keep the other highlights when pickups are unavailable. */
      });
    return () => controller.abort();
  });
  const activity = $derived(oshiHighlights(data(), selected, released, pickups, eventLive()));
  return {
    get ids() {
      return ids;
    },
    get focus() {
      return focus;
    },
    select(id: number | null) {
      if (ids.length > 1 && (id === null || ids.includes(id))) focus = id;
    },
    get cards() {
      return cards;
    },
    get progress() {
      return progress;
    },
    get activity() {
      return activity;
    },
    get loading() {
      return region !== null && index.cards === null && !index.failed;
    },
    get failed() {
      return region !== null && index.failed;
    },
    get birthday() {
      return data().birthdays.find((item) => item.characterId === focus) ?? null;
    },
    get isBonus() {
      return focus !== null && eventLive() && data().bonus.characters.includes(focus);
    }
  };
}
