// A supporter list sekai-api serves (`GET /supporters/<site>`), for /support and Special thanks:
// read at most once every five minutes per server; a failed read keeps the last list.
import { str } from "@platform/sekai-domain";
import { payloadOf, sekaiApiBase } from "#lib/server/sekai-api.js";
import { isSupporterLevel } from "#lib/support/entitlements.js";
import type { SupporterTier } from "#lib/supporters.js";
import { skipEdgeCache } from "./page-cache.js";

const TTL_MS = 300_000;
const TIMEOUT_MS = 5_000;

const byName = (a: string, b: string): number => a.localeCompare(b);

/** The shown name of a list's entry, or null. */
export const nameOf = (item: Record<string, unknown>): string | null =>
  str(item.name)?.trim() || null;

/**
 * Members (`{ name, level, tier }`) by tier: the highest level first, tiers of one level as they
 * come, then members outside any tier. Names are sorted.
 */
export const memberTiers = (members: readonly Record<string, unknown>[]): SupporterTier[] => {
  const tiers = new Map<string | null, { level: SupporterTier["level"]; names: string[] }>();
  for (const member of members) {
    const name = nameOf(member);
    if (name === null) continue;
    const title = str(member.tier)?.trim() || null;
    const level = title !== null && isSupporterLevel(member.level) ? member.level : null;
    const tier = tiers.get(title) ?? { level, names: [] };
    tier.names.push(name);
    tiers.set(title, tier);
  }
  const rank = (tier: SupporterTier): number => (tier.title === null ? -1 : (tier.level ?? 0));
  return [...tiers]
    .map(([title, { level, names }]) => ({ title, level, names: names.sort(byName) }))
    .sort((a, b) => rank(b) - rank(a));
};

/**
 * `tiersOf` reads the response's `data` and throws when it holds no list, so an odd answer never
 * replaces the last one. The reader answers null when not set up (or never read).
 */
export const supporterListReader = (
  site: "patreon" | "kofi",
  linked: () => boolean,
  tiersOf: (data: unknown) => SupporterTier[]
) => {
  let cached: { readonly at: number; readonly tiers: SupporterTier[] } | null = null;
  let pending: Promise<boolean> | null = null;

  /** Whether the deployment links the site and has sekai-api to read its supporters from. */
  const enabled = (): boolean => linked() && sekaiApiBase() !== null;

  const read = async (fetcher: typeof fetch): Promise<SupporterTier[]> => {
    const response = await fetcher(`${sekaiApiBase()}/supporters/${site}`, {
      signal: AbortSignal.timeout(TIMEOUT_MS)
    });
    if (!response.ok) throw new Error(`Supporters of ${site}: HTTP ${response.status}`);
    return tiersOf(payloadOf(await response.json()));
  };

  const load = async (fetcher: typeof fetch = fetch): Promise<SupporterTier[] | null> => {
    if (!enabled()) return null;
    if (cached !== null && Date.now() - cached.at < TTL_MS) return cached.tiers;
    pending ??= read(fetcher)
      .then((tiers) => {
        cached = { at: Date.now(), tiers };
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
    return cached?.tiers ?? null;
  };

  return { enabled, load };
};
