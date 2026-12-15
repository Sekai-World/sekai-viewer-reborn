import { fetchLibraryPage } from "#lib/server/loaders/library.js";
import { masterApi, pageRegion, withApi } from "#lib/server/api.js";
import { parseLibraryQuery } from "#lib/views/library/library-query.js";
import type { PageServerLoad } from "./$types";

export const load: PageServerLoad = async ({ url, cookies, fetch }) => {
  const region = pageRegion(url, cookies);
  // Pages after the first load in the browser ("Show more"); the address never pages.
  const query = { ...parseLibraryQuery(url.searchParams), page: 1 };
  return {
    region,
    query,
    page: await withApi(() => fetchLibraryPage(masterApi(fetch), region, query))
  };
};
