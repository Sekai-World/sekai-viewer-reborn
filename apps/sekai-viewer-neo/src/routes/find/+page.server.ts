import { loadFind } from "#lib/server/loaders/find.js";
import { masterApi, pageRegion, withApi } from "#lib/server/api.js";
import { parseFindQuery } from "#lib/views/find/find-href.js";
import type { PageServerLoad } from "./$types";

export const load: PageServerLoad = ({ url, cookies, fetch }) => {
  const query = parseFindQuery(url.searchParams);
  return withApi(() => loadFind(masterApi(fetch), pageRegion(url, cookies), query));
};
