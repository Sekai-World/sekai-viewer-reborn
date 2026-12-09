import { afterNavigate, beforeNavigate } from "$app/navigation";
import { navigating, page } from "$app/state";
import { onDestroy, untrack } from "svelte";
import {
  armDetailListNav,
  clearDetailListContext,
  disarmDetailListNav,
  writeDetailListContext,
  type DetailListEntry,
  type DetailListKind
} from "./detail-list-nav.js";
import {
  captureListAnchor,
  getListReturnKey,
  restoreListAnchor,
  saveListReturn,
  takeListReturn,
  type ListAnchor
} from "./list-return.js";

export type ListReturnOptions<S> = {
  /** The results container; its item links are the scroll anchors. */
  root: () => Element | null | undefined;
  /** Whether spoilers are shown; a list kept under another setting loads afresh. */
  spoiler: () => boolean;
  /** The state to keep and how many items it holds, or null while the list is not ready. */
  capture: () => { state: S; itemCount: number } | null;
  /**
   * Adds a data page loaded elsewhere (previous/next on a detail page) to the kept state,
   * or returns null when it does not follow on; see `appendPagedState`.
   */
  appendPage?: (state: S, payload: unknown) => { state: S; itemCount: number } | null;
  /**
   * The list as previous/next on its detail pages walks it: the shown items in order, the
   * path of an item's detail page, and how to load more (the first data page's address
   * with the list's query, or null when everything is loaded at once).
   */
  detail?: {
    kind: DetailListKind;
    entries: () => DetailListEntry[];
    detailPath: (id: string) => string;
    dataHref: () => string | null;
    page: () => number;
    hasNext: () => boolean;
    /** Whether the list shows ongoing items first (entries then mark `ongoing`). */
    ongoingFirst?: () => boolean;
  };
};

/**
 * Records the list as the context of the detail page about to open, when the navigation
 * leads to one of its items.
 */
const recordDetailContext = (
  detail: NonNullable<ListReturnOptions<unknown>["detail"]>,
  listUrl: { pathname: string; search: string; searchParams: Iterable<[string, string]> },
  targetPath: string,
  spoiler: boolean,
  navigationType: string
): void => {
  const entries = detail.entries();
  const target = entries.find((entry) => detail.detailPath(entry.id) === targetPath);
  const encodedId = target ? encodeURIComponent(target.id) : "";
  if (!target || !targetPath.endsWith(encodedId)) {
    // Following a link elsewhere ends the earlier context. A history step keeps it: Forward
    // may return to a detail page from a list that shows less now, and that page decides.
    if (navigationType !== "popstate") {
      clearDetailListContext();
      disarmDetailListNav();
    }
    return;
  }
  writeDetailListContext({
    kind: detail.kind,
    listKey: getListReturnKey(listUrl),
    listHref: `${listUrl.pathname}${listUrl.search}`,
    dataHref: detail.dataHref(),
    page: detail.page(),
    hasNext: detail.hasNext(),
    spoiler,
    ongoingFirst: detail.ongoingFirst?.() ?? false,
    detailPrefix: targetPath.slice(0, targetPath.length - encodedId.length),
    entries: entries.map(({ id, title, ongoing }) =>
      ongoing === undefined ? { id, title } : { id, title, ongoing }
    ),
    currentPath: targetPath
  });
  armDetailListNav(listUrl.pathname, targetPath);
};

/** The address the list shows now, including query changes made through shallow routing. */
export const getCurrentListUrl = () => page.shallow?.url ?? page.url;

/**
 * Keeps a list page's state when the user leaves it and hands it back when they return
 * through history. Call during component setup; call `take()` where the page starts loading
 * its first page and use the returned state instead when there is one.
 */
export const createListReturn = <S>(options: ListReturnOptions<S>) => {
  let pendingAnchor: ListAnchor | null = null;
  let stopRestore: (() => void) | null = null;

  beforeNavigate((navigation) => {
    // Query changes made through shallow routing stay on the same list.
    if (navigation.willUnload || navigation.shallow || !navigation.to) return;
    const listUrl = getCurrentListUrl();
    if (options.detail) {
      recordDetailContext(
        options.detail,
        listUrl,
        navigation.to.url.pathname,
        options.spoiler(),
        navigation.type
      );
    }
    const captured = options.capture();
    if (!captured) return;
    saveListReturn(getListReturnKey(listUrl), {
      state: captured.state,
      spoiler: options.spoiler(),
      itemCount: captured.itemCount,
      anchor: captureListAnchor(options.root(), navigation.to.url.pathname, window.innerHeight),
      append: options.appendPage
    });
  });

  afterNavigate((navigation) => {
    const anchor = pendingAnchor;
    pendingAnchor = null;
    stopRestore?.();
    stopRestore = null;
    const root = options.root();
    if (navigation.type !== "popstate" || !anchor || !root) return;
    stopRestore = restoreListAnchor(root, anchor);
  });

  onDestroy(() => stopRestore?.());

  return {
    /** The kept state when this navigation came back through history, otherwise null. */
    take(): S | null {
      return untrack(() => {
        if (navigating.type !== "popstate" || !navigating.to) return null;
        const entry = takeListReturn<S>(getListReturnKey(navigating.to.url), options.spoiler());
        pendingAnchor = entry?.anchor ?? null;
        return entry?.state ?? null;
      });
    }
  };
};
