import type { SupportedUiLocale } from "#lib/i18n/config.js";
import { resolveRequestUiLocale, type RequestUiLocale } from "@platform/i18n-runtime";

export { DEFAULT_UI_LOCALE, normalizeUiLocale, type SupportedUiLocale } from "#lib/i18n/config.js";

export const UI_LOCALE_COOKIE_NAME = "tools_site_ui_locale";
export const UI_LOCALE_COOKIE_MAX_AGE_SECONDS = 31_536_000;

/** Builds the site-wide, SameSite=Lax UI-locale cookie written by the language selector. */
export const buildUiLocaleCookie = (locale: SupportedUiLocale): string =>
  `${UI_LOCALE_COOKIE_NAME}=${locale}; Path=/; Max-Age=${UI_LOCALE_COOKIE_MAX_AGE_SECONDS}; SameSite=Lax`;

export type UiLocaleRequest = {
  cookies: { get: (name: string) => string | undefined };
  request?: { headers: Pick<Headers, "get"> };
};

/**
 * The UI locale for a server request: the saved locale cookie wins; without a
 * recognized cookie, the browser's `Accept-Language` decides (first visit), then
 * `DEFAULT_UI_LOCALE`. Detection never writes the cookie.
 */
export const getRequestUiLocale = ({ cookies, request }: UiLocaleRequest): RequestUiLocale =>
  resolveRequestUiLocale(
    cookies.get(UI_LOCALE_COOKIE_NAME),
    request?.headers.get("accept-language")
  );
