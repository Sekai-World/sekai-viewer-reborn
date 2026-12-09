import { browser } from "$app/env";
import { afterNavigate, goto } from "$app/navigation";
import { navigating, page } from "$app/state";
import { untrack } from "svelte";
import {
  appendDetailListPage,
  armDetailListNav,
  getDetailListNeighbours,
  getDetailPath,
  getNextDataHref,
  readDetailListContext,
  resolveDetailListContext,
  writeDetailListContext,
  type DetailListContext,
  type DetailListEntry,
  type DetailListKind
} from "./detail-list-nav.js";
import { setListReturnAnchor } from "./list-return.js";

export type DetailListNav = {
  /** Whether this visit came from a list, so previous/next are shown. */
  readonly available: boolean;
  readonly previous: DetailListEntry | null;
  readonly next: DetailListEntry | null;
  /** Next is enabled: there is a loaded next item or a further page to load it from. */
  readonly hasNext: boolean;
  /** The list's address with its sort and filters, or `fallback` without a list. */
  listHref(fallback: string): string;
  go(direction: "previous" | "next"): Promise<void>;
};

/**
 * Previous/next for a detail page opened from a list. Call during component setup.
 * `hrefFor` adds the page's own carried parameters to a neighbour's path.
 */
export const createDetailListNav = (options: {
  kind: DetailListKind;
  hrefFor?: (path: string) => string;
}): DetailListNav => {
  let context = $state.raw<DetailListContext | null>(null);
  let path = $state("");
  let busy = false;

  const evaluate = (type: string | null, from: string | null, to: string): void => {
    path = to;
    context = resolveDetailListContext(readDetailListContext(), {
      kind: options.kind,
      type,
      from,
      path: to
    });
  };

  if (browser) {
    untrack(() =>
      evaluate(
        navigating.type ?? "enter",
        navigating.from?.url.pathname ?? null,
        navigating.to?.url.pathname ?? page.url.pathname
      )
    );
  }
  afterNavigate((navigation) => {
    if (!navigation.to) return;
    evaluate(navigation.type, navigation.from?.url.pathname ?? null, navigation.to.url.pathname);
  });

  const neighbours = $derived(context ? getDetailListNeighbours(context, path) : null);

  /** Loads the list's next data page into the context; returns the updated context. */
  const loadMore = async (current: DetailListContext): Promise<DetailListContext | null> => {
    const href = getNextDataHref(current);
    if (!href) return null;
    const response = await fetch(href);
    if (!response.ok) return null;
    const next = appendDetailListPage(current, await response.json());
    // The user may have moved on while the page loaded.
    if (!next || context !== current) return null;
    context = writeDetailListContext(next);
    return context;
  };

  const go = async (direction: "previous" | "next"): Promise<void> => {
    const current = context;
    if (busy || !current || !neighbours) return;
    busy = true;
    try {
      let target = direction === "previous" ? neighbours.previous : neighbours.next;
      let base = current;
      if (!target && direction === "next" && neighbours.canLoadMore) {
        const loaded = await loadMore(current).catch(() => null);
        if (!loaded) return;
        base = loaded;
        target = getDetailListNeighbours(loaded, path)?.next ?? null;
      }
      if (!target) return;
      const targetPath = getDetailPath(base, target.id);
      writeDetailListContext({ ...base, currentPath: targetPath });
      armDetailListNav(path, targetPath);
      // Back from here returns to the list at the item viewed last.
      setListReturnAnchor(base.listKey, targetPath);
      await goto(options.hrefFor ? options.hrefFor(targetPath) : targetPath, { replace: true });
    } finally {
      busy = false;
    }
  };

  return {
    get available() {
      return neighbours !== null;
    },
    get previous() {
      return neighbours?.previous ?? null;
    },
    get next() {
      return neighbours?.next ?? null;
    },
    get hasNext() {
      return neighbours !== null && (neighbours.next !== null || neighbours.canLoadMore);
    },
    listHref(fallback: string): string {
      return context?.listHref ?? fallback;
    },
    go
  };
};
