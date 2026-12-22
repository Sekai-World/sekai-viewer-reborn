// The public supporters (`GET /supporters` of sekai-api), for /support and Special thanks: read at
// most once every five minutes per server; a failed read keeps the last list.
import {
  supporterListOf,
  topSupporters,
  type Supporter,
  type SupporterList
} from "#lib/supporters.js";
import { skipEdgeCache } from "./page-cache.js";
import { payloadOf, sekaiApiBase } from "./sekai-api.js";

const TTL_MS = 300_000;
const TIMEOUT_MS = 5_000;
/** How long Now waits for the list: it comes with the page, so nothing moves when it shows. */
const PAGE_WAIT_MS = 300;

let cached: { readonly at: number; readonly list: SupporterList } | null = null;
let pending: Promise<boolean> | null = null;

/** Whether there is a sekai-api to read them from. */
export const supportersEnabled = (): boolean => sekaiApiBase() !== null;

const read = async (fetcher: typeof fetch): Promise<SupporterList> => {
  const response = await fetcher(`${sekaiApiBase()}/supporters`, {
    signal: AbortSignal.timeout(TIMEOUT_MS)
  });
  if (!response.ok) throw new Error(`Supporters: HTTP ${response.status}`);
  const list = supporterListOf(payloadOf(await response.json()));
  // an odd answer never replaces the last list
  if (list === null) throw new Error("Supporters: no list");
  return list;
};

/** The supporters, or null when they were never read. */
export const loadSupporters = async (
  fetcher: typeof fetch = fetch
): Promise<SupporterList | null> => {
  if (!supportersEnabled()) return null;
  if (cached !== null && Date.now() - cached.at < TTL_MS) return cached.list;
  pending ??= read(fetcher)
    .then((list) => {
      cached = { at: Date.now(), list };
      return true;
    })
    .catch((error: unknown) => {
      console.error(error);
      return false;
    })
    .finally(() => {
      pending = null;
    });
  // every request that goes without a fresh list, not only the one that started the read
  if (!(await pending)) skipEdgeCache();
  return cached?.list ?? null;
};

/** Special thanks for a page's HTML; a list that is late is left to the next visit. */
export const loadTopSupporters = async (fetcher: typeof fetch = fetch): Promise<Supporter[]> => {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<"late">((resolve) => {
    timer = setTimeout(() => resolve("late"), PAGE_WAIT_MS);
  });
  const list = await Promise.race([loadSupporters(fetcher), late]);
  clearTimeout(timer);
  if (list !== "late") return topSupporters(list);
  skipEdgeCache();
  return topSupporters(cached?.list ?? null);
};
