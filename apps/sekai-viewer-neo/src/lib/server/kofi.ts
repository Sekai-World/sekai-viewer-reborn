// The Ko-fi supporters on /support. Ko-fi only sends a webhook per payment, so sekai-api stores
// them and serves the list (`GET /supporters/kofi`): members whose last payment is under 35 days
// old, by tier, and one-off supporters of the last 90 days, public ones only. Read only when the
// deployment links Ko-fi (PUBLIC_KOFI_URL).
import { PUBLIC_KOFI_URL } from "$app/env/public";
import { obj, objs, str } from "@platform/sekai-domain";
import { kofiUrl } from "#lib/support-links.js";
import type { SupporterTier } from "#lib/supporters.js";
import { memberTiers, nameOf, supporterListReader } from "./supporter-list.js";

/** One entry per shown name in a tier: the list does not tell two people of one name apart. */
const distinct = (items: readonly Record<string, unknown>[]): Record<string, unknown>[] => [
  ...new Map(items.map((item) => [JSON.stringify([item.tier, nameOf(item)]), item])).values()
];

/** The tiers of a `supporters/kofi` response's `data`: members by tier, then tips. */
export const kofiTiers = (data: unknown): SupporterTier[] => {
  const root = obj(data);
  if (!Array.isArray(root?.members) || !Array.isArray(root.tips)) {
    throw new Error("Supporters of kofi: no list");
  }
  // sekai-api sorts them by name: tiers of one level go by title
  const members = distinct(objs(root.members)).sort((a, b) =>
    (str(a.tier) ?? "").localeCompare(str(b.tier) ?? "")
  );
  const tiers = memberTiers(members);
  const tips = distinct(objs(root.tips))
    .map(nameOf)
    .filter((name) => name !== null)
    .sort((a, b) => a.localeCompare(b));
  return tips.length > 0
    ? [...tiers, { title: null, level: null, names: tips, tips: true }]
    : tiers;
};

const list = supporterListReader("kofi", () => kofiUrl(PUBLIC_KOFI_URL) !== null, kofiTiers);

export const kofiEnabled = list.enabled;
export const loadKofiSupporters = list.load;
