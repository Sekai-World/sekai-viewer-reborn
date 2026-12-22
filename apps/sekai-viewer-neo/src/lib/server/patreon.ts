// The Patreon supporters on /support and in Special thanks. sekai-api reads them from Patreon each
// hour and serves the list (`GET /supporters/patreon`): active members with a shown name, with
// their highest tier and its level. Read only when the deployment links Patreon (PUBLIC_PATREON_URL).
import { PUBLIC_PATREON_URL } from "$app/env/public";
import { obj, objs } from "@platform/sekai-domain";
import { patreonUrl } from "#lib/support-links.js";
import type { SupporterTier } from "#lib/supporters.js";
import { memberTiers, supporterListReader } from "./supporter-list.js";

/** The tiers of a `supporters/patreon` response's `data`, highest first. */
export const patreonTiers = (data: unknown): SupporterTier[] => {
  const members = obj(data)?.members;
  if (!Array.isArray(members)) throw new Error("Supporters of patreon: no list");
  return memberTiers(objs(members));
};

const list = supporterListReader(
  "patreon",
  () => patreonUrl(PUBLIC_PATREON_URL) !== null,
  patreonTiers
);

export const supportersEnabled = list.enabled;
export const loadSupporters = list.load;
