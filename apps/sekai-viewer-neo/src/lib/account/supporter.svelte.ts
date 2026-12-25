// The visitor's support (DESIGN.md › My support), reactive: what it entitles them to and which
// supporter accounts are linked. `account.svelte.ts` says who is signed in. The entitlements are
// saved (`neo_entitlements`) for src/app.html, which hides ads before first paint; they only
// change what this browser shows, sekai-api checks every perk itself.
import { repoLocaleByUiLocale } from "@platform/i18n-runtime";
import { SupporterState } from "@platform/supporter-state/supporter";
import { adFreeFrom, ENTITLEMENTS_KEY } from "#lib/ads/ads.js";
import { uiLocaleState } from "#lib/i18n/ui-locale.svelte.js";
import { writeStorage } from "#lib/prefs/prefs.js";
import { supporterApi } from "./supporter-api.js";

/** The page Patreon sends the visitor back to; sekai-api and Patreon list its URL. */
export const PATREON_RETURN_PATH = "/link/patreon";
/** The page the visitor left for Patreon. */
export const LINK_FROM_KEY = "neo_link_from";

export { problemKey, problemOf } from "@platform/supporter-state/supporter";

export const supporter = new SupporterState({
  api: supporterApi((...args) => globalThis.fetch(...args)),
  entitlementsKey: ENTITLEMENTS_KEY,
  linkFromKey: LINK_FROM_KEY,
  readStorage: (key) => localStorage.getItem(key),
  writeStorage,
  readSessionStorage: (key) => sessionStorage.getItem(key),
  writeSessionStorage: (key, value) => sessionStorage.setItem(key, value),
  removeSessionStorage: (key) => sessionStorage.removeItem(key),
  locale: () => repoLocaleByUiLocale[uiLocaleState.current],
  patreonRedirectUri: () => window.location.origin + PATREON_RETURN_PATH,
  prepareReturnPath: (path) => path,
  restoreReturnPath: (path) => (path && /^\/(?![/\\])/.test(path) ? path : "/me"),
  markAdFree: (_entitlements, saved, now) => {
    document.documentElement.toggleAttribute("data-ad-free", adFreeFrom(saved, now));
  }
});
