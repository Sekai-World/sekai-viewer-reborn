import { isEventOngoing, orderOngoingFirst } from "#lib/domain/event-list-order.js";
import { isGachaCurrent } from "#lib/domain/gacha-schedule.js";
import { isVirtualLiveOngoing } from "#lib/domain/virtual-live.js";
import { toTimestampMs } from "#lib/time/date-time.js";

/**
 * Previous/next on a detail page walks the list the user opened it from, in that list's
 * order. Opening an item from a list records the list here, in session storage, so a reload
 * of the detail page keeps it; a detail page reached any other way has no list.
 */

export const detailListKinds = [
  "card",
  "music",
  "event",
  "gacha",
  "virtualLive",
  "costume",
  "mysekaiFixture"
] as const;
export type DetailListKind = (typeof detailListKinds)[number];

/** A list item; `ongoing` marks items the list puts first under "ongoing first". */
export type DetailListEntry = { id: string; title: string; ongoing?: boolean };

export type DetailListContext = {
  kind: DetailListKind;
  /** The list's return key (see `getListReturnKey`). */
  listKey: string;
  /** The list's address with its sort and filters, for the breadcrumb. */
  listHref: string;
  /** The list's first-page data route with the same query, or null when it has no pages. */
  dataHref: string | null;
  /** The last data page loaded into `entries`. */
  page: number;
  hasNext: boolean;
  /** Whether the list showed spoilers; later pages hide upcoming items the same way. */
  spoiler: boolean;
  /** Whether the list put ongoing items first; later pages are ordered the same way. */
  ongoingFirst: boolean;
  /** Detail paths are this prefix followed by the item id. */
  detailPrefix: string;
  entries: DetailListEntry[];
  /** The detail page the context belongs to. */
  currentPath: string;
};

export const DETAIL_LIST_NAV_STORAGE_KEY = "content-site:detail-list-nav:v1";
/** Ids kept in a context; a longer list keeps the part around the current item. */
export const DETAIL_LIST_NAV_MAX_ENTRIES = 1000;

type RawItem = Record<string, unknown>;
type KindSpec = {
  /** The list page's and the detail page's path prefixes. */
  listPrefix: string;
  detailPrefix: string;
  title: (item: RawItem) => unknown;
  releaseAt?: (item: RawItem) => unknown;
  /** The list's "ongoing first" rule, for kinds whose list offers that order. */
  isOngoing?: (item: RawItem, now: number) => boolean;
};

const timeValue = (value: unknown): string | number | null =>
  typeof value === "string" || typeof value === "number" ? value : null;
const schedule = (item: RawItem) => ({
  startAt: timeValue(item.startAt),
  endAt: timeValue(item.endAt)
});

const kindSpecs: Record<DetailListKind, KindSpec> = {
  card: {
    listPrefix: "/cards/",
    detailPrefix: "/card/",
    title: (item) => item.prefix,
    releaseAt: (item) => item.releaseAt ?? item.archivePublishedAt
  },
  music: {
    listPrefix: "/musics/",
    detailPrefix: "/music/",
    title: (item) => item.title,
    releaseAt: (item) => item.publishedAt
  },
  event: {
    listPrefix: "/events/",
    detailPrefix: "/event/",
    title: (item) => item.title,
    releaseAt: (item) => item.startAt,
    isOngoing: (item, now) => isEventOngoing(schedule(item), now)
  },
  gacha: {
    listPrefix: "/gachas/",
    detailPrefix: "/gacha/",
    title: (item) => item.title,
    releaseAt: (item) => item.startAt,
    isOngoing: (item, now) => isGachaCurrent(schedule(item), now)
  },
  virtualLive: {
    listPrefix: "/virtual-lives/",
    detailPrefix: "/virtual-live/",
    title: (item) => item.name,
    releaseAt: (item) => item.startAt,
    isOngoing: (item) => isVirtualLiveOngoing(item)
  },
  costume: { listPrefix: "/costumes/", detailPrefix: "/costume/", title: (item) => item.name },
  mysekaiFixture: {
    listPrefix: "/mysekai/fixtures/",
    detailPrefix: "/mysekai/fixture/",
    title: (item) => item.name
  }
};

