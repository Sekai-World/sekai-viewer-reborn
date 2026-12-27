import { extraCategories, extraCategoryInfo } from "../extra/extra-query.js";
import type { Tab } from "./library-memory.js";

/** One order and set of labels for the desktop sidebar and phone tab strip. */
export const libraryGroups: readonly {
  readonly labelKey: string | null;
  readonly items: readonly { readonly tab: Tab; readonly labelKey: string }[];
}[] = [
  { labelKey: null, items: [{ tab: "all", labelKey: "library.cat.all" }] },
  {
    labelKey: "library.group.content",
    items: [
      { tab: "cards", labelKey: "library.cat.cards" },
      { tab: "songs", labelKey: "library.cat.songs" },
      { tab: "events", labelKey: "library.cat.events" },
      { tab: "gacha", labelKey: "library.cat.gacha" },
      { tab: "live", labelKey: "library.cat.live" }
    ]
  },
  {
    labelKey: "library.group.collection",
    items: [
      { tab: "costumes", labelKey: "library.cat.costumes" },
      { tab: "honors", labelKey: "library.cat.honors" },
      { tab: "stamps", labelKey: "library.cat.stamps" },
      { tab: "comics", labelKey: "library.cat.comics" }
    ]
  },
  ...(["mysekai", "game"] as const).map((group) => ({
    labelKey: `library.group.${group}`,
    items: extraCategories
      .filter((cat) => extraCategoryInfo[cat].group === group)
      .map((cat) => ({ tab: cat, labelKey: extraCategoryInfo[cat].labelKey }))
  }))
];

export const allTabs = libraryGroups.flatMap((group) => group.items);
