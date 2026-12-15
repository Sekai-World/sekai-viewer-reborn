// The library's categories, sorts and filters, and how they live in the URL
// (`/library?cat=cards&sort=releaseAt&order=desc&rarity=rarity_4…`). The find and character
// pages describe their card lists with the same query.
import { cardAttributes, cardRarities, isCharacterId, isUnitCode } from "@platform/sekai-domain";

export const libraryCategories = [
  "cards",
  "songs",
  "events",
  "gacha",
  "live",
  "costumes",
  "honors",
  "stamps",
  "comics"
] as const;
export type LibraryCategory = (typeof libraryCategories)[number];

export const isLibraryCategory = (value: unknown): value is LibraryCategory =>
  typeof value === "string" && (libraryCategories as readonly string[]).includes(value);

/** Categories shown as image grids; the rest are lists (tables on desktops). */
export const gridCategories: ReadonlySet<LibraryCategory> = new Set([
  "costumes",
  "stamps",
  "comics"
]);

export type SortOrder = "asc" | "desc";
export type SortOption = {
  /** The master API's `sort_by`. */
  readonly key: string;
  readonly order: SortOrder;
  readonly labelKey: string;
};

const newest = (key: string): SortOption => ({
  key,
  order: "desc",
  labelKey: "library.sort.newest"
});
const oldest = (key: string): SortOption => ({
  key,
  order: "asc",
  labelKey: "library.sort.oldest"
});
const byName = (key: string): SortOption => ({ key, order: "asc", labelKey: "library.sort.name" });

/** Each category's sorts; the first is the default. Only what the master API can sort by. */
export const sortOptions: Readonly<Record<LibraryCategory, readonly SortOption[]>> = {
  cards: [newest("releaseAt"), oldest("releaseAt"), byName("prefix")],
  songs: [newest("publishedAt"), oldest("publishedAt"), byName("pronunciation")],
  events: [newest("startAt"), oldest("startAt")],
  gacha: [newest("startAt"), oldest("startAt")],
  live: [newest("startAt"), oldest("startAt"), byName("name")],
  costumes: [newest("publishedAt"), oldest("publishedAt"), byName("name")],
  honors: [],
  stamps: [newest("id"), oldest("id")],
  comics: []
};

export const eventTypes = ["marathon", "cheerful_carnival", "world_bloom"] as const;
export const liveTypes = [
  "normal",
  "cheerful_carnival",
  "solo_virtual_live",
  "streaming",
  "virtual_message",
  "beginner"
] as const;

/** The filters each category offers. */
export const categoryFilters: Readonly<
  Record<
    LibraryCategory,
    readonly ("character" | "attr" | "rarity" | "unit" | "type" | "ongoing")[]
  >
> = {
  cards: ["character", "rarity", "attr", "unit"],
  songs: ["unit"],
  events: ["type", "unit"],
  gacha: ["ongoing"],
  live: ["type"],
  costumes: ["character"],
  honors: [],
  stamps: ["character"],
  comics: []
};

export type LibraryQuery = {
  readonly cat: LibraryCategory;
  readonly sort: SortOption | null;
  readonly page: number;
  readonly characters: readonly number[];
  readonly attr: string | null;
  readonly rarity: string | null;
  readonly unit: string | null;
  readonly type: string | null;
  readonly ongoing: boolean;
  readonly q: string;
};

/** Character IDs from a `c=17,20` parameter, valid and without repeats. */
export const parseCharacters = (value: string | null): number[] => [
  ...new Set((value ?? "").split(",").map(Number).filter(isCharacterId))
];

const oneOf = <T extends string>(values: readonly T[], value: string | null): T | null =>
  value !== null && (values as readonly string[]).includes(value) ? (value as T) : null;

/** The query a URL describes; anything unknown falls back to the default. */
export const parseLibraryQuery = (
  params: URLSearchParams,
  fallback: LibraryCategory = "cards"
): LibraryQuery => {
  const cat = isLibraryCategory(params.get("cat"))
    ? (params.get("cat") as LibraryCategory)
    : fallback;
  const filters = categoryFilters[cat];
  const options = sortOptions[cat];
  const sort =
    options.find(
      (option) => option.key === params.get("sort") && option.order === params.get("order")
    ) ??
    options.find((option) => option.key === params.get("sort")) ??
    options[0] ??
    null;
  const unit = params.get("unit");
  const types: readonly string[] = cat === "events" ? eventTypes : cat === "live" ? liveTypes : [];
  const page = Number(params.get("page"));
  return {
    cat,
    sort,
    page: Number.isSafeInteger(page) && page > 0 ? page : 1,
    characters: filters.includes("character") ? parseCharacters(params.get("c")) : [],
    attr: filters.includes("attr") ? oneOf(cardAttributes, params.get("attr")) : null,
    rarity: filters.includes("rarity") ? oneOf(cardRarities, params.get("rarity")) : null,
    unit: filters.includes("unit") && isUnitCode(unit) ? unit : null,
    type: filters.includes("type") ? oneOf(types, params.get("type")) : null,
    ongoing: filters.includes("ongoing") && params.get("ongoing") === "1",
    q:
      cat === "cards" || cat === "songs" || cat === "events" || cat === "live"
        ? (params.get("q") ?? "").trim().slice(0, 100)
        : ""
  };
};

/** The URL parameters of a query, defaults left out. */
export const libraryParams = (query: LibraryQuery): URLSearchParams => {
  const params = new URLSearchParams({ cat: query.cat });
  const defaultSort = sortOptions[query.cat][0];
  if (
    query.sort &&
    (query.sort.key !== defaultSort?.key || query.sort.order !== defaultSort.order)
  ) {
    params.set("sort", query.sort.key);
    params.set("order", query.sort.order);
  }
  if (query.characters.length > 0) params.set("c", query.characters.join(","));
  if (query.rarity) params.set("rarity", query.rarity);
  if (query.attr) params.set("attr", query.attr);
  if (query.unit) params.set("unit", query.unit);
  if (query.type) params.set("type", query.type);
  if (query.ongoing) params.set("ongoing", "1");
  if (query.q) params.set("q", query.q);
  if (query.page > 1) params.set("page", String(query.page));
  return params;
};

/** The JSON endpoint that serves further pages of a query. */
export const moreHref = (query: LibraryQuery, page: number, region: string): string => {
  const params = libraryParams({ ...query, page });
  params.set("region", region);
  return `/library/more?${params.toString()}`;
};
