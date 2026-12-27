import { findNavEntry, navEntries } from "#lib/nav.js";
import type { NeoText } from "#lib/i18n/runtime.js";
import { allTabs } from "#lib/views/library/library-tabs.js";
import { characterDestination, libraryDestination, pinKey, readPin } from "./pins.js";

export const areas = ["desktop", "mobile", "sidebar", "dock"] as const;
export type LayoutArea = (typeof areas)[number];
export type Layout = Readonly<Record<LayoutArea, readonly string[]>>;
export const presets = ["default", "new", "explore", "daily", "collect", "data"] as const;
export type LayoutPreset = (typeof presets)[number];

type Option = { readonly id: string; readonly labelKey: string };
export type NavItem = Option & {
  readonly href: string;
  readonly shortcut?: string;
  readonly label?: string;
};

const home = [
  { id: "oshi", labelKey: "now.oshi.title" },
  { id: "event", labelKey: "layer.event" },
  { id: "cards", labelKey: "now.discover.recentCards" },
  { id: "songs", labelKey: "now.discover.recentSongs" },
  { id: "guide", labelKey: "now.discover.guide" },
  { id: "schedule", labelKey: "now.timeline.title" },
  { id: "running", labelKey: "now.same.title" },
  { id: "favorites", labelKey: "now.favoriteSongs.title" },
  { id: "upcoming", labelKey: "now.upcoming.title" },
  { id: "lastSeen", labelKey: "now.lastSeen.title" },
  { id: "news", labelKey: "now.news.title" },
  { id: "versions", labelKey: "now.versions.title" }
] as const;
const onPhone = (id: string) => id !== "schedule" && id !== "lastSeen";
const mobileHome = home.filter(({ id }) => onPhone(id));

// Store only registered IDs. Links keep following the current server and spoiler setting.
const primary = navEntries.map((entry, index) => ({ ...entry, shortcut: String(index + 1) }));
const destinations: readonly NavItem[] = [
  ...primary,
  { id: "oshi", labelKey: "me.oshi.title", href: "/characters?oshi=1" },
  ...allTabs
    .filter(({ tab }) => tab !== "all")
    .map(({ tab, labelKey }) => ({
      id: tab,
      labelKey,
      href: `/library?cat=${tab}`
    })),
  ...["favorites", "owned", "wishlist", "clears", "compare", "history"].map((tab) => ({
    id: tab,
    labelKey: `me.tab.${tab}`,
    href: `/me?tab=${tab}`
  }))
];
const byId = new Map(destinations.map((item) => [item.id, item]));
export function destination(id: string): NavItem | undefined {
  const fixed = byId.get(id);
  if (fixed) return fixed;
  const pin = readPin(id);
  if (!pin) return;
  if (pin.tab === undefined) return pin;
  const labelKey = byId.get(pin.tab)?.labelKey ?? "nav.library";
  return { id, href: pin.href, labelKey, label: pin.label };
}

export function navLabel(item: NavItem, text: NeoText, compact = false): string {
  if (item.label) return item.label;
  if (compact && item.id.startsWith("character:"))
    return text.t(`character.short.${item.id.slice("character:".length)}`);
  if (compact && item.id === "oshi") return text.t("characters.oshi.short");
  return text.t(item.labelKey);
}

export function matchingPin(ids: readonly string[], target: string): string | undefined {
  const key = pinKey(target);
  return ids.find((id) => pinKey(id) === key);
}

export const namedPin = (target: string, label: string): string =>
  target.startsWith("find:") ? `${pinKey(target)}#${label.trim()}` : target;

export const optionsFor = (area: LayoutArea): readonly Option[] =>
  area === "desktop" ? home : area === "mobile" ? mobileHome : destinations;

