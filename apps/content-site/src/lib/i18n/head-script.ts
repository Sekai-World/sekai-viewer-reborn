import { getRouteI18nNamespaces } from "./route-namespaces";
import { getI18nBaseUrl } from "./runtime";

// Placeholders inside the inline head script of `app.html`, filled per request path.
export const I18N_NAMESPACES_PLACEHOLDER = "%content-site.i18n.namespaces%";
export const I18N_BASE_URL_PLACEHOLDER = "%content-site.i18n.base-url%";

// The value lands inside a double-quoted script string.
const toScriptStringContent = (value: string): string =>
  JSON.stringify(value)
    .slice(1, -1)
    .replaceAll("<", String.raw`\u003c`);

/**
 * Writes the route's dictionary namespaces and the dictionary base URL into the inline head
 * script, so it can preload the files the page will fetch. Both depend on the path and the
 * deployment only, never on the visitor.
 */
export const fillI18nHeadScript = (html: string, pathname: string): string => {
  if (!html.includes(I18N_NAMESPACES_PLACEHOLDER) && !html.includes(I18N_BASE_URL_PLACEHOLDER)) {
    return html;
  }
  const namespaces = getRouteI18nNamespaces(pathname).join(",");
  const baseUrl = toScriptStringContent(getI18nBaseUrl());
  return html
    .replace(I18N_NAMESPACES_PLACEHOLDER, () => namespaces)
    .replace(I18N_BASE_URL_PLACEHOLDER, () => baseUrl);
};

/**
 * A `transformPageChunk` that fills the head script once; later (streamed) chunks pass through
 * unchanged.
 */
export const createI18nHeadScriptTransform = (
  pathname: string
): ((input: { html: string }) => string) => {
  let filled = false;
  return ({ html }) => {
    if (filled) return html;
    const result = fillI18nHeadScript(html, pathname);
    filled = result !== html;
    return result;
  };
};
