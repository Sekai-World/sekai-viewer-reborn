/**
 * Returning to a catalogue list through history (Back/Forward) shows it as it was left:
 * the same loaded items, sort and filters, and scroll position. Each list saves its state
 * here when the user leaves it, in memory only, so a full reload starts the list afresh.
 */

export const LIST_RETURN_LIMITS = {
  /** Lists kept at once; the least recently saved one goes first. */
  maxEntries: 4,
  /** A list with more loaded items than this is not kept, and loads afresh on return. */
  maxItems: 600,
  /** How long a kept list stays usable, so returning much later shows fresh data. */
  ttlMs: 10 * 60 * 1000
} as const;

/**
 * The item link to keep in place: its path, and its distance from the top of the viewport
 * when the list was left. `offset` is null when the item was chosen elsewhere (stepping
 * through a detail page's previous/next), so it is brought into view instead.
 */
export type ListAnchor = { path: string; offset: number | null };

export type ListReturnEntry<S> = {
  state: S;
  spoiler: boolean;
  anchor: ListAnchor | null;
  savedAt: number;
  /** Adds a later data page to `state`; see `appendListReturnPage`. */
  append?: ListReturnAppend<S>;
};

export type ListReturnAppend<S> = (
  state: S,
  payload: unknown
) => { state: S; itemCount: number } | null;

// The card list keeps its view mode in the address, but the view does not change the data.
const PRESENTATION_PARAMS = new Set(["view", "page"]);

/** The list a URL shows: its path and data parameters, in a stable order. */
export const getListReturnKey = (url: {
  pathname: string;
  searchParams: Iterable<[string, string]>;
}): string => {
  const params = [...url.searchParams]
    .filter(([name]) => !PRESENTATION_PARAMS.has(name))
    .sort(([nameA, valueA], [nameB, valueB]) => {
      if (nameA !== nameB) return nameA < nameB ? -1 : 1;
      if (valueA === valueB) return 0;
      return valueA < valueB ? -1 : 1;
    });
  const query = new URLSearchParams(params).toString();
  return query ? `${url.pathname}?${query}` : url.pathname;
};

const entries = new Map<string, ListReturnEntry<unknown>>();

/**
 * Keeps a list's state under its key. Returns false, and forgets the key, when the list
 * holds too many items to keep.
 */
export const saveListReturn = <S>(
  key: string,
  entry: {
    state: S;
    spoiler: boolean;
    anchor: ListAnchor | null;
    itemCount: number;
    append?: ListReturnAppend<S>;
  },
  now: number = Date.now()
): boolean => {
  entries.delete(key);
  if (entry.itemCount > LIST_RETURN_LIMITS.maxItems) return false;
  entries.set(key, {
    state: entry.state,
    spoiler: entry.spoiler,
    anchor: entry.anchor,
    savedAt: now,
    append: entry.append as ListReturnAppend<unknown> | undefined
  });
  while (entries.size > LIST_RETURN_LIMITS.maxEntries) {
    const oldest = entries.keys().next().value;
    if (oldest === undefined) break;
    entries.delete(oldest);
  }
  return true;
};

/**
 * The kept state for a key, or null when there is none, it has expired, or it was saved
 * under a different spoiler setting (expired and mismatched entries are dropped).
 */
export const takeListReturn = <S>(
  key: string,
  spoiler: boolean,
  now: number = Date.now()
): ListReturnEntry<S> | null => {
  const entry = entries.get(key);
  if (!entry) return null;
  if (now - entry.savedAt > LIST_RETURN_LIMITS.ttlMs || entry.spoiler !== spoiler) {
    entries.delete(key);
    return null;
  }
  return entry as ListReturnEntry<S>;
};

/** Moves a kept list's anchor to another item, for example the last one viewed. */
export const setListReturnAnchor = (key: string, path: string): void => {
  replaceListReturnAnchor(key, { path, offset: null });
};

/** Sets a kept list's anchor and returns the one it had (null without a kept list). */
export const replaceListReturnAnchor = (
  key: string,
  anchor: ListAnchor | null
): ListAnchor | null => {
  const entry = entries.get(key);
  if (!entry) return null;
  const previous = entry.anchor;
  entry.anchor = anchor;
  return previous;
};

/**
 * Adds a data page loaded outside the list (previous/next on a detail page) to the kept
 * list, so returning to it shows the item viewed last. Returns whether the page was added;
 * a list grown past the item limit is forgotten.
 */
export const appendListReturnPage = (
  key: string,
  payload: unknown,
  now: number = Date.now()
): boolean => {
  const entry = entries.get(key);
  if (!entry?.append || now - entry.savedAt > LIST_RETURN_LIMITS.ttlMs) return false;
  const next = entry.append(entry.state, payload);
  if (!next) return false;
  if (next.itemCount > LIST_RETURN_LIMITS.maxItems) {
    entries.delete(key);
    return false;
  }
  entry.state = next.state;
  return true;
};

type PagedState = { items: readonly unknown[]; page: number; hasNext: boolean };

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const idOf = (item: unknown): unknown => (isRecord(item) ? item.id : undefined);

/**
 * The kept `{ items, page, hasNext }` with a data route's next page appended the way the
 * lists append it (by `keyOf`, default the id, without repeats of loaded items), or null
 * unless the payload is the page that follows `state.page`. Items without a key are
 * skipped; pass the list's own key (as given to `PagedList`) so both agree.
 */
