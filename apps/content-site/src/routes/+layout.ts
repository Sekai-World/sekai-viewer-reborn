import { browser } from "$app/env";
import type { SupportedUiLocale } from "#lib/i18n/config.js";
import { getActivatedUiLocale, UI_LOCALE_DEPENDENCY } from "#lib/i18n/client-locale.js";
import { getRouteI18nNamespaces } from "#lib/i18n/route-namespaces.js";
import {
  getLocalI18nMessages,
  loadI18nMessageBundle,
  resolveI18nMessageBundle
} from "#lib/i18n/runtime.js";
import type { LayoutLoad } from "./$types";

/**
 * UI text for every page. The server and the hydrating first render use the bundled English,
 * so the HTML is the same for every visitor. Once the root layout has activated the visitor's
 * locale it invalidates `UI_LOCALE_DEPENDENCY`, and this load returns that locale's dictionary
 * (English within the budget on a failure or timeout).
 */
export const load: LayoutLoad = async ({ data, depends, fetch, url }) => {
  depends(UI_LOCALE_DEPENDENCY);
  const namespaces = getRouteI18nNamespaces(url.pathname);
  const uiLocale: SupportedUiLocale = (browser ? getActivatedUiLocale() : null) ?? "en";
  const i18nMessages =
    uiLocale === "en"
      ? getLocalI18nMessages(namespaces)
      : await resolveI18nMessageBundle(
          () => loadI18nMessageBundle(uiLocale, namespaces, fetch),
          namespaces
        );

  return { ...data, uiLocale, i18nMessages };
};
