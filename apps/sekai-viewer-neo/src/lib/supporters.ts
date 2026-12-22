// The supporters on /support, by site: Patreon (`src/lib/server/patreon.ts`), Ko-fi
// (`src/lib/server/kofi.ts`) and 爱发电 (`src/lib/server/afdian.ts`).
import type { DonationSite } from "./support-links.js";
import type { SupporterLevel } from "./support/entitlements.js";

export type SupporterTier = {
  /** The tier's name; null for members paying outside any tier, or for one-off support. */
  readonly title: string | null;
  /** The level it stands for; null outside any tier and for one-off support. */
  readonly level: SupporterLevel | null;
  readonly names: readonly string[];
  /** One-off supporters rather than members. */
  readonly tips?: boolean;
};

export type SupporterSite = {
  readonly site: DonationSite;
  readonly tiers: readonly SupporterTier[];
};

/** The top tier (Now and Settings name it): Patreon's first, as its tiers come highest first. */
export type TopSupporters = { readonly title: string | null; readonly names: readonly string[] };

export const topSupporters = (sites: readonly SupporterSite[]): TopSupporters | null => {
  const best = sites
    .filter((entry) => entry.site === "Patreon")
    .flatMap((entry) => entry.tiers)
    .find((tier) => !tier.tips && tier.names.length > 0);
  return best ? { title: best.title, names: best.names } : null;
};
