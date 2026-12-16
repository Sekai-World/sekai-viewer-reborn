// The find page's address for a set of conditions: `/find?c=17,20&attr=cute&rarity=rarity_4&q=…`.

import { parseLibraryQuery, type LibraryQuery } from "../library/library-query.js";

export type FindConditions = {
  readonly characters: readonly number[];
  readonly attr: string | null;
  readonly rarity: string | null;
  readonly q: string;
};

/** The conditions an address describes: the card list's query without units or sorting. */
export const parseFindQuery = (searchParams: URLSearchParams): LibraryQuery => {
  const params = new URLSearchParams(searchParams);
  params.set("cat", "cards");
  params.delete("unit");
  params.delete("sort");
  params.delete("order");
  return { ...parseLibraryQuery(params), page: 1 };
};

export const findHref = (conditions: FindConditions): string => {
  const params = new URLSearchParams();
  if (conditions.characters.length > 0) params.set("c", conditions.characters.join(","));
  if (conditions.attr) params.set("attr", conditions.attr);
  if (conditions.rarity) params.set("rarity", conditions.rarity);
  if (conditions.q.trim()) params.set("q", conditions.q.trim());
  const search = params.toString();
  return search ? `/find?${search}` : "/find";
};