const LOCAL_ORIGIN = "http://local.invalid";
/**
 * A same-origin path under `prefix`: stored values become links and fetches, so anything
 * else (`javascript:`, `//host`, `/\\host`) is refused.
 */
const isPathUnder = (value: unknown, prefix: string): value is string => {
  if (!isString(value) || !value.startsWith(prefix) || /[\\\s]/.test(value)) return false;
  try {
    return new URL(value, LOCAL_ORIGIN).origin === LOCAL_ORIGIN;
  } catch {
    return false;
  }
};

const isString = (value: unknown): value is string => typeof value === "string";
const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

export const getDetailPath = (context: DetailListContext, id: string): string =>
  `${context.detailPrefix}${encodeURIComponent(id)}`;

const indexOfPath = (context: DetailListContext, path: string): number =>
  context.entries.findIndex((entry) => getDetailPath(context, entry.id) === path);

/**
 * Keeps at most `DETAIL_LIST_NAV_MAX_ENTRIES` entries around `currentIndex`, dropping the
 * start first so "load the next page" still follows on; when the tail must go, the list
 * stops at the kept part.
 */
const trimEntries = (context: DetailListContext): DetailListContext => {
  const excess = context.entries.length - DETAIL_LIST_NAV_MAX_ENTRIES;
  if (excess <= 0) return context;
  const currentIndex = Math.max(0, indexOfPath(context, context.currentPath));
  const fromStart = Math.min(excess, currentIndex);
  const entries = context.entries.slice(fromStart, fromStart + DETAIL_LIST_NAV_MAX_ENTRIES);
  const trimmedTail = fromStart < excess;
  return { ...context, entries, hasNext: trimmedTail ? false : context.hasNext };
};

const isKind = (value: unknown): value is DetailListKind =>
  isString(value) && (detailListKinds as readonly string[]).includes(value);

const parseContext = (value: unknown): DetailListContext | null => {
  if (!isRecord(value)) return null;
  const { kind, entries } = value;
  if (!isKind(kind)) return null;
  const spec = kindSpecs[kind];
  if (
    !isString(value.listKey) ||
    !isPathUnder(value.listHref, spec.listPrefix) ||
    !(value.dataHref === null || isPathUnder(value.dataHref, spec.listPrefix)) ||
    typeof value.page !== "number" ||
    typeof value.hasNext !== "boolean" ||
    typeof value.spoiler !== "boolean" ||
    typeof value.ongoingFirst !== "boolean" ||
    !isPathUnder(value.detailPrefix, spec.detailPrefix) ||
    !value.detailPrefix.endsWith("/") ||
    !isPathUnder(value.currentPath, value.detailPrefix) ||
    !Array.isArray(entries) ||
    !entries.every(
      (entry) =>
        isRecord(entry) &&
        isString(entry.id) &&
        isString(entry.title) &&
        (entry.ongoing === undefined || typeof entry.ongoing === "boolean")
    )
  ) {
    return null;
  }
  return value as DetailListContext;
};

const getSessionStorage = (): Storage | null => {
  try {
    return typeof sessionStorage === "undefined" ? null : sessionStorage;
  } catch {
    return null;
  }
};

/** The stored context, or null when there is none or it cannot be read. */
export const readDetailListContext = (
  storage: Storage | null = getSessionStorage()
): DetailListContext | null => {
  try {
    const raw = storage?.getItem(DETAIL_LIST_NAV_STORAGE_KEY);
    return raw ? parseContext(JSON.parse(raw)) : null;
  } catch {
    return null;
  }
};

/** Forgets the stored context, so no detail page offers previous/next until a list sets one. */
export const clearDetailListContext = (storage: Storage | null = getSessionStorage()): void => {
  try {
    storage?.removeItem(DETAIL_LIST_NAV_STORAGE_KEY);
  } catch {
    // Unreadable storage holds no context anyway.
  }
};

/** Stores the context (trimmed to the size limit); storage failures are ignored. */
export const writeDetailListContext = (
  context: DetailListContext,
  storage: Storage | null = getSessionStorage()
): DetailListContext => {
  const trimmed = trimEntries(context);
  try {
    storage?.setItem(DETAIL_LIST_NAV_STORAGE_KEY, JSON.stringify(trimmed));
  } catch {
    // A full or blocked storage only means previous/next is unavailable after a reload.
  }
  return trimmed;
};

