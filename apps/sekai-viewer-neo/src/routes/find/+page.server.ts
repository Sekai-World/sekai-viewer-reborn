import { loadFind } from "#lib/server/loaders/find.js";
import { masterApi, pageRegion, withApi } from "#lib/server/api.js";
import { parseLibraryQuery } from "#lib/views/library/library-query.js";
import type { PageServerLoad } from "./$types";

export const load: PageServerLoad = ({ url, cookies, fetch }) => {
  const params = new URLSearchParams(url.searchParams);
  params.set("cat", "cards");
  params.delete("unit");
  params.delete("sort");
  params.delete("order");
  const query = { ...parseLibraryQuery(params), page: 1 };
  return withApi(() => loadFind(masterApi(fetch), pageRegion(url, cookies), query));
};