const main = primary.map(({ id }) => id);
const homePresets: Record<LayoutPreset, readonly (typeof home)[number]["id"][]> = {
  default: home.map(({ id }) => id),
  new: ["guide", "oshi", "cards", "songs", "event", "news"],
  explore: ["oshi", "songs", "cards", "event", "running", "lastSeen", "upcoming"],
  daily: ["event", "schedule", "running", "upcoming", "oshi", "favorites", "news"],
  collect: ["oshi", "cards", "running", "upcoming", "event"],
  data: ["versions", "news", "cards", "songs", "upcoming", "schedule", "event"]
};
const navPresets: Record<LayoutPreset, Pick<Layout, "sidebar" | "dock">> = {
  default: { sidebar: main, dock: main },
  new: {
    sidebar: ["now", "characters", "songs", "cards", "library", "me"],
    dock: ["now", "characters", "songs", "library"]
  },
  explore: {
    sidebar: ["now", "library", "comics", "songs", "characters", "history", "me"],
    dock: ["now", "characters", "comics", "songs"]
  },
  daily: {
    sidebar: ["now", "events", "gacha", "songs", "clears", "library", "me"],
    dock: ["now", "events", "songs", "clears"]
  },
  collect: {
    sidebar: [
      "now",
      "oshi",
      "cards",
      "characters",
      "owned",
      "wishlist",
      "compare",
      "library",
      "me"
    ],
    dock: ["now", "cards", "oshi", "owned"]
  },
  data: {
    sidebar: ["library", "cards", "songs", "events", "gacha", "news", "now"],
    dock: ["library", "cards", "songs", "news"]
  }
};

export const presetItems = (area: LayoutArea, preset: LayoutPreset): readonly string[] => {
  if (area === "desktop") return homePresets[preset];
  if (area === "mobile") return homePresets[preset].filter(onPhone);
  return navPresets[preset][area];
};

export const defaultLayout: Layout = {
  desktop: presetItems("desktop", "default"),
  mobile: presetItems("mobile", "default"),
  ...navPresets.default
};

const missing = (ids: readonly string[]) => primary.filter(({ id }) => !ids.includes(id));
export const validItems = (area: LayoutArea, ids: readonly string[]): boolean => {
  if (
    !ids.length ||
    ids.length > optionsFor(area).length ||
    !ids.every((id) => typeof id === "string")
  )
    return false;
  if (new Set(ids.map(pinKey)).size !== ids.length) return false;
  if (area === "desktop" || area === "mobile") {
    return ids.every((id) => optionsFor(area).some((item) => item.id === id));
  }
  if (!ids.every((id) => destination(id))) return false;
  if (area === "sidebar") return ids.length <= 10 && ids.includes("library");
  return ids.length >= 2 && ids.length <= (missing(ids).length ? 4 : 5);
};

export const navigation = (ids: readonly string[], pathname: string, params: URLSearchParams) => {
  const parent = findNavEntry(pathname)?.id;
  const entries = ids.flatMap((id) => destination(id) ?? []);
  const target =
    parent === "characters"
      ? characterDestination(params)
      : parent === "library" && ids.some((id) => id.startsWith("find:"))
        ? libraryDestination(params)
        : null;
  const tab = parent === "library" ? params.get("cat") : parent === "me" ? params.get("tab") : null;
  const category = entries.find((item) => item.id === tab && item.href.startsWith(`${pathname}?`));
  const active = (target ? matchingPin(ids, target) : undefined) ?? category?.id ?? parent;
  return { entries, more: missing(ids), active };
};

export const LAYOUT_STORAGE_KEY = "neo_layout_v1";

/** Restore each area independently so one obsolete shortcut cannot lose the other layouts. */
export const parseLayout = (raw: string | null): Layout => {
  if (!raw) return defaultLayout;
  try {
    const stored: unknown = JSON.parse(raw);
    if (!stored || typeof stored !== "object") return defaultLayout;
    const layout = { ...defaultLayout };
    for (const area of areas) {
      const saved = (stored as Record<string, unknown>)[area];
      if (!Array.isArray(saved)) continue;
      // Older Home layouts offered both sections. Keep the first slot and all other ordering.
      let items = saved;
      if ((area === "desktop" || area === "mobile") && saved.includes("spotlight")) {
        const merged = saved.map((id) => (id === "spotlight" ? "oshi" : id));
        const first = merged.indexOf("oshi");
        items = merged.filter((id, i) => id !== "oshi" || i === first);
      }
      if (validItems(area, items)) layout[area] = items;
    }
    return layout;
  } catch {
    return defaultLayout;
  }
};
