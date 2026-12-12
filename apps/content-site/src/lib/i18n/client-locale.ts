import { resolveBrowserUiLocale } from "@platform/i18n-runtime";
import {
  readCookie,
  readDocumentCookie,
  SHARED_UI_LOCALE_COOKIE_NAME
} from "@platform/ui-shell/shared-settings";
import type { SupportedUiLocale } from "./config";
import { DEFAULT_UI_LOCALE, LEGACY_UI_LOCALE_COOKIE_NAME } from "./region";

/** The dependency the root load declares; invalidating it re-reads the activated locale. */
export const UI_LOCALE_DEPENDENCY = "content-site:ui-locale";

/** Set by the inline head script while UI text waits for the visitor's dictionary. */
export const I18N_PENDING_ATTRIBUTE = "data-i18n-pending";

// Browser only: the server always renders the bundled English and never reads this.
let activatedUiLocale: SupportedUiLocale | null = null;

/** The visitor's locale once the root layout has activated it, or null before (hydration). */
export const getActivatedUiLocale = (): SupportedUiLocale | null => activatedUiLocale;

export const activateUiLocale = (locale: SupportedUiLocale): void => {
  activatedUiLocale = locale;
};

/**
 * The visitor's UI locale in the browser: the shared locale cookie, then this site's legacy
 * cookie, then `navigator.languages`, then the site default. The inline head script in
 * `app.html` repeats this; `app-html-i18n-script.test.ts` holds the two together.
 */
export const resolveVisitorUiLocale = (): SupportedUiLocale => {
  const cookies = readDocumentCookie();
  let languages: readonly string[] | undefined;
  try {
    languages = navigator.languages;
  } catch {
    languages = undefined;
  }
  return resolveBrowserUiLocale(
    [
      readCookie(cookies, SHARED_UI_LOCALE_COOKIE_NAME),
      readCookie(cookies, LEGACY_UI_LOCALE_COOKIE_NAME)
    ],
    languages,
    DEFAULT_UI_LOCALE
  );
};

/** Shows the UI text the inline head script hid while the dictionary loaded. */
export const revealPendingUiText = (): void => {
  document.documentElement.removeAttribute(I18N_PENDING_ATTRIBUTE);
};