// The in-app navigation that is expected to open a detail page with the stored context.
let armed: { from: string; to: string } | null = null;

/** Marks the next navigation from `from` to `to` as opening the stored context. */
export const armDetailListNav = (from: string, to: string): void => {
  armed = { from, to };
};

/** Drops the armed navigation, so the next link does not open the stored context. */
export const disarmDetailListNav = (): void => {
  armed = null;
};

/**
 * The stored context when it belongs to this detail page visit. A link or `goto` must be the
 * one the list (or previous/next) armed, and it consumes the arm; a reload or history step
 * only needs the context to be on this page.
 */
export const resolveDetailListContext = (
  stored: DetailListContext | null,
  visit: { kind: DetailListKind; type: string | null; from: string | null; path: string }
): DetailListContext | null => {
  if (!stored || stored.kind !== visit.kind || stored.currentPath !== visit.path) return null;
  if (indexOfPath(stored, visit.path) < 0) return null;
  if (visit.type === "link" || visit.type === "goto" || visit.type === "form") {
    if (!armed || armed.from !== visit.from || armed.to !== visit.path) return null;
    armed = null;
    return stored;
  }
  return stored;
};

export type DetailListNeighbours = {
  previous: DetailListEntry | null;
  next: DetailListEntry | null;
  /** Next is not loaded yet, but the list has a further page to load it from. */
  canLoadMore: boolean;
};

export const getDetailListNeighbours = (
  context: DetailListContext,
  path: string
): DetailListNeighbours | null => {
  const index = indexOfPath(context, path);
  if (index < 0) return null;
  const next = context.entries[index + 1] ?? null;
  return {
    previous: context.entries[index - 1] ?? null,
    next,
    canLoadMore: next === null && context.hasNext && context.dataHref !== null
  };
};

/** The URL of the data page after the last one loaded, with the list's query. */
export const getNextDataHref = (context: DetailListContext): string | null => {
  if (!context.dataHref || !context.hasNext) return null;
  const [path, query = ""] = context.dataHref.split("?", 2);
  const params = new URLSearchParams(query);
  params.set("page", String(context.page + 1));
  return `${path}?${params.toString()}`;
};

const isUpcoming = (value: unknown, now: number): boolean => {
  const time = typeof value === "string" || typeof value === "number" ? toTimestampMs(value) : null;
  return time !== null && time > now;
};

/**
 * Adds a fetched data page to the context, in order and without repeats; upcoming items are
 * left out when the list hid spoilers, and under "ongoing first" the entries are ordered as
 * the list orders its loaded items. Returns null when the payload is not a list page.
 */
export const appendDetailListPage = (
  context: DetailListContext,
  payload: unknown,
  now: number = Date.now()
): DetailListContext | null => {
  if (!isRecord(payload) || !Array.isArray(payload.items) || !isRecord(payload.pagination)) {
    return null;
  }
  const { page, hasNext } = payload.pagination;
  if (typeof page !== "number" || typeof hasNext !== "boolean") return null;
  const spec = kindSpecs[context.kind];
  const seen = new Set(context.entries.map((entry) => entry.id));
  const added: DetailListEntry[] = [];
  for (const item of payload.items) {
    if (!isRecord(item)) continue;
    const rawId = item.id;
    if (typeof rawId !== "string" && typeof rawId !== "number") continue;
    const id = String(rawId);
    if (seen.has(id)) continue;
    if (!context.spoiler && spec.releaseAt && isUpcoming(spec.releaseAt(item), now)) continue;
    seen.add(id);
    const title = spec.title(item);
    const entry: DetailListEntry = { id, title: isString(title) ? title : "" };
    if (context.ongoingFirst && spec.isOngoing) entry.ongoing = spec.isOngoing(item, now);
    added.push(entry);
  }
  const combined = [...context.entries, ...added];
  const entries = context.ongoingFirst
    ? orderOngoingFirst(combined, (entry) => entry.ongoing === true)
    : combined;
  return { ...context, entries, page, hasNext };
};
