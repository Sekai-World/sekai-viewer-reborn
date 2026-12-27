import { onMount } from "svelte";
import { MediaQuery } from "svelte/reactivity";
import { writeStorage } from "#lib/prefs/prefs.js";
import type { LibraryCategory } from "./library-query.js";

type Category = LibraryCategory | "materials" | "fixtures" | "frames";
export type LibraryView = "grid" | "list" | "table";

// Banner lists already show the image and the details together on narrow screens.
const viewsFor = (category: Category, wide: boolean): readonly LibraryView[] => {
  switch (category) {
    case "events":
    case "gacha":
    case "live":
      return wide ? ["list", "table"] : ["list"];
    case "cards":
    case "songs":
    case "honors":
    case "materials":
      return wide ? ["grid", "table"] : ["grid", "list"];
    default:
      return ["grid", "list"];
  }
};

/** Local presentation only: changing views must not change the query or reset MoreList. */
export class LibraryViewMode {
  #category: () => Category;
  #desktop = new MediaQuery("min-width: 64rem", false);
  mounted = $state(false);
  wide = $derived(this.mounted && this.#desktop.current);
  options = $derived.by(() => viewsFor(this.#category(), this.wide));
  #key = $derived.by(() => `neo_library_${this.#category()}_view${this.wide ? "" : "_mobile"}`);
  current = $derived.by((): LibraryView => {
    const fallback = this.options.includes("table") ? "table" : this.options[0];
    if (!this.mounted || this.options.length === 1) return fallback;
    try {
      const saved = localStorage.getItem(this.#key);
      return this.options.find((view) => view === saved) ?? fallback;
    } catch {
      return fallback;
    }
  });

  constructor(category: () => Category) {
    this.#category = category;
    onMount(() => {
      this.mounted = true;
    });
  }

  choose = (view: LibraryView): void => {
    this.current = view;
    writeStorage(this.#key, view);
  };
}
