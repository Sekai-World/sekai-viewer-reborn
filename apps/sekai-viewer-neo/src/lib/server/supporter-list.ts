// A supporter list sekai-api serves (`GET /supporters/<site>`), for /support and Special thanks:
// read at most once every five minutes per server; a failed read keeps the last list.
import { payloadOf, sekaiApiBase } from "#lib/server/sekai-api.js";
import type { SupporterTier } from "#lib/supporters.js";
import { skipEdgeCache } from "./page-cache.js";

const TTL_MS = 300_000;
const TIMEOUT_MS = 5_000;

/** `tiersOf` reads the response's `data`. The reader answers null when not set up (or never read). */
export const supporterListReader = (
  site: "patreon" | "kofi",
  linked: () => boolean,
  tiersOf: (data: unknown) => SupporterTier[]
) => {
  let cached: { readonly at: number; readonly tiers: SupporterTier[] } | null = null;
  let pending: Promise<SupporterTier[] | null> | null = null;

  /** Whether the deployment links the site and has sekai-api to read its supporters from. */
  const enabled = (): boolean => linked() && sekaiApiBase() !== null;

  const read = async (fetcher: typeof fetch): Promise<SupporterTier[]> => {
    const response = await fetcher(`${sekaiApiBase()}/supporters/${site}`, {
      signal: AbortSignal.timeout(TIMEOUT_MS)
    });
    if (!response.ok) throw new Error(`Supporters of ${site}: HTTP ${response.status}`);
    return tiersOf(payloadOf(await response.json()));
  };

  const load = (fetcher: typeof fetch = fetch): Promise<SupporterTier[] | null> => {
    if (!enabled()) return Promise.resolve(null);
    if (cached !== null && Date.now() - cached.at < TTL_MS) return Promise.resolve(cached.tiers);
    pending ??= read(fetcher)
      .then((tiers) => {
        cached = { at: Date.now(), tiers };
        return tiers;
      })
      .catch((error: unknown) => {
        console.error(error);
        skipEdgeCache();
        return cached?.tiers ?? null;
      })
      .finally(() => {
        pending = null;
      });
    return pending;
  };

  return { enabled, load };
};
