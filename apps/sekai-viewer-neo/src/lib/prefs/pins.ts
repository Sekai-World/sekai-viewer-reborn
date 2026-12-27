import { isCharacterId } from "@platform/sekai-domain";
import { characterQuery } from "#lib/views/characters/character-query.js";
import { extraHref, isExtraCategory, parseExtraQuery } from "#lib/views/extra/extra-query.js";
import { tabOfParams } from "#lib/views/library/library-memory.js";
import { libraryHref, parseAllQuery, parseLibraryQuery } from "#lib/views/library/library-query.js";

/** Use the Library's own defaults and allowlists. Never keep the server, spoiler flag or page. */
export function libraryDestination(params: URLSearchParams): string | null {
  const tab = tabOfParams(params);
  const clean = new URLSearchParams(params);
  clean.delete("page");
  const href = isExtraCategory(tab)
    ? extraHref(parseExtraQuery(tab, clean))
    : libraryHref(tab, tab === "all" ? parseAllQuery(clean) : parseLibraryQuery(clean));
  if (href === "/library") return "library";
  if (href === `/library?cat=${tab}`) return tab;
  const query = href.slice("/library?".length);
  return query.length <= 2048 ? `find:${query}` : null;
}

export function characterDestination(params: URLSearchParams): string | null {
  const { id } = characterQuery(params);
  if (id !== null) return `character:${id}`;
  return params.get("oshi") === "1" ? "oshi" : null;
}

export function pinTarget(url: URL): string | null {
  if (url.pathname === "/library") return libraryDestination(url.searchParams);
  if (url.pathname === "/characters") return characterDestination(url.searchParams);
  return null;
}

// URLSearchParams escapes '#' inside a query. The text after the separator is a local
// display label, never part of the link. Identity must not depend on that label.
export const pinKey = (id: string): string => id.split("#", 1)[0];

export function readPin(id: string) {
  if (id.startsWith("character:")) {
    const number = Number(id.slice("character:".length));
    if (isCharacterId(number) && id === `character:${number}`) {
      return { id, labelKey: `character.${number}`, href: `/characters?c=${number}` };
    }
  }
  if (!id.startsWith("find:") || id.length > 2080) return;
  const key = pinKey(id);
  const query = key.slice("find:".length);
  const params = new URLSearchParams(query);
  // Re-parse stored queries too, including those from backup files. Only canonical IDs pass.
  if (libraryDestination(params) !== key) return;
  const label = id.slice(key.length + 1);
  if (key !== id && (!label.trim() || label !== label.trim() || label.length > 24)) return;
  return { id, href: `/library?${query}`, tab: tabOfParams(params), label: label || undefined };
}
