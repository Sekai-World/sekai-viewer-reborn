// The Patreon supporters on /support and in Special thanks. sekai-api reads them from Patreon each
// hour and serves the list (`GET /supporters/patreon`): active members with a shown name, by their
// highest tier. Read only when the deployment links Patreon (PUBLIC_PATREON_URL).
import { PUBLIC_PATREON_URL } from "$app/env/public";
import { num, obj, objs, str } from "@platform/sekai-domain";
import { patreonUrl } from "#lib/support-links.js";
import type { SupporterTier } from "#lib/supporters.js";
import { supporterListReader } from "./supporter-list.js";

/** The tiers of a `supporters/patreon` response's `data`, highest first as sekai-api sorts them. */
export const patreonTiers = (data: unknown): SupporterTier[] =>
  objs(obj(data)?.tiers)
    .map((tier) => ({
      title: str(tier.title),
      amountCents: num(tier.amountCents) ?? 0,
      names: Array.isArray(tier.names)
        ? tier.names.filter((name): name is string => typeof name === "string" && name !== "")
        : []
    }))
    .filter((tier) => tier.names.length > 0);

const list = supporterListReader(
  "patreon",
  () => patreonUrl(PUBLIC_PATREON_URL) !== null,
  patreonTiers
);

export const supportersEnabled = list.enabled;
export const loadSupporters = list.load;
