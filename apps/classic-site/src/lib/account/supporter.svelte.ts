import { repoLocaleByUiLocale } from "@platform/i18n-runtime";
import { SupporterState } from "@platform/supporter-state/supporter";
import { getActivatedClassicLocale } from "#classic/i18n/runtime.js";
import { toRebornLocale } from "#classic/i18n/locales.js";
import { resolveVisitorClassicLocale } from "#classic/i18n/visitor.js";
import { base, withBase } from "#classic/paths.js";
import { supporterApi } from "./supporter-api.js";

/** The page Patreon sends the visitor back to; sekai-api and Patreon list its URL. */
export const PATREON_RETURN_PATH = "/link/patreon";
/** The page the visitor left for Patreon. */
export const LINK_FROM_KEY = "classic_link_from";
export const ENTITLEMENTS_STORAGE_KEY = "classic_entitlements";

const store = (key: string, value: string | null): void => {
  try {
    if (localStorage.getItem(key) === value) return;
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    // Storage blocked or full: the support state still lasts this page.
  }
};

const insideBase = (path: string): boolean => !base || path === base || path.startsWith(`${base}/`);

export { problemKey, problemOf } from "@platform/supporter-state/supporter";

export const supporter = new SupporterState({
  api: supporterApi((...args) => globalThis.fetch(...args)),
  entitlementsKey: ENTITLEMENTS_STORAGE_KEY,
  linkFromKey: LINK_FROM_KEY,
  readStorage: (key) => localStorage.getItem(key),
  writeStorage: store,
  readSessionStorage: (key) => sessionStorage.getItem(key),
  writeSessionStorage: (key, value) => sessionStorage.setItem(key, value),
  removeSessionStorage: (key) => sessionStorage.removeItem(key),
  locale: () =>
    repoLocaleByUiLocale[
      toRebornLocale(getActivatedClassicLocale() ?? resolveVisitorClassicLocale())
    ],
  patreonRedirectUri: () => window.location.origin + withBase(PATREON_RETURN_PATH),
  prepareReturnPath: (path) => (insideBase(path) ? path : withBase(path)),
  restoreReturnPath: (path) =>
    path && /^\/(?![/\\])/.test(path) && insideBase(path)
      ? path
      : `${withBase("/settings")}#my-support`,
  markAdFree: (entitlements, _saved, now) => {
    const until = entitlements?.adFree.until;
    const active = until !== null && until !== undefined && Date.parse(until) > now;
    if (typeof document !== "undefined") {
      document.documentElement.toggleAttribute("data-ad-free", active);
    }
  },
  pendingGuard: true
});
