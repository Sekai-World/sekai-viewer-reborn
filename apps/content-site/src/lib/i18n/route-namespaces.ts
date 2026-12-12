import type { I18nNamespace } from "./runtime";

// Pages whose load data carries `server` message keys (load-failure and no-event messages)
// that the page translates in the browser.
const SERVER_MESSAGE_ROUTE_PREFIXES = ["/card/", "/event/", "/music/", "/gacha/", "/virtual-live/"];

const getPageI18nNamespaces = (pathname: string): readonly I18nNamespace[] => {
  // always include "error" so +error.svelte can resolve its keys on any path
  if (pathname.startsWith("/card/") || pathname.startsWith("/cards/")) {
    return ["shared", "common", "card", "event", "error"];
  }

  if (pathname.startsWith("/music/") || pathname.startsWith("/musics/")) {
    return ["shared", "common", "music", "error"];
  }

  if (pathname.startsWith("/event/") || pathname.startsWith("/events/")) {
    return ["shared", "common", "event", "error"];
  }

  if (pathname.startsWith("/gacha/") || pathname.startsWith("/gachas/")) {
    return ["shared", "common", "gacha", "error"];
  }

  if (pathname.startsWith("/virtual-live/") || pathname.startsWith("/virtual-lives/")) {
    return ["shared", "common", "virtual-live", "music", "error"];
  }

  if (pathname.startsWith("/character/") || pathname.startsWith("/characters/")) {
    return ["shared", "common", "character", "card", "error"];
  }

  if (pathname.startsWith("/unit/")) {
    return ["shared", "common", "unit", "error"];
  }

  if (pathname.startsWith("/news/")) {
    return ["shared", "common", "home", "error"];
  }

  if (pathname === "/support") {
    return ["shared", "common", "home", "error"];
  }

  if (pathname.startsWith("/missions/")) {
    return ["shared", "common", "mission", "error"];
  }

  if (pathname.startsWith("/honors/")) {
    return ["shared", "common", "honor", "error"];
  }

  if (pathname.startsWith("/mysekai/")) {
    return ["shared", "common", "mysekai", "error"];
  }

  if (pathname.startsWith("/stamps/")) {
    return ["shared", "common", "stamp", "error"];
  }

  if (pathname.startsWith("/comics/")) {
    return ["shared", "common", "comic", "error"];
  }

  if (pathname.startsWith("/costumes/") || pathname.startsWith("/costume/")) {
    return ["shared", "common", "costume", "error"];
  }

  return pathname === "/"
    ? ["shared", "common", "home", "event", "error"]
    : ["shared", "common", "error"];
};

/**
 * The dictionary namespaces a path renders with. It depends on the path only, so the server
 * can write it into the HTML for the inline head script, and the root load reads it on both
 * sides.
 */
export const getRouteI18nNamespaces = (pathname: string): readonly I18nNamespace[] => {
  const namespaces = getPageI18nNamespaces(pathname);
  return pathname === "/" ||
    SERVER_MESSAGE_ROUTE_PREFIXES.some((prefix) => pathname.startsWith(prefix))
    ? [...namespaces, "server"]
    : namespaces;
};
