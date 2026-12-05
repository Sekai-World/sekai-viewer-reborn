import {
  resolveRequestUiLocale,
  type RequestUiLocale,
  type SupportedUiLocale
} from "@platform/i18n-runtime";

export {
  DEFAULT_UI_LOCALE,
  filterUiLocales,
  getUiLocaleDirection,
  getUiLocaleDisplayNames,
  normalizeUiLocale,
  repoLocaleByUiLocale,
  suggestUiLocales,
  supportedUiLocales,
  uiLocaleNameByCode
} from "@platform/i18n-runtime";
export type { SupportedUiLocale } from "@platform/i18n-runtime";

export const UI_LOCALE_COOKIE_NAME = "media_lab_site_ui_locale";
export const UI_LOCALE_COOKIE_MAX_AGE_SECONDS = 31_536_000;

/**
 * Builds the persisted UI-locale cookie value. The cookie is path-scoped to the
 * whole site and SameSite=Lax, so the SSR layout load observes the selection on
 * the next navigation. Writing it stays a client-side `document.cookie`
 * assignment; this builder is pure so the shape stays unit-testable.
 */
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
