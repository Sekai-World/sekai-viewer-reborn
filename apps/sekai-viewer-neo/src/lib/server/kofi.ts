// The Ko-fi supporters on /support. Ko-fi only sends a webhook per payment, so sekai-api stores
// them and serves the list (`GET /supporters/kofi`): members whose last payment is under 35 days
// old, by tier, and one-off supporters of the last 90 days, public ones only. Read only when the
// deployment links Ko-fi (PUBLIC_KOFI_URL).
import { PUBLIC_KOFI_URL } from "$app/env/public";
import { obj, objs, str } from "@platform/sekai-domain";
import { kofiUrl } from "#lib/support-links.js";
import type { SupporterTier } from "#lib/supporters.js";
import { supporterListReader } from "./supporter-list.js";

const sortedNames = (items: readonly Record<string, unknown>[]): string[] =>
  [
    ...new Set(items.map((item) => str(item.name)?.trim()).filter((name): name is string => !!name))
  ].sort((a, b) => a.localeCompare(b));

/** The tiers of a `supporters/kofi` response's `data`: members by tier, then tips. */
export const kofiTiers = (data: unknown): SupporterTier[] => {
  const root = obj(data);
  const members = objs(root?.members);
  const titles = [...new Set(members.map((member) => str(member.tier)?.trim() || null))].sort(
    (a, b) => (a === null ? 1 : b === null ? -1 : a.localeCompare(b))
  );
  const tiers: SupporterTier[] = titles
    .map((title) => ({
      title,
      amountCents: 0,
      names: sortedNames(members.filter((member) => (str(member.tier)?.trim() || null) === title))
    }))
    .filter((tier) => tier.names.length > 0);
  const tips = sortedNames(objs(root?.tips));
  return tips.length > 0
    ? [...tiers, { title: null, amountCents: 0, names: tips, tips: true }]
    : tiers;
};

const list = supporterListReader("kofi", () => kofiUrl(PUBLIC_KOFI_URL) !== null, kofiTiers);

export const kofiEnabled = list.enabled;
export const loadKofiSupporters = list.load;
