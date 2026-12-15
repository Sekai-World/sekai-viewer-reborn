import { browser } from "$app/env";
import { untrack } from "svelte";
import {
  emptyLocalData,
  localDataKeys,
  mergeBackup,
  parseStored,
  pushViewed,
  toggle,
  toggleCompare,
  type LocalData,
  type Viewed
} from "./local-data.js";

const storageKey = (key: keyof LocalData): string => `neo_local_${key}`;

/**
 * The visitor's local data, reactive and saved to localStorage on every change. Empty on the
 * server and until `load()` runs in the browser.
 */
class LocalStore {
  data: LocalData = $state(emptyLocalData());
  loaded = $state(false);

  load(): void {
    if (!browser || this.loaded) return;
    const next = emptyLocalData();
    for (const key of localDataKeys) {
      try {
        const raw = localStorage.getItem(storageKey(key));
        if (raw !== null)
          (next as Record<string, unknown>)[key] = parseStored(key, JSON.parse(raw));
      } catch {
        // A malformed or unreadable value keeps its default.
      }
    }
    this.data = next;
    this.loaded = true;
    window.addEventListener("storage", (event) => {
      const key = localDataKeys.find((name) => storageKey(name) === event.key);
      if (!key) return;
      try {
        this.set(key, parseStored(key, event.newValue ? JSON.parse(event.newValue) : null), false);
      } catch {
        // Ignore a value another tab wrote badly.
      }
    });
  }

  set<K extends keyof LocalData>(key: K, value: LocalData[K], persist = true): void {
    this.data[key] = value;
    if (!persist || !browser) return;
    try {
      localStorage.setItem(storageKey(key), JSON.stringify(value));
    } catch {
      // Storage full or blocked: the change lasts this visit.
    }
  }

  isOshi = (id: number): boolean => this.data.oshi.includes(id);
  toggleOshi = (id: number): void => this.set("oshi", toggle(this.data.oshi, id));

  isOwned = (id: number): boolean => this.data.owned.includes(id);
  toggleOwned = (id: number): void => {
    this.set("owned", toggle(this.data.owned, id));
    if (this.data.ownedAddedAt[id]) {
      const rest = { ...this.data.ownedAddedAt };
      delete rest[id];
      this.set("ownedAddedAt", rest);
    }
  };
  /** Adds cards to owned; returns how many were new. */
  addOwned = (ids: readonly number[], now = Date.now()): number => {
    const fresh = ids.filter((id) => !this.data.owned.includes(id));
    if (fresh.length === 0) return 0;
    this.set("owned", [...this.data.owned, ...fresh]);
    this.set("ownedAddedAt", {
      ...this.data.ownedAddedAt,
      ...Object.fromEntries(fresh.map((id) => [id, now]))
    });
    return fresh.length;
  };

  isFavoriteCard = (id: number): boolean => this.data.favoriteCards.includes(id);
  toggleFavoriteCard = (id: number): void =>
    this.set("favoriteCards", toggle(this.data.favoriteCards, id));
  isFavoriteSong = (id: number): boolean => this.data.favoriteSongs.includes(id);
  toggleFavoriteSong = (id: number): void =>
    this.set("favoriteSongs", toggle(this.data.favoriteSongs, id));
  isFavoriteStory = (key: string): boolean => this.data.favoriteStories.includes(key);
  toggleFavoriteStory = (key: string): void =>
    this.set("favoriteStories", toggle(this.data.favoriteStories, key));

  inCompare = (id: number): boolean => this.data.compare.includes(id);
  toggleCompare = (id: number): void => this.set("compare", toggleCompare(this.data.compare, id));
  clearCompare = (): void => this.set("compare", []);

  /** How much is kept here, as settings › Local data shows it. */
  counts = $derived({
    oshi: this.data.oshi.length,
    favorites:
      this.data.favoriteCards.length +
      this.data.favoriteSongs.length +
      this.data.favoriteStories.length,
    owned: this.data.owned.length,
    read: Object.values(this.data.reading).filter((entry) => entry.read).length
  });

  /** Records a view; safe to call from an effect (it does not track what it reads). */
  viewed = (item: Omit<Viewed, "at">): void =>
    untrack(() => this.set("viewed", pushViewed(this.data.viewed, { ...item, at: Date.now() })));

  merge = (backup: unknown): void => {
    const merged = mergeBackup(this.data, backup);
    for (const key of localDataKeys) this.set(key, merged[key]);
  };

  /** Deletes everything kept here except the settings. */
  clear = (): void => {
    const empty = emptyLocalData();
    for (const key of localDataKeys) this.set(key, empty[key]);
  };
}

export const local = new LocalStore();
