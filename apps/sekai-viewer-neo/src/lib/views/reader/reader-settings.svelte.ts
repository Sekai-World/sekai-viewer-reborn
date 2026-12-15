import { browser } from "$app/env";

// The reader's own setting: voice on or off. Kept on this device (localStorage `neo_reader`)
// so every chapter opens the way the visitor left the last one. The text size is a site
// setting (`prefs.storyFontSize`, Settings › Reading).

const STORAGE_KEY = "neo_reader";

type ReaderSettings = { voice: boolean };

const read = (): ReaderSettings => {
  const fallback: ReaderSettings = { voice: true };
  if (!browser) return fallback;
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "null");
    if (typeof raw !== "object" || raw === null) return fallback;
    const value = raw as Partial<ReaderSettings>;
    return {
      voice: typeof value.voice === "boolean" ? value.voice : fallback.voice
    };
  } catch {
    return fallback;
  }
};

class ReaderSettingsState {
  current = $state<ReaderSettings>({ voice: true });
  #loaded = false;

  /** Reads the saved settings once, in the browser (after hydration, so the server's match). */
  load(): void {
    if (this.#loaded || !browser) return;
    this.#loaded = true;
    this.current = read();
  }

  set<K extends keyof ReaderSettings>(key: K, value: ReaderSettings[K]): void {
    this.current[key] = value;
    if (!browser) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.current));
    } catch {
      // Storage full or blocked: the change lasts this visit.
    }
  }
}

export const readerSettings = new ReaderSettingsState();
