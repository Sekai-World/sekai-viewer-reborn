import { browser } from "$app/env";
import { afterNavigate, goto } from "$app/navigation";
import { navigating, page } from "$app/state";
import { untrack } from "svelte";
import {
  appendDetailListPage,
  armDetailListNav,
  disarmDetailListNav,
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
import { appendListReturnPage, replaceListReturnAnchor } from "./list-return.js";

/** How long after a step a newly shown button may take focus back from the page body. */
const REFOCUS_WINDOW_MS = 10_000;
/** Pages Next loads at most in one step when a loaded page brings no next item. */
const MAX_PAGES_PER_STEP = 3;

export type DetailListNav = {
  /** Whether this visit came from a list, so previous/next are shown. */
  readonly available: boolean;
  readonly previous: DetailListEntry | null;
  readonly next: DetailListEntry | null;
  /** Next is enabled: there is a loaded next item or a further page to load it from. */
  readonly hasNext: boolean;
  /** The list's next page is loading for Next; both buttons wait. */
  readonly loading: boolean;
  /**
   * The button used for the last step, which takes focus back when the step's new header
   * replaces the focused one (focus fell to the page body).
   */
  readonly refocus: "previous" | "next" | null;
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
  // A step is in progress (loading a page, then navigating); further clicks do nothing.
  let busy = $state(false);
  let loadingMore = $state(false);
  // The step whose new header may take focus back: its button, the path it opens, and until
  // when. Any other navigation or user input ends it.
  let refocus = $state<{ direction: "previous" | "next"; path: string; until: number } | null>(
    null
  );
  // The setup already read this navigation; reading it again would find its arm consumed.
  let setupPath: string | null = null;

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
    untrack(() => {
      const to = navigating.to?.url.pathname ?? page.url.pathname;
      evaluate(navigating.type ?? "enter", navigating.from?.url.pathname ?? null, to);
      setupPath = to;
    });
  }
  afterNavigate((navigation) => {
    if (refocus && !(navigation.type === "goto" && navigation.to?.url.pathname === refocus.path)) {
      refocus = null;
    }
    if (!navigation.to) return;
    const skip = setupPath === navigation.to.url.pathname;
    setupPath = null;
    if (skip) return;
    evaluate(navigation.type, navigation.from?.url.pathname ?? null, navigation.to.url.pathname);
  });

  $effect(() => {
    const endRefocus = (): void => {
      refocus = null;
    };
    window.addEventListener("pointerdown", endRefocus, true);
    window.addEventListener("keydown", endRefocus, true);
    return () => {
      window.removeEventListener("pointerdown", endRefocus, true);
      window.removeEventListener("keydown", endRefocus, true);
    };
  });

  const neighbours = $derived(context ? getDetailListNeighbours(context, path) : null);

  /** Loads the list's next data page into the context; returns the updated context. */
  const loadMore = async (current: DetailListContext): Promise<DetailListContext | null> => {
    const href = getNextDataHref(current);
    if (!href) return null;
    const response = await fetch(href);
    if (!response.ok) return null;
    const payload: unknown = await response.json();
    const next = appendDetailListPage(current, payload);
    // The user may have moved on while the page loaded.
    if (!next || context !== current) return null;
    // The kept list grows too, so Back can show the item viewed last.
    appendListReturnPage(current.listKey, payload);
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
      let canLoadMore = direction === "next" && neighbours.canLoadMore;
      // A loaded page can bring no next item (all repeats, hidden spoilers, or, under
      // "ongoing first", only items ordered before this one), so try a few pages.
      if (!target && canLoadMore) {
        loadingMore = true;
        try {
          for (let pages = 0; !target && canLoadMore && pages < MAX_PAGES_PER_STEP; pages += 1) {
            const loaded = await loadMore(base).catch(() => null);
            if (!loaded) return;
            base = loaded;
            const after = getDetailListNeighbours(loaded, path);
            target = after?.next ?? null;
            canLoadMore = after?.canLoadMore ?? false;
          }
        } finally {
          loadingMore = false;
        }
      }
      if (!target) return;
      const targetPath = getDetailPath(base, target.id);
      writeDetailListContext({ ...base, currentPath: targetPath });
      armDetailListNav(path, targetPath);
      // Back from here returns to the list at the item viewed last.
      const previousAnchor = replaceListReturnAnchor(base.listKey, {
        path: targetPath,
        offset: null
      });
      refocus = { direction, path: targetPath, until: Date.now() + REFOCUS_WINDOW_MS };
      try {
        // `reset: false` keeps focus on the button (SvelteKit 3 has no `keepFocus`); the
        // new item still opens at the top.
        await goto(options.hrefFor ? options.hrefFor(targetPath) : targetPath, {
          replace: true,
          reset: false
        });
      } catch {
        // The current item stays: put the context, the list's anchor, and the arm back.
        writeDetailListContext(base);
        replaceListReturnAnchor(base.listKey, previousAnchor);
        disarmDetailListNav();
        refocus = null;
        return;
      }
      window.scrollTo({ top: 0, left: 0, behavior: "instant" });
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
    get loading() {
      return loadingMore;
    },
    get refocus() {
      return refocus && Date.now() < refocus.until ? refocus.direction : null;
    },
    listHref(fallback: string): string {
      return context?.listHref ?? fallback;
    },
    go
  };
};