export const appendPagedState = <S extends PagedState>(
  state: S,
  payload: unknown,
  keyOf: (item: S["items"][number]) => unknown = idOf
): { state: S; itemCount: number } | null => {
  if (!isRecord(payload) || !Array.isArray(payload.items) || !isRecord(payload.pagination)) {
    return null;
  }
  const { page, hasNext } = payload.pagination;
  if (page !== state.page + 1 || typeof hasNext !== "boolean") return null;
  const keyText = (item: unknown): string | null => {
    const key = keyOf(item as S["items"][number]);
    return key === undefined || key === null ? null : String(key);
  };
  const seen = new Set(state.items.map(keyText));
  const added = payload.items.filter((item: unknown) => {
    if (!isRecord(item)) return false;
    const key = keyText(item);
    return key !== null && !seen.has(key);
  });
  const items = [...state.items, ...added] as unknown as S["items"];
  return { state: { ...state, items, page, hasNext }, itemCount: items.length };
};

/** Forgets every kept list. */
export const clearListReturns = (): void => {
  entries.clear();
};

const linkPath = (link: HTMLAnchorElement): string =>
  new URL(link.href, link.ownerDocument.baseURI).pathname;

/** The first link inside `root` that leads to `path`. */
export const findListLink = (root: ParentNode, path: string): HTMLAnchorElement | null => {
  for (const link of root.querySelectorAll<HTMLAnchorElement>("a[href]")) {
    if (linkPath(link) === path) return link;
  }
  return null;
};

/**
 * The anchor to keep when leaving a list: the link the user followed when it is in the
 * list, otherwise the first item link visible in the viewport.
 */
export const captureListAnchor = (
  root: ParentNode | null | undefined,
  targetPath: string | null,
  viewportHeight: number
): ListAnchor | null => {
  if (!root) return null;
  const target = targetPath ? findListLink(root, targetPath) : null;
  const link =
    target ??
    [...root.querySelectorAll<HTMLAnchorElement>("a[href]")].find((candidate) => {
      const rect = candidate.getBoundingClientRect();
      return rect.bottom > 0 && rect.top < viewportHeight;
    });
  if (!link) return null;
  return { path: linkPath(link), offset: link.getBoundingClientRect().top };
};

const USER_SCROLL_EVENTS = ["wheel", "touchstart", "keydown", "pointerdown"] as const;

/**
 * Scrolls so the anchor link is back where it was (or into view when its offset is
 * unknown), and keeps it there while late images and fonts change the layout, until
 * `durationMs` passes or the user starts scrolling: input, or a scroll (such as dragging the
 * scrollbar) that moves the page away from where pinning put it. Returns a function that
 * stops early.
 */
export const restoreListAnchor = (
  root: Element,
  anchor: ListAnchor,
  view: Window = window,
  durationMs = 1500
): (() => void) => {
  let offset = anchor.offset;
  // Where pinning last left the page; another position means someone else scrolled.
  let pinnedY = view.scrollY;
  const place = (): void => {
    const link = findListLink(root, anchor.path);
    if (!link) return;
    const rect = link.getBoundingClientRect();
    if (offset === null) {
      const visible = rect.top >= 0 && rect.bottom <= view.innerHeight;
      if (!visible) {
        view.scrollBy({
          top: rect.top - Math.max(0, (view.innerHeight - rect.height) / 2),
          behavior: "instant"
        });
      }
      offset = link.getBoundingClientRect().top;
      pinnedY = view.scrollY;
      return;
    }
    const delta = rect.top - offset;
    if (Math.abs(delta) >= 1) view.scrollBy({ top: delta, behavior: "instant" });
    pinnedY = view.scrollY;
  };

  place();

  const observer = typeof ResizeObserver === "function" ? new ResizeObserver(() => place()) : null;
  observer?.observe(root);
  let stopped = false;
  const stop = (): void => {
    if (stopped) return;
    stopped = true;
    observer?.disconnect();
    view.clearTimeout(timer);
    for (const type of USER_SCROLL_EVENTS) view.removeEventListener(type, stop);
    view.removeEventListener("scroll", onScroll);
  };
  const onScroll = (): void => {
    if (Math.abs(view.scrollY - pinnedY) < 1) return;
    // A page that got shorter clamps the scroll position at its new end; that is not the user.
    const scrollHeight = view.document?.documentElement.scrollHeight;
    if (scrollHeight !== undefined && view.scrollY >= scrollHeight - view.innerHeight - 1) {
      pinnedY = view.scrollY;
      return;
    }
    // The browser's own scroll anchoring may follow a layout change and leave the item in
    // place; only a scroll that moves the item away is the user's.
    const link = findListLink(root, anchor.path);
    if (link && offset !== null && Math.abs(link.getBoundingClientRect().top - offset) < 1) {
      pinnedY = view.scrollY;
      return;
    }
    stop();
  };
  const timer = view.setTimeout(stop, durationMs);
  for (const type of USER_SCROLL_EVENTS) {
    view.addEventListener(type, stop, { passive: true });
  }
  view.addEventListener("scroll", onScroll, { passive: true });
  return stop;
};
